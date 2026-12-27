/**
 * @file demoSeed.integration.spec.ts
 * @description Pruebas reales en SQLite 3FN (`001..003`) para el perfil `'portfolio'` de
 * `seedDemoDatabase`: miniaturas fotográficas locales, catálogo híbrido `web_sync`/`pos_only`,
 * sesiones/cortes exactos, borrador abierto, bitácora `sync_logs`, idempotencia y validez
 * del archivo `catalogo_prueba_demo.csv`.
 * @satisfies RF-03, RF-04, RF-17..RF-22, RF-32, RF-37, RF-38, RC-07, SEC-07
 */
import { existsSync } from 'node:fs';
import { basename, resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { buildCsvSetImportPlan, parseIncomingCsv } from '@/core/services/csvCodec';
import { seedDemoDatabase } from '@/database/demoSeed';
import { seedDemoSessions } from '@/database/demoSessionSeed';
import {
  DEMO_SAMPLE_CSV_FILENAME,
  buildDemoSampleCsv,
} from '@/modules/csv-sync/utils/demoSampleCsv';
import { type PosTestContext, setupPosTestServices } from '../factories/posTestAppServices';

describe('seedDemoDatabase (profile: portfolio) — portafolio completo e idempotente', () => {
  let ctx: PosTestContext;

  afterEach(async () => {
    await ctx.cleanup();
  });

  it('siembra 7 módulos poblados, miniaturas reales, corte exacto, CSV de prueba válido y sin duplicados', async () => {
    ctx = await setupPosTestServices();

    const first = await seedDemoDatabase(ctx.services.repos, { profile: 'portfolio' });
    expect(first).toEqual({
      seeded: true,
      categoriesCount: 4,
      productsCount: 8,
      promotionsCount: 3,
      partnersCount: 3,
      inventoryNotesCount: 6,
      settlementsCount: 1,
      sessionsCount: 2,
      syncLogsCount: 1,
    });

    const products = await ctx.services.repos.products.listProductsWithVariants(true);
    expect(products).toHaveLength(8);
    for (const product of products) {
      expect(product.localImagePath).toMatch(/\/demo-images\/[a-z-]+\.jpg$/);
      const imageFile = resolve(
        process.cwd(),
        'public/demo-images',
        basename(product.localImagePath ?? ''),
      );
      expect(existsSync(imageFile)).toBe(true);
    }

    const bySku = new Map(
      products.flatMap((p) => p.variants.map((v) => [v.sku ?? '', v] as const)),
    );
    expect(bySku.get('STK-AJOL-03')?.stock).toBe(1);
    expect(bySku.get('LLA-FAN-01')?.stock).toBe(0);

    // Exportación P6.5-C: 8 variantes web_sync y exclusión estricta de los 3 productos pos_only
    const exportable = await ctx.services.repos.sync.findWebExportableVariants();
    expect(exportable).toHaveLength(8);
    const exportSkus = exportable.map((entry) => entry.variant.sku);
    expect(exportSkus).not.toContain('STK-PERI-01');
    expect(exportSkus).not.toContain('PIN-LUN-01');
    expect(exportSkus).not.toContain('LLA-FAN-01');

    // Sesión archivada con corte exacto (incluyendo Pago Mixto y promoción 3x$60)
    const archived = await ctx.services.repos.sessions.listArchivedSessions();
    expect(archived).toHaveLength(1);
    expect(archived[0]?.name).toBe('Bazar Tsunami Mérida · Demo');
    const archivedDetail = await ctx.services.repos.sessions.getArchivedSessionDetail(archived[0]!.id);
    expect(archivedDetail?.cut).toMatchObject({
      openingCashFloatCents: 50_000,
      physicalCashGrossCents: 17_500,
      expectedPhysicalCashCents: 67_500,
      countedPhysicalCashCents: 67_500,
      cashDiscrepancyCents: 0,
      totalAllMethodsGrossCents: 58_500,
      totalDiscountCents: 1_500,
      totalCommissionCents: 1_200,
      confirmedTicketsCount: 4,
      cancelledTicketsCount: 1,
    });

    // Sesión activa con 2 confirmados + 1 ticket borrador abierto
    const active = await ctx.services.repos.sessions.getActiveSession();
    expect(active?.name).toBe('FILEY · Stand Demo');
    const activeTickets = await ctx.services.repos.tickets.listTicketsBySession(active!.id);
    expect(activeTickets.filter((t) => t.status === 'confirmed')).toHaveLength(2);
    expect(activeTickets.filter((t) => t.status === 'draft')).toHaveLength(1);

    // Registro inicial en sync_logs
    const logs = await ctx.services.repos.sync.listSyncLogs(10);
    expect(logs).toHaveLength(1);
    expect(logs[0]).toMatchObject({
      direction: 'import',
      mode: 'set',
      fileName: 'catalogo_sanity_demo.csv',
      rowsTotal: 7,
      rowsCreated: 5,
      rowsUpdated: 2,
      status: 'success',
    });

    // CSV de prueba demo pasa validación Dry-Run con 0 errores (2 actualizaciones + 1 alta)
    expect(DEMO_SAMPLE_CSV_FILENAME).toBe('catalogo_prueba_demo.csv');
    const sampleCsv = buildDemoSampleCsv();
    const parsed = parseIncomingCsv(sampleCsv, Buffer.byteLength(sampleCsv, 'utf8'));
    const plan = buildCsvSetImportPlan(parsed, await ctx.services.repos.sync.listExistingCatalogForCsv());
    expect(plan.errorCount).toBe(0);
    expect(plan.createCount).toBe(1);
    expect(plan.updateCount).toBe(2);

    // Idempotencia: segunda corrida no duplica ningún registro
    const second = await seedDemoDatabase(ctx.services.repos, { profile: 'portfolio' });
    expect(second).toEqual({
      seeded: false,
      categoriesCount: 0,
      productsCount: 8,
      promotionsCount: 0,
      partnersCount: 3,
      inventoryNotesCount: 0,
      settlementsCount: 0,
      sessionsCount: 0,
      syncLogsCount: 0,
    });
  });

  it('completa sesiones/logs sobre un catálogo demo ya existente y omite sesiones si faltan SKUs', async () => {
    ctx = await setupPosTestServices();

    // Base seeded en perfil 'base' -> upgrade posterior a 'portfolio' completa sesiones + log
    await seedDemoDatabase(ctx.services.repos, { profile: 'base' });
    const upgraded = await seedDemoDatabase(ctx.services.repos, { profile: 'portfolio' });
    expect(upgraded.seeded).toBe(true);
    expect(upgraded.sessionsCount).toBe(2);
    expect(upgraded.syncLogsCount).toBe(1);

    // Guard cuando faltan SKUs esperados
    const ctxEmpty = await setupPosTestServices();
    try {
      const skipped = await seedDemoSessions(
        {
          sessions: ctxEmpty.services.repos.sessions,
          tickets: ctxEmpty.services.repos.tickets,
          promotions: ctxEmpty.services.repos.promotions,
          sync: ctxEmpty.services.repos.sync,
        },
        [],
      );
      expect(skipped).toEqual({ sessionsCount: 0, syncLogsCount: 1 });
    } finally {
      await ctxEmpty.cleanup();
    }
  });
});
