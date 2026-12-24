/**
 * @file appServices.ts
 * @description Contenedor ligero de inyección de dependencias de la aplicación que reúne los
 * 6 puertos de plataforma y los 9 repositorios SQLite 3FN con aislamiento Prod/Demo.
 * @satisfies RNF-03, RNF-07, RNF-10, RC-07
 */
import { AppError } from '@/core/domain';
import {
  type IAppLifecycleAdapter,
  type IClock,
  type IDatabaseAdapter,
  type IDeviceFeedbackAdapter,
  type IFileTransferAdapter,
  type IPreferencesAdapter,
  SystemClock,
} from '@/core/ports';
import { createInventoryNoteRepository } from '@/database/repositories/inventoryNoteRepository';
import { createInventoryRepository } from '@/database/repositories/inventoryRepository';
import { createPartnerRepository } from '@/database/repositories/partnerRepository';
import { createProductRepository } from '@/database/repositories/productRepository';
import { createPromotionRepository } from '@/database/repositories/promotionRepository';
import { createSessionRepository } from '@/database/repositories/sessionRepository';
import { createSettingsRepository } from '@/database/repositories/settingsRepository';
import { createSyncRepository } from '@/database/repositories/syncRepository';
import { createTicketRepository } from '@/database/repositories/ticketRepository';

/** Modo de aislamiento físico de la base de datos local (`lectorpobre_prod.db` vs `demo`). */
export type DatabaseMode = 'prod' | 'demo';

/** Conjunto completo de adaptadores de plataforma inyectados en el arranque. */
export interface PlatformAdapters {
  readonly db: IDatabaseAdapter;
  readonly fileTransfer: IFileTransferAdapter;
  readonly feedback: IDeviceFeedbackAdapter;
  readonly preferences: IPreferencesAdapter;
  readonly appLifecycle: IAppLifecycleAdapter;
  readonly clock: IClock;
}

/** Opciones de composición para `createAppServicesFromAdapters`. */
export interface CreateAppServicesOptions {
  readonly dbMode: DatabaseMode;
  readonly dbName: string;
}

/** Construye los 9 repositorios SQLite 3FN compartiendo una única conexión y reloj determinista. */
function buildRepositories(db: IDatabaseAdapter, clock: IClock) {
  return {
    products: createProductRepository(db, clock),
    inventory: createInventoryRepository(db, clock),
    inventoryNotes: createInventoryNoteRepository(db, clock),
    partners: createPartnerRepository(db, clock),
    promotions: createPromotionRepository(db, clock),
    tickets: createTicketRepository(db, clock),
    sessions: createSessionRepository(db, clock),
    settings: createSettingsRepository(db, clock),
    sync: createSyncRepository(db, clock),
  };
}

/** Tipo inferido de la colección de repositorios de negocio. */
export type AppRepositories = ReturnType<typeof buildRepositories>;

/** Servicios globales accesibles por stores Pinia y vistas tras el bootstrap. */
export interface AppServices extends PlatformAdapters {
  readonly dbMode: DatabaseMode;
  readonly dbName: string;
  readonly repos: AppRepositories;
}

type AppServicesListener = (services: AppServices | null) => void;

let registeredServices: AppServices | null = null;
const servicesListeners = new Set<AppServicesListener>();

function notifyAppServicesListeners(): void {
  for (const listener of servicesListeners) {
    listener(registeredServices);
  }
}

/**
 * Suscribe un oyente puro a los cambios de instancia global `AppServices` (ej. cambio reactivo
 * entre base de datos productiva y Modo Demo sin recargar la app).
 *
 * @param listener - Callback invocado cuando cambia el contenedor registrado.
 * @returns Función para cancelar la suscripción.
 * @satisfies RC-07, RNF-10
 */
export function subscribeAppServices(listener: AppServicesListener): () => void {
  servicesListeners.add(listener);
  return () => {
    servicesListeners.delete(listener);
  };
}

/**
 * Compone la instancia `AppServices` conectando los puertos recibidos con los 9 repositorios.
 *
 * @param adapters - Adaptadores concretos (Capacitor, Web o Node para integración).
 * @param options - Metadatos de aislamiento físico (`prod` o `demo`).
 * @returns Contenedor `AppServices` listo para registrar en la aplicación.
 * @satisfies RNF-10, RC-07
 */
export function createAppServicesFromAdapters(
  adapters: Omit<PlatformAdapters, 'clock'> & { readonly clock?: IClock },
  options: CreateAppServicesOptions,
): AppServices {
  const clock = adapters.clock ?? new SystemClock();
  return {
    db: adapters.db,
    fileTransfer: adapters.fileTransfer,
    feedback: adapters.feedback,
    preferences: adapters.preferences,
    appLifecycle: adapters.appLifecycle,
    clock,
    dbMode: options.dbMode,
    dbName: options.dbName,
    repos: buildRepositories(adapters.db, clock),
  };
}

/**
 * Registra el contenedor global de servicios tras completar la apertura y migración SQLite.
 *
 * @param services - Instancia inicializada de `AppServices`.
 * @satisfies RNF-10
 */
export function setAppServices(services: AppServices): void {
  registeredServices = services;
  notifyAppServicesListeners();
}

/**
 * Indica si el contenedor global de servicios ya fue inicializado en este runtime.
 *
 * @returns `true` cuando `setAppServices()` fue invocado y no se ha reiniciado.
 * @satisfies RNF-10
 */
export function hasAppServices(): boolean {
  return registeredServices !== null;
}

/**
 * Devuelve el contenedor global de servicios previamente registrado durante el arranque.
 *
 * @returns Instancia activa de `AppServices`.
 * @throws {AppError} `MIGRATION_FAILED` si se consulta antes de inicializar los servicios.
 * @satisfies RNF-10
 */
export function getAppServices(): AppServices {
  if (!registeredServices) {
    throw new AppError(
      'MIGRATION_FAILED',
      'Los servicios de aplicación aún no han sido inicializados.',
    );
  }
  return registeredServices;
}

/** Limpia el registro global de servicios (útil al cambiar de modo o entre pruebas). */
export function resetAppServices(): void {
  registeredServices = null;
  notifyAppServicesListeners();
}
