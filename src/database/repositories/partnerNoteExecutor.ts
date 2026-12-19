/**
 * @file partnerNoteExecutor.ts
 * @description Ejecutor transaccional de remisiones con aliados terceros (`REM-`: consignación,
 * devolución y compra en firme) separado de `inventoryNoteRepository.ts` por cohesión y tamaño.
 * @satisfies RF-29, RF-30, RNF-05, RNF-06
 */
import { AppError } from '@/core/domain';
import type { InventoryNoteType } from '@/core/domain';
import type { IDatabaseAdapter, IDatabaseTransaction } from '@/core/ports';
import {
  type InventoryNoteLineInput,
  insertInventoryNoteHeader,
  insertInventoryNoteItemRow,
  loadVariantSnapshotForNote,
  requireActivePartnerRow,
  requireActivePaymentMethod,
} from './inventoryNoteOps';
import type {
  CreatePartnerDispatchNoteInput,
  WholesalePaymentResolution,
} from './inventoryNoteTypes';
import { FOLIO_SETTING_KEYS, appendInventoryMovement, nextMonotonicFolio } from './sequenceHelper';

/** Resuelve el estado y método de pago inicial permitido según `noteType`. */
export async function resolveDispatchPaymentFields(
  db: Pick<IDatabaseAdapter, 'query'>,
  input: CreatePartnerDispatchNoteInput,
  nowIso: string,
): Promise<WholesalePaymentResolution> {
  if (input.noteType !== 'partner_wholesale_out') {
    return { paymentStatus: 'not_applicable', paymentMethodCode: null, paidAt: null };
  }
  if (input.paymentStatus === 'paid') {
    if (!input.paymentMethodCode) {
      throw new AppError(
        'INVALID_AMOUNT',
        'Una compra en firme pagada requiere especificar el método de pago.',
      );
    }
    await requireActivePaymentMethod(db, input.paymentMethodCode);
    return { paymentStatus: 'paid', paymentMethodCode: input.paymentMethodCode, paidAt: nowIso };
  }
  return { paymentStatus: 'pending', paymentMethodCode: null, paidAt: null };
}

/**
 * Ejecuta una nota de remisión a tercero (`REM-`) dentro de `BEGIN IMMEDIATE`, aplicando
 * validación de aliado activo, cabecera, ajuste por ítem y bitácora Kardex compartida.
 */
export async function runPartnerRemisionInTx(
  tx: IDatabaseTransaction,
  params: {
    readonly noteId: string;
    readonly noteType: Exclude<InventoryNoteType, 'entry'>;
    readonly partnerId: string;
    readonly items: readonly InventoryNoteLineInput[];
    readonly payment: WholesalePaymentResolution;
    readonly notes: string | null;
    readonly nowIso: string;
    readonly applyItemStock: (
      item: InventoryNoteLineInput,
      partnerName: string,
      folio: string,
    ) => Promise<{ readonly delta: number; readonly before: number; readonly reason: string }>;
  },
): Promise<void> {
  const partner = await requireActivePartnerRow(tx, params.partnerId);
  const folio = await nextMonotonicFolio(
    tx,
    FOLIO_SETTING_KEYS.inventoryNote,
    'REM',
    params.nowIso,
  );
  await insertInventoryNoteHeader(tx, {
    noteId: params.noteId,
    folio,
    noteType: params.noteType,
    partnerId: partner.id,
    source: 'manual',
    syncLogId: null,
    paymentMethodCode: params.payment.paymentMethodCode,
    paymentStatus: params.payment.paymentStatus,
    paidAt: params.payment.paidAt,
    notes: params.notes,
    nowIso: params.nowIso,
  });
  for (const item of params.items) {
    const snap = await loadVariantSnapshotForNote(tx, item.variantId);
    const stockUpdate = await params.applyItemStock(item, partner.name, folio);
    await insertInventoryNoteItemRow(tx, params.noteId, snap, item);
    await appendInventoryMovement(tx, {
      variantId: snap.id,
      movementType: params.noteType,
      quantityDelta: stockUpdate.delta,
      stockBefore: stockUpdate.before,
      stockAfter: stockUpdate.before + stockUpdate.delta,
      referenceType: 'inventory_note',
      referenceId: params.noteId,
      reason: stockUpdate.reason,
      createdAt: params.nowIso,
    });
  }
}
