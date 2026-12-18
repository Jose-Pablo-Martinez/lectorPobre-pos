/**
 * @file manualDiscounts.spec.ts
 * @description Pruebas unitarias de descuentos manuales de la casa, cortesías 100 % y
 * validación de tope contra el subtotal antes de confirmar (`UT-PROMO-06`).
 * @satisfies RF-12, RF-33, RNF-06
 */
import { describe, expect, it } from 'vitest';
import {
  assertDiscountsWithinSubtotal,
  calculateManualDiscountCents,
} from '@/core/services/promotionEngine';
import { expectAppError } from '../../factories/assertAppError';
import { makeTicketDiscount } from '../../factories/ticketFactory';

describe('manualDiscounts — descuentos de la casa, cortesías y tope subtotal [UT-PROMO-06]', () => {
  it('calcula cortesía 100 %, porcentaje exacto y monto fijo dentro de límites', () => {
    expect(
      calculateManualDiscountCents({ mode: 'courtesy', value: 0, baseAmountCents: 8500 }),
    ).toBe(8500);
    expect(
      calculateManualDiscountCents({ mode: 'percent_bps', value: 1500, baseAmountCents: 10000 }),
    ).toBe(1500);
    expect(
      calculateManualDiscountCents({ mode: 'fixed_cents', value: 2000, baseAmountCents: 10000 }),
    ).toBe(2000);
  });

  it('rechaza descuentos manuales inválidos o mayores a la base con INVALID_AMOUNT', () => {
    expectAppError(
      () =>
        calculateManualDiscountCents({
          mode: 'fixed_cents',
          value: 10001,
          baseAmountCents: 10000,
        }),
      'INVALID_AMOUNT',
    );
    expectAppError(
      () =>
        calculateManualDiscountCents({
          mode: 'percent_bps',
          value: 0,
          baseAmountCents: 10000,
        }),
      'INVALID_AMOUNT',
    );
    expectAppError(
      () =>
        calculateManualDiscountCents({
          mode: 'percent_bps',
          value: 10001,
          baseAmountCents: 10000,
        }),
      'INVALID_AMOUNT',
    );
  });

  it('verifica la suma de descuentos permitiendo igualdad exacta al subtotal y rechazando exceso', () => {
    expect(
      assertDiscountsWithinSubtotal(10000, [
        makeTicketDiscount({ appliedAmountCents: 4000 }),
        makeTicketDiscount({ id: 'd2', appliedAmountCents: 6000 }),
      ]),
    ).toBe(10000);

    expectAppError(
      () => assertDiscountsWithinSubtotal(5000, [makeTicketDiscount({ appliedAmountCents: 5001 })]),
      'INVALID_AMOUNT',
    );
  });
});
