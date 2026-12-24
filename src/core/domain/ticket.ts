/**
 * @file ticket.ts
 * @description Entidades de tickets multi-borrador, renglones por variante, descuentos
 * congelados y tramos de pago único o Pago Mixto (`ticket_payments`).
 * @satisfies RF-08, RF-09, RF-10, RF-11, RF-12, RF-13, RF-14, RF-16, RF-34, RF-35, RF-38, RNF-06
 */

/** Estados permitidos en el ciclo de vida de un ticket (`tickets.status`). */
export const TICKET_STATUSES = ['draft', 'confirmed', 'cancelled'] as const;

export type TicketStatus = (typeof TICKET_STATUSES)[number];

/** Códigos canónicos de métodos de pago contables en `payment_methods`. */
export const PAYMENT_METHOD_CODES = ['cash', 'transfer', 'terminal'] as const;

export type PaymentMethodCode = (typeof PAYMENT_METHOD_CODES)[number];

/** Resumen calculado de método de pago en `v_ticket_totals` (`'mixed'` si hay > 1 tramo). */
export type TicketPaymentSummaryCode = PaymentMethodCode | 'mixed' | null;

/** Origen de un descuento o promoción aplicada sobre un ticket (`ticket_discounts.source_type`). */
export const DISCOUNT_SOURCE_TYPES = [
  'auto_promo',
  'manual_promo',
  'house_discount',
  'courtesy',
] as const;

export type DiscountSourceType = (typeof DISCOUNT_SOURCE_TYPES)[number];

/** Modalidad de cálculo registrada en `ticket_discounts.discount_kind`. */
export const DISCOUNT_KINDS = [
  'fixed_cents',
  'percent_bps',
  'bundle_price',
  'buy_x_get_y',
  'combo',
] as const;

export type DiscountKind = (typeof DISCOUNT_KINDS)[number];

/** Parámetros configurables de comisión por método de pago (porcentaje, cuota fija e IVA). */
export interface PaymentFeeConfig {
  readonly commissionBps: number;
  readonly fixedFeeCents: number;
  readonly commissionTaxBps: number;
}

/** Método de pago catalogado en `payment_methods` con su regla de caja física y tarifa vigente. */
export interface PaymentMethod extends PaymentFeeConfig {
  readonly code: PaymentMethodCode;
  readonly displayName: string;
  readonly countsAsPhysicalCash: boolean;
  readonly isActive: boolean;
}

/** Descuento o promoción aplicada a un ticket o renglón específico (`ticket_discounts`). */
export interface TicketDiscount {
  readonly id: string;
  readonly ticketId: string;
  readonly ticketItemId: string | null;
  readonly promotionId: string | null;
  readonly sourceType: DiscountSourceType;
  readonly discountKind: DiscountKind;
  readonly labelSnapshot: string;
  readonly discountBps: number | null;
  readonly appliedAmountCents: number;
  readonly reason: string | null;
  readonly createdAt: string;
}

/** Renglón de venta ligado a una variante con snapshots históricos congelados al confirmar (`ticket_items`). */
export interface TicketItem {
  readonly id: string;
  readonly ticketId: string;
  readonly variantId: string;
  readonly productNameSnapshot: string;
  readonly variantLabelSnapshot: string;
  readonly unitPriceCentsSnapshot: number;
  readonly unitCostCentsSnapshot: number;
  readonly quantity: number;
}

/** Tramo de pago registrado en `ticket_payments` congelando la tarifa aplicada al confirmar. */
export interface TicketPayment {
  readonly id: string;
  readonly ticketId: string;
  readonly paymentMethodCode: PaymentMethodCode;
  readonly amountCents: number;
  readonly appliedCommissionBps: number;
  readonly appliedFixedFeeCents: number;
  readonly appliedCommissionTaxBps: number;
  readonly createdAt: string;
}

/** Cabecera de ticket en sesión de bazar o taller (`tickets`). */
export interface Ticket {
  readonly id: string;
  readonly folio: string;
  readonly sessionId: string;
  readonly sessionNumber?: number;
  readonly customerLabel: string | null;
  readonly status: TicketStatus;
  readonly notes: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly confirmedAt: string | null;
  readonly cancelledAt: string | null;
  readonly stockRestoredOnCancel: boolean | null;
  readonly cancelReason: string | null;
}

/** Resumen financiero dinámico proveniente de la vista `v_ticket_totals`. */
export interface TicketTotals {
  readonly ticketId: string;
  readonly sessionId: string;
  readonly status: TicketStatus;
  readonly paymentMethodCode: TicketPaymentSummaryCode;
  readonly paymentLegsCount: number;
  readonly subtotalCents: number;
  readonly discountCents: number;
  readonly grossTotalCents: number;
  readonly paidCents: number;
  readonly commissionCents: number;
  readonly productionCostCents: number;
}

/** Tramo de entrada enviado desde caja para confirmar un ticket con pago único o mixto. */
export interface ConfirmTicketPaymentInput {
  readonly paymentMethodCode: PaymentMethodCode;
  readonly amountCents: number;
}

/** Contrato de entrada para confirmar atómicamente un ticket en borrador (`RF-13`, `RF-38`). */
export interface ConfirmTicketInput {
  readonly ticketId: string;
  readonly payments: readonly ConfirmTicketPaymentInput[];
  readonly notes?: string | null;
}

/** Proyección completa de un ticket con sus renglones, descuentos, tramos de pago y totales. */
export interface TicketDetail {
  readonly ticket: Ticket;
  readonly items: readonly TicketItem[];
  readonly discounts: readonly TicketDiscount[];
  readonly payments: readonly TicketPayment[];
  readonly totals: TicketTotals;
}
