/**
 * @file checkoutHelpers.ts
 * @description Utilidades puras de apoyo para cobro rápido, Pago Mixto (`RF-38`),
 * estimación de comisiones (`RF-35`) y formateo de CLABE (`RF-36`).
 * @satisfies RF-13, RF-35, RF-36, RF-38, RNF-06
 */
import type { ConfirmTicketPaymentInput, PaymentMethod, PaymentMethodCode } from '@/core/domain';
import {
  ZERO_FEE_CONFIG,
  calculateCommissionCents,
  parseMxnInputToCents,
} from '@/core/services/money';

/** Denominaciones rápidas de billetes en centavos MXN para la calculadora de cambio. */
export const CASH_QUICK_DENOMINATIONS_CENTS = [
  5_000, 10_000, 20_000, 50_000, 100_000,
] as const;

/** Etiquetas operativas canónicas en español para los 3 métodos contables. */
export const PAYMENT_METHOD_LABELS: Readonly<Record<PaymentMethodCode, string>> = {
  cash: 'Efectivo',
  transfer: 'Transferencia',
  terminal: 'Terminal',
};

/** Parámetros para ensamblar los tramos de pago activos en `CheckoutSheet.vue`. */
export interface BuildActivePaymentLegsParams {
  readonly grossTotalCents: number;
  readonly splitMode: boolean;
  readonly singleMethod: PaymentMethodCode;
  readonly enabledMethods: readonly PaymentMethodCode[];
  readonly splitCents: Readonly<Record<PaymentMethodCode, number>>;
}

/** Resultado agregado de comisiones estimadas por método de pago. */
export interface LegCommissionEstimate {
  readonly totalCommissionCents: number;
  readonly byCode: Readonly<Record<PaymentMethodCode, number>>;
}

/**
 * Parsea un importe MXN escrito en caja sin lanzar excepciones mientras el operador teclea.
 *
 * @param raw - Texto capturado en pesos MXN.
 * @returns `0` si está vacío, centavos enteros si es válido o `null` si el formato es incorrecto.
 * @satisfies RF-36, RNF-06
 */
export function parseOptionalMxnCents(raw: string): number | null {
  if (raw.trim().length === 0) {
    return 0;
  }
  try {
    return parseMxnInputToCents(raw);
  } catch {
    return null;
  }
}

/**
 * Construye la lista exacta de tramos `ticket_payments` para pago único, cortesía o Pago Mixto.
 *
 * @param params - Estado actual de selección de métodos y montos.
 * @returns Arreglo de tramos listo para validar o enviar a `confirmActiveTicket`.
 * @satisfies RF-13, RF-38
 */
export function buildActivePaymentLegs(
  params: BuildActivePaymentLegsParams,
): readonly ConfirmTicketPaymentInput[] {
  if (params.grossTotalCents === 0) {
    return [{ paymentMethodCode: 'cash', amountCents: 0 }];
  }
  if (!params.splitMode) {
    return [{ paymentMethodCode: params.singleMethod, amountCents: params.grossTotalCents }];
  }
  return params.enabledMethods.map((code) => ({
    paymentMethodCode: code,
    amountCents: params.splitCents[code],
  }));
}

/**
 * Calcula el saldo restante (`> 0` falta cubrir, `< 0` excede el total, `0` cuadra exacto).
 *
 * @param grossTotalCents - Total neto del ticket en centavos.
 * @param legs - Tramos activos capturados.
 * @returns Diferencia en centavos enteros MXN.
 * @satisfies RF-38, RNF-06
 */
export function calculateRemainingSplitCents(
  grossTotalCents: number,
  legs: readonly ConfirmTicketPaymentInput[],
): number {
  const paid = legs.reduce((sum, leg) => sum + leg.amountCents, 0);
  return grossTotalCents - paid;
}

/**
 * Estima las comisiones por tramo utilizando las tarifas vigentes de `payment_methods`.
 *
 * @param legs - Tramos de pago activos.
 * @param methods - Catálogo de métodos de pago leídos desde SQLite.
 * @returns Comisión total y desglose por método en centavos enteros.
 * @satisfies RF-35, RF-38, RNF-06
 */
export function estimateLegCommissions(
  legs: readonly ConfirmTicketPaymentInput[],
  methods: readonly PaymentMethod[],
): LegCommissionEstimate {
  const methodMap = new Map(methods.map((method) => [method.code, method]));
  const byCode: Record<PaymentMethodCode, number> = {
    cash: 0,
    transfer: 0,
    terminal: 0,
  };
  let totalCommissionCents = 0;

  for (const leg of legs) {
    const config = methodMap.get(leg.paymentMethodCode) ?? ZERO_FEE_CONFIG;
    const fee = calculateCommissionCents(Math.max(0, leg.amountCents), config);
    byCode[leg.paymentMethodCode] = fee;
    totalCommissionCents += fee;
  }
  return { totalCommissionCents, byCode };
}

/**
 * Agrupa una CLABE interbancaria de 18 dígitos (`3-3-11-1`) para facilitar su lectura visual.
 *
 * @param clabe - Cadena de dígitos almacenada en `app_settings`.
 * @returns CLABE agrupada o cadena original limpia si no tiene 18 dígitos.
 * @satisfies RF-36
 */
export function formatClabeGrouped(clabe: string): string {
  const digits = clabe.replaceAll(/\s+/g, '');
  if (digits.length !== 18) {
    return clabe.trim();
  }
  return `${digits.slice(0, 3)} ${digits.slice(3, 6)} ${digits.slice(6, 17)} ${digits.slice(17)}`;
}

/**
 * Resume textualmente los métodos de pago de un ticket confirmado para pantalla post-venta.
 *
 * @param payments - Tramos persistidos en `ticket_payments`.
 * @returns Texto legible (ej. `"Efectivo"`, `"Pago mixto (2 métodos)"`).
 * @satisfies RF-38
 */
export function formatPaymentSummaryLabel(
  payments: readonly Pick<ConfirmTicketPaymentInput, 'paymentMethodCode'>[],
): string {
  if (payments.length === 0) {
    return 'Sin registro';
  }
  if (payments.length === 1) {
    return PAYMENT_METHOD_LABELS[payments[0]!.paymentMethodCode];
  }
  return `Pago mixto (${payments.length} métodos)`;
}
