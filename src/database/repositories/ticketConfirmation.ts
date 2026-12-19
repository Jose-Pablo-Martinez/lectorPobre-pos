/**
 * @file ticketConfirmation.ts
 * @description Confirmación transaccional ACID e hidratación de detalle completo de tickets
 * (`RF-12`, `RF-13`, `RF-34`, `RF-35`, `RF-38`).
 * @satisfies RF-12, RF-13, RF-34, RF-35, RF-38, RNF-06
 */
import { AppError } from '@/core/domain';
import type { ConfirmTicketInput, TicketDetail, TicketPayment } from '@/core/domain';
import type { IDatabaseAdapter, IDatabaseTransaction } from '@/core/ports';
import { validateSplitPayments } from '@/core/services/money';
import { assertDiscountsWithinSubtotal } from '@/core/services/promotionEngine';
import { type PaymentMethodDbRow } from './promotionRowMappers';
import { appendInventoryMovement, generateEntityId } from './sequenceHelper';
import {
  type TicketDbRow,
  type TicketDiscountDbRow,
  type TicketItemDbRow,
  type TicketPaymentDbRow,
  type TicketTotalsDbRow,
  mapTicketDiscountRow,
  mapTicketItemRow,
  mapTicketPaymentRow,
  mapTicketRow,
  mapTicketTotalsRow,
} from './ticketRowMappers';

interface LiveDraftItemRow {
  readonly ticket_item_id: string;
  readonly variant_id: string;
  readonly quantity: number;
  readonly stock: number;
  readonly variant_label: string;
  readonly price_cents: number;
  readonly cost_cents: number;
  readonly product_name: string;
}

/**
 * Verifica que el ticket exista y permanezca en estado `'draft'` antes de mutarlo.
 *
 * @param tx - Transacción SQLite activa.
 * @param ticketId - Identificador del ticket.
 * @returns Fila cruda del ticket en estado `'draft'`.
 * @throws {AppError} `TICKET_NOT_EDITABLE` si no existe o ya fue confirmado/cancelado.
 */
export async function requireDraftTicketRow(
  tx: IDatabaseTransaction,
  ticketId: string,
): Promise<TicketDbRow> {
  const rows = await tx.query<TicketDbRow>('SELECT * FROM tickets WHERE id = ?', [ticketId]);
  const ticket = rows[0];
  if (ticket?.status !== 'draft') {
    throw new AppError(
      'TICKET_NOT_EDITABLE',
      'Solo es posible modificar tickets en estado borrador.',
    );
  }
  return ticket;
}

/**
 * Hidrata la proyección completa de un ticket (`TicketDetail`: cabecera, ítems, descuentos,
 * tramos de pago y totales de `v_ticket_totals`) en consultas planas sin producto cartesiano.
 *
 * @param db - Adaptador o transacción SQLite.
 * @param ticketId - Identificador del ticket a consultar.
 * @returns `TicketDetail` completo o `null` si no existe.
 * @satisfies RF-08, RF-12, RF-16, RF-38
 */
export async function hydrateTicketDetail(
  db: Pick<IDatabaseAdapter, 'query'>,
  ticketId: string,
): Promise<TicketDetail | null> {
  const ticketRows = await db.query<TicketDbRow>('SELECT * FROM tickets WHERE id = ?', [ticketId]);
  const ticketRow = ticketRows[0];
  if (!ticketRow) {
    return null;
  }

  const [itemRows, discountRows, paymentRows, totalsRows] = await Promise.all([
    db.query<TicketItemDbRow>('SELECT * FROM ticket_items WHERE ticket_id = ? ORDER BY id ASC', [
      ticketId,
    ]),
    db.query<TicketDiscountDbRow>(
      'SELECT * FROM ticket_discounts WHERE ticket_id = ? ORDER BY created_at ASC, id ASC',
      [ticketId],
    ),
    db.query<TicketPaymentDbRow>(
      'SELECT * FROM ticket_payments WHERE ticket_id = ? ORDER BY created_at ASC, id ASC',
      [ticketId],
    ),
    db.query<TicketTotalsDbRow>('SELECT * FROM v_ticket_totals WHERE ticket_id = ?', [ticketId]),
  ]);

  return {
    ticket: mapTicketRow(ticketRow),
    items: itemRows.map(mapTicketItemRow),
    discounts: discountRows.map(mapTicketDiscountRow),
    payments: paymentRows.map(mapTicketPaymentRow),
    totals: mapTicketTotalsRow(totalsRows[0]!),
  };
}

