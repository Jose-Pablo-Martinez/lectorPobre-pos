/**
 * @file cutCalculator.ts
 * @description Agregador puro del corte de sesión de bazar/evento con separación estricta
 * de caja física, fondo inicial, arqueo, descuentos informativos y retención de 60 días.
 * @satisfies RF-18, RF-19, RF-20, RF-21, RF-35, RF-37, RF-38, RNF-06
 */
import { AppError, PAYMENT_METHOD_CODES } from '../domain';
import type {
  PaymentFeeConfig,
  PaymentMethodCode,
  SessionCut,
  SessionCutBreakdown,
  TicketStatus,
} from '../domain';
import { assertNonNegativeInt, assertPositiveInt, calculateCommissionCents } from './money';

/** Retención mínima predeterminada en memoria archivada (`RF-21`). */
export const DEFAULT_SESSION_RETENTION_DAYS = 60;

const MS_PER_DAY = 86_400_000;

/** Tramo congelado de pago de un ticket considerado en el corte. */
export interface CutTicketPaymentInput extends PaymentFeeConfig {
  readonly paymentMethodCode: PaymentMethodCode;
  readonly amountCents: number;
}

/** Resumen mínimo de un ticket de la sesión para calcular el corte. */
export interface CutTicketInput {
  readonly id: string;
  readonly status: TicketStatus;
  readonly discountCents: number;
  readonly productionCostCents: number;
  readonly payments: readonly CutTicketPaymentInput[];
}

/** Datos de entrada para calcular el corte financiero y arqueo de una sesión. */
export interface CalculateSessionCutInput {
  readonly openingCashFloatCents: number;
  readonly countedPhysicalCashCents: number | null;
  readonly tickets: readonly CutTicketInput[];
}

/** Totales agregados por método de pago listo para persistir en `session_cut_breakdowns`. */
export type SessionCutMethodSummary = Omit<SessionCutBreakdown, 'cutId'>;

/** Resultado completo e inmutable del corte de sesión en centavos MXN. */
export interface SessionCutSummary extends Omit<SessionCut, 'id' | 'sessionId' | 'createdAt'> {
  readonly grossProfitBeforeFeesCents: number;
  readonly netAfterCommissionCents: number;
  readonly breakdowns: readonly SessionCutMethodSummary[];
}

interface MutableMethodAccumulator {
  grossCents: number;
  commissionCents: number;
  ticketsCount: number;
}

function createInitialAccumulators(): Record<PaymentMethodCode, MutableMethodAccumulator> {
  return {
    cash: { grossCents: 0, commissionCents: 0, ticketsCount: 0 },
    transfer: { grossCents: 0, commissionCents: 0, ticketsCount: 0 },
    terminal: { grossCents: 0, commissionCents: 0, ticketsCount: 0 },
  };
}

function accumulateConfirmedTicket(
  ticket: CutTicketInput,
  byMethod: Record<PaymentMethodCode, MutableMethodAccumulator>,
): { grossCents: number; commissionCents: number } {
  const seenMethods = new Set<PaymentMethodCode>();
  let ticketGross = 0;
  let ticketCommission = 0;

  for (const payment of ticket.payments) {
    const commission = calculateCommissionCents(payment.amountCents, payment);
    const acc = byMethod[payment.paymentMethodCode];
    acc.grossCents += payment.amountCents;
    acc.commissionCents += commission;
    if (!seenMethods.has(payment.paymentMethodCode)) {
      seenMethods.add(payment.paymentMethodCode);
      // Cuenta una sola vez cada método presente en Pago Mixto sin inflar `tickets_count`.
      acc.ticketsCount += 1;
    }
    ticketGross += payment.amountCents;
    ticketCommission += commission;
  }

  return { grossCents: ticketGross, commissionCents: ticketCommission };
}

interface AccumulatedTicketsTotals {
  totalAllMethodsGrossCents: number;
  totalDiscountCents: number;
  totalCommissionCents: number;
  totalProductionCostCents: number;
  confirmedTicketsCount: number;
  cancelledTicketsCount: number;
}

