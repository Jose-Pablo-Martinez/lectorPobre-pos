/**
 * @file inventoryHelpers.spec.ts
 * @description Pruebas unitarias de `inventoryFormatters.ts`, `productFormHelpers.ts`,
 * `productFormPayload.ts` y `productFormValidation.ts` cubriendo todas las ramas de formato,
 * parseo monetario, construcción de payloads y validaciones por campo.
 * @satisfies RF-01, RF-02, RF-05, RF-28, RF-31, RNF-06
 */
import { describe, expect, it } from 'vitest';
import type { ProductWithVariants } from '@/core/domain';
import {
  MOVEMENT_TYPE_LABELS,
  buildEntryNotePdfFilename,
  buildUtcDayRangeFromLocalDates,
  formatSignedDelta,
} from '@/modules/inventory/utils/inventoryFormatters';
import {
  createEmptyProductDraft,
  createEmptyVariantDraft,
  createProductDraftFromEntity,
  formatCentsForInput,
  parseDecimalMxnToCents,
  parseKeywordsInput,
  parseNonNegativeInteger,
  parseOptionalNonNegativeInteger,
  parseUnsignedIntegerStatus,
} from '@/modules/inventory/utils/productFormHelpers';
import { buildSaveProductRequest } from '@/modules/inventory/utils/productFormPayload';
import {
  validateProductFormDraft,
  validateStockAdjustForm,
} from '@/modules/inventory/utils/productFormValidation';
import { UI_VALIDATION_MESSAGES } from '@/shared/utils/validationMessages';

function makeEntity(): ProductWithVariants {
  const now = '2026-12-22T10:00:00.000Z';
  return {
    id: 'prod-1',
    sanityId: 'san-1',
    name: 'Llavero Estrella',
    slug: 'llavero-estrella',
    description: 'Acrílico',
    categoryId: 'cat-1',
    isActive: true,
    productScope: 'web_sync',
    remoteImageUrl: null,
    localImagePath: 'old-parent.jpg',
    sanityRev: null,
    sanityUpdatedAt: null,
    createdAt: now,
    updatedAt: now,
    subcategoryIds: ['sub-1'],
    keywords: ['estrella', 'acrilico'],
    variants: [
      {
        id: 'var-1',
        productId: 'prod-1',
        sanityVariantKey: 'vk-1',
        sku: 'EST-1',
        label: 'Rosa',
        isDefault: true,
        stock: 4,
        priceCents: 9500,
        costCents: 3000,
        isActive: true,
        lowStockThreshold: 2,
        remoteImageUrl: null,
        localImagePath: 'old-var.jpg',
        sortOrder: 0,
        createdAt: now,
        updatedAt: now,
        attributes: [{ variantId: 'var-1', attrName: 'Color', attrValue: 'Rosa' }],
      },
    ],
  };
}

describe('inventoryFormatters', () => {
  it('cubre etiquetas de Kardex, deltas con signo, nombres PDF y rangos UTC', () => {
    expect(Object.keys(MOVEMENT_TYPE_LABELS)).toHaveLength(10);
    expect(formatSignedDelta(5)).toBe('+5');
    expect(formatSignedDelta(-3)).toBe('-3');
    expect(formatSignedDelta(0)).toBe('0');
    expect(buildEntryNotePdfFilename('ENT-2026-0009')).toBe('entrada-ent-2026-0009.pdf');
    expect(buildEntryNotePdfFilename('***')).toBe('entrada-nota.pdf');

    const range = buildUtcDayRangeFromLocalDates('2026-12-01', '2026-12-10');
    expect(range.fromIso).toBeDefined();
    expect(range.toIso).toBeDefined();
    expect(buildUtcDayRangeFromLocalDates('', '')).toEqual({});
    expect(buildUtcDayRangeFromLocalDates('invalida', 'invalida')).toEqual({});
  });
});

