/**
 * @file ticketDiscountOps.ts
 * @description Gestión transaccional de promociones automáticas y descuentos/cortesías manuales
 * sobre tickets `'draft'` en `ticket_discounts` (`RF-12`, `RF-33`, `RF-34`).
 * @satisfies RF-12, RF-33, RF-34, RNF-06
 */
import type {
  DiscountKind,
  DiscountSourceType,
  EvaluatedPromoDiscount,
  TicketDetail,
} from '@/core/domain';
import type { IClock, IDatabaseAdapter } from '@/core/ports';
import { assertNonNegativeInt } from '@/core/services/money';
import { assertDiscountsWithinSubtotal } from '@/core/services/promotionEngine';
import { generateEntityId } from './sequenceHelper';
import { hydrateTicketDetail, requireDraftTicketRow } from './ticketConfirmation';

export interface AddTicketDiscountInput {
  readonly ticketId: string;
  readonly ticketItemId?: string | null;
  readonly promotionId?: string | null;
  readonly sourceType: DiscountSourceType;
  readonly discountKind: DiscountKind;
  readonly labelSnapshot: string;
  readonly discountBps?: number | null;
  readonly appliedAmountCents: number;
  readonly reason?: string | null;
}

/**
 * Crea las operaciones parametrizadas sobre `ticket_discounts` separadas del CRUD de ítems.
 *
 * @param db - Adaptador SQLite activo.
 * @param clock - Reloj UTC inyectable.
 * @returns Sincronización de ofertas automáticas, descuentos manuales y eliminación.
 */
export function createTicketDiscountOps(db: IDatabaseAdapter, clock: IClock) {
  async function syncAutoPromotions(
    ticketId: string,
    discounts: readonly EvaluatedPromoDiscount[],
  ): Promise<TicketDetail> {
    const nowIso = clock.nowIso();
    await db.runTransaction(async (tx) => {
      await requireDraftTicketRow(tx, ticketId);
      await tx.execute(
        "DELETE FROM ticket_discounts WHERE ticket_id = ? AND source_type = 'auto_promo'",
        [ticketId],
      );
      for (const discount of discounts) {
        await tx.execute(
          `INSERT INTO ticket_discounts (
            id, ticket_id, ticket_item_id, promotion_id, source_type, discount_kind,
            label_snapshot, discount_bps, applied_amount_cents, reason, created_at
          ) VALUES (?, ?, ?, ?, 'auto_promo', ?, ?, ?, ?, NULL, ?)`,
          [
            generateEntityId(),
            ticketId,
            discount.ticketItemId,
            discount.promotionId,
            discount.discountKind,
            discount.labelSnapshot,
            discount.discountBps,
            discount.appliedAmountCents,
            nowIso,
          ],
        );
      }
      await tx.execute('UPDATE tickets SET updated_at = ? WHERE id = ?', [nowIso, ticketId]);
    });
    const detail = await hydrateTicketDetail(db, ticketId);
    return detail!;
  }

  async function addManualDiscount(input: AddTicketDiscountInput): Promise<TicketDetail> {
    assertNonNegativeInt(input.appliedAmountCents, 'El importe del descuento');
    const nowIso = clock.nowIso();

    await db.runTransaction(async (tx) => {
      await requireDraftTicketRow(tx, input.ticketId);
      const totalsRows = await tx.query<{
        readonly subtotal_cents: number;
        readonly discount_cents: number;
      }>('SELECT subtotal_cents, discount_cents FROM v_ticket_totals WHERE ticket_id = ?', [
        input.ticketId,
      ]);
      const totals = totalsRows[0]!;
      assertDiscountsWithinSubtotal(totals.subtotal_cents, [
        { appliedAmountCents: totals.discount_cents },
        { appliedAmountCents: input.appliedAmountCents },
      ]);

      await tx.execute(
        `INSERT INTO ticket_discounts (
          id, ticket_id, ticket_item_id, promotion_id, source_type, discount_kind,
          label_snapshot, discount_bps, applied_amount_cents, reason, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          generateEntityId(),
          input.ticketId,
          input.ticketItemId ?? null,
          input.promotionId ?? null,
          input.sourceType,
          input.discountKind,
          input.labelSnapshot.trim(),
          input.discountBps ?? null,
          input.appliedAmountCents,
          input.reason ?? null,
          nowIso,
        ],
      );
      await tx.execute('UPDATE tickets SET updated_at = ? WHERE id = ?', [nowIso, input.ticketId]);
    });
    const detail = await hydrateTicketDetail(db, input.ticketId);
    return detail!;
  }

  async function removeTicketDiscount(ticketId: string, discountId: string): Promise<TicketDetail> {
    const nowIso = clock.nowIso();
    await db.runTransaction(async (tx) => {
      await requireDraftTicketRow(tx, ticketId);
      await tx.execute('DELETE FROM ticket_discounts WHERE id = ? AND ticket_id = ?', [
        discountId,
        ticketId,
      ]);
      await tx.execute('UPDATE tickets SET updated_at = ? WHERE id = ?', [nowIso, ticketId]);
    });
    const detail = await hydrateTicketDetail(db, ticketId);
    return detail!;
  }

  return {
    syncAutoPromotions,
    addManualDiscount,
    removeTicketDiscount,
  };
}
