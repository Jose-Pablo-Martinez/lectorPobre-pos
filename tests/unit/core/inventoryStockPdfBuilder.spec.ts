/**
 * @file inventoryStockPdfBuilder.spec.ts
 * @description Pruebas unitarias del reporte PDF de inventario completo (`RF-39`, `UT-DOM-12`):
 * verifica estructura `%PDF-1.4`, `xref`, `%%EOF`, encabezado de marca, pie legal, inclusión de
 * `web_sync` + `pos_only`, semáforos, totales en MXN, ocultamiento/inclusión de costos, paginación
 * y rechazo ante catálogo vacío.
 * @satisfies RF-39, RNF-01, RNF-06
 */
import { describe, expect, it } from 'vitest';
import type { ProductWithVariants } from '@/core/domain';
import {
  buildInventoryStockPdf,
  buildInventoryStockPdfFilename,
} from '@/core/services/inventoryStockPdfBuilder';
import { expectAppError } from '../../factories/assertAppError';

function makeProduct(overrides: Partial<ProductWithVariants> & { id: string; name: string }): ProductWithVariants {
  const now = '2026-12-22T15:30:00.000Z';
  return {
    sanityId: null,
    slug: overrides.id,
    description: null,
    categoryId: 'cat-keychains',
    isActive: true,
    productScope: 'pos_only',
    remoteImageUrl: null,
    localImagePath: null,
    sanityRev: null,
    sanityUpdatedAt: null,
    createdAt: now,
    updatedAt: now,
    subcategoryIds: [],
    keywords: [],
    variants: [
      {
        id: `${overrides.id}-v1`,
        productId: overrides.id,
        sanityVariantKey: null,
        sku: 'SKU-1',
        label: 'Estándar',
        isDefault: true,
        stock: 5,
        priceCents: 10000,
        costCents: 3500,
        isActive: true,
        lowStockThreshold: null,
        remoteImageUrl: null,
        localImagePath: null,
        sortOrder: 0,
        createdAt: now,
        updatedAt: now,
      },
    ],
    ...overrides,
  };
}

function decodePdf(bytes: Uint8Array): string {
  return new TextDecoder().decode(bytes);
}

describe('inventoryStockPdfBuilder — Reporte PDF de inventario completo [RF-39, UT-DOM-12]', () => {
  it('genera nombre estándar UTC inventario-stock-YYYYMMDD-HHmm.pdf', () => {
    expect(buildInventoryStockPdfFilename('2026-12-22T15:05:00.000Z')).toBe(
      'inventario-stock-20261222-1505.pdf',
    );
    expect(buildInventoryStockPdfFilename('fecha-invalida')).toBe(
      'inventario-stock-19700101-0000.pdf',
    );
  });

  it('incluye productos web_sync y pos_only con semáforos, totales MXN y sin costos por defecto', () => {
    const webProduct = makeProduct({
      id: 'p-web',
      name: 'Llavero Dragon',
      productScope: 'web_sync',
      sanityId: 'san-dragon',
      variants: [
        {
          id: 'p-web-v1',
          productId: 'p-web',
          sanityVariantKey: 'vk-1',
          sku: 'DRG-ROJ',
          label: 'Rojo',
          isDefault: true,
          stock: 0,
          priceCents: 9500,
          costCents: 3000,
          isActive: true,
          lowStockThreshold: 1,
          remoteImageUrl: null,
          localImagePath: null,
          sortOrder: 0,
          createdAt: '2026-12-22T15:00:00.000Z',
          updatedAt: '2026-12-22T15:00:00.000Z',
        },
        {
          id: 'p-web-v2',
          productId: 'p-web',
          sanityVariantKey: 'vk-2',
          sku: 'DRG-AZU',
          label: 'Azul',
          isDefault: false,
          stock: 1,
          priceCents: 11000,
          costCents: 4000,
          isActive: true,
          lowStockThreshold: 1,
          remoteImageUrl: null,
          localImagePath: null,
          sortOrder: 1,
          createdAt: '2026-12-22T15:00:00.000Z',
          updatedAt: '2026-12-22T15:00:00.000Z',
        },
      ],
    });
    const posProduct = makeProduct({
      id: 'p-pos',
      name: 'Sticker Exclusivo',
      productScope: 'pos_only',
      categoryId: 'cat-stickers',
    });

    const bytes = buildInventoryStockPdf({
      generatedAtIso: '2026-12-22T15:30:00.000Z',
      products: [webProduct, posProduct],
      categoryNamesById: { 'cat-keychains': 'Llaveros', 'cat-stickers': 'Stickers' },
      filtersSummary: {
        scopeModeLabel: 'Todo el catalogo activo',
        categoryLabel: 'Llaveros',
        subcategoryLabels: ['Acrilicos'],
        stockStatusLabel: 'Disponible',
        productScopeLabel: 'Web',
        searchQuery: 'dragon',
      },
    });
    const text = decodePdf(bytes);

    expect(text.startsWith('%PDF-1.4\n')).toBe(true);
    expect(text).toContain('xref\n');
    expect(text).toContain('%%EOF\n');
    expect(text).toContain('Lector Pobre - Taller de Arte');
    expect(text).toContain('Reporte de Inventario Completo');
    expect(text).toContain('Origen: Web');
    expect(text).toContain('Origen: Solo POS');
    expect(text).toContain('Agotado');
    expect(text).toContain('Pocas piezas');
    expect(text).toContain('Disponible');
    expect(text).toContain('Costos de producci');
    expect(text).toContain('Ocultos');
    expect(text).not.toContain('Valorizado a costo:');
    // Valorizado venta: 0*95 + 1*110 + 5*100 = $610.00 MXN
    expect(text).toContain('$610.00 MXN');
    expect(text).not.toContain('Comprobante informativo sin efectos fiscales');
    expect(text).toContain('gina 1 de 1');
  });

  it('incluye costos de producción, inactivos cuando se solicita y pagina automáticamente', () => {
    const manyProducts = Array.from({ length: 28 }, (_, index) =>
      makeProduct({
        id: `p-${index}`,
        name: `Producto Lote ${index + 1}`,
        categoryId: index === 0 ? 'unknown-cat' : 'cat-keychains',
        isActive: index !== 0,
      }),
    );

    const bytes = buildInventoryStockPdf({
      generatedAtIso: '2026-12-22T15:30:00.000Z',
      products: manyProducts,
      categoryNamesById: { 'cat-keychains': 'Llaveros' },
      includeCosts: true,
      includeInactive: true,
    });
    const text = decodePdf(bytes);

    expect(text).toContain('Incluidos');
    expect(text).toContain('Valorizado a costo:');
    expect(text).toContain('[Inactivo]');
    expect(text).toContain('de 3');
  });

  it('lanza EMPTY_INVENTORY_NOTE cuando el conjunto filtrado queda vacío', () => {
    expectAppError(
      () =>
        buildInventoryStockPdf({
          generatedAtIso: '2026-12-22T15:30:00.000Z',
          products: [makeProduct({ id: 'p-off', name: 'Oculto', isActive: false })],
          categoryNamesById: {},
        }),
      'EMPTY_INVENTORY_NOTE',
    );
  });
});
