/**
 * @file promotionEngine.spec.ts
 * @description Pruebas unitarias focalizadas del evaluador automático de promociones
 * (`bundle_price`, `buy_x_get_y`, `percent_off`, `fixed_amount_off`, `combo`, prioridad
 * y apilamiento) (`UT-PROMO-01..04`).
 * @satisfies RF-32, RF-33, RF-34, RNF-06
 */
import { describe, expect, it } from 'vitest';
import { evaluateAutoPromotions } from '@/core/services/promotionEngine';
import { expectAppError } from '../../factories/assertAppError';
import { FakeClock } from '../../factories/fakeClock';
import {
  makePromoCartLine,
  makePromotionTarget,
  makePromotionWithTargets,
} from '../../factories/promotionFactory';

describe('promotionEngine — evaluación automática determinista [UT-PROMO-01..04]', () => {
  it('evalúa bundle_price (3 stickers por $50) solo por múltiplos completos sin descuento negativo [UT-PROMO-01]', () => {
    const clock = new FakeClock();
    const promo = makePromotionWithTargets({
      id: 'promo-bundle',
      promoType: 'bundle_price',
      minQty: 3,
      bundlePriceCents: 5000,
    });

    // 4 stickers de $20: 1 grupo completo ($60 -> $50 = $10 descuento), 4to sticker sin descuento
    const result = evaluateAutoPromotions({
      nowIso: clock.nowIso(),
      promotions: [promo],
      lines: [makePromoCartLine({ unitPriceCents: 2000, quantity: 4 })],
    });
    expect(result).toHaveLength(1);
    expect(result[0]?.appliedAmountCents).toBe(1000);
    expect(result[0]?.discountKind).toBe('bundle_price');

    // Si no alcanza minQty (2 < 3) tampoco aplica paquete
    const belowMinQty = evaluateAutoPromotions({
      nowIso: clock.nowIso(),
      promotions: [promo],
      lines: [makePromoCartLine({ unitPriceCents: 2000, quantity: 2 })],
    });
    expect(belowMinQty).toEqual([]);

    // Si el precio regular ya es menor que el paquete ($45 < $50), no aplica descuento negativo
    const noBenefit = evaluateAutoPromotions({
      nowIso: clock.nowIso(),
      promotions: [promo],
      lines: [makePromoCartLine({ unitPriceCents: 1500, quantity: 3 })],
    });
    expect(noBenefit).toEqual([]);
  });

  it('evalúa buy_x_get_y (3x2) bonificando la unidad más económica y omite si cantidad < buyQty [UT-PROMO-02]', () => {
    const clock = new FakeClock();
    const promo3x2 = makePromotionWithTargets({
      id: 'promo-3x2',
      name: '3x2 en stickers holográficos',
      promoType: 'buy_x_get_y',
      scopeType: 'subcategory',
      minQty: null,
      bundlePriceCents: null,
      buyQty: 3,
      payQty: 2,
      targets: [
        makePromotionTarget({
          promotionId: 'promo-3x2',
          targetType: 'subcategory',
          categoryId: null,
          subcategoryId: 'sub-holo',
        }),
      ],
    });

    const applied = evaluateAutoPromotions({
      nowIso: clock.nowIso(),
      promotions: [promo3x2],
      lines: [
        makePromoCartLine({ ticketItemId: 'ti-1', unitPriceCents: 3500, quantity: 2 }),
        makePromoCartLine({
          ticketItemId: 'ti-2',
          variantId: 'v-cheap',
          unitPriceCents: 1500,
          quantity: 1,
        }),
      ],
    });
    expect(applied[0]?.appliedAmountCents).toBe(1500);
    expect(applied[0]?.discountKind).toBe('buy_x_get_y');

    const unmet = evaluateAutoPromotions({
      nowIso: clock.nowIso(),
      promotions: [promo3x2],
      lines: [makePromoCartLine({ unitPriceCents: 2000, quantity: 2 })],
    });
    expect(unmet).toEqual([]);
  });

  it('evalúa percent_off y fixed_amount_off acotando minQty y subtotal elegible', () => {
    const clock = new FakeClock();
    const percentMinQty = makePromotionWithTargets({
      id: 'p-pct',
      promoType: 'percent_off',
      scopeType: 'product',
      minQty: 3,
      bundlePriceCents: null,
      discountBps: 1000,
      targets: [
        makePromotionTarget({
          promotionId: 'p-pct',
          targetType: 'product',
          categoryId: null,
          productId: 'prod-sticker-1',
        }),
      ],
    });
    const fixedCapped = makePromotionWithTargets({
      id: 'p-fix',
      promoType: 'fixed_amount_off',
      scopeType: 'category',
      minQty: null,
      bundlePriceCents: null,
      discountCents: 5000,
      priority: 20,
      targets: [makePromotionTarget({ promotionId: 'p-fix', categoryId: 'cat-stickers' })],
    });

    const result = evaluateAutoPromotions({
      nowIso: clock.nowIso(),
      promotions: [percentMinQty, fixedCapped],
      lines: [makePromoCartLine({ unitPriceCents: 2000, quantity: 2 })],
    });

    // p-pct exige 3 piezas (se omite); p-fix de $50 se acota al subtotal elegible ($40)
    expect(result).toHaveLength(1);
    expect(result[0]?.promotionId).toBe('p-fix');
    expect(result[0]?.appliedAmountCents).toBe(4000);
    expect(result[0]?.discountKind).toBe('fixed_cents');
  });

  it('evalúa combo mixto por precio fijo, descuento en monto y porcentaje sin reutilizar unidades [UT-PROMO-03]', () => {
    const clock = new FakeClock();
    const comboFixedPrice = makePromotionWithTargets({
      id: 'combo-price',
      promoType: 'combo',
      scopeType: 'combo',
      minQty: null,
      bundlePriceCents: 15000,
      targets: [
        makePromotionTarget({
          id: 'pt-a',
          promotionId: 'combo-price',
          targetType: 'product',
          categoryId: null,
          productId: 'prod-llavero',
          requiredQty: 1,
        }),
        makePromotionTarget({
          id: 'pt-b',
          promotionId: 'combo-price',
          targetType: 'variant',
          categoryId: null,
          variantId: 'var-print-a',
          requiredQty: 1,
        }),
      ],
    });

    // $90 + $85 = $175 -> combo $150 => $25 descuento; 2do llavero sin print no arma 2do combo
    const fixedRes = evaluateAutoPromotions({
      nowIso: clock.nowIso(),
      promotions: [comboFixedPrice],
      lines: [
        makePromoCartLine({
          ticketItemId: 'ti-1',
          productId: 'prod-llavero',
          variantId: 'var-llavero-1',
          unitPriceCents: 9000,
          quantity: 2,
        }),
        makePromoCartLine({
          ticketItemId: 'ti-2',
          productId: 'prod-print',
          variantId: 'var-print-a',
          unitPriceCents: 8500,
          quantity: 1,
        }),
      ],
    });
    expect(fixedRes[0]?.appliedAmountCents).toBe(2500);

    // Combo con objetivos solapados (variante específica + categoría general) y descuento bps
    const comboOverlapBps = makePromotionWithTargets({
      id: 'combo-bps',
      promoType: 'combo',
      scopeType: 'combo',
      minQty: null,
      bundlePriceCents: null,
      discountBps: 2000,
      targets: [
        makePromotionTarget({
          id: 'pt-ov-var',
          promotionId: 'combo-bps',
          targetType: 'variant',
          categoryId: null,
          variantId: 'var-sticker-1',
          requiredQty: 1,
        }),
        makePromotionTarget({
          id: 'pt-ov-cat',
          promotionId: 'combo-bps',
          targetType: 'category',
          categoryId: 'cat-stickers',
          requiredQty: 1,
        }),
      ],
    });
    const comboFixedOff = makePromotionWithTargets({
      id: 'combo-cents',
      promoType: 'combo',
      scopeType: 'combo',
      minQty: null,
      bundlePriceCents: null,
      discountCents: 500,
      priority: 20,
      targets: [
        makePromotionTarget({
          id: 'pt-c',
          promotionId: 'combo-cents',
          targetType: 'category',
          categoryId: 'cat-stickers',
          requiredQty: 2,
        }),
      ],
    });

    const emptyCombo = makePromotionWithTargets({
      id: 'combo-empty',
      promoType: 'combo',
      scopeType: 'combo',
      bundlePriceCents: 1000,
      priority: 1,
      targets: [],
    });

    const overlapRes = evaluateAutoPromotions({
      nowIso: clock.nowIso(),
      promotions: [emptyCombo, comboOverlapBps, comboFixedOff],
      lines: [makePromoCartLine({ unitPriceCents: 2000, quantity: 3 })],
    });
    // Con 3 stickers de $20: comboOverlapBps arma 1 combo de 2 piezas ($40 * 20 % = $8); comboFixedOff arma 1 combo ($5)
    expect(overlapRes.map((item) => item.appliedAmountCents)).toEqual([800, 500]);
  });

  it('respeta priority ascendente, isStackable, isAutoApply, minSubtotalCents y tope manual [UT-PROMO-04]', () => {
    const clock = new FakeClock('2026-12-18T12:00:00.000Z');
    const stackableFirst = makePromotionWithTargets({
      id: 'p-stack',
      promoType: 'fixed_amount_off',
      scopeType: 'all',
      minQty: null,
      bundlePriceCents: null,
      discountCents: 500,
      priority: 1,
      isStackable: true,
      targets: [],
    });
    const nonStackableSecond = makePromotionWithTargets({
      id: 'p-nonstack-late',
      promoType: 'percent_off',
      scopeType: 'all',
      minQty: null,
      bundlePriceCents: null,
      discountBps: 5000,
      priority: 2,
      isStackable: false,
      targets: [],
    });
    const manualOnly = makePromotionWithTargets({
      id: 'p-manual',
      promoType: 'fixed_amount_off',
      scopeType: 'all',
      discountCents: 1000,
      isAutoApply: false,
      priority: 0,
      targets: [],
    });
    const highMinSubtotal = makePromotionWithTargets({
      id: 'p-min-sub',
      promoType: 'fixed_amount_off',
      scopeType: 'all',
      minSubtotalCents: 50000,
      discountCents: 1000,
      priority: 3,
      targets: [],
    });
    const unmatchedCategory = makePromotionWithTargets({
      id: 'p-other-cat',
      promoType: 'percent_off',
      scopeType: 'category',
      discountBps: 1000,
      priority: 4,
      targets: [makePromotionTarget({ promotionId: 'p-other-cat', categoryId: 'cat-prints' })],
    });
    const stackableAfter = makePromotionWithTargets({
      id: 'p-last',
      promoType: 'percent_off',
      scopeType: 'all',
      minQty: null,
      bundlePriceCents: null,
      discountBps: 1000,
      priority: 5,
      isStackable: true,
      targets: [],
    });

    const evaluated = evaluateAutoPromotions({
      nowIso: clock.nowIso(),
      promotions: [
        stackableAfter,
        nonStackableSecond,
        manualOnly,
        highMinSubtotal,
        unmatchedCategory,
        stackableFirst,
      ],
      lines: [makePromoCartLine({ unitPriceCents: 2000, quantity: 2 })],
    });

    // manualOnly, nonStackableSecond (ya aplicó p-stack), highMinSubtotal y unmatchedCategory se omiten
    expect(evaluated.map((item) => item.promotionId)).toEqual(['p-stack', 'p-last']);
    expect(evaluated.map((item) => item.appliedAmountCents)).toEqual([500, 400]);

    // Cuando una no apilable es la primera ganadora, detiene las posteriores
    const exclusiveWinner = makePromotionWithTargets({
      id: 'p-excl',
      promoType: 'percent_off',
      scopeType: 'all',
      minQty: null,
      bundlePriceCents: null,
      discountBps: 1000,
      priority: 0,
      isStackable: false,
      targets: [],
    });
    const stopped = evaluateAutoPromotions({
      nowIso: clock.nowIso(),
      promotions: [exclusiveWinner, stackableFirst],
      lines: [makePromoCartLine({ unitPriceCents: 10000, quantity: 1 })],
      existingManualDiscountCents: 9500,
    });
    expect(stopped).toHaveLength(1);
    expect(stopped[0]?.appliedAmountCents).toBe(500);
  });

  it('maneja carrito vacío, subtotal agotado por descuento manual y montos inválidos', () => {
    const clock = new FakeClock();
    expect(evaluateAutoPromotions({ nowIso: clock.nowIso(), promotions: [], lines: [] })).toEqual(
      [],
    );

    expect(
      evaluateAutoPromotions({
        nowIso: clock.nowIso(),
        promotions: [
          makePromotionWithTargets({
            scopeType: 'all',
            promoType: 'fixed_amount_off',
            discountCents: 500,
            targets: [],
          }),
        ],
        lines: [makePromoCartLine({ unitPriceCents: 1000, quantity: 1 })],
        existingManualDiscountCents: 1000,
      }),
    ).toEqual([]);

    expectAppError(
      () =>
        evaluateAutoPromotions({
          nowIso: clock.nowIso(),
          promotions: [],
          lines: [makePromoCartLine({ unitPriceCents: 1000, quantity: 0 })],
        }),
      'INVALID_AMOUNT',
    );

    // Resiliencia ante promos incompletas sin parámetros económicos: no corrompen el carrito (0 descuento)
    const malformedCombo = makePromotionWithTargets({
      id: 'combo-no-benefit',
      promoType: 'combo',
      scopeType: 'combo',
      bundlePriceCents: null,
      discountCents: null,
      discountBps: null,
      targets: [makePromotionTarget({ promotionId: 'combo-no-benefit' })],
    });
    const malformedFixed = makePromotionWithTargets({
      id: 'fixed-null',
      promoType: 'fixed_amount_off',
      scopeType: 'all',
      minQty: null,
      bundlePriceCents: null,
      discountCents: null,
      targets: [],
    });
    expect(
      evaluateAutoPromotions({
        nowIso: clock.nowIso(),
        promotions: [malformedCombo, malformedFixed],
        lines: [makePromoCartLine({ unitPriceCents: 2000, quantity: 1 })],
      }),
    ).toEqual([]);
  });
});
