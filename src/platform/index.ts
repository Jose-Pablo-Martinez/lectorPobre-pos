/**
 * @file index.ts
 * @description Punto único de resolución de plataforma (`Capacitor.isNativePlatform()`),
 * carga dinámica de adaptadores (`capacitor/*` vs `web/*`) y arranque de SQLite antes de Vue.
 * @satisfies RNF-01, RNF-03, RNF-07, RNF-10, RC-07
 */
import { Capacitor } from '@capacitor/core';
import { type IClock, type IPreferencesAdapter, SystemClock } from '@/core/ports';
import { runDatabaseMigrations } from '@/database/migrationRunner';
import { type AppEnvConfig, readEnvConfig } from '@/shared/utils/envConfig';
import {
  type AppServices,
  type DatabaseMode,
  type PlatformAdapters,
  createAppServicesFromAdapters,
  getAppServices,
  setAppServices,
} from './appServices';

/** Nombre físico de la base de datos productiva local. */
export const PROD_DB_NAME = 'lectorpobre_prod.db';

/** Nombre físico aislado de la base de datos de demostración (`RC-07`). */
export const DEMO_DB_NAME = 'lectorpobre_demo.db';

/** Clave en `IPreferencesAdapter` que recuerda si el operador activó Modo Demo. */
export const DEMO_MODE_PREF_KEY = 'demo_mode';

/** Opciones inyectables para seleccionar runtime y adaptadores en pruebas sin hardware. */
export interface PlatformFactoryOptions {
  readonly isNative?: boolean;
  readonly clock?: IClock;
  readonly loadNativeAdapters?: (clock: IClock) => Promise<PlatformAdapters>;
  readonly loadWebAdapters?: (clock: IClock) => Promise<PlatformAdapters>;
}

/** Opciones de arranque para `bootstrapPlatformAppServices`. */
export interface BootstrapPlatformOptions extends PlatformFactoryOptions {
  readonly envConfig?: AppEnvConfig;
  readonly overrideDbMode?: DatabaseMode;
  readonly runMigrations?: (db: PlatformAdapters['db']) => Promise<number>;
}

async function defaultLoadNativeAdapters(clock: IClock): Promise<PlatformAdapters> {
  const [
    { CapacitorSqliteAdapter },
    { CapacitorFileTransferAdapter },
    { CapacitorHapticsAdapter },
    { CapacitorPreferencesAdapter },
    { CapacitorAppLifecycleAdapter },
  ] = await Promise.all([
    import('./capacitor/CapacitorSqliteAdapter'),
    import('./capacitor/CapacitorFileTransferAdapter'),
    import('./capacitor/CapacitorHapticsAdapter'),
    import('./capacitor/CapacitorPreferencesAdapter'),
    import('./capacitor/CapacitorAppLifecycleAdapter'),
  ]);
  return {
    db: new CapacitorSqliteAdapter(),
    fileTransfer: new CapacitorFileTransferAdapter(),
    feedback: new CapacitorHapticsAdapter(),
    preferences: new CapacitorPreferencesAdapter(),
    appLifecycle: new CapacitorAppLifecycleAdapter(),
    clock,
  };
}

async function defaultLoadWebAdapters(clock: IClock): Promise<PlatformAdapters> {
  const [
    { WebSqlJsDatabaseAdapter },
    { WebFileTransferAdapter },
    { WebFeedbackAdapter },
    { LocalStoragePreferencesAdapter },
    { WebAppLifecycleAdapter },
  ] = await Promise.all([
    import('./web/WebSqlJsDatabaseAdapter'),
    import('./web/WebFileTransferAdapter'),
    import('./web/WebFeedbackAdapter'),
    import('./web/LocalStoragePreferencesAdapter'),
    import('./web/WebAppLifecycleAdapter'),
  ]);
  return {
    db: new WebSqlJsDatabaseAdapter(),
    fileTransfer: new WebFileTransferAdapter(),
    feedback: new WebFeedbackAdapter(),
    preferences: new LocalStoragePreferencesAdapter(),
    appLifecycle: new WebAppLifecycleAdapter(),
    clock,
  };
}

/**
 * Devuelve el nombre físico de archivo SQLite correspondiente al modo (`prod` o `demo`).
 *
 * @param mode - Modo operativo activo.
 * @returns `'lectorpobre_demo.db'` o `'lectorpobre_prod.db'`.
 * @satisfies RC-07, RNF-07
 */
export function resolveDbNameForMode(mode: DatabaseMode): string {
  return mode === 'demo' ? DEMO_DB_NAME : PROD_DB_NAME;
}

/**
 * Resuelve si la sesión debe abrir en Modo Demo (`forceDemoMode` o preferencia `demo_mode`).
 *
 * @param preferences - Adaptador de preferencias del runtime actual.
 * @param envConfig - Configuración leída desde variables de entorno Vite.
 * @returns `'demo'` cuando está forzado o guardado como `'true'`; de lo contrario `'prod'`.
 * @satisfies RC-07
 */