function accumulateSessionTickets(
  tickets: readonly CutTicketInput[],
  byMethod: Record<PaymentMethodCode, MutableMethodAccumulator>,
): AccumulatedTicketsTotals {
  const totals: AccumulatedTicketsTotals = {
    totalAllMethodsGrossCents: 0,
    totalDiscountCents: 0,
    totalCommissionCents: 0,
    totalProductionCostCents: 0,
    confirmedTicketsCount: 0,
    cancelledTicketsCount: 0,
  };

  for (const ticket of tickets) {
    if (ticket.status === 'cancelled') {
      totals.cancelledTicketsCount += 1;
      continue;
    }
    if (ticket.status !== 'confirmed') {
      continue;
    }
    assertNonNegativeInt(ticket.discountCents, 'El descuento del ticket');
    assertNonNegativeInt(ticket.productionCostCents, 'El costo de producción del ticket');

    const { grossCents, commissionCents } = accumulateConfirmedTicket(ticket, byMethod);
    totals.confirmedTicketsCount += 1;
    totals.totalAllMethodsGrossCents += grossCents;
    totals.totalDiscountCents += ticket.discountCents;
    totals.totalCommissionCents += commissionCents;
    totals.totalProductionCostCents += ticket.productionCostCents;
  }

  return totals;
}

function buildMethodBreakdowns(
  byMethod: Record<PaymentMethodCode, MutableMethodAccumulator>,
): readonly SessionCutMethodSummary[] {
  return PAYMENT_METHOD_CODES.map((code) => ({
    paymentMethodCode: code,
    grossCents: byMethod[code].grossCents,
    commissionCents: byMethod[code].commissionCents,
    netCents: byMethod[code].grossCents - byMethod[code].commissionCents,
    ticketsCount: byMethod[code].ticketsCount,
  }));
}

/**
 * Calcula todos los totales financieros del corte de sesión sin incluir transferencias,
 * terminal ni el fondo inicial dentro de `physicalCashGrossCents` (`RF-19`, `RF-20`, `RF-37`).
 *
 * @param input - Fondo inicial, conteo físico opcional y tickets de la sesión.
 * @returns Resumen contable por método y totales globales listos para `session_cuts`.
 * @throws {AppError} `INVALID_AMOUNT` si algún monto es negativo o no entero.
 * @satisfies RF-18, RF-19, RF-20, RF-35, RF-37, RF-38, RNF-06
 */
export function calculateSessionCutSummary(input: CalculateSessionCutInput): SessionCutSummary {
  assertNonNegativeInt(input.openingCashFloatCents, 'El fondo inicial de caja');
  if (input.countedPhysicalCashCents !== null) {
    assertNonNegativeInt(input.countedPhysicalCashCents, 'El efectivo físico contado');
  }

  const byMethod = createInitialAccumulators();
  const totals = accumulateSessionTickets(input.tickets, byMethod);
  const physicalCashGrossCents = byMethod.cash.grossCents;
  const expectedPhysicalCashCents = input.openingCashFloatCents + physicalCashGrossCents;
  const cashDiscrepancyCents =
    input.countedPhysicalCashCents === null
      ? null
      : input.countedPhysicalCashCents - expectedPhysicalCashCents;

  return {
    openingCashFloatCents: input.openingCashFloatCents,
    physicalCashGrossCents,
    expectedPhysicalCashCents,
    countedPhysicalCashCents: input.countedPhysicalCashCents,
    cashDiscrepancyCents,
    ...totals,
    grossProfitBeforeFeesCents: totals.totalAllMethodsGrossCents - totals.totalProductionCostCents,
    netAfterCommissionCents: totals.totalAllMethodsGrossCents - totals.totalCommissionCents,
    netProfitCents:
      totals.totalAllMethodsGrossCents -
      totals.totalProductionCostCents -
      totals.totalCommissionCents,
    breakdowns: buildMethodBreakdowns(byMethod),
  };
}

/**
 * Calcula la fecha límite de retención en formato ISO-8601 UTC sumando `days` días al cierre (`RF-21`).
 *
 * @param closedAtIso - Fecha/hora UTC de cierre de la sesión.
 * @param days - Días de retención mínima (`60` por defecto).
 * @returns Marca temporal ISO-8601 UTC (`YYYY-MM-DDTHH:MM:SS.sssZ`).
 * @throws {AppError} `INVALID_AMOUNT` si la fecha es inválida o `days < 1`.
 * @satisfies RF-21
 */
export function addRetentionDaysIso(
  closedAtIso: string,
  days = DEFAULT_SESSION_RETENTION_DAYS,
): string {
  assertPositiveInt(days, 'Los días de retención');
  const parsedMs = Date.parse(closedAtIso);
  if (Number.isNaN(parsedMs)) {
    throw new AppError('INVALID_AMOUNT', `Fecha de cierre inválida: "${closedAtIso}".`);
  }
  return new Date(parsedMs + days * MS_PER_DAY).toISOString();
}
