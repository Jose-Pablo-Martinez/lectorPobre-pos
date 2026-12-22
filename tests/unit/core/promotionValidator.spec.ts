/**
 * @file promotionValidator.spec.ts
 * @description Pruebas unitarias de validación estructural 3FN de reglas promocionales y
 * evaluación de vigencias temporales (`RF-32`, `UT-PROMO-05`).
 * @satisfies RF-32, RF-33
 */
import { describe, expect, it } from 'vitest';
import {
  MAX_PROMOTION_AMOUNT_CENTS,
  MAX_PROMOTION_DESCRIPTION_LENGTH,
  MAX_PROMOTION_NAME_LENGTH,
  MAX_PROMOTION_PRIORITY,
  MAX_PROMOTION_QTY,
  isPromotionActiveAt,
  validatePromotionRule,
} from '@/core/services/promotionValidator';
import { expectAppError } from '../../factories/assertAppError';
import { FakeClock } from '../../factories/fakeClock';
import { makePromotion, makePromotionTarget } from '../../factories/promotionFactory';

describe('promotionValidator — reglas estructurales 3FN y vigencias [UT-PROMO-05]', () => {
  it('acepta las 5 modalidades promocionales válidas cuando cumplen parámetros y objetivos', () => {
    expect(() =>
      validatePromotionRule(makePromotion({ promoType: 'bundle_price', scopeType: 'all' }), []),
    ).not.toThrow();
    expect(() =>
      validatePromotionRule(
        makePromotion({ promoType: 'buy_x_get_y', scopeType: 'all', buyQty: 3, payQty: 2 }),
        [],
      ),
    ).not.toThrow();
    expect(() =>
      validatePromotionRule(
        makePromotion({ promoType: 'percent_off', scopeType: 'all', discountBps: 1500 }),
        [],
      ),
    ).not.toThrow();
    expect(() =>
      validatePromotionRule(
        makePromotion({ promoType: 'fixed_amount_off', scopeType: 'all', discountCents: 1000 }),
        [],
      ),
    ).not.toThrow();
    expect(() =>
      validatePromotionRule(
        makePromotion({ promoType: 'combo', scopeType: 'combo', bundlePriceCents: 9000 }),
        [makePromotionTarget()],
      ),
    ).not.toThrow();
  });

  it.each([
    { label: 'nombre vacío', promo: makePromotion({ name: '   ' }), targets: [] },
    {
      label: 'nombre excede 60 caracteres',
      promo: makePromotion({ name: 'A'.repeat(MAX_PROMOTION_NAME_LENGTH + 1) }),
      targets: [],
    },
    {
      label: 'descripción excede 160 caracteres',
      promo: makePromotion({ description: 'D'.repeat(MAX_PROMOTION_DESCRIPTION_LENGTH + 1) }),
      targets: [],
    },
    {
      label: 'prioridad negativa',
      promo: makePromotion({ priority: -1 }),
      targets: [],
    },
    {
      label: 'prioridad excede 9999',
      promo: makePromotion({ priority: MAX_PROMOTION_PRIORITY + 1 }),
      targets: [],
    },
    {
      label: 'minQty excede 9999',
      promo: makePromotion({ minQty: MAX_PROMOTION_QTY + 1 }),
      targets: [],
    },
    {
      label: 'bundlePriceCents excede límite',
      promo: makePromotion({ bundlePriceCents: MAX_PROMOTION_AMOUNT_CENTS + 1 }),
      targets: [],
    },
    {
      label: 'fixed_amount_off supera subtotal mínimo',
      promo: makePromotion({
        promoType: 'fixed_amount_off',
        scopeType: 'all',
        discountCents: 15_000,
        minSubtotalCents: 10_000,
      }),
      targets: [],
    },
    {
      label: 'subtotal mínimo negativo',
      promo: makePromotion({ minSubtotalCents: -1 }),
      targets: [],
    },
    {
      label: 'vigencia invertida (fin < inicio)',
      promo: makePromotion({
        startsAt: '2026-12-20T00:00:00.000Z',
        endsAt: '2026-12-10T00:00:00.000Z',
      }),
      targets: [],
    },
    {
      label: 'fecha inicio inválida',
      promo: makePromotion({ startsAt: 'fecha-mala' }),
      targets: [],
    },
    { label: 'fecha fin inválida', promo: makePromotion({ endsAt: 'fecha-mala' }), targets: [] },
    {
      label: 'buy_x_get_y con pay_qty >= buy_qty',
      promo: makePromotion({ promoType: 'buy_x_get_y', scopeType: 'all', buyQty: 2, payQty: 2 }),
      targets: [],
    },
    {
      label: 'percent_off con discount_bps = 0',
      promo: makePromotion({ promoType: 'percent_off', scopeType: 'all', discountBps: 0 }),
      targets: [],
    },
    {
      label: 'fixed_amount_off con discount_cents = 0',
      promo: makePromotion({ promoType: 'fixed_amount_off', scopeType: 'all', discountCents: 0 }),
      targets: [],
    },
    {
      label: 'bundle_price sin min_qty',
      promo: makePromotion({ promoType: 'bundle_price', scopeType: 'all', minQty: null }),
      targets: [],
    },
    {
      label: 'bundle_price sin bundlePriceCents',
      promo: makePromotion({ promoType: 'bundle_price', scopeType: 'all', bundlePriceCents: null }),
      targets: [],
    },
    {
      label: 'bundle_price con min_qty fuera de rango',
      promo: makePromotion({ promoType: 'bundle_price', scopeType: 'all', minQty: 0 }),
      targets: [],
    },
    {
      label: 'buy_x_get_y sin buyQty',
      promo: makePromotion({ promoType: 'buy_x_get_y', scopeType: 'all', buyQty: null, payQty: 1 }),
      targets: [],
    },
    {
      label: 'buy_x_get_y sin payQty',
      promo: makePromotion({ promoType: 'buy_x_get_y', scopeType: 'all', buyQty: 3, payQty: null }),
      targets: [],
    },
    {
      label: 'buy_x_get_y con buyQty fuera de rango',
      promo: makePromotion({ promoType: 'buy_x_get_y', scopeType: 'all', buyQty: 0, payQty: 1 }),
      targets: [],
    },
    {
      label: 'buy_x_get_y con payQty fuera de rango',
      promo: makePromotion({ promoType: 'buy_x_get_y', scopeType: 'all', buyQty: 3, payQty: 0 }),
      targets: [],
    },
    {
      label: 'percent_off sin discountBps',
      promo: makePromotion({ promoType: 'percent_off', scopeType: 'all', discountBps: null }),
      targets: [],
    },
    {
      label: 'fixed_amount_off sin discountCents',
      promo: makePromotion({ promoType: 'fixed_amount_off', scopeType: 'all', discountCents: null }),
      targets: [],
    },
    {
      label: 'combo con scope distinto de combo',
      promo: makePromotion({ promoType: 'combo', scopeType: 'all', bundlePriceCents: 5000 }),
      targets: [],
    },
    {
      label: 'combo sin precio ni rebaja',
      promo: makePromotion({ promoType: 'combo', scopeType: 'combo', bundlePriceCents: null }),
      targets: [makePromotionTarget()],
    },
    {
      label: 'scope acotado sin objetivos',
      promo: makePromotion({ scopeType: 'category' }),
      targets: [],
    },
    {
      label: 'target con dos FKs activas',
      promo: makePromotion({ scopeType: 'category' }),
      targets: [makePromotionTarget({ categoryId: 'cat-1', productId: 'prod-1' })],
    },
    {
      label: 'target con requiredQty = 0',
      promo: makePromotion({ scopeType: 'category' }),
      targets: [makePromotionTarget({ requiredQty: 0 })],
    },
  ])('rechaza regla inválida ($label) con INVALID_PROMOTION_RULE', ({ promo, targets }) => {
    expectAppError(() => validatePromotionRule(promo, targets), 'INVALID_PROMOTION_RULE');
  });

  it('señala el campo faltante exacto por modalidad y alcance', () => {
    expect(() => validatePromotionRule(makePromotion({ name: '' }), [])).toThrow(
      'Falta capturar Nombre',
    );
    expect(() =>
      validatePromotionRule(makePromotion({ promoType: 'bundle_price', minQty: null }), []),
    ).toThrow('Falta capturar Cantidad (N)');
    expect(() =>
      validatePromotionRule(
        makePromotion({ promoType: 'bundle_price', bundlePriceCents: null }),
        [],
      ),
    ).toThrow('Falta capturar Precio paquete ($ MXN)');
    expect(() =>
      validatePromotionRule(
        makePromotion({ promoType: 'buy_x_get_y', buyQty: null, payQty: 1 }),
        [],
      ),
    ).toThrow('Falta capturar Lleva (X)');
    expect(() =>
      validatePromotionRule(
        makePromotion({ promoType: 'buy_x_get_y', buyQty: 3, payQty: null }),
        [],
      ),
    ).toThrow('Falta capturar Paga (Y)');
    expect(() =>
      validatePromotionRule(
        makePromotion({ promoType: 'percent_off', discountBps: null }),
        [],
      ),
    ).toThrow('Falta capturar Porcentaje (%)');
    expect(() =>
      validatePromotionRule(
        makePromotion({ promoType: 'fixed_amount_off', discountCents: null }),
        [],
      ),
    ).toThrow('Falta capturar Descuento ($ MXN)');
    expect(() =>
      validatePromotionRule(
        makePromotion({ promoType: 'combo', scopeType: 'combo', bundlePriceCents: null }),
        [makePromotionTarget()],
      ),
    ).toThrow('Falta capturar Precio combo ($ MXN)');
    expect(() => validatePromotionRule(makePromotion({ scopeType: 'product' }), [])).toThrow(
      'Falta seleccionar el producto objetivo',
    );
    expect(() =>
      validatePromotionRule(
        makePromotion({ promoType: 'combo', scopeType: 'combo', bundlePriceCents: 9000 }),
        [],
      ),
    ).toThrow('Falta agregar al menos un objetivo al combo');
  });

  it('evalúa vigencias incluyendo límites exactos de inicio/fin, inactivas y fecha inválida', () => {
    const clock = new FakeClock('2026-12-18T12:00:00.000Z');
    const bounded = makePromotion({
      startsAt: '2026-12-18T12:00:00.000Z',
      endsAt: '2026-12-18T20:00:00.000Z',
    });

    expect(isPromotionActiveAt(bounded, clock.nowIso())).toBe(true);
    expect(isPromotionActiveAt(bounded, '2026-12-18T20:00:00.000Z')).toBe(true);
    expect(isPromotionActiveAt(bounded, '2026-12-18T11:59:59.999Z')).toBe(false);
    expect(isPromotionActiveAt(bounded, '2026-12-18T20:00:00.001Z')).toBe(false);
    expect(isPromotionActiveAt(makePromotion({ isActive: false }), clock.nowIso())).toBe(false);
    expect(isPromotionActiveAt(makePromotion(), 'fecha-invalida')).toBe(false);
  });
});
