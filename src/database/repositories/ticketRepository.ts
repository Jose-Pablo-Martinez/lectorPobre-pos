/**
 * @file ticketRepository.ts
 * @description Repositorio 3FN ACID para multi-tickets `'draft'`, reservas contra
 * `v_variant_available_stock`, descuentos/promociones congelados, confirmación y cancelación.
 * @satisfies RF-08, RF-09, RF-10, RF-11, RF-12, RF-13, RF-14, RF-34, RF-38, RNF-05, RNF-06, RNF-09
 */
import { AppError } from '@/core/domain';
import type { ConfirmTicketInput, Ticket, TicketDetail, TicketStatus } from '@/core/domain';
import type { IClock, IDatabaseAdapter } from '@/core/ports';
import { assertPositiveInt } from '@/core/services/money';
import { validateDraftReservation } from '@/core/services/stockRules';
import {
  FOLIO_SETTING_KEYS,
  generateEntityId,
  nextMonotonicFolio,
  nextSessionTicketNumber,
} from './sequenceHelper';
import { executeTicketCancellation } from './ticketCancellation';
import {
  executeTicketConfirmation,
  hydrateTicketDetail,
  requireDraftTicketRow,
} from './ticketConfirmation';
import { createTicketDiscountOps } from './ticketDiscountOps';
import { type TicketDbRow, mapTicketRow } from './ticketRowMappers';

export type { AddTicketDiscountInput } from './ticketDiscountOps';

export interface CreateDraftTicketInput {
  readonly sessionId: string;
  readonly customerLabel?: string | null;
  readonly notes?: string | null;
}

export interface UpsertTicketItemInput {
  readonly ticketId: string;
  readonly variantId: string;
  readonly quantity: number;
}

export interface CancelTicketInput {
  readonly ticketId: string;
  readonly restoreStock: boolean;
  readonly reason?: string;
}

interface VariantSnapshotSourceRow {
  readonly product_name: string;
  readonly variant_label: string;
  readonly price_cents: number;
  readonly cost_cents: number;
}

/**
 * Crea el repositorio parametrizado de tickets (`tickets`, `ticket_items`, `ticket_discounts`, `ticket_payments`).
 *
 * @param db - Adaptador SQLite activo.
 * @param clock - Reloj UTC inyectable.
 * @returns Operaciones ACID para borradores concurrentes, descuentos, cobro y cancelación.
 * @satisfies RF-08..RF-14, RF-34, RF-38, RNF-09
 */