describe('productFormHelpers y productFormPayload', () => {
  it('convierte importes MXN, enteros y palabras clave con guardas estrictas', () => {
    expect(formatCentsForInput(12550)).toBe('125.50');
    expect(parseDecimalMxnToCents('95')).toBe(9500);
    expect(parseDecimalMxnToCents('1,250.75')).toBe(125075);
    expect(parseDecimalMxnToCents('-10')).toBeNull();
    expect(parseDecimalMxnToCents('12.345')).toBeNull();
    expect(parseNonNegativeInteger('0')).toBe(0);
    expect(parseNonNegativeInteger('100000')).toBeNull();
    expect(parseNonNegativeInteger('abc')).toBeNull();
    expect(parseUnsignedIntegerStatus('2000000')).toEqual({ status: 'exceeds_max' });
    expect(parseUnsignedIntegerStatus('100000')).toEqual({ status: 'exceeds_max' });
    expect(parseUnsignedIntegerStatus('00099999')).toEqual({ status: 'ok', value: 99999 });
    expect(parseUnsignedIntegerStatus('9007199254740993')).toEqual({ status: 'exceeds_max' });
    expect(parseUnsignedIntegerStatus('-5')).toEqual({ status: 'invalid' });
    expect(parseOptionalNonNegativeInteger('')).toEqual({ ok: true, value: null });
    expect(parseOptionalNonNegativeInteger('3')).toEqual({ ok: true, value: 3 });
    expect(parseOptionalNonNegativeInteger('bad')).toEqual({ ok: false });
    expect(parseKeywordsInput('gato, Gato, michi, , ')).toEqual(['gato', 'michi']);

    // Costo de producción y existencias iniciales inician vacíos por defecto (placeholder en UI)
    expect(createEmptyVariantDraft().costRaw).toBe('');
    expect(createEmptyVariantDraft().stockRaw).toBe('');

    // En producto simple recupera imagen heredada desde la variante si el padre no la tiene
    const entityWithoutParentImg = { ...makeEntity(), localImagePath: null };
    expect(createProductDraftFromEntity(entityWithoutParentImg).localImagePath).toBe('old-var.jpg');
  });

  it('arma payloads de alta simple/multi-variante y edición con rutas huérfanas', () => {
    const createDraft = {
      ...createEmptyProductDraft('cat-1'),
      name: 'Pin Nuevo',
      keywordsRaw: 'pin, nuevo',
      variants: [createEmptyVariantDraft({ label: 'Estándar', priceRaw: '60', costRaw: '20', stockRaw: '5' })],
    };
    const createReq = buildSaveProductRequest(createDraft, null);
    expect(createReq.mode).toBe('create');
    if (createReq.mode === 'create') {
      expect(createReq.input.productScope).toBe('pos_only');
      expect(createReq.input.sanityId).toBeNull();
      expect(createReq.input.variants?.[0]?.priceCents).toBe(6000);
    }

    const entity = makeEntity();
    const editDraft = {
      ...createProductDraftFromEntity(entity),
      localImagePath: 'new-parent.jpg',
      multiVariant: true,
      variants: [
        {
          ...createProductDraftFromEntity(entity).variants[0]!,
          localImagePath: 'new-var.jpg',
        },
        createEmptyVariantDraft({
          label: 'Azul',
          priceRaw: '110',
          costRaw: '35',
          stockRaw: '3',
          lowStockThresholdRaw: '1',
          attributes: [{ attrName: 'Color', attrValue: 'Azul' }],
        }),
      ],
    };
    const updateReq = buildSaveProductRequest(editDraft, entity, ['var-1']);
    expect(updateReq.mode).toBe('update');
    if (updateReq.mode === 'update') {
      expect(updateReq.variantUpdates).toHaveLength(1);
      expect(updateReq.newVariants).toHaveLength(1);
      expect(updateReq.deletedVariantIds).toEqual(['var-1']);
      expect(updateReq.previousImagePaths).toEqual(['old-parent.jpg', 'old-var.jpg']);
    }

    // Producto simple con imagen en padre limpia la copia redundante en la variante implícita
    const simpleUpdateReq = buildSaveProductRequest(
      { ...createProductDraftFromEntity(entity), multiVariant: false, localImagePath: 'new-parent.jpg' },
      entity,
    );
    expect(simpleUpdateReq.mode).toBe('update');
    if (simpleUpdateReq.mode === 'update') {
      expect(simpleUpdateReq.variantUpdates[0]?.patch.localImagePath).toBeNull();
    }
  });
});

