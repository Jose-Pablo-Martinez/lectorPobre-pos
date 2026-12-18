/**
 * @file inventoryNoteRepository.ts
 * @description Repositorio ACID del libro cronológico independiente de Notas de Entrada (`ENT-`)
 * y movimientos con terceros (`REM-`: consignación salida/devolución y compra en firme), totalmente
 * aislado de `work_sessions` y `session_cuts`.
 * @satisfies RF-28, RF-29, RF-30, RF-31, RNF-05, RNF-06
 */
import { AppError } from '@/core/domain';
import type { InventoryNote, PaymentMethodCode } from '@/core/domain';
import type { IClock, IDatabaseAdapter } from '@/core/ports';
import type { InventoryNotePdfDetail } from '@/core/services/inventoryNotePdfBuilder';
import { validateConsignmentBalance } from '@/core/services/stockRules';
import {
  hydrateInventoryNoteDetail,
  loadVariantSnapshotForNote,
  recordEntryNoteInTx,
  requireActivePaymentMethod,
  validateNoteItems,
} from './inventoryNoteOps';
import type {
  CreateEntryNoteInput,
  CreatePartnerDispatchNoteInput,
  CreatePartnerReturnNoteInput,
  ListInventoryNotesFilter,
} from './inventoryNoteTypes';
import { resolveDispatchPaymentFields, runPartnerRemisionInTx } from './partnerNoteExecutor';
import { type InventoryNoteDbRow, mapInventoryNoteRow } from './partnerRowMappers';
import { assertStockWithinMax, generateEntityId } from './sequenceHelper';

export type { InventoryNoteLineInput } from './inventoryNoteOps';
export type {
  CreateEntryNoteInput,
  CreatePartnerDispatchNoteInput,
  CreatePartnerReturnNoteInput,
  ListInventoryNotesFilter,
} from './inventoryNoteTypes';

/**
 * Crea el repositorio parametrizado para Notas de Entrada (`ENT-`) y Remisiones a Terceros (`REM-`).
 *
 * @param db - Adaptador SQLite activo.
 * @param clock - Reloj UTC inyectable.
 * @returns Operaciones ACID y reportes cronológicos del libro de entradas/terceros.
 * @satisfies RF-28, RF-29, RF-30, RF-31
 */
