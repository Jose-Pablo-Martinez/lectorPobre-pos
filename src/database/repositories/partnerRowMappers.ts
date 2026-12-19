/**
 * @file partnerRowMappers.ts
 * @description Mapeadores puros SQLite -> dominio para puntos de venta terceros, notas cronológicas
 * de entrada/remisión, liquidaciones de consignación y saldos vigentes.
 * @satisfies RF-28, RF-29, RF-30, RF-31
 */
import type {
  InventoryNote,
  InventoryNoteItem,
  InventoryNoteSource,
  InventoryNoteType,
  PartnerBusinessModel,
  PartnerConsignmentBalance,
  PartnerLocation,
  PartnerSettlement,
  PartnerSettlementItem,
  PaymentMethodCode,
  WholesalePaymentStatus,
} from '@/core/domain';

export interface PartnerLocationDbRow {
  readonly id: string;
  readonly name: string;
  readonly business_model: PartnerBusinessModel;
  readonly default_commission_bps: number;
  readonly contact_name: string | null;
  readonly contact_phone: string | null;
  readonly address: string | null;
  readonly notes: string | null;
  readonly is_active: number;
  readonly created_at: string;
  readonly updated_at: string;
}

export interface InventoryNoteDbRow {
  readonly id: string;
  readonly folio: string;
  readonly note_type: InventoryNoteType;
  readonly partner_id: string | null;
  readonly source: InventoryNoteSource;
  readonly sync_log_id: string | null;
  readonly payment_method_code: PaymentMethodCode | null;
  readonly payment_status: WholesalePaymentStatus;
  readonly paid_at: string | null;
  readonly notes: string | null;
  readonly created_at: string;
  readonly updated_at: string;
}

export interface InventoryNoteItemDbRow {
  readonly id: string;
  readonly note_id: string;
  readonly variant_id: string;
  readonly product_name_snapshot: string;
  readonly variant_label_snapshot: string;
  readonly sku_snapshot: string | null;
  readonly quantity: number;
  readonly unit_price_cents_snapshot: number;
  readonly unit_cost_cents_snapshot: number;
}

export interface PartnerSettlementDbRow {
  readonly id: string;
  readonly folio: string;
  readonly partner_id: string;
  readonly payment_method_code: PaymentMethodCode;
  readonly applied_partner_commission_bps: number;
  readonly gross_sales_cents: number;
  readonly partner_commission_cents: number;
  readonly net_payout_cents: number;
  readonly total_production_cost_cents: number;
  readonly net_profit_cents: number;
  readonly period_start_at: string | null;
  readonly period_end_at: string | null;
  readonly settled_at: string;
  readonly notes: string | null;
  readonly created_at: string;
}

export interface PartnerSettlementItemDbRow {
  readonly id: string;
  readonly settlement_id: string;
  readonly variant_id: string;
  readonly product_name_snapshot: string;
  readonly variant_label_snapshot: string;
  readonly quantity_sold: number;
  readonly unit_price_cents_snapshot: number;
  readonly unit_cost_cents_snapshot: number;
}

export interface PartnerConsignmentDbRow {
  readonly partner_id: string;
  readonly variant_id: string;
  readonly total_dispatched: number;
  readonly total_returned: number;
  readonly total_settled: number;
  readonly current_consignment_stock: number;
}

/** Convierte una fila `partner_locations` a entidad de dominio. */
export function mapPartnerLocationRow(row: PartnerLocationDbRow): PartnerLocation {
  return {
    id: row.id,
    name: row.name,
    businessModel: row.business_model,
    defaultCommissionBps: row.default_commission_bps,
    contactName: row.contact_name,
    contactPhone: row.contact_phone,
    address: row.address,
    notes: row.notes,
    isActive: row.is_active === 1,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

/** Convierte una fila `inventory_notes` a entidad de dominio. */
export function mapInventoryNoteRow(row: InventoryNoteDbRow): InventoryNote {
  return {
    id: row.id,
    folio: row.folio,
    noteType: row.note_type,
    partnerId: row.partner_id,
    source: row.source,
    syncLogId: row.sync_log_id,
    paymentMethodCode: row.payment_method_code,
    paymentStatus: row.payment_status,
    paidAt: row.paid_at,
    notes: row.notes,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

/** Convierte una fila `inventory_note_items` a entidad de dominio. */
export function mapInventoryNoteItemRow(row: InventoryNoteItemDbRow): InventoryNoteItem {
  return {
    id: row.id,
    noteId: row.note_id,
    variantId: row.variant_id,
    productNameSnapshot: row.product_name_snapshot,
    variantLabelSnapshot: row.variant_label_snapshot,
    skuSnapshot: row.sku_snapshot,
    quantity: row.quantity,
    unitPriceCentsSnapshot: row.unit_price_cents_snapshot,
    unitCostCentsSnapshot: row.unit_cost_cents_snapshot,
  };
}

/** Convierte una fila `partner_settlements` a entidad de dominio. */
export function mapPartnerSettlementRow(row: PartnerSettlementDbRow): PartnerSettlement {
  return {
    id: row.id,
    folio: row.folio,
    partnerId: row.partner_id,
    paymentMethodCode: row.payment_method_code,
    appliedPartnerCommissionBps: row.applied_partner_commission_bps,
    grossSalesCents: row.gross_sales_cents,
    partnerCommissionCents: row.partner_commission_cents,
    netPayoutCents: row.net_payout_cents,
    totalProductionCostCents: row.total_production_cost_cents,
    netProfitCents: row.net_profit_cents,
    periodStartAt: row.period_start_at,
    periodEndAt: row.period_end_at,
    settledAt: row.settled_at,
    notes: row.notes,
    createdAt: row.created_at,
  };
}

/** Convierte una fila `partner_settlement_items` a entidad de dominio. */
export function mapPartnerSettlementItemRow(
  row: PartnerSettlementItemDbRow,
): PartnerSettlementItem {
  return {
    id: row.id,
    settlementId: row.settlement_id,
    variantId: row.variant_id,
    productNameSnapshot: row.product_name_snapshot,
    variantLabelSnapshot: row.variant_label_snapshot,
    quantitySold: row.quantity_sold,
    unitPriceCentsSnapshot: row.unit_price_cents_snapshot,
    unitCostCentsSnapshot: row.unit_cost_cents_snapshot,
  };
}

/** Convierte una fila `v_partner_consignment_stock` a saldo vigente de consignación. */
export function mapPartnerConsignmentBalanceRow(
  row: PartnerConsignmentDbRow,
): PartnerConsignmentBalance {
  return {
    partnerId: row.partner_id,
    variantId: row.variant_id,
    shippedQty: row.total_dispatched,
    returnedQty: row.total_returned,
    settledQty: row.total_settled,
    currentConsignmentStock: row.current_consignment_stock,
  };
}