describe('productFormValidation', () => {
  it('detecta campos faltantes, sanityId en web_sync, precios, stock y atributos incompletos', () => {
    const base = createEmptyProductDraft('');
    const missingBoth = validateProductFormDraft(base, false);
    expect(missingBoth.valid).toBe(false);
    if (!missingBoth.valid) {
      expect(missingBoth.invalidFields.has('name')).toBe(true);
      expect(missingBoth.invalidFields.has('categoryId')).toBe(true);
    }

    const missingSanity = validateProductFormDraft(
      { ...base, name: 'Test', categoryId: 'cat-1', productScope: 'web_sync', sanityId: '' },
      false,
    );
    expect(missingSanity.valid).toBe(false);
    if (!missingSanity.valid) {
      expect(missingSanity.invalidFields.has('sanityId')).toBe(true);
    }

    const badMulti = validateProductFormDraft(
      {
        ...base,
        name: 'Test',
        categoryId: 'cat-1',
        multiVariant: true,
        variants: [
          createEmptyVariantDraft({ label: '', priceRaw: '10', costRaw: '2', stockRaw: '1' }),
        ],
      },
      false,
    );
    expect(badMulti.valid).toBe(false);

    const emptyPrice = validateProductFormDraft(
      {
        ...base,
        name: 'Test',
        categoryId: 'cat-1',
        variants: [createEmptyVariantDraft({ priceRaw: '   ', costRaw: '2', stockRaw: '1' })],
      },
      false,
    );
    expect(emptyPrice.valid).toBe(false);
    if (!emptyPrice.valid) {
      expect(emptyPrice.message).toContain('Falta capturar precio de venta');
      expect(emptyPrice.fieldErrors['variant-0-price']).toContain('Falta capturar');
    }

    const badPrice = validateProductFormDraft(
      {
        ...base,
        name: 'Test',
        categoryId: 'cat-1',
        variants: [createEmptyVariantDraft({ priceRaw: 'abc', costRaw: '2', stockRaw: '1' })],
      },
      false,
    );
    expect(badPrice.valid).toBe(false);

    const emptyCost = validateProductFormDraft(
      {
        ...base,
        name: 'Test',
        categoryId: 'cat-1',
        variants: [createEmptyVariantDraft({ priceRaw: '10', costRaw: '', stockRaw: '1' })],
      },
      false,
    );
    expect(emptyCost.valid).toBe(false);
    if (!emptyCost.valid) {
      expect(emptyCost.message).toBe(UI_VALIDATION_MESSAGES.missingField('costo de producción'));
    }

    const badCost = validateProductFormDraft(
      {
        ...base,
        name: 'Test',
        categoryId: 'cat-1',
        variants: [createEmptyVariantDraft({ priceRaw: '10', costRaw: '-1', stockRaw: '1' })],
      },
      false,
    );
    expect(badCost.valid).toBe(false);

    const maxStockExceeded = validateProductFormDraft(
      {
        ...base,
        name: 'Test',
        categoryId: 'cat-1',
        variants: [createEmptyVariantDraft({ priceRaw: '10', costRaw: '2', stockRaw: '2000000' })],
      },
      false,
    );
    expect(maxStockExceeded.valid).toBe(false);
    if (!maxStockExceeded.valid) {
      expect(maxStockExceeded.message).toBe(UI_VALIDATION_MESSAGES.quantityExceedsMax);
    }

    const emptyStock = validateProductFormDraft(
      {
        ...base,
        name: 'Test',
        categoryId: 'cat-1',
        variants: [createEmptyVariantDraft({ priceRaw: '10', costRaw: '2', stockRaw: '   ' })],
      },
      false,
    );
    expect(emptyStock.valid).toBe(false);
    if (!emptyStock.valid) {
      expect(emptyStock.message).toBe(UI_VALIDATION_MESSAGES.missingField('existencias iniciales'));
      expect(emptyStock.invalidFields.has('variant-0-stock')).toBe(true);
    }

    const badStock = validateProductFormDraft(
      {
        ...base,
        name: 'Test',
        categoryId: 'cat-1',
        variants: [createEmptyVariantDraft({ priceRaw: '10', costRaw: '2', stockRaw: 'x' })],
      },
      false,
    );
    expect(badStock.valid).toBe(false);

    const maxThresholdExceeded = validateProductFormDraft(
      {
        ...base,
        name: 'Test',
        categoryId: 'cat-1',
        variants: [
          createEmptyVariantDraft({
            priceRaw: '10',
            costRaw: '2',
            stockRaw: '1',
            lowStockThresholdRaw: '120000',
          }),
        ],
      },
      false,
    );
    expect(maxThresholdExceeded.valid).toBe(false);
    if (!maxThresholdExceeded.valid) {
      expect(maxThresholdExceeded.message).toBe(UI_VALIDATION_MESSAGES.quantityExceedsMax);
    }

    const badThreshold = validateProductFormDraft(
      {
        ...base,
        name: 'Test',
        categoryId: 'cat-1',
        variants: [
          createEmptyVariantDraft({
            priceRaw: '10',
            costRaw: '2',
            stockRaw: '1',
            lowStockThresholdRaw: 'bad',
          }),
        ],
      },
      false,
    );
    expect(badThreshold.valid).toBe(false);

    const badAttr = validateProductFormDraft(
      {
        ...base,
        name: 'Test',
        categoryId: 'cat-1',
        multiVariant: true,
        variants: [
          createEmptyVariantDraft({
            label: 'Rojo',
            priceRaw: '10',
            costRaw: '2',
            stockRaw: '1',
            attributes: [{ attrName: 'Color', attrValue: '' }],
          }),
        ],
      },
      false,
    );
    expect(badAttr.valid).toBe(false);

    const valid = validateProductFormDraft(
      {
        ...base,
        name: 'Test',
        categoryId: 'cat-1',
        variants: [createEmptyVariantDraft({ priceRaw: '50', costRaw: '15', stockRaw: '5' })],
      },
      false,
    );
    expect(valid.valid).toBe(true);
  });

  it('valida ajustes de stock positivos, negativos, tope máximo y motivo obligatorio', () => {
    expect(
      validateStockAdjustForm({
        direction: 'add',
        quantityRaw: '0',
        reason: 'Prueba',
        currentStock: 5,
      }).valid,
    ).toBe(false);
    const hugeQuantity = validateStockAdjustForm({
      direction: 'add',
      quantityRaw: '2000000',
      reason: 'Prueba',
      currentStock: 5,
    });
    expect(hugeQuantity.valid).toBe(false);
    if (!hugeQuantity.valid) {
      expect(hugeQuantity.message).toBe(UI_VALIDATION_MESSAGES.quantityExceedsMax);
    }
    expect(
      validateStockAdjustForm({
        direction: 'subtract',
        quantityRaw: '10',
        reason: 'Prueba',
        currentStock: 5,
      }).valid,
    ).toBe(false);
    expect(
      validateStockAdjustForm({
        direction: 'add',
        quantityRaw: '99999',
        reason: 'Prueba',
        currentStock: 5,
      }).valid,
    ).toBe(false);
    expect(
      validateStockAdjustForm({
        direction: 'add',
        quantityRaw: '2',
        reason: '   ',
        currentStock: 5,
      }).valid,
    ).toBe(false);
    expect(
      validateStockAdjustForm({
        direction: 'subtract',
        quantityRaw: '2',
        reason: 'Conteo',
        currentStock: 5,
      }),
    ).toEqual({
      valid: true,
      signedDelta: -2,
      movementType: 'manual_adjust',
      cleanReason: 'Conteo',
    });
    expect(
      validateStockAdjustForm({
        direction: 'add',
        quantityRaw: '3',
        reason: 'Taller',
        currentStock: 5,
      }),
    ).toEqual({
      valid: true,
      signedDelta: 3,
      movementType: 'restock',
      cleanReason: 'Taller',
    });

    // Longitudes máximas en TS y agrupación de obligatorios faltantes
    const groupedMissing = validateProductFormDraft(
      { ...createEmptyProductDraft(''), productScope: 'web_sync', sanityId: '' },
      false,
    );
    expect(groupedMissing.valid).toBe(false);
    if (!groupedMissing.valid) {
      expect(groupedMissing.invalidFields.has('name')).toBe(true);
      expect(groupedMissing.invalidFields.has('categoryId')).toBe(true);
      expect(groupedMissing.invalidFields.has('sanityId')).toBe(true);
    }

    const tooLongProduct = validateProductFormDraft(
      {
        ...createEmptyProductDraft('cat-1'),
        name: 'A'.repeat(81),
        description: 'D'.repeat(161),
        keywordsRaw: 'K'.repeat(121),
        sanityId: 'S'.repeat(81),
        variants: [createEmptyVariantDraft({ priceRaw: '10', costRaw: '2', stockRaw: '1' })],
      },
      false,
    );
    expect(tooLongProduct.valid).toBe(false);
    if (!tooLongProduct.valid) {
      expect(tooLongProduct.invalidFields.has('name')).toBe(true);
      expect(tooLongProduct.invalidFields.has('description')).toBe(true);
      expect(tooLongProduct.invalidFields.has('keywords')).toBe(true);
      expect(tooLongProduct.invalidFields.has('sanityId')).toBe(true);
    }

    const tooLongVariant = validateProductFormDraft(
      {
        ...createEmptyProductDraft('cat-1'),
        name: 'Pin',
        multiVariant: true,
        variants: [
          createEmptyVariantDraft({
            label: 'L'.repeat(33),
            sku: 'X'.repeat(25),
            priceRaw: '10',
            costRaw: '2',
            stockRaw: '1',
          }),
        ],
      },
      false,
    );
    expect(tooLongVariant.valid).toBe(false);

    const tooLongSku = validateProductFormDraft(
      {
        ...createEmptyProductDraft('cat-1'),
        name: 'Pin',
        variants: [
          createEmptyVariantDraft({
            label: 'Única',
            sku: 'X'.repeat(25),
            priceRaw: '10',
            costRaw: '2',
            stockRaw: '1',
          }),
        ],
      },
      false,
    );
    expect(tooLongSku.valid).toBe(false);

    expect(
      validateStockAdjustForm({
        direction: 'add',
        quantityRaw: '1',
        reason: 'R'.repeat(81),
        currentStock: 5,
      }).valid,
    ).toBe(false);
  });
});
