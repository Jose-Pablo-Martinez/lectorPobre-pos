/**
 * @file demoSeed.spec.ts
 * @description Prueba real sobre SQLite 3FN (`NodeSqliteAdapter` + `001_initial_schema.sql`)
 * validando `seedDemoDatabase` y su idempotencia.
 * @satisfies RF-01, RF-02, RF-32, RF-36, RC-07
 */
import { afterEach, describe, expect, it } from 'vitest';
import { seedDemoDatabase } from '@/database/demoSeed';
import { type PosTestContext, setupPosTestServices } from '../../factories/posTestAppServices';

describe('seedDemoDatabase — datos de prueba ficticios e idempotencia', () => {
  let ctx: PosTestContext;

  afterEach(async () => {
    await ctx.cleanup();
  });

  it('siembra categorías, productos con variantes, promociones y transferencia sin duplicar', async () => {
    ctx = await setupPosTestServices();

    const first = await seedDemoDatabase(ctx.services.repos);
    expect(first).toEqual({
      seeded: true,
      categoriesCount: 4,
      productsCount: 8,
      promotionsCount: 3,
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

    // Segunda ejecución sin force no duplica datos
    const second = await seedDemoDatabase(ctx.services.repos);
    expect(second.seeded).toBe(false);
    expect(second.productsCount).toBe(8);
  });
});
