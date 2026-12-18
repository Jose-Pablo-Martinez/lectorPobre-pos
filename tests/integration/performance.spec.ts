/**
 * @file performance.spec.ts
 * @description Benchmark real SQLite (`PT-01a`..`PT-01d`) sobre un catálogo sembrado de
 * `2,000` variantes (500 productos × 4 variantes) validando latencias móviles (`RNF-04`).
 * @satisfies RF-04, RF-06, RF-13, RNF-02, RNF-04, RNF-08
 */
import { describe, expect, it } from 'vitest';
import { serializeP65cExportCsv } from '@/core/services/csvCodec';
import { buildCatalogSearchIndex, filterCatalogProducts } from '@/core/services/textNormalizer';
import { useSqliteTestHarness } from './sqliteTestHelper';

const openContext = useSqliteTestHarness();

const PRODUCT_COUNT = 500;
const VARIANTS_PER_PRODUCT = 4;
const NOW_ISO = '2026-12-18T12:00:00.000Z';

async function seedTwoThousandVariantsCatalog() {
  const ctx = await openContext({ initialIso: NOW_ISO });

  await ctx.db.runTransaction(async (tx) => {
    const categories = [
      { id: 'cat-0', name: 'Llaveros', slug: 'llaveros' },
      { id: 'cat-1', name: 'Stickers', slug: 'stickers' },
      { id: 'cat-2', name: 'Pines', slug: 'pines' },
      { id: 'cat-3', name: 'Prints', slug: 'prints' },
    ];
    for (const [idx, cat] of categories.entries()) {
      await tx.execute(
        'INSERT INTO categories (id, sanity_id, name, slug, sort_order, updated_at) VALUES (?, ?, ?, ?, ?, ?)',
        [cat.id, `san-${cat.id}`, cat.name, cat.slug, idx + 1, NOW_ISO],
      );
      await tx.execute(
        'INSERT INTO subcategories (id, sanity_id, category_id, name, slug, sort_order, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
        [`sub-${cat.id}-a`, `san-sub-${idx}a`, cat.id, 'Acrílico', `acrilico-${idx}`, 1, NOW_ISO],
      );
      await tx.execute(
        'INSERT INTO subcategories (id, sanity_id, category_id, name, slug, sort_order, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
        [`sub-${cat.id}-b`, `san-sub-${idx}b`, cat.id, 'Fantasía', `fantasia-${idx}`, 2, NOW_ISO],
      );
    }

    for (let pIdx = 0; pIdx < PRODUCT_COUNT; pIdx += 1) {
      const catIndex = pIdx % categories.length;
      const catId = categories[catIndex]!.id;
      const productId = `prod-${pIdx}`;
      const productName =
        pIdx === 250 ? 'Llavero Dragón Dorado Edición Especial' : `Pieza Artesanal #${pIdx}`;

      await tx.execute(
        `INSERT INTO products (
          id, sanity_id, name, slug, description, category_id, is_active,
          product_scope, remote_image_url, local_image_path, created_at, updated_at
        ) VALUES (?, ?, ?, ?, NULL, ?, 1, 'web_sync', NULL, NULL, ?, ?)`,
        [productId, `san-prod-${pIdx}`, productName, `pieza-${pIdx}`, catId, NOW_ISO, NOW_ISO],
      );
      await tx.execute(
        'INSERT INTO product_subcategories (product_id, subcategory_id) VALUES (?, ?)',
        [productId, `sub-${catId}-a`],
      );
      if (pIdx % 2 === 0) {
        await tx.execute(
          'INSERT INTO product_subcategories (product_id, subcategory_id) VALUES (?, ?)',
          [productId, `sub-${catId}-b`],
        );
      }
      await tx.execute('INSERT INTO product_keywords (product_id, keyword) VALUES (?, ?)', [
        productId,
        pIdx === 250 ? 'dragon' : `tag${pIdx}`,
      ]);

      for (let vIdx = 0; vIdx < VARIANTS_PER_PRODUCT; vIdx += 1) {
        await tx.execute(
          `INSERT INTO product_variants (
            id, product_id, sanity_variant_key, sku, label, is_default, stock,
            price_cents, cost_cents, is_active, low_stock_threshold, remote_image_url,
            local_image_path, sort_order, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, 20, ?, ?, 1, 5, NULL, NULL, ?, ?, ?)`,
          [
            `var-${pIdx}-${vIdx}`,
            productId,
            `vk-${vIdx}`,
            `LP-${pIdx}-${vIdx}`,
            `Variante ${vIdx + 1}`,
            vIdx === 0 ? 1 : 0,
            6000 + vIdx * 1500,
            2000,
            vIdx,
            NOW_ISO,
            NOW_ISO,
          ],
        );
      }
    }
  });

  const session = await ctx.sessions.getOrCreateActiveSession({
    name: 'Benchmark 2000',
    sessionType: 'bazar',
  });
  return { ctx, session };
}

