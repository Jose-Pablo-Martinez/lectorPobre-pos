/**
 * @file ticketRowMappers.ts
 * @description Filas SQLite tipadas y mapeadores puros 1:1 para `tickets`, `ticket_items`,
 * `ticket_discounts`, `ticket_payments` y `v_ticket_totals`.
 * @satisfies RF-08, RF-12, RF-13, RF-34, RF-38
 */
import type {
  DiscountKind,
  DiscountSourceType,
  PaymentMethodCode,
  Ticket,
  TicketDiscount,
  TicketItem,
  TicketPayment,
  TicketPaymentSummaryCode,
  TicketStatus,
  TicketTotals,
} from '@/core/domain';

export interface TicketDbRow {
  readonly id: string;
  readonly folio: string;
  readonly session_id: string;
  readonly session_number?: number;
  readonly customer_label: string | null;
  readonly status: TicketStatus;
  readonly notes: string | null;
  readonly created_at: string;
  readonly updated_at: string;
  readonly confirmed_at: string | null;
  readonly cancelled_at: string | null;
  readonly stock_restored_on_cancel: number | null;
  readonly cancel_reason: string | null;
}

export interface TicketItemDbRow {
  readonly id: string;
  readonly ticket_id: string;
  readonly variant_id: string;
  readonly product_name_snapshot: string;
  readonly variant_label_snapshot: string;
  readonly unit_price_cents_snapshot: number;
  readonly unit_cost_cents_snapshot: number;
  readonly quantity: number;
}

export interface TicketDiscountDbRow {
  readonly id: string;
  readonly ticket_id: string;
  readonly ticket_item_id: string | null;
  readonly promotion_id: string | null;
  readonly source_type: DiscountSourceType;
  readonly discount_kind: DiscountKind;
  readonly label_snapshot: string;
  readonly discount_bps: number | null;
  readonly applied_amount_cents: number;
  readonly reason: string | null;
  readonly created_at: string;
}

export interface TicketPaymentDbRow {
  readonly id: string;
  readonly ticket_id: string;
  readonly payment_method_code: PaymentMethodCode;
  readonly amount_cents: number;
  readonly applied_commission_bps: number;
  readonly applied_fixed_fee_cents: number;
  readonly applied_commission_tax_bps: number;
  readonly created_at: string;
}

export interface TicketTotalsDbRow {
  readonly ticket_id: string;
  readonly session_id: string;
  readonly status: TicketStatus;
  readonly payment_method_code: TicketPaymentSummaryCode;
  readonly payment_legs_count: number;
  readonly subtotal_cents: number;
  readonly discount_cents: number;
  readonly gross_total_cents: number;
  readonly paid_cents: number;
  readonly commission_cents: number;
  readonly production_cost_cents: number;
}

/** Convierte una fila `tickets` a entidad `Ticket`. */
export function mapTicketRow(row: TicketDbRow): Ticket {
  const restored =
    row.stock_restored_on_cancel === null ? null : row.stock_restored_on_cancel === 1;
  return {
    id: row.id,
    folio: row.folio,
    sessionId: row.session_id,
    sessionNumber: row.session_number ?? 0,
    customerLabel: row.customer_label,
    status: row.status,
    notes: row.notes,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    confirmedAt: row.confirmed_at,
    cancelledAt: row.cancelled_at,
    stockRestoredOnCancel: restored,
    cancelReason: row.cancel_reason,
  };
}

/** Convierte una fila `ticket_items` a entidad `TicketItem`. */
export function mapTicketItemRow(row: TicketItemDbRow): TicketItem {
  return {
    id: row.id,
    ticketId: row.ticket_id,
    variantId: row.variant_id,
    productNameSnapshot: row.product_name_snapshot,
    variantLabelSnapshot: row.variant_label_snapshot,
    unitPriceCentsSnapshot: row.unit_price_cents_snapshot,
    unitCostCentsSnapshot: row.unit_cost_cents_snapshot,
    quantity: row.quantity,
  };
}

/** Convierte una fila `ticket_discounts` a entidad `TicketDiscount`. */
export function mapTicketDiscountRow(row: TicketDiscountDbRow): TicketDiscount {
  return {
    id: row.id,
    ticketId: row.ticket_id,
    ticketItemId: row.ticket_item_id,
    promotionId: row.promotion_id,
    sourceType: row.source_type,
    discountKind: row.discount_kind,
    labelSnapshot: row.label_snapshot,
    discountBps: row.discount_bps,
    appliedAmountCents: row.applied_amount_cents,
    reason: row.reason,
    createdAt: row.created_at,
  };
}

/** Convierte una fila `ticket_payments` a entidad `TicketPayment`. */
export function mapTicketPaymentRow(row: TicketPaymentDbRow): TicketPayment {
  return {
    id: row.id,
    ticketId: row.ticket_id,
    paymentMethodCode: row.payment_method_code,
    amountCents: row.amount_cents,
    appliedCommissionBps: row.applied_commission_bps,
    appliedFixedFeeCents: row.applied_fixed_fee_cents,
    appliedCommissionTaxBps: row.applied_commission_tax_bps,
    createdAt: row.created_at,
  };
}

/** Convierte una fila de la vista `v_ticket_totals` a `TicketTotals`. */
export function mapTicketTotalsRow(row: TicketTotalsDbRow): TicketTotals {
  return {
    ticketId: row.ticket_id,
    sessionId: row.session_id,
    status: row.status,
    paymentMethodCode: row.payment_method_code,
    paymentLegsCount: row.payment_legs_count,
    subtotalCents: row.subtotal_cents,
    discountCents: row.discount_cents,
    grossTotalCents: row.gross_total_cents,
    paidCents: row.paid_cents,
    commissionCents: row.commission_cents,
    productionCostCents: row.production_cost_cents,
  };
}
