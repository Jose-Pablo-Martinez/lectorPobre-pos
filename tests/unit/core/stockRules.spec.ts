/**
 * @file stockRules.spec.ts
 * @description Pruebas unitarias de semáforo por variante y producto padre, cupo en
 * multi-ticket, saldo de consignación, filtro `web_sync` y herencia de miniaturas (`UT-DOM-04/05/06`).
 * @satisfies RF-04, RF-05, RF-09, RF-10, RF-29, RF-30, RNF-03
 */
import { describe, expect, it } from 'vitest';
import {
  DEFAULT_LOW_STOCK_THRESHOLD,
  MAX_VARIANT_STOCK,
  evaluateParentProductStockStatus,
  evaluateVariantStockStatus,
  isExportableToWeb,
  resolveVariantImagePath,
  resolveVariantThumbnailSources,
  shouldReuseParentImage,
  validateConsignmentBalance,
  validateDraftReservation,
} from '@/core/services/stockRules';
import { expectAppError } from '../../factories/assertAppError';
import { makeProduct, makeVariant } from '../../factories/productFactory';

describe('stockRules — semáforo, reservas, consignación y filtro web [UT-DOM-04/05/06]', () => {
  it.each([
    { stock: 0, threshold: DEFAULT_LOW_STOCK_THRESHOLD, expected: 'out_of_stock' },
    { stock: 1, threshold: DEFAULT_LOW_STOCK_THRESHOLD, expected: 'low_stock' },
    { stock: 2, threshold: DEFAULT_LOW_STOCK_THRESHOLD, expected: 'available' },
    { stock: 5, threshold: 5, expected: 'low_stock' },
    { stock: 6, threshold: 5, expected: 'available' },
    { stock: 2, threshold: 1, expected: 'available' },
  ])(
    'evalúa BVA stock=$stock con umbral=$threshold como "$expected" [UT-DOM-05]',
    ({ stock, threshold, expected }) => {
      expect(evaluateVariantStockStatus(stock, threshold)).toBe(expected);
    },
  );

  it('calcula estado agregado del producto padre respetando variantes activas e inactivas [UT-DOM-05]', () => {
    expect(
      evaluateParentProductStockStatus([
        makeVariant({ id: 'v1', stock: 0, isActive: true }),
        makeVariant({ id: 'v2', stock: 1, isActive: true }),
      ]),
    ).toBe('low_stock');

    expect(
      evaluateParentProductStockStatus([
        makeVariant({ id: 'v1', stock: 0, isActive: true }),
        makeVariant({ id: 'v2', stock: 8, lowStockThreshold: 2, isActive: true }),
      ]),
    ).toBe('available');

    expect(
      evaluateParentProductStockStatus([
        makeVariant({ id: 'v1', stock: 0, isActive: true }),
        makeVariant({ id: 'v2', stock: 10, isActive: false }),
      ]),
    ).toBe('out_of_stock');

    expect(evaluateParentProductStockStatus([])).toBe('out_of_stock');
    expect(MAX_VARIANT_STOCK).toBe(99_999);
  });

  it('valida cupo disponible entre tickets borrador y saldo en consignación [UT-DOM-04]', () => {
    expect(() => validateDraftReservation(1, 1)).not.toThrow();
    expectAppError(() => validateDraftReservation(1, 2), 'INSUFFICIENT_STOCK');
    expectAppError(() => validateDraftReservation(3, 0), 'INVALID_AMOUNT');

    expect(() => validateConsignmentBalance(4, 3)).not.toThrow();
    expectAppError(() => validateConsignmentBalance(1, 2), 'INSUFFICIENT_CONSIGNMENT_STOCK');
    expectAppError(() => validateConsignmentBalance(-1, 1), 'INVALID_AMOUNT');
  });

  it('filtra estrictamente productos exportables a P6.5-C y herencia de miniaturas [UT-DOM-06]', () => {
    const webOk = makeProduct({ productScope: 'web_sync', sanityId: 'prod-sanity-1' });
    const webBlankId = makeProduct({ productScope: 'web_sync', sanityId: '   ' });
    const posOnly = makeProduct({ productScope: 'pos_only', sanityId: null });

    expect(isExportableToWeb(webOk)).toBe(true);
    expect(isExportableToWeb(webBlankId)).toBe(false);
    expect(isExportableToWeb(posOnly)).toBe(false);

    const parent = makeProduct({ localImagePath: '/thumbs/padre.webp' });
    const variantSame = makeVariant({ localImagePath: null });
    const variantOwn = makeVariant({ localImagePath: '/thumbs/variante.webp' });
    const noImgParent = makeProduct({ localImagePath: null });

    expect(resolveVariantImagePath(parent, variantSame)).toBe('/thumbs/padre.webp');
    expect(resolveVariantImagePath(parent, variantOwn)).toBe('/thumbs/variante.webp');
    expect(resolveVariantImagePath(noImgParent, variantSame)).toBeNull();

    // La foto local del padre NO debe ocultar la URL remota propia de una variante
    const parentWithRemote = makeProduct({
      localImagePath: '/thumbs/padre.webp',
      remoteImageUrl: 'https://cdn.sanity.io/a.jpg',
    });
    const variantOwnRemoteNoLocal = makeVariant({
      localImagePath: null,
      remoteImageUrl: 'https://cdn.sanity.io/b.jpg',
    });
    const variantOwnBoth = makeVariant({
      localImagePath: '/thumbs/var-b.webp',
      remoteImageUrl: 'https://cdn.sanity.io/b.jpg',
    });
    const variantInherit = makeVariant({
      localImagePath: null,
      remoteImageUrl: null,
    });
    expect(resolveVariantThumbnailSources(parentWithRemote, variantOwnRemoteNoLocal)).toEqual({
      localPath: null,
      fallbackSrc: 'https://cdn.sanity.io/b.jpg',
    });
    expect(resolveVariantThumbnailSources(parentWithRemote, variantOwnBoth)).toEqual({
      localPath: '/thumbs/var-b.webp',
      fallbackSrc: 'https://cdn.sanity.io/b.jpg',
    });
    expect(resolveVariantThumbnailSources(parentWithRemote, variantInherit)).toEqual({
      localPath: '/thumbs/padre.webp',
      fallbackSrc: 'https://cdn.sanity.io/a.jpg',
    });
    expect(resolveVariantThumbnailSources(noImgParent, variantOwnBoth)).toEqual({
      localPath: '/thumbs/var-b.webp',
      fallbackSrc: 'https://cdn.sanity.io/b.jpg',
    });

    expect(shouldReuseParentImage('https://cdn.sanity.io/a.jpg', null)).toBe(true);
    expect(
      shouldReuseParentImage('https://cdn.sanity.io/a.jpg', 'https://cdn.sanity.io/a.jpg'),
    ).toBe(true);
    expect(
      shouldReuseParentImage('https://cdn.sanity.io/a.jpg', 'https://cdn.sanity.io/b.jpg'),
    ).toBe(false);
  });
});
