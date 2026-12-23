/**
 * @file partnerSettlementExecutor.ts
 * @description Ejecutor transaccional e hidratador de liquidaciones de consignación (`LIQ-`)
 * completamente aislado del stock local y de `session_cuts` (`RF-30`, `RF-31`).
 * @satisfies RF-30, RF-31, RNF-06
 */
import type { PaymentMethodCode } from '@/core/domain';
import type { IDatabaseAdapter, IDatabaseTransaction } from '@/core/ports';
import type { PartnerSettlementPdfDetail } from '@/core/services/inventoryNotePdfBuilder';
import {
  type ConsignmentCommissionMode,
  calculateConsignmentSettlement,
} from '@/core/services/partnerCalculator';
import { validateConsignmentBalance } from '@/core/services/stockRules';
import {
  type VariantNoteSnapshotRow,
  loadVariantSnapshotForNote,
  requireActivePartnerRow,
  requireActivePaymentMethod,
} from './inventoryNoteOps';
import {
  type PartnerLocationDbRow,
  type PartnerSettlementDbRow,
  type PartnerSettlementItemDbRow,
  mapPartnerSettlementItemRow,
  mapPartnerSettlementRow,
} from './partnerRowMappers';
import { FOLIO_SETTING_KEYS, generateEntityId, nextMonotonicFolio } from './sequenceHelper';

export interface SettleConsignmentLineInput {
  readonly variantId: string;
  readonly quantitySold: number;
}

export interface SettleConsignmentInput {
  readonly partnerId: string;
  readonly paymentMethodCode: PaymentMethodCode;
  readonly commissionBpsOverride?: number;
  readonly commissionMode?: ConsignmentCommissionMode;
  readonly periodStartAt?: string | null;
  readonly periodEndAt?: string | null;
  readonly settledAt?: string;
  readonly notes?: string | null;
  readonly items: readonly SettleConsignmentLineInput[];
}

/** Hidrata cabecera de liquidación `LIQ-`, nombre del aliado y renglones vendidos para PDF. */
export async function hydratePartnerSettlementDetail(
  db: Pick<IDatabaseAdapter, 'query'>,
  settlementId: string,
): Promise<PartnerSettlementPdfDetail | null> {
  const rows = await db.query<PartnerSettlementDbRow>(
    'SELECT * FROM partner_settlements WHERE id = ?',
    [settlementId],
  );
  const settlementRow = rows[0];
  if (!settlementRow) {
    return null;
  }
  const [partnerRows, itemRows] = await Promise.all([
    db.query<Pick<PartnerLocationDbRow, 'name'>>(
      'SELECT name FROM partner_locations WHERE id = ?',
      [settlementRow.partner_id],
    ),
    db.query<PartnerSettlementItemDbRow>(
      'SELECT * FROM partner_settlement_items WHERE settlement_id = ? ORDER BY id ASC',
      [settlementId],
    ),
  ]);
  return {
    settlement: mapPartnerSettlementRow(settlementRow),
    partner: { name: partnerRows[0]!.name },
    items: itemRows.map(mapPartnerSettlementItemRow),
  };
}

interface ResolvedSettlementItem {
  readonly quantitySold: number;
  readonly snapshot: VariantNoteSnapshotRow;
}

async function resolveSettlementItems(
  tx: IDatabaseTransaction,
  partnerId: string,
  items: readonly SettleConsignmentLineInput[],
): Promise<readonly ResolvedSettlementItem[]> {
  const resolved: ResolvedSettlementItem[] = [];
  for (const item of items) {
    const balRows = await tx.query<{ readonly current_consignment_stock: number }>(
      'SELECT current_consignment_stock FROM v_partner_consignment_stock WHERE partner_id = ? AND variant_id = ?',
      [partnerId, item.variantId],
    );
    validateConsignmentBalance(balRows[0]?.current_consignment_stock ?? 0, item.quantitySold);
    const snapshot = await loadVariantSnapshotForNote(tx, item.variantId);
    resolved.push({ quantitySold: item.quantitySold, snapshot });
  }
  return resolved;
}

async function insertSettlementItems(
  tx: IDatabaseTransaction,
  settlementId: string,
  resolvedItems: readonly ResolvedSettlementItem[],
): Promise<void> {
  for (const entry of resolvedItems) {
    await tx.execute(
      `INSERT INTO partner_settlement_items (
        id, settlement_id, variant_id, product_name_snapshot, variant_label_snapshot,
        quantity_sold, unit_price_cents_snapshot, unit_cost_cents_snapshot
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        generateEntityId(),
        settlementId,
        entry.snapshot.id,
        entry.snapshot.product_name,
        entry.snapshot.variant_label,
        entry.quantitySold,
        entry.snapshot.price_cents,
        entry.snapshot.cost_cents,
      ],
    );
  }
}

/**
 * Ejecuta la liquidación ACID de consignación validando saldo vivo en `v_partner_consignment_stock`
 * sin modificar `product_variants.stock` ni `session_cuts`.
 */
export async function executeSettleConsignmentInTx(
  tx: IDatabaseTransaction,
  settlementId: string,
  input: SettleConsignmentInput,
  nowIso: string,
): Promise<void> {
  const partner = await requireActivePartnerRow(tx, input.partnerId);
  await requireActivePaymentMethod(tx, input.paymentMethodCode);
  const commissionBps = input.commissionBpsOverride ?? partner.default_commission_bps;
  const resolvedItems = await resolveSettlementItems(tx, partner.id, input.items);

  const summary = calculateConsignmentSettlement(
    resolvedItems.map((entry) => ({
      quantitySold: entry.quantitySold,
      unitPriceCents: entry.snapshot.price_cents,
      unitCostCents: entry.snapshot.cost_cents,
    })),
    commissionBps,
    input.commissionMode ?? 'deduct_from_base',
  );
  const folio = await nextMonotonicFolio(tx, FOLIO_SETTING_KEYS.settlement, 'LIQ', nowIso);

  await tx.execute(
    `INSERT INTO partner_settlements (
      id, folio, partner_id, payment_method_code, applied_partner_commission_bps,
      gross_sales_cents, partner_commission_cents, net_payout_cents,
      total_production_cost_cents, net_profit_cents, period_start_at, period_end_at,
      settled_at, notes, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      settlementId,
      folio,
      partner.id,
      input.paymentMethodCode,
      commissionBps,
      summary.grossSalesCents,
      summary.partnerCommissionCents,
      summary.netPayoutCents,
      summary.totalProductionCostCents,
      summary.netProfitCents,
      input.periodStartAt ?? null,
      input.periodEndAt ?? null,
      input.settledAt ?? nowIso,
      input.notes?.trim() || null,
      nowIso,
    ],
  );
  await insertSettlementItems(tx, settlementId, resolvedItems);
}
