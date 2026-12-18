/**
 * @file partner.ts
 * @description Entidades de puntos de venta terceros (aliados), notas cronológicas de entrada/remisión
 * y liquidaciones de consignación aisladas de los cortes de caja (`RF-28`..`RF-31`).
 * @satisfies RF-28, RF-29, RF-30, RF-31
 */
import type { PaymentMethodCode } from './ticket';

/** Modelos comerciales soportados por un punto de venta externo (`partner_locations.business_model`). */
export const PARTNER_BUSINESS_MODELS = ['consignment', 'wholesale', 'both'] as const;

export type PartnerBusinessModel = (typeof PARTNER_BUSINESS_MODELS)[number];

/** Tipos de nota agrupada en `inventory_notes.note_type`. */
export const INVENTORY_NOTE_TYPES = [
  'entry',
  'partner_consignment_out',
  'partner_consignment_return',
  'partner_wholesale_out',
] as const;

export type InventoryNoteType = (typeof INVENTORY_NOTE_TYPES)[number];

/** Origen de creación permitido para `inventory_notes.source`. */
export const INVENTORY_NOTE_SOURCES = ['manual', 'csv_delta'] as const;

export type InventoryNoteSource = (typeof INVENTORY_NOTE_SOURCES)[number];

/** Estado de cobro permitido para `inventory_notes.payment_status`. */
export const WHOLESALE_PAYMENT_STATUSES = ['not_applicable', 'pending', 'paid'] as const;

export type WholesalePaymentStatus = (typeof WHOLESALE_PAYMENT_STATUSES)[number];

/** Aliado comercial o punto de venta tercero (ej. Casa Esmeralda). */
export interface PartnerLocation {
  readonly id: string;
  readonly name: string;
  readonly businessModel: PartnerBusinessModel;
  readonly defaultCommissionBps: number;
  readonly contactName: string | null;
  readonly contactPhone: string | null;
  readonly address: string | null;
  readonly notes: string | null;
  readonly isActive: boolean;
  readonly createdAt: string;
  readonly updatedAt: string;
}

/** Documento cronológico de entrada de mercancía o movimiento con tercero (`inventory_notes`). */
export interface InventoryNote {
  readonly id: string;
  readonly folio: string;
  readonly noteType: InventoryNoteType;
  readonly partnerId: string | null;
  readonly source: InventoryNoteSource;
  readonly syncLogId: string | null;
  readonly paymentMethodCode: PaymentMethodCode | null;
  readonly paymentStatus: WholesalePaymentStatus;
  readonly paidAt: string | null;
  readonly notes: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}

/** Renglón congelado dentro de una nota de entrada o remisión (`inventory_note_items`). */
export interface InventoryNoteItem {
  readonly id: string;
  readonly noteId: string;
  readonly variantId: string;
  readonly productNameSnapshot: string;
  readonly variantLabelSnapshot: string;
  readonly skuSnapshot: string | null;
  readonly quantity: number;
  readonly unitPriceCentsSnapshot: number;
  readonly unitCostCentsSnapshot: number;
}

/** Liquidación inmutable de piezas vendidas en consignación (`partner_settlements`). */
export interface PartnerSettlement {
  readonly id: string;
  readonly folio: string;
  readonly partnerId: string;
  readonly paymentMethodCode: PaymentMethodCode;
  readonly appliedPartnerCommissionBps: number;
  readonly grossSalesCents: number;
  readonly partnerCommissionCents: number;
  readonly netPayoutCents: number;
  readonly totalProductionCostCents: number;
  readonly netProfitCents: number;
  readonly periodStartAt: string | null;
  readonly periodEndAt: string | null;
  readonly settledAt: string;
  readonly notes: string | null;
  readonly createdAt: string;
}

/** Renglón liquidado de consignación por variante (`partner_settlement_items`). */
export interface PartnerSettlementItem {
  readonly id: string;
  readonly settlementId: string;
  readonly variantId: string;
  readonly productNameSnapshot: string;
  readonly variantLabelSnapshot: string;
  readonly quantitySold: number;
  readonly unitPriceCentsSnapshot: number;
  readonly unitCostCentsSnapshot: number;
}

/** Saldo vigente en consignación calculado por la vista `v_partner_consignment_stock`. */
export interface PartnerConsignmentBalance {
  readonly partnerId: string;
  readonly variantId: string;
  readonly shippedQty: number;
  readonly returnedQty: number;
  readonly settledQty: number;
  readonly currentConsignmentStock: number;
}
