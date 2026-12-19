/**
 * @file money.ts
 * @description Aritmética monetaria exacta en centavos enteros MXN (`INTEGER`), cálculo de
 * comisiones configurables en basis points (`bps` + cuota fija + IVA), validación de Pago Mixto
 * (`ticket_payments`), cambio en efectivo y formateo/parseo sin punto flotante.
 * @satisfies RF-13, RF-19, RF-20, RF-35, RF-36, RF-38, RNF-06
 */
import { AppError, PAYMENT_METHOD_CODES } from '../domain';
import type { ConfirmTicketPaymentInput, PaymentFeeConfig, PaymentMethodCode } from '../domain';

export const CENTS_PER_PESO = 100;
export const DEFAULT_TERMINAL_COMMISSION_BPS = 500;
export const MAX_BPS = 10_000;
export const HALF_BPS = 5_000;
export const CLABE_LENGTH = 18;
const THOUSANDS_GROUP_SIZE = 3;
const MXN_INPUT_PATTERN = /^\d{1,12}(?:\.\d{1,2})?$/;
const CLABE_PATTERN = /^\d{18}$/;

/** Configuración sin comisión utilizada por defecto en efectivo y transferencia. */
export const ZERO_FEE_CONFIG: PaymentFeeConfig = {
  commissionBps: 0,
  fixedFeeCents: 0,
  commissionTaxBps: 0,
};

/** Tarifa por defecto de Terminal (5.00 % plano sin cuota fija ni IVA adicional). */
export const DEFAULT_TERMINAL_FEE_CONFIG: PaymentFeeConfig = {
  commissionBps: DEFAULT_TERMINAL_COMMISSION_BPS,
  fixedFeeCents: 0,
  commissionTaxBps: 0,
};

const VALID_PAYMENT_CODE_SET: ReadonlySet<string> = new Set(PAYMENT_METHOD_CODES);

/**
 * Valida que un número represente un entero no negativo dentro del rango seguro de JS.
 *
 * @param value - Valor numérico a validar.
 * @param label - Nombre legible en español del campo para el mensaje de error.
 * @throws {AppError} `INVALID_AMOUNT` si no es entero finito o es negativo.
 * @satisfies RNF-06
 */
export function assertNonNegativeInt(value: number, label: string): void {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new AppError('INVALID_AMOUNT', `${label} debe ser un entero no negativo válido.`);
  }
}

/**
 * Valida que un número represente un entero estrictamente positivo (`>= 1`).
 *
 * @param value - Valor numérico a validar.
 * @param label - Nombre legible en español del campo para el mensaje de error.
 * @throws {AppError} `INVALID_AMOUNT` si no es entero positivo válido.
 * @satisfies RNF-06
 */
export function assertPositiveInt(value: number, label: string): void {
  if (!Number.isSafeInteger(value) || value <= 0) {
    throw new AppError('INVALID_AMOUNT', `${label} debe ser un entero positivo mayor a cero.`);
  }
}

/**
 * Valida que una tasa en basis points se encuentre entre `0` y `10000` (0 % a 100 %).
 *
 * @param bps - Valor entero en basis points.
 * @param label - Etiqueta legible del parámetro.
 * @throws {AppError} `INVALID_AMOUNT` si está fuera de `[0, 10000]`.
 * @satisfies RF-35, RNF-06
 */
export function assertBpsRange(bps: number, label: string): void {
  if (!Number.isSafeInteger(bps) || bps < 0 || bps > MAX_BPS) {
    throw new AppError('INVALID_AMOUNT', `${label} debe estar entre 0 y ${MAX_BPS} bps.`);
  }
}

/**
 * Redondea un porcentaje expresado en `bps` usando aritmética entera half-up
 * equivalente centavo a centavo a `CAST(ROUND(x * bps / 10000.0) AS INTEGER)` en SQLite.
 *
 * @param amountCents - Importe base en centavos MXN (`>= 0`).
 * @param bps - Tasa en basis points (`0..10000`).
 * @returns Importe resultante redondeado en centavos enteros.
 * @throws {AppError} `INVALID_AMOUNT` si los parámetros son inválidos.
 * @satisfies RF-35, RNF-06
 */
export function roundBpsCents(amountCents: number, bps: number): number {
  assertNonNegativeInt(amountCents, 'El importe base');
  assertBpsRange(bps, 'La tasa en bps');
  return Math.floor((amountCents * bps + HALF_BPS) / MAX_BPS);
}

/**
 * Valida la estructura completa de tarifas configurables para un método de pago.
 *
 * @param feeConfig - Configuración `% bps + cuota fija + IVA bps`.
 * @throws {AppError} `INVALID_AMOUNT` si algún parámetro es negativo o fuera de rango.
 * @satisfies RF-35
 */