export async function resolveActiveDbMode(
  preferences: IPreferencesAdapter,
  envConfig: AppEnvConfig = readEnvConfig(),
): Promise<DatabaseMode> {
  if (envConfig.forceDemoMode) {
    return 'demo';
  }
  const savedFlag = await preferences.get(DEMO_MODE_PREF_KEY);
  return savedFlag === 'true' ? 'demo' : 'prod';
}

/**
 * Crea dinámicamente los adaptadores nativos Android o Web según la plataforma detectada,
 * evitando incluir el código del runtime opuesto en el bundle principal.
 *
 * @param options - Banderas opcionales para pruebas o sustitución controlada.
 * @returns Conjunto completo de los 6 puertos de plataforma.
 * @satisfies RNF-01, RNF-10
 */
export async function createPlatformAdapters(
  options: PlatformFactoryOptions = {},
): Promise<PlatformAdapters> {
  const clock = options.clock ?? new SystemClock();
  const isNative = options.isNative ?? Capacitor.isNativePlatform();
  if (isNative) {
    const loader = options.loadNativeAdapters ?? defaultLoadNativeAdapters;
    return loader(clock);
  }
  const loader = options.loadWebAdapters ?? defaultLoadWebAdapters;
  return loader(clock);
}

function shouldRunWebDemoSeed(isNative: boolean): boolean {
  if (isNative || globalThis.location === undefined) {
    return false;
  }
  return new URLSearchParams(globalThis.location.search).get('seed') === 'demo';
}

function stripSeedQueryParam(): void {
  if (globalThis.location === undefined || globalThis.history === undefined) {
    return;
  }
  const url = new URL(globalThis.location.href);
  url.searchParams.delete('seed');
  globalThis.history.replaceState({}, '', `${url.pathname}${url.search}${url.hash}`);
}

/**
 * Inicializa plataforma, abre la base de datos física correspondiente (`prod`/`demo`),
 * aplica migraciones pendientes y registra el contenedor global `AppServices`.
 *
 * @param options - Opciones opcionales de arranque y pruebas.
 * @returns Instancia activa de `AppServices` lista para usar desde stores y vistas.
 * @satisfies RNF-03, RNF-07, RNF-10, RC-07
 */
export async function bootstrapPlatformAppServices(
  options: BootstrapPlatformOptions = {},
): Promise<AppServices> {
  const isNative = options.isNative ?? Capacitor.isNativePlatform();
  const adapters = await createPlatformAdapters({ ...options, isNative });
  const dbMode =
    options.overrideDbMode ?? (await resolveActiveDbMode(adapters.preferences, options.envConfig));
  const dbName = resolveDbNameForMode(dbMode);
  await adapters.db.open(dbName);
  const migrate = options.runMigrations ?? runDatabaseMigrations;
  await migrate(adapters.db);
  const services = createAppServicesFromAdapters(adapters, { dbMode, dbName });
  if (shouldRunWebDemoSeed(isNative)) {
    const { seedDemoDatabase } = await import('@/database/demoSeed');
    await seedDemoDatabase(services.repos);
    stripSeedQueryParam();
  }
  setAppServices(services);
  return services;
}

/**
 * Alterna en caliente la conexión SQLite activa entre `lectorpobre_prod.db` y
 * `lectorpobre_demo.db`, persiste la preferencia, ejecuta migraciones, siembra datos demo
 * idempotentes cuando entra a `'demo'` y notifica a los suscriptores (`DemoBanner` reactivo).
 *
 * @param targetMode - Modo destino (`'prod'` o `'demo'`).
 * @param options - Opcional para inyectar corredor de migraciones en pruebas.
 * @returns Nueva instancia registrada de `AppServices`.
 * @satisfies RF-26, RC-07, RNF-07, RNF-10
 */
export async function switchPlatformDatabaseMode(
  targetMode: DatabaseMode,
  options: { readonly runMigrations?: (db: PlatformAdapters['db']) => Promise<number> } = {},
): Promise<AppServices> {
  const current = getAppServices();
  await current.preferences.set(DEMO_MODE_PREF_KEY, targetMode === 'demo' ? 'true' : 'false');
  const nextDbName = resolveDbNameForMode(targetMode);
  await current.db.close();
  await current.db.open(nextDbName);
  const migrate = options.runMigrations ?? runDatabaseMigrations;
  await migrate(current.db);
  const nextServices = createAppServicesFromAdapters(current, {
    dbMode: targetMode,
    dbName: nextDbName,
  });
  if (targetMode === 'demo') {
    const { seedDemoDatabase } = await import('@/database/demoSeed');
    await seedDemoDatabase(nextServices.repos);
  }
  setAppServices(nextServices);
  return nextServices;
}

export {
  type AppRepositories,
  type AppServices,
  type CreateAppServicesOptions,
  type DatabaseMode,
  type PlatformAdapters,
  createAppServicesFromAdapters,
  getAppServices,
  hasAppServices,
  resetAppServices,
  setAppServices,
  subscribeAppServices,
} from './appServices';
