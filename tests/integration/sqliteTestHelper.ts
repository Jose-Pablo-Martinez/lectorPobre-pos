/**
 * @file sqliteTestHelper.ts
 * @description Arnés compartido de pruebas reales sobre `better-sqlite3` (`001_initial_schema.sql`),
 * reloj determinista `FakeClock` e instancias reales de repositorios sin mocks en BD.
 * @satisfies RNF-03, RNF-06, RNF-07
 */
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach } from 'vitest';
import { runDatabaseMigrations } from '@/database/migrationRunner';
import { createInventoryNoteRepository } from '@/database/repositories/inventoryNoteRepository';
import { createInventoryRepository } from '@/database/repositories/inventoryRepository';
import { createPartnerRepository } from '@/database/repositories/partnerRepository';
import { createProductRepository } from '@/database/repositories/productRepository';
import { createPromotionRepository } from '@/database/repositories/promotionRepository';
import { createSessionRepository } from '@/database/repositories/sessionRepository';
import { createSettingsRepository } from '@/database/repositories/settingsRepository';
import { createSyncRepository } from '@/database/repositories/syncRepository';
import { createTicketRepository } from '@/database/repositories/ticketRepository';
import { NodeSqliteAdapter } from '@/platform/web/nodeSqliteAdapter';
import { FakeClock } from '../factories/fakeClock';

export interface SqliteTestContext {
  readonly db: NodeSqliteAdapter;
  readonly clock: FakeClock;
  readonly tempDir: string | null;
  readonly dbPath: string;
  readonly products: ReturnType<typeof createProductRepository>;
  readonly inventory: ReturnType<typeof createInventoryRepository>;
  readonly inventoryNotes: ReturnType<typeof createInventoryNoteRepository>;
  readonly partners: ReturnType<typeof createPartnerRepository>;
  readonly promotions: ReturnType<typeof createPromotionRepository>;
  readonly tickets: ReturnType<typeof createTicketRepository>;
  readonly sessions: ReturnType<typeof createSessionRepository>;
  readonly settings: ReturnType<typeof createSettingsRepository>;
  readonly sync: ReturnType<typeof createSyncRepository>;
  cleanup: () => Promise<void>;
}

/**
 * Abre una base SQLite real (en memoria o archivo temporal en disco), aplica la migración 001
 * real e instancia los 5 repositorios núcleo conectados al mismo `FakeClock`.
 */
export async function createSqliteTestContext(options?: {
  readonly onDisk?: boolean;
  readonly initialIso?: string;
}): Promise<SqliteTestContext> {
  const tempDir = options?.onDisk ? mkdtempSync(join(tmpdir(), 'lp-pos-it-')) : null;
  const dbPath = tempDir ? join(tempDir, 'test.db') : ':memory:';
  const db = new NodeSqliteAdapter();
  await db.open(dbPath);
  await runDatabaseMigrations(db);

  const clock = new FakeClock(options?.initialIso ?? '2026-12-18T14:00:00.000Z');
  return {
    db,
    clock,
    tempDir,
    dbPath,
    products: createProductRepository(db, clock),
    inventory: createInventoryRepository(db, clock),
    inventoryNotes: createInventoryNoteRepository(db, clock),
    partners: createPartnerRepository(db, clock),
    promotions: createPromotionRepository(db, clock),
    tickets: createTicketRepository(db, clock),
    sessions: createSessionRepository(db, clock),
    settings: createSettingsRepository(db, clock),
    sync: createSyncRepository(db, clock),
    cleanup: async () => {
      await db.close();
      if (tempDir) {
        rmSync(tempDir, { recursive: true, force: true });
      }
    },
  };
}

/**
 * Siembra categorías, subcategorías coherentes y sesión activa inicial para escenarios de integración.
 */
export async function seedBaseCatalogAndSession(ctx: SqliteTestContext) {
  const keychainsCat = await ctx.products.createCategory({
    id: 'cat-keychains',
    name: 'Llaveros',
    slug: 'llaveros',
    sortOrder: 1,
  });
  const stickersCat = await ctx.products.createCategory({
    id: 'cat-stickers',
    name: 'Stickers',
    slug: 'stickers',
    sortOrder: 2,
  });
  const acrylicSub = await ctx.products.createSubcategory({
    id: 'sub-acrylic',
    categoryId: keychainsCat.id,
    name: 'Acrílico',
    slug: 'acrilico',
  });
  const holoSub = await ctx.products.createSubcategory({
    id: 'sub-holo',
    categoryId: stickersCat.id,
    name: 'Holográficos',
    slug: 'holograficos',
  });
  const session = await ctx.sessions.getOrCreateActiveSession({
    name: 'Bazar Mérida Centro',
    sessionType: 'bazar',
    openingCashFloatCents: 0,
  });

  return { keychainsCat, stickersCat, acrylicSub, holoSub, session };
}

/**
 * Registra limpieza automática en `afterEach` de Vitest para todas las instancias SQLite
 * creadas dentro de una suite de integración, evitando repetir hooks de desmontaje.
 */
export function useSqliteTestHarness(): (options?: {
  readonly onDisk?: boolean;
  readonly initialIso?: string;
}) => Promise<SqliteTestContext> {
  const contexts: SqliteTestContext[] = [];
  afterEach(async () => {
    while (contexts.length > 0) {
      const ctx = contexts.pop();
      if (ctx) {
        await ctx.cleanup();
      }
    }
  });
  return async (options) => {
    const ctx = await createSqliteTestContext(options);
    contexts.push(ctx);
    return ctx;
  };
}