describe('Benchmark de Rendimiento Local con 2,000 variantes [PT-01]', () => {
  it('cumple umbrales <100ms filtrado/búsqueda, <50ms confirmación ACID y <500ms exportación CSV [PT-01a..d]', async () => {
    const { ctx, session } = await seedTwoThousandVariantsCatalog();

    // PT-01a: Carga inicial + filtro AND (categoría + 2 subcategorías) < 100 ms
    const startLoad = performance.now();
    const allProducts = await ctx.products.listProductsWithVariants(false);
    const filteredAnd = filterCatalogProducts(allProducts, {
      query: '',
      categoryId: 'cat-2',
      subcategoryIds: ['sub-cat-2-a', 'sub-cat-2-b'],
    });
    const elapsedPt01a = performance.now() - startLoad;
    expect(allProducts).toHaveLength(500);
    expect(filteredAnd.length).toBeGreaterThan(0);
    expect(elapsedPt01a).toBeLessThan(100);

    // PT-01b: Búsqueda difusa + sinónimo + keywords ("yavero dragon") usando índice precomputado < 100 ms
    const searchIndex = buildCatalogSearchIndex(allProducts);
    const startSearch = performance.now();
    const fuzzyHits = filterCatalogProducts(allProducts, { query: 'yavero dragon' }, searchIndex);
    const elapsedPt01b = performance.now() - startSearch;
    expect(fuzzyHits.some((item) => item.id === 'prod-250')).toBe(true);
    expect(elapsedPt01b).toBeLessThan(100);

    // PT-01c: Confirmación ACID de ticket con 5 ítems + Kardex < 50 ms
    const draft = await ctx.tickets.createDraftTicket({ sessionId: session.id });
    for (let i = 0; i < 5; i += 1) {
      await ctx.tickets.upsertTicketItem({
        ticketId: draft.id,
        variantId: `var-${i}-0`,
        quantity: 1,
      });
    }
    const startConfirm = performance.now();
    const confirmed = await ctx.tickets.confirmTicket({
      ticketId: draft.id,
      payments: [{ paymentMethodCode: 'cash', amountCents: 30000 }],
    });
    const elapsedPt01c = performance.now() - startConfirm;
    expect(confirmed.ticket.status).toBe('confirmed');
    expect(elapsedPt01c).toBeLessThan(50);

    // PT-01d: Exportación CSV P6.5-C completa de 2,000 filas < 500 ms
    const startExport = performance.now();
    const exportRows = await ctx.sync.findWebExportableVariants();
    const csvOutput = serializeP65cExportCsv(exportRows);
    const elapsedPt01d = performance.now() - startExport;
    expect(exportRows).toHaveLength(2000);
    expect(csvOutput.length).toBeGreaterThan(10000);
    expect(elapsedPt01d).toBeLessThan(500);
  });
});
