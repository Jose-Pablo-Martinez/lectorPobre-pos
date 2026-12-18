/**
 * @file ticketCancellation.ts
 * @description Cancelación transaccional de tickets `'draft'` y `'confirmed'` decidiendo
 * explícitamente la devolución de piezas al inventario (`RF-14`).
 * @satisfies RF-14, RNF-06
 */
import { AppError } from '@/core/domain';
import type { IDatabaseTransaction } from '@/core/ports';
import { appendInventoryMovement } from './sequenceHelper';
import { type TicketDbRow, type TicketItemDbRow } from './ticketRowMappers';

/**
 * Cancela un ticket `'draft'` (liberando reserva virtual) o `'confirmed'` decidiendo
 * explícitamente si las piezas regresan a `product_variants.stock` (`RF-14`).
 *
 * @param tx - Transacción SQLite activa.
 * @param ticketId - Identificador del ticket.
 * @param restoreStock - `true` restaura inventario; `false` solo audita `ticket_cancel_no_restore`.
 * @param reason - Motivo opcional registrado en ticket y Kardex.
 * @param nowIso - Marca temporal ISO-8601 UTC.
 * @throws {AppError} `TICKET_NOT_EDITABLE` si el ticket no existe o ya estaba cancelado.
 */
export async function executeTicketCancellation(
  tx: IDatabaseTransaction,
  ticketId: string,
  restoreStock: boolean,
  reason: string | undefined,
  nowIso: string,
): Promise<void> {
  const rows = await tx.query<TicketDbRow>('SELECT * FROM tickets WHERE id = ?', [ticketId]);
  const ticket = rows[0];
  if (!ticket || ticket.status === 'cancelled') {
    throw new AppError('TICKET_NOT_EDITABLE', 'El ticket no existe o ya se encuentra cancelado.');
  }

  if (ticket.status === 'draft') {
    await tx.execute(
      `UPDATE tickets
       SET status = 'cancelled', cancelled_at = ?, stock_restored_on_cancel = NULL,
           cancel_reason = ?, updated_at = ?
       WHERE id = ?`,
      [nowIso, reason ?? null, nowIso, ticketId],
    );
    return;
  }

  const items = await tx.query<TicketItemDbRow>('SELECT * FROM ticket_items WHERE ticket_id = ?', [
    ticketId,
  ]);
  for (const item of items) {
    const stockRows = await tx.query<{ readonly stock: number }>(
      'SELECT stock FROM product_variants WHERE id = ?',
      [item.variant_id],
    );
    const stockBefore = stockRows[0]!.stock;
    const movementType = restoreStock ? 'ticket_cancel_restore' : 'ticket_cancel_no_restore';
    const delta = restoreStock ? item.quantity : 0;
    const stockAfter = stockBefore + delta;

    if (restoreStock) {
      await tx.execute(
        'UPDATE product_variants SET stock = stock + ?, updated_at = ? WHERE id = ?',
        [item.quantity, nowIso, item.variant_id],
      );
    }
    await appendInventoryMovement(tx, {
      variantId: item.variant_id,
      movementType,
      quantityDelta: delta,
      stockBefore,
      stockAfter,
      referenceType: 'ticket',
      referenceId: ticketId,
      reason: reason ?? 'Cancelación de ticket confirmado',
      createdAt: nowIso,
    });
  }

  await tx.execute(
    `UPDATE tickets
     SET status = 'cancelled', cancelled_at = ?, stock_restored_on_cancel = ?,
         cancel_reason = ?, updated_at = ?
     WHERE id = ?`,
    [nowIso, restoreStock ? 1 : 0, reason ?? null, nowIso, ticketId],
  );
}
