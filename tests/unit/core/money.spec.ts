/**
 * @file money.spec.ts
 * @description Pruebas unitarias de aritmética en centavos MXN, comisiones configurables
 * (`% + cuota fija + IVA`), Pago Mixto, cambio en efectivo y parseo/formateo (`UT-DOM-01/02/11`).
 * @satisfies RF-13, RF-19, RF-20, RF-35, RF-36, RF-38, RNF-06
 */
import { describe, expect, it } from 'vitest';
import {
  DEFAULT_TERMINAL_FEE_CONFIG,
  ZERO_FEE_CONFIG,
  calculateCashChangeCents,
  calculateCommissionCents,
  calculateGrossProfitCents,
  formatMxnCents,
  formatPlainMxnAmount,
  isValidClabe,
  parseMxnInputToCents,
  roundBpsCents,
  validateSplitPayments,
} from '@/core/services/money';
import { expectAppError } from '../../factories/assertAppError';

describe('money — aritmética monetaria en centavos y comisiones bps [UT-DOM-01/02/11]', () => {
  it('opera en centavos exactos evitando errores clásicos IEEE-754 [UT-DOM-01]', () => {
    expect(parseMxnInputToCents('19.90') + parseMxnInputToCents('$0.10')).toBe(2000);
    // Trampas clásicas de punto flotante en JS: 19.99 * 100 = 1998.9999999999998; 100.14 * 100 = 10013.999999999998
    expect(parseMxnInputToCents('19.99')).toBe(1999);
    expect(parseMxnInputToCents('100.14')).toBe(10014);
    expect(formatMxnCents(2000)).toBe('$20.00');
  });

  it.each([
    { cents: 0, expected: '$0.00' },
    { cents: 5, expected: '$0.05' },
    { cents: 2000, expected: '$20.00' },
    { cents: 100000, expected: '$1,000.00' },
    { cents: 1250050, expected: '$12,500.50' },
    { cents: -1000, expected: '-$10.00' },
  ])('formatea $cents centavos como "$expected"', ({ cents, expected }) => {
    expect(formatMxnCents(cents)).toBe(expected);
  });

  it.each([
    { raw: '185.00', expected: 18500 },
    { raw: '$1,250.5', expected: 125050 },
    { raw: '  45  ', expected: 4500 },
    { raw: '0', expected: 0 },
  ])('convierte "$raw" a $expected centavos', ({ raw, expected }) => {
    expect(parseMxnInputToCents(raw)).toBe(expected);
  });

  it.each(['', '-10', '12.345', 'abc', '$', '10.2.3'])(
    'rechaza entrada monetaria inválida "%s" con INVALID_AMOUNT',
    (raw) => {
      expectAppError(() => parseMxnInputToCents(raw), 'INVALID_AMOUNT');
    },
  );

  it('formatea monto plano para portapapeles de terminal externa [RF-36]', () => {
    expect(formatPlainMxnAmount(18500)).toBe('185.00');
    expect(formatPlainMxnAmount(8005)).toBe('80.05');
    expectAppError(() => formatPlainMxnAmount(-1), 'INVALID_AMOUNT');
    expectAppError(() => formatMxnCents(12.5), 'INVALID_AMOUNT');
  });

  it('aplica redondeo half-up exacto equivalente a SQLite ROUND() en fronteras de medio centavo', () => {
    // 10 * 500 / 10000 = 0.5 -> redondea hacia arriba (1); 9 * 500 / 10000 = 0.45 -> 0
    expect(roundBpsCents(10, 500)).toBe(1);
    expect(roundBpsCents(9, 500)).toBe(0);
    expectAppError(() => roundBpsCents(-1, 500), 'INVALID_AMOUNT');
    expectAppError(() => roundBpsCents(100, 10001), 'INVALID_AMOUNT');
  });

  it.each([
    {
      label: 'cortesía $0.00 omite comisión y cuota fija',
      amountCents: 0,
      fee: { commissionBps: 299, fixedFeeCents: 100, commissionTaxBps: 1600 },
      expected: 0,
    },
    {
      label: 'terminal estándar 500 bps sobre $100.00',
      amountCents: 10000,
      fee: DEFAULT_TERMINAL_FEE_CONFIG,
      expected: 500,
    },
    {
      label: 'efectivo sin comisión',
      amountCents: 10000,
      fee: ZERO_FEE_CONFIG,
      expected: 0,
    },
    {
      label: 'Clip Tap 299 bps + $1.00 + 16 % IVA sobre $500.00',
      amountCents: 50000,
      fee: { commissionBps: 299, fixedFeeCents: 100, commissionTaxBps: 1600 },
      expected: 1850,
    },
  ])('calcula comisión exacta: $label [UT-DOM-11]', ({ amountCents, fee, expected }) => {
    expect(calculateCommissionCents(amountCents, fee)).toBe(expected);
  });

  it('calcula utilidad bruta, cambio en efectivo y valida argumentos inválidos', () => {
    expect(calculateGrossProfitCents(10000, 4000)).toBe(6000);
    expect(calculateCashChangeCents(13500, 20000)).toBe(6500);
    expect(calculateCashChangeCents(13500, 10000)).toBe(-3500);

    expectAppError(
      () =>
        calculateCommissionCents(1000, {
          commissionBps: 500,
          fixedFeeCents: -1,
          commissionTaxBps: 0,
        }),
      'INVALID_AMOUNT',
    );
    expectAppError(() => calculateCashChangeCents(-10, 100), 'INVALID_AMOUNT');
  });

  it('valida Pago Mixto (1 a 3 métodos distintos), cortesía $0 y rechazos [UT-DOM-11]', () => {
    expect(() =>
      validateSplitPayments(18000, [
        { paymentMethodCode: 'cash', amountCents: 10000 },
        { paymentMethodCode: 'terminal', amountCents: 8000 },
      ]),
    ).not.toThrow();

    // Pago mixto de 3 métodos válidos
    expect(() =>
      validateSplitPayments(30000, [
        { paymentMethodCode: 'cash', amountCents: 10000 },
        { paymentMethodCode: 'transfer', amountCents: 10000 },
        { paymentMethodCode: 'terminal', amountCents: 10000 },
      ]),
    ).not.toThrow();

    // Cortesía 100 % ($0.00)
    expect(() =>
      validateSplitPayments(0, [{ paymentMethodCode: 'cash', amountCents: 0 }]),
    ).not.toThrow();

    // Rechazos verificando exactamente INVALID_AMOUNT
    expectAppError(() => validateSplitPayments(1000, []), 'INVALID_AMOUNT');
    expectAppError(
      () =>
        validateSplitPayments(4000, [
          { paymentMethodCode: 'cash', amountCents: 1000 },
          { paymentMethodCode: 'transfer', amountCents: 1000 },
          { paymentMethodCode: 'terminal', amountCents: 1000 },
          { paymentMethodCode: 'cash', amountCents: 1000 },
        ]),
      'INVALID_AMOUNT',
    );
    expectAppError(
      () =>
        validateSplitPayments(1000, [
          { paymentMethodCode: 'cash', amountCents: 500 },
          { paymentMethodCode: 'cash', amountCents: 500 },
        ]),
      'INVALID_AMOUNT',
    );
    expectAppError(
      () =>
        validateSplitPayments(18000, [
          { paymentMethodCode: 'cash', amountCents: 10000 },
          { paymentMethodCode: 'terminal', amountCents: 7900 },
        ]),
      'INVALID_AMOUNT',
    );
    expectAppError(
      () =>
        validateSplitPayments(0, [
          { paymentMethodCode: 'cash', amountCents: 0 },
          { paymentMethodCode: 'transfer', amountCents: 0 },
        ]),
      'INVALID_AMOUNT',
    );
    expectAppError(
      () =>
        validateSplitPayments(1000, [
          { paymentMethodCode: 'cash', amountCents: 1000 },
          { paymentMethodCode: 'transfer', amountCents: 0 },
        ]),
      'INVALID_AMOUNT',
    );
    expectAppError(
      () =>
        validateSplitPayments(1000, [{ paymentMethodCode: 'bitcoin' as never, amountCents: 1000 }]),
      'INVALID_AMOUNT',
    );
  });

  it('valida longitud exacta de CLABE interbancaria (18 dígitos) [RF-36]', () => {
    expect(isValidClabe(' 012345678901234567 ')).toBe(true);
    expect(isValidClabe('01234567890123456')).toBe(false);
    expect(isValidClabe('01234567890123456A')).toBe(false);
  });
});
