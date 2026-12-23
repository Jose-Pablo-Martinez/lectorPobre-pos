/**
 * @file demoSeed.spec.ts
 * @description Prueba real sobre SQLite 3FN (`NodeSqliteAdapter` + `001_initial_schema.sql`)
 * validando `seedDemoDatabase`, aliados demo, notas/liquidaciones y rutas de idempotencia.
 * @satisfies RF-01, RF-02, RF-28, RF-29, RF-30, RF-31, RF-32, RF-36, RC-07
 */
import { afterEach, describe, expect, it } from 'vitest';
import { seedDemoDatabase } from '@/database/demoSeed';
import { type PosTestContext, setupPosTestServices } from '../../factories/posTestAppServices';

describe('seedDemoDatabase — datos de prueba ficticios e idempotencia', () => {
  let ctx: PosTestContext;

  afterEach(async () => {
    await ctx.cleanup();
  });

  it('siembra catálogo, promociones, transferencia, 3 aliados, 6 notas y 1 liquidación sin duplicar', async () => {
    ctx = await setupPosTestServices();

    const first = await seedDemoDatabase(ctx.services.repos);
    expect(first).toEqual({
      seeded: true,
      categoriesCount: 4,
      productsCount: 8,
      promotionsCount: 3,
      partnersCount: 3,
      inventoryNotesCount: 6,
      settlementsCount: 1,
    });

    const products = await ctx.services.repos.products.listProductsWithVariants(true);
    expect(products).toHaveLength(8);
    expect(products.some((p) => p.variants.length === 2)).toBe(true);
    expect(products.some((p) => p.variants.every((v) => v.stock === 0))).toBe(true);
    expect(products.some((p) => p.variants.some((v) => v.stock === 1))).toBe(true);

    const promos = await ctx.services.repos.promotions.listPromotions(true);
    expect(promos).toHaveLength(3);

    const transfer = await ctx.services.repos.settings.getTransferPaymentInfo();
    expect(transfer.bankName).toBe('Banco Demo Taller');
    expect(transfer.clabe).toBe('012345678901234567');
    expect(transfer.qrLocalPath.startsWith('data:image/svg+xml;utf8,')).toBe(true);

    const partners = await ctx.services.repos.partners.listPartners(true);
    expect(partners.map((p) => p.name).sort((a, b) => a.localeCompare(b))).toEqual([
      'Café & Libreta Sur',
      'Casa Esmeralda',
      'Galería Nube Papel',
    ]);

    const casa = partners.find((p) => p.name === 'Casa Esmeralda')!;
    const galeria = partners.find((p) => p.name === 'Galería Nube Papel')!;

    const casaBalances = await ctx.services.repos.partners.getPartnerConsignmentBalances(casa.id);
    expect(casaBalances).toHaveLength(3);
    expect(casaBalances.reduce((sum, b) => sum + b.currentConsignmentStock, 0)).toBe(8);

    const galeriaBalances = await ctx.services.repos.partners.getPartnerConsignmentBalances(
      galeria.id,
    );
    expect(galeriaBalances).toHaveLength(3);
    expect(galeriaBalances.reduce((sum, b) => sum + b.currentConsignmentStock, 0)).toBe(8);

    const notes = await ctx.services.repos.inventoryNotes.listInventoryNotes();
    expect(notes).toHaveLength(6);
    expect(notes.filter((n) => n.noteType === 'entry')).toHaveLength(1);
    expect(notes.filter((n) => n.noteType === 'partner_consignment_out')).toHaveLength(2);
    expect(notes.filter((n) => n.noteType === 'partner_consignment_return')).toHaveLength(1);
    expect(
      notes.filter((n) => n.noteType === 'partner_wholesale_out' && n.paymentStatus === 'pending'),
    ).toHaveLength(1);
    expect(
      notes.filter((n) => n.noteType === 'partner_wholesale_out' && n.paymentStatus === 'paid'),
    ).toHaveLength(1);

    const settlements = await ctx.services.repos.partners.listPartnerSettlements();
    expect(settlements).toHaveLength(1);
    expect(settlements[0]).toMatchObject({
      grossSalesCents: 17000,
      partnerCommissionCents: 3400,
      netPayoutCents: 13600,
      totalProductionCostCents: 5300,
      netProfitCents: 8300,
    });

    // Segunda ejecución sin force no duplica datos
    const second = await seedDemoDatabase(ctx.services.repos);
    expect(second).toEqual({
      seeded: false,
      categoriesCount: 0,
      productsCount: 8,
      promotionsCount: 0,
      partnersCount: 3,
      inventoryNotesCount: 0,
      settlementsCount: 0,
    });
  });

  it('completa aliados sobre catálogo existente con stock bajo compensando el déficit en ENT-', async () => {
    ctx = await setupPosTestServices();
    const cat = await ctx.services.repos.products.createCategory({
      name: 'Demo',
      slug: 'demo',
      sortOrder: 1,
    });
    for (const [idx, sku] of [
      'STK-PERI-01',
      'STK-GATO-02',
      'LLA-DRG-AZ',
      'PIN-ZOR-DR',
      'PIN-LUN-01',
      'PRT-JAR-A6',
      'PRT-JAR-A5',
    ].entries()) {
      await ctx.services.repos.products.createProduct({
        name: `Producto ${idx + 1}`,
        categoryId: cat.id,
        sku,
        stock: 0,
        priceCents: 5000,
        costCents: 1500,
      });
    }

    const result = await seedDemoDatabase(ctx.services.repos);
    expect(result).toEqual({
      seeded: true,
      categoriesCount: 0,
      productsCount: 7,
      promotionsCount: 0,
      partnersCount: 3,
      inventoryNotesCount: 6,
      settlementsCount: 1,
    });
    expect(await ctx.services.repos.products.listProductsWithVariants(true)).toHaveLength(7);
    expect(await ctx.services.repos.inventoryNotes.listInventoryNotes()).toHaveLength(6);
  });

  it('crea los 3 aliados y omite movimientos cuando faltan los SKUs demo esperados', async () => {
    ctx = await setupPosTestServices();
    const cat = await ctx.services.repos.products.createCategory({
      name: 'Otros',
      slug: 'otros',
      sortOrder: 1,
    });
    await ctx.services.repos.products.createProduct({
      name: 'Pieza externa',
      categoryId: cat.id,
      sku: 'CUSTOM-01',
      stock: 5,
      priceCents: 8000,
      costCents: 2000,
    });

    const result = await seedDemoDatabase(ctx.services.repos);
    expect(result).toEqual({
      seeded: true,
      categoriesCount: 0,
      productsCount: 1,
      promotionsCount: 0,
      partnersCount: 3,
      inventoryNotesCount: 0,
      settlementsCount: 0,
    });
    expect(await ctx.services.repos.inventoryNotes.listInventoryNotes()).toHaveLength(0);
    expect(await ctx.services.repos.partners.listPartnerSettlements()).toHaveLength(0);
  });
});
