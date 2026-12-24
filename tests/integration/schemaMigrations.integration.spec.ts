/**
 * @file schemaMigrations.integration.spec.ts
 * @description Pruebas de integración SQLite real (3FN): orden `auto_vacuum = INCREMENTAL`
 * en disco, migración v1->v2 y respaldo/restauración (`IT-DB-01`, `IT-DB-02`, `IT-DB-03`).
 * @satisfies RNF-03, RNF-05, RNF-07
 */
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import Database from 'better-sqlite3';
import { describe, expect, it } from 'vitest';
import { INITIAL_MIGRATIONS } from '@/database/migrations';
import { runDatabaseMigrations, splitSqlStatements } from '@/database/migrationRunner';
import { NodeSqliteAdapter } from '@/platform/web/nodeSqliteAdapter';
import { expectAsyncAppError } from '../factories/assertAppError';
import { seedBaseCatalogAndSession, useSqliteTestHarness } from './sqliteTestHelper';

const openContext = useSqliteTestHarness();

describe('SQLite 3FN — Migraciones, auto_vacuum, respaldo e integridad [IT-DB-01..03]', () => {
  it('aplica auto_vacuum=INCREMENTAL antes de WAL en disco y siembra 25 tablas, 3 vistas y 3 triggers [IT-DB-01]', async () => {
    const ctx = await openContext({ onDisk: true });

    const autoVacuumRows = await ctx.db.query<{ readonly auto_vacuum: number }>(
      'PRAGMA auto_vacuum',
    );
    const journalRows = await ctx.db.query<{ readonly journal_mode: string }>(
      'PRAGMA journal_mode',
    );
    const fkRows = await ctx.db.query<{ readonly foreign_keys: number }>('PRAGMA foreign_keys');
    const objects = await ctx.db.query<{ readonly name: string; readonly type: string }>(
      "SELECT name, type FROM sqlite_master WHERE type IN ('table', 'view', 'trigger') AND name NOT LIKE 'sqlite_%'",
    );
    const settings = await ctx.db.query<{ readonly key: string; readonly value: string }>(
      "SELECT key, value FROM app_settings WHERE key IN ('last_ticket_seq', 'last_inventory_note_seq', 'last_settlement_seq')",
    );
    const methods = await ctx.sessions.listPaymentMethods();

    expect(autoVacuumRows[0]?.auto_vacuum).toBe(2);
    expect(journalRows[0]?.journal_mode.toLowerCase()).toBe('wal');
    expect(fkRows[0]?.foreign_keys).toBe(1);
    expect(objects.filter((o) => o.type === 'table')).toHaveLength(25);
    expect(objects.filter((o) => o.type === 'view')).toHaveLength(3);
    expect(objects.filter((o) => o.type === 'trigger')).toHaveLength(3);
    expect(await ctx.db.getUserVersion()).toBe(3);
    expect(settings.every((row) => row.value === '0')).toBe(true);
    expect(methods.map((m) => [m.code, m.commissionBps, m.countsAsPhysicalCash])).toEqual([
      ['cash', 0, true],
      ['terminal', 500, false],
      ['transfer', 0, false],
    ]);
  });

  it('ejecuta migraciones v1->v2 conservando datos y valida backup/restore seguro [IT-DB-02, RNF-07]', async () => {
    const ctx = await openContext({ onDisk: true });
    const { keychainsCat, session } = await seedBaseCatalogAndSession(ctx);
    const product = await ctx.products.createProduct({
      name: 'Pin Dragón Esmaltado',
      categoryId: keychainsCat.id,
      stock: 5,
      priceCents: 9500,
    });
    const draft = await ctx.tickets.createDraftTicket({ sessionId: session.id });
    await ctx.tickets.upsertTicketItem({
      ticketId: draft.id,
      variantId: product.variants[0]!.id,
      quantity: 2,
    });
    await ctx.tickets.confirmTicket({
      ticketId: draft.id,
      payments: [{ paymentMethodCode: 'cash', amountCents: 19000 }],
    });

    const backupPath = join(ctx.tempDir!, 'backup-valid.db');
    await ctx.db.exportDatabaseFile(backupPath);

    // Simula migración forward-only v4 sobre base existente conservando historial
    const nextVersion = await runDatabaseMigrations(ctx.db, [
      {
        version: 4,
        name: '004_test_add_note',
        sql: "-- comentario de prueba\nCREATE TABLE IF NOT EXISTS test_meta (id TEXT PRIMARY KEY, label TEXT DEFAULT 'a''b');",
      },
    ]);
    expect(nextVersion).toBe(4);
    expect(await ctx.db.getUserVersion()).toBe(4);
    const ticketsAfter = await ctx.tickets.listTicketsBySession(session.id, 'confirmed');
    expect(ticketsAfter).toHaveLength(1);

    // Falla limpia con MIGRATION_FAILED ante SQL corrupto sin alterar user_version
    await expectAsyncAppError(
      () =>
        runDatabaseMigrations(ctx.db, [
          { version: 5, name: '005_broken', sql: 'CREATE TABLE invalid syntax (' },
        ]),
      'MIGRATION_FAILED',
    );
    expect(await ctx.db.getUserVersion()).toBe(4);

    // Rechaza respaldos corruptos o inexistentes con BACKUP_CORRUPTED
    const corruptPath = join(ctx.tempDir!, 'corrupt.db');
    writeFileSync(corruptPath, 'NO_ES_SQLITE_VALIDO', 'utf8');
    await expectAsyncAppError(
      () => ctx.db.validateAndRestoreDatabase(corruptPath),
      'BACKUP_CORRUPTED',
    );
    await expectAsyncAppError(
      () => ctx.db.validateAndRestoreDatabase(join(ctx.tempDir!, 'missing.db')),
      'BACKUP_CORRUPTED',
    );

    const foreignDbPath = join(ctx.tempDir!, 'empty-sqlite.db');
    const foreignDb = new Database(foreignDbPath);
    foreignDb.pragma('user_version = 1');
    foreignDb.close();
    await expectAsyncAppError(
      () => ctx.db.validateAndRestoreDatabase(foreignDbPath),
      'BACKUP_CORRUPTED',
    );

    // Restaura el respaldo v3 íntegro y confirma recuperación exacta de stock y tickets
    await ctx.db.validateAndRestoreDatabase(backupPath);
    expect(await ctx.db.getUserVersion()).toBe(3);
    const restoredProduct = await ctx.products.getProductById(product.id);
    expect(restoredProduct?.variants[0]?.stock).toBe(3);

    // Prueba auxiliar de adapter cerrado sin db abierta
    const unopened = new NodeSqliteAdapter();
    await expectAsyncAppError(() => unopened.getUserVersion(), 'MIGRATION_FAILED');
    await expectAsyncAppError(() => ctx.db.setUserVersion(-1), 'MIGRATION_FAILED');
    expect(
      splitSqlStatements(
        "CREATE TRIGGER t1 AFTER INSERT ON products BEGIN SELECT 'ok'; END; SELECT 1",
      ),
    ).toHaveLength(2);
  });

  it('hace cumplir foreign_keys, 3 triggers de subcategorías y constraints CHECK/UNIQUE [IT-DB-03]', async () => {
    const ctx = await openContext({ onDisk: false });
    const { keychainsCat, stickersCat, acrylicSub, holoSub, session } =
      await seedBaseCatalogAndSession(ctx);

    // 1. FK huérfana rechazada
    await expect(
      ctx.db.execute(
        "INSERT INTO ticket_items (id, ticket_id, variant_id, product_name_snapshot, variant_label_snapshot, unit_price_cents_snapshot, unit_cost_cents_snapshot, quantity) VALUES ('ti-x', 'missing', 'missing', 'X', '', 100, 50, 1)",
      ),
    ).rejects.toThrow();

    // 2. web_sync sin sanity_id rechazado por CHECK
    await expect(
      ctx.products.createProduct({
        name: 'Producto Web Sin Id',
        productScope: 'web_sync',
        sanityId: null,
        categoryId: keychainsCat.id,
      }),
    ).rejects.toThrow();

    // 3. Producto con 2 variantes: permite ambas en 1 mismo ticket pero rechaza duplicar default o variante
    const multi = await ctx.products.createProduct({
      name: 'Llavero Tinta',
      categoryId: keychainsCat.id,
      subcategoryIds: [acrylicSub.id],
      variants: [
        { label: 'Chico', isDefault: true, stock: 5, priceCents: 6000 },
        { label: 'Grande', isDefault: false, stock: 5, priceCents: 8500 },
      ],
    });
    await expect(
      ctx.db.execute(
        "INSERT INTO product_variants (id, product_id, label, is_default, created_at, updated_at) VALUES ('v-dup-def', ?, 'Otro', 1, '2026-12-18T14:00:00.000Z', '2026-12-18T14:00:00.000Z')",
        [multi.id],
      ),
    ).rejects.toThrow();

    const ticket = await ctx.tickets.createDraftTicket({ sessionId: session.id });
    await ctx.tickets.upsertTicketItem({
      ticketId: ticket.id,
      variantId: multi.variants[0]!.id,
      quantity: 1,
    });
    await ctx.tickets.upsertTicketItem({
      ticketId: ticket.id,
      variantId: multi.variants[1]!.id,
      quantity: 1,
    });
    const detail = await ctx.tickets.getTicketDetail(ticket.id);
    expect(detail?.items).toHaveLength(2);

    // 4. Triggers padre-hija en INSERT, UPDATE y limpieza automática al cambiar categoría
    await expectAsyncAppError(
      () =>
        ctx.products.createProduct({
          name: 'Llavero Mal Clasificado',
          categoryId: keychainsCat.id,
          subcategoryIds: [holoSub.id],
        }),
      'SUBCATEGORY_CATEGORY_MISMATCH',
    );
    await expect(
      ctx.db.execute('UPDATE product_subcategories SET subcategory_id = ? WHERE product_id = ?', [
        holoSub.id,
        multi.id,
      ]),
    ).rejects.toThrow(/SUBCATEGORY_CATEGORY_MISMATCH/);

    const moved = await ctx.products.updateProduct(multi.id, { categoryId: stickersCat.id });
    expect(moved.subcategoryIds).toEqual([]);

    // 5. ticket_payments rechaza monto negativo o método duplicado en mismo ticket
    await ctx.tickets.confirmTicket({
      ticketId: ticket.id,
      payments: [{ paymentMethodCode: 'cash', amountCents: 14500 }],
    });
    await expect(
      ctx.db.execute(
        "INSERT INTO ticket_payments (id, ticket_id, payment_method_code, amount_cents, created_at) VALUES ('tp-dup', ?, 'cash', 100, '2026-12-18T14:00:00.000Z')",
        [ticket.id],
      ),
    ).rejects.toThrow();
    await expect(
      ctx.db.execute(
        "INSERT INTO ticket_payments (id, ticket_id, payment_method_code, amount_cents, created_at) VALUES ('tp-neg', ?, 'transfer', -50, '2026-12-18T14:00:00.000Z')",
        [ticket.id],
      ),
    ).rejects.toThrow();
  });

  it('migra una base v1 real hacia v3 preservando workshop, subcategorías, FKs y aceptando slugs homónimos por categoría', async () => {
    const adapter = new NodeSqliteAdapter();
    try {
      await adapter.open(':memory:');
      await runDatabaseMigrations(adapter, INITIAL_MIGRATIONS.slice(0, 1));
      expect(await adapter.getUserVersion()).toBe(1);

      await adapter.execute(
        `INSERT INTO work_sessions (id, name, session_type, status, started_at)
         VALUES ('ws-old', 'Taller Anterior', 'workshop', 'active', '2026-12-01T10:00:00.000Z')`,
      );
      await adapter.execute(
        `INSERT INTO tickets (id, folio, session_id, status, created_at, updated_at)
         VALUES ('t-old', 'LP-20261201-0001', 'ws-old', 'confirmed', '2026-12-01T10:05:00.000Z', '2026-12-01T10:05:00.000Z')`,
      );
      await adapter.execute(
        `INSERT INTO categories (id, name, slug, sort_order, updated_at)
         VALUES ('cat-llav', 'Llaveros', 'llaveros', 0, '2026-12-01T10:00:00.000Z'),
                ('cat-stk', 'Stickers', 'stickers', 1, '2026-12-01T10:00:00.000Z')`,
      );
      await adapter.execute(
        `INSERT INTO subcategories (id, category_id, name, slug, sort_order, updated_at)
         VALUES ('sub-llav-loc', 'cat-llav', 'Locales', 'locales', 0, '2026-12-01T10:00:00.000Z')`,
      );
      await adapter.execute(
        `INSERT INTO products (id, name, category_id, created_at, updated_at)
         VALUES ('p-old', 'Llavero Local', 'cat-llav', '2026-12-01T10:00:00.000Z', '2026-12-01T10:00:00.000Z')`,
      );
      await adapter.execute(
        `INSERT INTO product_subcategories (product_id, subcategory_id)
         VALUES ('p-old', 'sub-llav-loc')`,
      );

      expect(await runDatabaseMigrations(adapter, INITIAL_MIGRATIONS)).toBe(3);
      expect(await adapter.query('PRAGMA foreign_key_check')).toEqual([]);

      const sessionRows = await adapter.query<{ readonly session_type: string }>(
        "SELECT session_type FROM work_sessions WHERE id = 'ws-old'",
      );
      expect(sessionRows[0]?.session_type).toBe('workshop');

      const seqRows = await adapter.query<{ readonly value: string }>(
        "SELECT value FROM app_settings WHERE key = 'current_session_ticket_seq'",
      );
      expect(seqRows[0]?.value).toBe('1');

      await adapter.execute(
        `INSERT INTO work_sessions (id, name, session_type, status, started_at)
         VALUES ('ws-tsunami', 'Tsunami Mérida', 'tsunami', 'closed', '2026-12-02T10:00:00.000Z')`,
      );
      await adapter.execute(
        `INSERT INTO work_sessions (id, name, session_type, status, started_at)
         VALUES ('ws-filey', 'FILEY 2027', 'filey', 'closed', '2026-12-03T10:00:00.000Z')`,
      );

      // Mismo slug 'locales' ahora se permite en distinta categoría, pero se rechaza dentro de la misma
      await adapter.execute(
        `INSERT INTO subcategories (id, category_id, name, slug, sort_order, updated_at)
         VALUES ('sub-stk-loc', 'cat-stk', 'Locales', 'locales', 0, '2026-12-24T10:00:00.000Z')`,
      );
      await expect(
        adapter.execute(
          `INSERT INTO subcategories (id, category_id, name, slug, sort_order, updated_at)
           VALUES ('sub-stk-loc-dup', 'cat-stk', 'Locales', 'locales', 1, '2026-12-24T10:00:00.000Z')`,
        ),
      ).rejects.toThrow(/UNIQUE/);
    } finally {
      await adapter.close();
    }
  });
});
