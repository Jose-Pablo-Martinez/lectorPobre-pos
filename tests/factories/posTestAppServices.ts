/**
 * @file posTestAppServices.ts
 * @description Arnés reutilizable de pruebas con SQLite 3FN real (`NodeSqliteAdapter` +
 * `001_initial_schema.sql`), reloj determinista y fronteras externas de OS mínimas para
 * stores y componentes POS sin mockear dominio, repositorios ni Pinia (`Real Code First`).
 * @satisfies RNF-09, RNF-10, RC-05
 */
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type {
  HapticImpact,
  IAppLifecycleAdapter,
  IDeviceFeedbackAdapter,
  IFileTransferAdapter,
  IPreferencesAdapter,
} from '@/core/ports';
import { runDatabaseMigrations } from '@/database/migrationRunner';
import {
  type AppServices,
  createAppServicesFromAdapters,
  resetAppServices,
  setAppServices,
} from '@/platform/appServices';
import { NodeSqliteAdapter } from '@/platform/web/nodeSqliteAdapter';
import { FakeClock } from './fakeClock';

export interface SharedBinaryRecord {
  readonly filename: string;
  readonly bytes: Uint8Array;
  readonly mimeType: string;
}

export interface PosTestContext {
  readonly services: AppServices;
  readonly clock: FakeClock;
  readonly dbPath: string;
  readonly haptics: HapticImpact[];
  readonly copiedTexts: string[];
  readonly sharedBinaries: SharedBinaryRecord[];
  readonly deletedLocalFiles: string[];
  readonly cleanup: () => Promise<void>;
}

function createFakeExternalPorts(
  haptics: HapticImpact[],
  copiedTexts: string[],
  sharedBinaries: SharedBinaryRecord[],
  deletedLocalFiles: string[],
) {
  const resolveVoid = (): Promise<void> => Promise.resolve();
  const resolveNull = (): Promise<null> => Promise.resolve(null);
  const feedback: IDeviceFeedbackAdapter = {
    impact: (style = 'light') => {
      haptics.push(style);
      return Promise.resolve();
    },
    notifySuccess: resolveVoid,
    notifyWarning: resolveVoid,
    notifyError: resolveVoid,
    copyText: (text: string) => {
      copiedTexts.push(text);
      return Promise.resolve(true);
    },
  };
  const preferenceStore = new Map<string, string>();
  const preferences: IPreferencesAdapter = {
    get: (key: string) => Promise.resolve(preferenceStore.get(key) ?? null),
    set: (key: string, value: string) => {
      preferenceStore.set(key, value);
      return Promise.resolve();
    },
    remove: (key: string) => {
      preferenceStore.delete(key);
      return Promise.resolve();
    },
  };
  const fileTransfer: IFileTransferAdapter = {
    pickCsvFile: resolveNull,
    pickDatabaseBackupFile: resolveNull,
    pickImageFile: resolveNull,
    saveAndShareCsv: resolveVoid,
    saveAndShareBinary: (
      filename: string,
      bytes: Uint8Array,
      mimeType: string,
      _title: string,
    ) => {
      sharedBinaries.push({ filename, bytes, mimeType });
      return Promise.resolve();
    },
    shareExistingFile: resolveVoid,
    cacheThumbnail: resolveNull,
    deleteLocalFile: (localPath: string) => {
      deletedLocalFiles.push(localPath);
      return Promise.resolve();
    },
    resolveDisplayUrl: (localPath: string) => localPath,
    clearTempFiles: () => Promise.resolve(0),
  };
  const appLifecycle: IAppLifecycleAdapter = {
    onBackButton: () => Promise.resolve(() => undefined),
    setStatusBarTheme: resolveVoid,
  };
  return { feedback, preferences, fileTransfer, appLifecycle };
}

/**
 * Abre una base SQLite real (en memoria o disco temporal) y registra `AppServices` globales.
 *
 * @param options - Si `onDisk` es `true`, crea un archivo físico para validar persistencia tras cierre.
 * @returns Contexto listo para stores Pinia y vistas Vue reales.
 */
export async function setupPosTestServices(options?: {
  readonly onDisk?: boolean;
}): Promise<PosTestContext> {
  const haptics: HapticImpact[] = [];
  const copiedTexts: string[] = [];
  const sharedBinaries: SharedBinaryRecord[] = [];
  const deletedLocalFiles: string[] = [];
  const clock = new FakeClock('2026-12-19T18:00:00.000Z');
  const tempDir = options?.onDisk ? mkdtempSync(join(tmpdir(), 'lp-pos-ui-')) : null;
  const dbPath = tempDir ? join(tempDir, 'pos.db') : ':memory:';
  const db = new NodeSqliteAdapter();
  await db.open(dbPath);
  await runDatabaseMigrations(db);

  const services = createAppServicesFromAdapters(
    {
      db,
      clock,
      ...createFakeExternalPorts(haptics, copiedTexts, sharedBinaries, deletedLocalFiles),
    },
    { dbMode: 'prod', dbName: 'lectorpobre_prod' },
  );
  setAppServices(services);

  return {
    services,
    clock,
    dbPath,
    haptics,
    copiedTexts,
    sharedBinaries,
    deletedLocalFiles,
    cleanup: async () => {
      resetAppServices();
      await db.close();
      if (tempDir) {
        rmSync(tempDir, { recursive: true, force: true });
      }
    },
  };
}

/** Siembra un catálogo mínimo realista con producto simple, multi-variante y agotado. */
export async function seedSamplePosCatalog(services: AppServices) {
  const keychainsCat = await services.repos.products.createCategory({
    name: 'Llaveros',
    slug: 'llaveros',
    sortOrder: 1,
  });
  const pinsCat = await services.repos.products.createCategory({
    name: 'Pines',
    slug: 'pines',
    sortOrder: 2,
  });
  const dragonsSub = await services.repos.products.createSubcategory({
    categoryId: keychainsCat.id,
    name: 'Dragones',
    slug: 'dragones',
    sortOrder: 1,
  });

  const simplePin = await services.repos.products.createProduct({
    name: 'Pin Zorro',
    categoryId: pinsCat.id,
    stock: 2,
    priceCents: 6500,
    costCents: 2000,
    sku: 'PIN-ZOR',
    keywords: ['zorro', 'esmalte'],
  });

  const soldOutPin = await services.repos.products.createProduct({
    name: 'Pin Fantasma',
    categoryId: pinsCat.id,
    stock: 0,
    priceCents: 5500,
    costCents: 1800,
    sku: 'PIN-FAN',
  });

  const multiKeychain = await services.repos.products.createProduct({
    name: 'Llavero Dragón Acrílico',
    categoryId: keychainsCat.id,
    subcategoryIds: [dragonsSub.id],
    keywords: ['dragon', 'acrilico'],
    variants: [
      {
        label: 'Rojo',
        isDefault: true,
        sku: 'LLA-RED',
        stock: 0,
        priceCents: 9500,
        costCents: 3000,
        sortOrder: 0,
        attributes: [{ attrName: 'Color', attrValue: 'Rojo' }],
      },
      {
        label: 'Azul',
        isDefault: false,
        sku: 'LLA-BLU',
        stock: 3,
        priceCents: 11000,
        costCents: 3500,
        sortOrder: 1,
        attributes: [{ attrName: 'Color', attrValue: 'Azul' }],
      },
    ],
  });

  return { keychainsCat, pinsCat, dragonsSub, simplePin, soldOutPin, multiKeychain };
}