async function freezePaymentLegs(
  tx: IDatabaseTransaction,
  ticketId: string,
  payments: ConfirmTicketInput['payments'],
  nowIso: string,
): Promise<readonly TicketPayment[]> {
  const createdPayments: TicketPayment[] = [];
  for (const leg of payments) {
    const methodRows = await tx.query<PaymentMethodDbRow>(
      'SELECT * FROM payment_methods WHERE code = ? AND is_active = 1',
      [leg.paymentMethodCode],
    );
    const method = methodRows[0];
    if (!method) {
      throw new AppError(
        'INVALID_AMOUNT',
        `El método de pago "${leg.paymentMethodCode}" no está activo.`,
      );
    }
    const paymentId = generateEntityId();
    await tx.execute(
      `INSERT INTO ticket_payments (
        id, ticket_id, payment_method_code, amount_cents,
        applied_commission_bps, applied_fixed_fee_cents, applied_commission_tax_bps, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        paymentId,
        ticketId,
        leg.paymentMethodCode,
        leg.amountCents,
        method.commission_bps,
        method.fixed_fee_cents,
        method.commission_tax_bps,
        nowIso,
      ],
    );
    createdPayments.push({
      id: paymentId,
      ticketId,
      paymentMethodCode: leg.paymentMethodCode,
      amountCents: leg.amountCents,
      appliedCommissionBps: method.commission_bps,
      appliedFixedFeeCents: method.fixed_fee_cents,
      appliedCommissionTaxBps: method.commission_tax_bps,
      createdAt: nowIso,
    });
  }
  return createdPayments;
}

/**
 * Ejecuta dentro de `BEGIN IMMEDIATE` la confirmación ACID completa del ticket:
 * rescata precios vigentes, valida descuentos y Pago Mixto, congela tarifas/snapshots,
 * descuenta inventario con guardia anti-negativos y escribe en el Kardex (`RF-13`, `RF-38`).
 *
 * @param tx - Transacción SQLite activa.
 * @param input - Ticket y arreglo de 1..3 tramos de pago.
 * @param nowIso - Marca temporal ISO-8601 UTC.
 * @throws {AppError} `TICKET_NOT_EDITABLE`, `EMPTY_TICKET`, `INVALID_AMOUNT` o `INSUFFICIENT_STOCK`.
 */
export async function executeTicketConfirmation(
  tx: IDatabaseTransaction,
  input: ConfirmTicketInput,
  nowIso: string,
): Promise<void> {
  await requireDraftTicketRow(tx, input.ticketId);
  const liveItems = await tx.query<LiveDraftItemRow>(
    `SELECT ti.id AS ticket_item_id, ti.variant_id, ti.quantity,
            pv.stock, pv.label AS variant_label, pv.price_cents, pv.cost_cents,
            p.name AS product_name
     FROM ticket_items ti
     JOIN product_variants pv ON pv.id = ti.variant_id
     JOIN products p ON p.id = pv.product_id
     WHERE ti.ticket_id = ?`,
    [input.ticketId],
  );
  if (liveItems.length === 0) {
    throw new AppError('EMPTY_TICKET', 'No es posible confirmar un ticket sin artículos.');
  }

  const liveSubtotalCents = liveItems.reduce(
    (sum, item) => sum + item.price_cents * item.quantity,
    0,
  );
  const discountRows = await tx.query<TicketDiscountDbRow>(
    'SELECT * FROM ticket_discounts WHERE ticket_id = ?',
    [input.ticketId],
  );
  const mappedDiscounts = discountRows.map(mapTicketDiscountRow);
  assertDiscountsWithinSubtotal(liveSubtotalCents, mappedDiscounts);

  const totalDiscountCents = mappedDiscounts.reduce(
    (sum, discount) => sum + discount.appliedAmountCents,
    0,
  );
  const grossTotalCents = liveSubtotalCents - totalDiscountCents;
  validateSplitPayments(grossTotalCents, input.payments);

  await freezePaymentLegs(tx, input.ticketId, input.payments, nowIso);

  for (const item of liveItems) {
    await tx.execute(
      `UPDATE ticket_items
       SET product_name_snapshot = ?, variant_label_snapshot = ?,
           unit_price_cents_snapshot = ?, unit_cost_cents_snapshot = ?
       WHERE id = ?`,
      [
        item.product_name,
        item.variant_label,
        item.price_cents,
        item.cost_cents,
        item.ticket_item_id,
      ],
    );

    const deducted = await tx.execute(
      'UPDATE product_variants SET stock = stock - ?, updated_at = ? WHERE id = ? AND stock >= ?',
      [item.quantity, nowIso, item.variant_id, item.quantity],
    );
    if (deducted.changes === 0) {
      throw new AppError(
        'INSUFFICIENT_STOCK',
        `Stock insuficiente para "${item.product_name}" (${item.variant_label}).`,
      );
    }

    await appendInventoryMovement(tx, {
      variantId: item.variant_id,
      movementType: 'ticket_sale',
      quantityDelta: -item.quantity,
      stockBefore: item.stock,
      stockAfter: item.stock - item.quantity,
      referenceType: 'ticket',
      referenceId: input.ticketId,
      reason: 'Confirmación de ticket',
      createdAt: nowIso,
    });
  }

  await tx.execute(
    `UPDATE tickets
     SET status = 'confirmed', confirmed_at = ?, notes = COALESCE(?, notes), updated_at = ?
     WHERE id = ? AND status = 'draft'`,
    [nowIso, input.notes ?? null, nowIso, input.ticketId],
  );
}
