/**
 * @file partnerFactory.ts
 * @description Fábricas tipadas para aliados comerciales (ej. Casa Esmeralda), notas cronológicas y liquidaciones.
 * @satisfies RF-28, RF-29, RF-30, RF-31
 */
import type {
  InventoryNote,
  InventoryNoteItem,
  PartnerLocation,
  PartnerSettlement,
  PartnerSettlementItem,
} from '@/core/domain';

const DEFAULT_TIME = '2026-12-18T12:00:00.000Z';

export function makePartnerLocation(overrides: Partial<PartnerLocation> = {}): PartnerLocation {
  return {
    id: 'partner-casa-esmeralda',
    name: 'Casa Esmeralda',
    businessModel: 'consignment',
    defaultCommissionBps: 2000,
    contactName: 'Esmeralda',
    contactPhone: '9990000000',
    address: 'Centro, Mérida',
    notes: null,
    isActive: true,
    createdAt: DEFAULT_TIME,
    updatedAt: DEFAULT_TIME,
    ...overrides,
  };
}

export function makeInventoryNote(overrides: Partial<InventoryNote> = {}): InventoryNote {
  return {
    id: 'note-1',
    folio: 'REM-20261218-0001',
    noteType: 'partner_consignment_out',
    partnerId: 'partner-casa-esmeralda',
    source: 'manual',
    syncLogId: null,
    paymentMethodCode: null,
    paymentStatus: 'not_applicable',
    paidAt: null,
    notes: null,
    createdAt: DEFAULT_TIME,
    updatedAt: DEFAULT_TIME,
    ...overrides,
  };
}

export function makeInventoryNoteItem(
  overrides: Partial<InventoryNoteItem> = {},
): InventoryNoteItem {
  return {
    id: 'ni-1',
    noteId: 'note-1',
    variantId: 'var-default-1',
    productNameSnapshot: 'Print Ilustración Luchador',
    variantLabelSnapshot: 'Carta',
    skuSnapshot: 'LP-PRT-001',
    quantity: 6,
    unitPriceCentsSnapshot: 10000,
    unitCostCentsSnapshot: 3500,
    ...overrides,
  };
}

export function makePartnerSettlement(
  overrides: Partial<PartnerSettlement> = {},
): PartnerSettlement {
  return {
    id: 'settle-1',
    folio: 'LIQ-20261218-0001',
    partnerId: 'partner-casa-esmeralda',
    paymentMethodCode: 'transfer',
    appliedPartnerCommissionBps: 2000,
    grossSalesCents: 30000,
    partnerCommissionCents: 6000,
    netPayoutCents: 24000,
    totalProductionCostCents: 10500,
    netProfitCents: 13500,
    periodStartAt: null,
    periodEndAt: null,
    settledAt: DEFAULT_TIME,
    notes: null,
    createdAt: DEFAULT_TIME,
    ...overrides,
  };
}

export function makePartnerSettlementItem(
  overrides: Partial<PartnerSettlementItem> = {},
): PartnerSettlementItem {
  return {
    id: 'si-1',
    settlementId: 'settle-1',
    variantId: 'var-default-1',
    productNameSnapshot: 'Print Ilustración Luchador',
    variantLabelSnapshot: 'Carta',
    quantitySold: 3,
    unitPriceCentsSnapshot: 10000,
    unitCostCentsSnapshot: 3500,
    ...overrides,
  };
}