export function createTicketRepository(db: IDatabaseAdapter, clock: IClock) {
  const discountOps = createTicketDiscountOps(db, clock);

  async function getTicketDetail(ticketId: string): Promise<TicketDetail | null> {
    return hydrateTicketDetail(db, ticketId);
  }

  async function listTicketsBySession(
    sessionId: string,
    status?: TicketStatus,
  ): Promise<readonly Ticket[]> {
    const rows = status
      ? await db.query<TicketDbRow>(
          'SELECT * FROM tickets WHERE session_id = ? AND status = ? ORDER BY created_at DESC',
          [sessionId, status],
        )
      : await db.query<TicketDbRow>(
          'SELECT * FROM tickets WHERE session_id = ? ORDER BY created_at DESC',
          [sessionId],
        );
    return rows.map(mapTicketRow);
  }

  async function createDraftTicket(input: CreateDraftTicketInput): Promise<Ticket> {
    const nowIso = clock.nowIso();
    const ticketId = generateEntityId();

    await db.runTransaction(async (tx) => {
      const sessionRows = await tx.query<{ readonly status: string }>(
        'SELECT status FROM work_sessions WHERE id = ?',
        [input.sessionId],
      );
      if (sessionRows[0]?.status !== 'active') {
        throw new AppError(
          'SESSION_ALREADY_CLOSED',
          'No es posible abrir un ticket en una sesión cerrada o inexistente.',
        );
      }
      const folio = await nextMonotonicFolio(tx, FOLIO_SETTING_KEYS.ticket, 'LP', nowIso);
      const sessionNumber = await nextSessionTicketNumber(tx, nowIso);
      await tx.execute(
        `INSERT INTO tickets (
          id, folio, session_id, session_number, customer_label, status, notes, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, 'draft', ?, ?, ?)`,
        [
          ticketId,
          folio,
          input.sessionId,
          sessionNumber,
          input.customerLabel ?? null,
          input.notes ?? null,
          nowIso,
          nowIso,
        ],
      );
    });

    const rows = await db.query<TicketDbRow>('SELECT * FROM tickets WHERE id = ?', [ticketId]);
    return mapTicketRow(rows[0]!);
  }

  async function upsertTicketItem(input: UpsertTicketItemInput): Promise<TicketDetail> {
    assertPositiveInt(input.quantity, 'La cantidad del artículo');
    const nowIso = clock.nowIso();

    await db.runTransaction(async (tx) => {
      await requireDraftTicketRow(tx, input.ticketId);
      const availRows = await tx.query<{ readonly available_stock: number }>(
        'SELECT available_stock FROM v_variant_available_stock WHERE variant_id = ?',
        [input.variantId],
      );
      const availability = availRows[0];
      if (!availability) {
        throw new AppError('VARIANT_NOT_FOUND', `No existe la variante "${input.variantId}".`);
      }

      const existingRows = await tx.query<{ readonly quantity: number }>(
        'SELECT quantity FROM ticket_items WHERE ticket_id = ? AND variant_id = ?',
        [input.ticketId, input.variantId],
      );
      const alreadyReservedOnThisTicket = existingRows[0]?.quantity ?? 0;
      // Al editar cantidad en el mismo borrador, reintegramos su propia reserva previa al cupo.
      validateDraftReservation(
        availability.available_stock + alreadyReservedOnThisTicket,
        input.quantity,
      );

      const snapshotRows = await tx.query<VariantSnapshotSourceRow>(
        `SELECT p.name AS product_name, pv.label AS variant_label, pv.price_cents, pv.cost_cents
         FROM product_variants pv
         JOIN products p ON p.id = pv.product_id
         WHERE pv.id = ?`,
        [input.variantId],
      );
      const snap = snapshotRows[0]!;
      await tx.execute(
        `INSERT INTO ticket_items (
          id, ticket_id, variant_id, product_name_snapshot, variant_label_snapshot,
          unit_price_cents_snapshot, unit_cost_cents_snapshot, quantity
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(ticket_id, variant_id) DO UPDATE SET
          quantity = excluded.quantity,
          product_name_snapshot = excluded.product_name_snapshot,
          variant_label_snapshot = excluded.variant_label_snapshot,
          unit_price_cents_snapshot = excluded.unit_price_cents_snapshot,
          unit_cost_cents_snapshot = excluded.unit_cost_cents_snapshot`,
        [
          generateEntityId(),
          input.ticketId,
          input.variantId,
          snap.product_name,
          snap.variant_label,
          snap.price_cents,
          snap.cost_cents,
          input.quantity,
        ],
      );
      await tx.execute('UPDATE tickets SET updated_at = ? WHERE id = ?', [nowIso, input.ticketId]);
    });

    const detail = await getTicketDetail(input.ticketId);
    return detail!;
  }

  async function removeTicketItem(ticketId: string, variantId: string): Promise<TicketDetail> {
    const nowIso = clock.nowIso();
    await db.runTransaction(async (tx) => {
      await requireDraftTicketRow(tx, ticketId);
      await tx.execute('DELETE FROM ticket_items WHERE ticket_id = ? AND variant_id = ?', [
        ticketId,
        variantId,
      ]);
      await tx.execute('UPDATE tickets SET updated_at = ? WHERE id = ?', [nowIso, ticketId]);
    });
    const detail = await getTicketDetail(ticketId);
    return detail!;
  }

  async function clearDraftTicket(ticketId: string): Promise<TicketDetail> {
    const nowIso = clock.nowIso();
    await db.runTransaction(async (tx) => {
      await requireDraftTicketRow(tx, ticketId);
      await tx.execute('DELETE FROM ticket_items WHERE ticket_id = ?', [ticketId]);
      await tx.execute('DELETE FROM ticket_discounts WHERE ticket_id = ?', [ticketId]);
      await tx.execute('UPDATE tickets SET updated_at = ? WHERE id = ?', [nowIso, ticketId]);
    });
    const detail = await getTicketDetail(ticketId);
    return detail!;
  }

  async function discardDraftTicket(ticketId: string): Promise<void> {
    await db.runTransaction(async (tx) => {
      await requireDraftTicketRow(tx, ticketId);
      await tx.execute("DELETE FROM tickets WHERE id = ? AND status = 'draft'", [ticketId]);
    });
  }

  async function confirmTicket(input: ConfirmTicketInput): Promise<TicketDetail> {
    const nowIso = clock.nowIso();
    await db.runTransaction((tx) => executeTicketConfirmation(tx, input, nowIso));
    const detail = await getTicketDetail(input.ticketId);
    return detail!;
  }

  async function cancelConfirmedTicket(input: CancelTicketInput): Promise<TicketDetail> {
    const nowIso = clock.nowIso();
    await db.runTransaction((tx) =>
      executeTicketCancellation(tx, input.ticketId, input.restoreStock, input.reason, nowIso),
    );
    const detail = await getTicketDetail(input.ticketId);
    return detail!;
  }

  return {
    createDraftTicket,
    upsertTicketItem,
    removeTicketItem,
    clearDraftTicket,
    discardDraftTicket,
    ...discountOps,
    confirmTicket,
    cancelConfirmedTicket,
    getTicketDetail,
    listTicketsBySession,
  };
}
