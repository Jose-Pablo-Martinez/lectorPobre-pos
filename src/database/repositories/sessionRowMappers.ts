/**
 * @file sessionRowMappers.ts
 * @description Filas SQLite tipadas y mapeadores puros 1:1 para `work_sessions`,
 * `session_cuts` y `session_cut_breakdowns`.
 * @satisfies RF-17, RF-18, RF-19, RF-20, RF-21, RF-37
 */
import type {
  PaymentMethodCode,
  SessionCut,
  SessionCutBreakdown,
  WorkSession,
  WorkSessionStatus,
  WorkSessionType,
} from '@/core/domain';

export interface WorkSessionDbRow {
  readonly id: string;
  readonly name: string;
  readonly session_type: WorkSessionType;
  readonly location: string | null;
  readonly opening_cash_float_cents: number;
  readonly status: WorkSessionStatus;
  readonly started_at: string;
  readonly closed_at: string | null;
  readonly retention_expires_at: string | null;
  readonly notes: string | null;
}

export interface SessionCutDbRow {
  readonly id: string;
  readonly session_id: string;
  readonly opening_cash_float_cents: number;
  readonly physical_cash_gross_cents: number;
  readonly expected_physical_cash_cents: number;
  readonly counted_physical_cash_cents: number | null;
  readonly cash_discrepancy_cents: number | null;
  readonly total_all_methods_gross_cents: number;
  readonly total_discount_cents: number;
  readonly total_commission_cents: number;
  readonly total_production_cost_cents: number;
  readonly net_profit_cents: number;
  readonly confirmed_tickets_count: number;
  readonly cancelled_tickets_count: number;
  readonly created_at: string;
}

export interface SessionCutBreakdownDbRow {
  readonly cut_id: string;
  readonly payment_method_code: PaymentMethodCode;
  readonly gross_cents: number;
  readonly commission_cents: number;
  readonly net_cents: number;
  readonly tickets_count: number;
}

/** Convierte una fila `work_sessions` a entidad `WorkSession`. */
export function mapWorkSessionRow(row: WorkSessionDbRow): WorkSession {
  return {
    id: row.id,
    name: row.name,
    sessionType: row.session_type,
    location: row.location,
    openingCashFloatCents: row.opening_cash_float_cents,
    status: row.status,
    startedAt: row.started_at,
    closedAt: row.closed_at,
    retentionExpiresAt: row.retention_expires_at,
    notes: row.notes,
  };
}

/** Convierte una fila `session_cuts` a entidad `SessionCut`. */
export function mapSessionCutRow(row: SessionCutDbRow): SessionCut {
  return {
    id: row.id,
    sessionId: row.session_id,
    openingCashFloatCents: row.opening_cash_float_cents,
    physicalCashGrossCents: row.physical_cash_gross_cents,
    expectedPhysicalCashCents: row.expected_physical_cash_cents,
    countedPhysicalCashCents: row.counted_physical_cash_cents,
    cashDiscrepancyCents: row.cash_discrepancy_cents,
    totalAllMethodsGrossCents: row.total_all_methods_gross_cents,
    totalDiscountCents: row.total_discount_cents,
    totalCommissionCents: row.total_commission_cents,
    totalProductionCostCents: row.total_production_cost_cents,
    netProfitCents: row.net_profit_cents,
    confirmedTicketsCount: row.confirmed_tickets_count,
    cancelledTicketsCount: row.cancelled_tickets_count,
    createdAt: row.created_at,
  };
}

/** Convierte una fila `session_cut_breakdowns` a entidad `SessionCutBreakdown`. */
export function mapSessionCutBreakdownRow(row: SessionCutBreakdownDbRow): SessionCutBreakdown {
  return {
    cutId: row.cut_id,
    paymentMethodCode: row.payment_method_code,
    grossCents: row.gross_cents,
    commissionCents: row.commission_cents,
    netCents: row.net_cents,
    ticketsCount: row.tickets_count,
  };
}