export function validatePaymentFeeConfig(feeConfig: PaymentFeeConfig): void {
  assertBpsRange(feeConfig.commissionBps, 'La comisión porcentual');
  assertNonNegativeInt(feeConfig.fixedFeeCents, 'La cuota fija en centavos');
  assertBpsRange(feeConfig.commissionTaxBps, 'El IVA sobre comisión');
}

/**
 * Calcula la comisión total de un tramo de pago (`base = ROUND(monto * bps) + fija`; `iva = ROUND(base * taxBps)`).
 * Si el tramo es `$0.00` (ej. cortesía `100 %`), retorna `0` sin cobrar cuota fija.
 *
 * @param amountCents - Monto cobrado en el tramo en centavos MXN.
 * @param feeConfig - Tarifa vigente aplicada al tramo.
 * @returns Comisión total redondeada en centavos enteros.
 * @throws {AppError} `INVALID_AMOUNT` si el monto o la tarifa son inválidos.
 * @satisfies RF-13, RF-35, RF-38, RNF-06
 */
export function calculateCommissionCents(amountCents: number, feeConfig: PaymentFeeConfig): number {
  assertNonNegativeInt(amountCents, 'El monto del pago');
  validatePaymentFeeConfig(feeConfig);
  if (amountCents === 0) {
    return 0;
  }
  const baseCents = roundBpsCents(amountCents, feeConfig.commissionBps) + feeConfig.fixedFeeCents;
  const taxCents = roundBpsCents(baseCents, feeConfig.commissionTaxBps);
  return baseCents + taxCents;
}

/**
 * Calcula la utilidad bruta antes de comisiones bancarias (`ingreso - costo`).
 *
 * @param grossCents - Ingreso bruto neto de descuentos en centavos.
 * @param costCents - Costo total de producción en centavos.
 * @returns Utilidad bruta en centavos (puede ser negativa en cortesías).
 * @throws {AppError} `INVALID_AMOUNT` si los montos son negativos o no enteros.
 * @satisfies RF-20, RNF-06
 */
export function calculateGrossProfitCents(grossCents: number, costCents: number): number {
  assertNonNegativeInt(grossCents, 'El ingreso bruto');
  assertNonNegativeInt(costCents, 'El costo de producción');
  return grossCents - costCents;
}

/**
 * Calcula el cambio a entregar (positivo) o faltante (negativo) en cobro con efectivo (`RF-36`).
 *
 * @param dueCents - Monto a cubrir en efectivo en centavos.
 * @param tenderedCents - Efectivo recibido del cliente en centavos.
 * @returns Diferencia `tenderedCents - dueCents` en centavos enteros.
 * @throws {AppError} `INVALID_AMOUNT` si los importes son negativos o no enteros.
 * @satisfies RF-36, RNF-06
 */
export function calculateCashChangeCents(dueCents: number, tenderedCents: number): number {
  assertNonNegativeInt(dueCents, 'El monto a pagar');
  assertNonNegativeInt(tenderedCents, 'El efectivo recibido');
  return tenderedCents - dueCents;
}

/**
 * Valida los tramos de pago único o Pago Mixto antes de confirmar un ticket en SQLite.
 * Garantiza unicidad de métodos, montos positivos en ventas con saldo y suma exacta al total.
 *
 * @param grossTotalCents - Total neto del ticket (`subtotal - descuentos`) en centavos.
 * @param legs - Lista de 1 a 3 tramos de pago por método distinto.
 * @throws {AppError} `INVALID_AMOUNT` ante lista vacía, métodos repetidos o suma distinta al total.
 * @satisfies RF-13, RF-38, RNF-06
 */
function validatePaymentLeg(
  leg: ConfirmTicketPaymentInput,
  grossTotalCents: number,
  seenMethods: Set<PaymentMethodCode>,
): void {
  if (!VALID_PAYMENT_CODE_SET.has(leg.paymentMethodCode)) {
    throw new AppError('INVALID_AMOUNT', 'Método de pago no reconocido.');
  }
  if (seenMethods.has(leg.paymentMethodCode)) {
    throw new AppError('INVALID_AMOUNT', 'No se puede repetir un método en Pago Mixto.');
  }
  seenMethods.add(leg.paymentMethodCode);

  if (grossTotalCents === 0) {
    assertNonNegativeInt(leg.amountCents, 'El monto del tramo');
    return;
  }
  assertPositiveInt(leg.amountCents, 'El monto de cada tramo en Pago Mixto');
}