export function createInventoryNoteRepository(db: IDatabaseAdapter, clock: IClock) {
  function getInventoryNoteDetail(noteId: string): Promise<InventoryNotePdfDetail | null> {
    return hydrateInventoryNoteDetail(db, noteId);
  }

  async function createEntryNote(input: CreateEntryNoteInput): Promise<InventoryNotePdfDetail> {
    const nowIso = clock.nowIso();
    const noteId = await db.runTransaction((tx) =>
      recordEntryNoteInTx(tx, {
        items: input.items,
        source: 'manual',
        syncLogId: null,
        notes: input.notes?.trim() || null,
        nowIso,
        applyStockDelta: true,
      }),
    );
    const detail = await getInventoryNoteDetail(noteId);
    return detail!;
  }

  async function createPartnerDispatchNote(
    input: CreatePartnerDispatchNoteInput,
  ): Promise<InventoryNotePdfDetail> {
    validateNoteItems(input.items);
    const nowIso = clock.nowIso();
    const noteId = generateEntityId();
    const cleanNotes = input.notes?.trim() || null;

    await db.runTransaction(async (tx) => {
      const payment = await resolveDispatchPaymentFields(tx, input, nowIso);
      await runPartnerRemisionInTx(tx, {
        noteId,
        noteType: input.noteType,
        partnerId: input.partnerId,
        items: input.items,
        payment,
        notes: cleanNotes,
        nowIso,
        applyItemStock: async (item, partnerName, folio) => {
          const snap = await loadVariantSnapshotForNote(tx, item.variantId);
          const debited = await tx.execute(
            'UPDATE product_variants SET stock = stock - ?, updated_at = ? WHERE id = ? AND stock >= ?',
            [item.quantity, nowIso, snap.id, item.quantity],
          );
          if (debited.changes === 0) {
            throw new AppError(
              'INSUFFICIENT_STOCK',
              `Stock insuficiente en "${snap.product_name}" para enviar ${item.quantity} piezas.`,
            );
          }
          return {
            delta: -item.quantity,
            before: snap.stock,
            reason: cleanNotes ?? `Envío ${folio} a ${partnerName}`,
          };
        },
      });
    });

    const detail = await getInventoryNoteDetail(noteId);
    return detail!;
  }

  async function createPartnerReturnNote(
    input: CreatePartnerReturnNoteInput,
  ): Promise<InventoryNotePdfDetail> {
    validateNoteItems(input.items);
    const nowIso = clock.nowIso();
    const noteId = generateEntityId();
    const cleanNotes = input.notes?.trim() || null;

    await db.runTransaction((tx) =>
      runPartnerRemisionInTx(tx, {
        noteId,
        noteType: 'partner_consignment_return',
        partnerId: input.partnerId,
        items: input.items,
        payment: { paymentStatus: 'not_applicable', paymentMethodCode: null, paidAt: null },
        notes: cleanNotes,
        nowIso,
        applyItemStock: async (item, partnerName, folio) => {
          const balanceRows = await tx.query<{ readonly current_consignment_stock: number }>(
            'SELECT current_consignment_stock FROM v_partner_consignment_stock WHERE partner_id = ? AND variant_id = ?',
            [input.partnerId, item.variantId],
          );
          validateConsignmentBalance(balanceRows[0]?.current_consignment_stock ?? 0, item.quantity);
          const snap = await loadVariantSnapshotForNote(tx, item.variantId);
          assertStockWithinMax(snap.stock + item.quantity);
          await tx.execute(
            'UPDATE product_variants SET stock = stock + ?, updated_at = ? WHERE id = ?',
            [item.quantity, nowIso, snap.id],
          );
          return {
            delta: item.quantity,
            before: snap.stock,
            reason: cleanNotes ?? `Devolución ${folio} de ${partnerName}`,
          };
        },
      }),
    );

    const detail = await getInventoryNoteDetail(noteId);
    return detail!;
  }

  async function markWholesaleNotePaid(
    noteId: string,
    paymentMethodCode: PaymentMethodCode,
  ): Promise<InventoryNotePdfDetail> {
    const nowIso = clock.nowIso();
    await db.runTransaction(async (tx) => {
      await requireActivePaymentMethod(tx, paymentMethodCode);
      const updated = await tx.execute(
        `UPDATE inventory_notes
         SET payment_status = 'paid', payment_method_code = ?, paid_at = ?, updated_at = ?
         WHERE id = ? AND note_type = 'partner_wholesale_out' AND payment_status = 'pending'`,
        [paymentMethodCode, nowIso, nowIso, noteId],
      );
      if (updated.changes === 0) {
        throw new AppError(
          'INVALID_AMOUNT',
          'La nota indicada no es una compra en firme pendiente de cobro.',
        );
      }
    });
    const detail = await getInventoryNoteDetail(noteId);
    return detail!;
  }

  async function listInventoryNotes(
    filters?: ListInventoryNotesFilter,
  ): Promise<readonly InventoryNote[]> {
    const conditions: string[] = [];
    const params: unknown[] = [];

    if (filters?.noteType) {
      conditions.push('note_type = ?');
      params.push(filters.noteType);
    }
    if (filters?.partnerId) {
      conditions.push('partner_id = ?');
      params.push(filters.partnerId);
    }
    if (filters?.fromIso) {
      conditions.push('created_at >= ?');
      params.push(filters.fromIso);
    }
    if (filters?.toIso) {
      conditions.push('created_at <= ?');
      params.push(filters.toIso);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const rows = await db.query<InventoryNoteDbRow>(
      `SELECT * FROM inventory_notes ${whereClause} ORDER BY created_at DESC, id DESC`,
      params,
    );
    return rows.map(mapInventoryNoteRow);
  }

  return {
    createEntryNote,
    createPartnerDispatchNote,
    createPartnerReturnNote,
    markWholesaleNotePaid,
    listInventoryNotes,
    getInventoryNoteDetail,
  };
}