export function validateSplitPayments(
  grossTotalCents: number,
  legs: readonly ConfirmTicketPaymentInput[],
): void {
  assertNonNegativeInt(grossTotalCents, 'El total del ticket');
  if (legs.length === 0 || legs.length > PAYMENT_METHOD_CODES.length) {
    throw new AppError('INVALID_AMOUNT', 'Debe indicar entre 1 y 3 métodos de pago válidos.');
  }

  const seenMethods = new Set<PaymentMethodCode>();
  let paidSumCents = 0;

  for (const leg of legs) {
    validatePaymentLeg(leg, grossTotalCents, seenMethods);
    paidSumCents += leg.amountCents;
  }

  if (grossTotalCents === 0 && legs.length !== 1) {
    throw new AppError(
      'INVALID_AMOUNT',
      'Un ticket en cortesía ($0.00) debe registrar 1 solo tramo.',
    );
  }
  if (paidSumCents !== grossTotalCents) {
    throw new AppError('INVALID_AMOUNT', 'La suma de los pagos no coincide con el total a cobrar.');
  }
}

function insertThousandsSeparators(digits: string): string {
  const parts: string[] = [];
  for (let end = digits.length; end > 0; end -= THOUSANDS_GROUP_SIZE) {
    const start = Math.max(0, end - THOUSANDS_GROUP_SIZE);
    parts.push(digits.slice(start, end));
  }
  return parts.toReversed().join(',');
}

/**
 * Formatea centavos enteros a representación legible MXN (`$1,250.50` / `-$10.00`) sin depender del locale del SO.
 *
 * @param cents - Monto entero en centavos MXN.
 * @returns Cadena monetaria formateada con dos decimales y signo negativo previo al símbolo `$`.
 * @throws {AppError} `INVALID_AMOUNT` si `cents` no es un entero seguro.
 * @satisfies RF-12, RF-16, RF-20, RNF-06
 */
export function formatMxnCents(cents: number): string {
  if (!Number.isSafeInteger(cents)) {
    throw new AppError('INVALID_AMOUNT', 'El monto a formatear debe ser un entero válido.');
  }
  const sign = cents < 0 ? '-' : '';
  const abs = Math.abs(cents);
  const whole = Math.floor(abs / CENTS_PER_PESO);
  const fraction = String(abs % CENTS_PER_PESO).padStart(2, '0');
  return `${sign}$${insertThousandsSeparators(String(whole))}.${fraction}`;
}

/**
 * Formatea centavos positivos a texto numérico plano (`185.00`) sin símbolo ni comas
 * para copiarlo limpiamente hacia apps bancarias externas (`RF-36`).
 *
 * @param cents - Monto no negativo en centavos MXN.
 * @returns Cadena decimal fija de 2 dígitos lista para portapapeles.
 * @throws {AppError} `INVALID_AMOUNT` si el monto es negativo o no entero.
 * @satisfies RF-36, RNF-06
 */
export function formatPlainMxnAmount(cents: number): string {
  assertNonNegativeInt(cents, 'El monto para copiar');
  const whole = Math.floor(cents / CENTS_PER_PESO);
  const fraction = String(cents % CENTS_PER_PESO).padStart(2, '0');
  return `${whole}.${fraction}`;
}

/**
 * Convierte una entrada textual en pesos MXN (ej. `"$1,250.5"`, `"19.90"`) a centavos enteros
 * sin usar aritmética de punto flotante (`RNF-06`).
 *
 * @param raw - Texto capturado por operador o leído de celda CSV.
 * @returns Monto equivalente en centavos enteros MXN (`>= 0`).
 * @throws {AppError} `INVALID_AMOUNT` si el formato es inválido, negativo o supera 2 decimales.
 * @satisfies RF-01, RF-03, RF-35, RF-37, RNF-06
 */
export function parseMxnInputToCents(raw: string): number {
  const withoutSymbol = raw.trim().replace(/^\$/, '').trim();
  const compact = withoutSymbol.replaceAll(',', '').replaceAll(/\s+/g, '');
  if (!MXN_INPUT_PATTERN.test(compact)) {
    throw new AppError('INVALID_AMOUNT', `Formato monetario MXN inválido: "${raw}".`);
  }
  const [wholePart = '0', fractionPart = ''] = compact.split('.');
  const cents = Number(wholePart) * CENTS_PER_PESO + Number(fractionPart.padEnd(2, '0'));
  assertNonNegativeInt(cents, 'El monto convertido');
  return cents;
}

/**
 * Valida que una CLABE interbancaria contenga exactamente 18 dígitos numéricos (`RF-36`).
 *
 * @param raw - Cadena de CLABE capturada en Ajustes.
 * @returns `true` si cumple 18 dígitos exactos tras limpiar espacios externos.
 * @satisfies RF-36
 */
export function isValidClabe(raw: string): boolean {
  return CLABE_PATTERN.test(raw.trim());
}
