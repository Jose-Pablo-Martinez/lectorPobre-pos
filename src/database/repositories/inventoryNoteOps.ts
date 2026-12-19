/**
 * @file inventoryNoteOps.ts
 * @description Helpers transaccionales compartidos para notas de entrada (`ENT-`), remisiones a
 * terceros (`REM-`), validación de saldo en consignación e hidratación compatible con PDF.
 * @satisfies RF-28, RF-29, RF-30, RF-31, RNF-06
 */
import { AppError } from '@/core/domain';
import type {
  InventoryNoteSource,
  InventoryNoteType,
  PaymentMethodCode,
  WholesalePaymentStatus,
} from '@/core/domain';
import type { IDatabaseAdapter, IDatabaseTransaction } from '@/core/ports';
import type { InventoryNotePdfDetail } from '@/core/services/inventoryNotePdfBuilder';
import { assertNonNegativeInt, assertPositiveInt } from '@/core/services/money';
import {
  type InventoryNoteDbRow,
  type InventoryNoteItemDbRow,
  type PartnerLocationDbRow,
  mapInventoryNoteItemRow,
  mapInventoryNoteRow,
} from './partnerRowMappers';
import {
  FOLIO_SETTING_KEYS,
  appendInventoryMovement,
  assertStockWithinMax,
  generateEntityId,
  nextMonotonicFolio,
} from './sequenceHelper';

/** Renglón de entrada para registrar altas o movimientos con aliados comerciales. */
export interface InventoryNoteLineInput {
  readonly variantId: string;
  readonly quantity: number;
  readonly unitPriceCentsOverride?: number;
}

export interface VariantNoteSnapshotRow {
  readonly id: string;
  readonly stock: number;
  readonly price_cents: number;
  readonly cost_cents: number;
  readonly sku: string | null;
  readonly variant_label: string;
  readonly product_name: string;
}

export interface PersistNoteParams {
  readonly noteId: string;
  readonly folio: string;
  readonly noteType: InventoryNoteType;
  readonly partnerId: string | null;
  readonly source: InventoryNoteSource;
  readonly syncLogId: string | null;
  readonly paymentMethodCode: PaymentMethodCode | null;
  readonly paymentStatus: WholesalePaymentStatus;
  readonly paidAt: string | null;
  readonly notes: string | null;
  readonly nowIso: string;
}

/** Valida que la nota contenga renglones positivos únicos en `variantId`. */
export function validateNoteItems(items: readonly InventoryNoteLineInput[]): void {
  if (items.length === 0) {
    throw new AppError(
      'EMPTY_INVENTORY_NOTE',
      'La nota de inventario debe contener al menos un artículo.',
    );
  }
  const seen = new Set<string>();
  for (const item of items) {
    if (seen.has(item.variantId)) {
      throw new AppError(
        'INVALID_AMOUNT',
        `La variante "${item.variantId}" está duplicada en la nota.`,
      );
    }
    seen.add(item.variantId);
    assertPositiveInt(item.quantity, 'La cantidad del renglón');
    if (item.unitPriceCentsOverride !== undefined) {
      assertNonNegativeInt(item.unitPriceCentsOverride, 'El precio unitario');
    }
  }
}

/** Carga datos vigentes de variante + producto padre para congelar snapshots en `inventory_note_items`. */
export async function loadVariantSnapshotForNote(
  tx: IDatabaseTransaction,
  variantId: string,
): Promise<VariantNoteSnapshotRow> {
  const rows = await tx.query<VariantNoteSnapshotRow>(
    `SELECT pv.id, pv.stock, pv.price_cents, pv.cost_cents, pv.sku,
            pv.label AS variant_label, p.name AS product_name
     FROM product_variants pv
     JOIN products p ON p.id = pv.product_id
     WHERE pv.id = ?`,
    [variantId],
  );
  const snapshot = rows[0];
  if (!snapshot) {
    throw new AppError('VARIANT_NOT_FOUND', `No existe la variante "${variantId}".`);
  }
  return snapshot;
}

/** Valida que el punto de venta tercero exista y permanezca activo en catálogo de aliados. */
export async function requireActivePartnerRow(
  tx: IDatabaseTransaction,
  partnerId: string,
): Promise<PartnerLocationDbRow> {
  const rows = await tx.query<PartnerLocationDbRow>(
    'SELECT * FROM partner_locations WHERE id = ? AND is_active = 1',
    [partnerId],
  );
  const partner = rows[0];
  if (!partner) {
    throw new AppError(
      'PARTNER_NOT_FOUND',
      `No existe o está inactivo el punto de venta tercero "${partnerId}".`,
    );
  }
  return partner;
}

/** Verifica que el código de método de pago exista y esté activo. */
export async function requireActivePaymentMethod(
  tx: Pick<IDatabaseAdapter, 'query'>,
  code: PaymentMethodCode,
): Promise<void> {
  const rows = await tx.query<{ readonly code: string }>(
    'SELECT code FROM payment_methods WHERE code = ? AND is_active = 1',
    [code],
  );
  if (!rows[0]) {
    throw new AppError('INVALID_AMOUNT', `El método de pago "${code}" no está activo.`);
  }
}

/** Inserta la cabecera de `inventory_notes` y un renglón congelado en `inventory_note_items`. */
export async function insertInventoryNoteHeader(
  tx: IDatabaseTransaction,
  params: PersistNoteParams,
): Promise<void> {
  await tx.execute(
    `INSERT INTO inventory_notes (
      id, folio, note_type, partner_id, source, sync_log_id, payment_method_code,
      payment_status, paid_at, notes, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      params.noteId,
      params.folio,
      params.noteType,
      params.partnerId,
      params.source,
      params.syncLogId,
      params.paymentMethodCode,
      params.paymentStatus,
      params.paidAt,
      params.notes,
      params.nowIso,
      params.nowIso,
    ],
  );
}

/** Inserta un renglón congelado en `inventory_note_items`. */
export async function insertInventoryNoteItemRow(
  tx: IDatabaseTransaction,
  noteId: string,
  snap: VariantNoteSnapshotRow,
  item: InventoryNoteLineInput,
): Promise<void> {
  const unitPriceCents = item.unitPriceCentsOverride ?? snap.price_cents;
  await tx.execute(
    `INSERT INTO inventory_note_items (
      id, note_id, variant_id, product_name_snapshot, variant_label_snapshot,
      sku_snapshot, quantity, unit_price_cents_snapshot, unit_cost_cents_snapshot
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      generateEntityId(),
      noteId,
      snap.id,
      snap.product_name,
      snap.variant_label,
      snap.sku,
      item.quantity,
      unitPriceCents,
      snap.cost_cents,
    ],
  );
}

/**
 * Registra una Nota de Entrada `ENT-` dentro de una transacción `BEGIN IMMEDIATE`.
 * Cuando `applyStockDelta` es `true` (captura manual), suma stock y escribe Kardex `'restock'`;
 * cuando es `false` (`csv_delta`), solo documenta la nota referenciando `syncLogId`.
 */
export async function recordEntryNoteInTx(
  tx: IDatabaseTransaction,
  options: {
    readonly items: readonly InventoryNoteLineInput[];
    readonly source: InventoryNoteSource;
    readonly syncLogId: string | null;
    readonly notes: string | null;
    readonly nowIso: string;
    readonly applyStockDelta: boolean;
  },
): Promise<string> {
  validateNoteItems(options.items);
  const noteId = generateEntityId();
  const folio = await nextMonotonicFolio(
    tx,
    FOLIO_SETTING_KEYS.inventoryNote,
    'ENT',
    options.nowIso,
  );
  await insertInventoryNoteHeader(tx, {
    noteId,
    folio,
    noteType: 'entry',
    partnerId: null,
    source: options.source,
    syncLogId: options.syncLogId,
    paymentMethodCode: null,
    paymentStatus: 'not_applicable',
    paidAt: null,
    notes: options.notes,
    nowIso: options.nowIso,
  });

  for (const item of options.items) {
    const snap = await loadVariantSnapshotForNote(tx, item.variantId);
    await insertInventoryNoteItemRow(tx, noteId, snap, item);
    if (!options.applyStockDelta) {
      continue;
    }
    const stockAfter = snap.stock + item.quantity;
    assertStockWithinMax(stockAfter);
    await tx.execute('UPDATE product_variants SET stock = stock + ?, updated_at = ? WHERE id = ?', [
      item.quantity,
      options.nowIso,
      snap.id,
    ]);
    await appendInventoryMovement(tx, {
      variantId: snap.id,
      movementType: 'restock',
      quantityDelta: item.quantity,
      stockBefore: snap.stock,
      stockAfter,
      referenceType: 'inventory_note',
      referenceId: noteId,
      reason: options.notes ?? `Entrada de mercancía ${folio}`,
      createdAt: options.nowIso,
    });
  }
  return noteId;
}

/** Hidrata cabecera, aliado opcional y renglones congelados lista para generar PDF `ENT-`/`REM-`. */
export async function hydrateInventoryNoteDetail(
  db: Pick<IDatabaseAdapter, 'query'>,
  noteId: string,
): Promise<InventoryNotePdfDetail | null> {
  const noteRows = await db.query<InventoryNoteDbRow>(
    'SELECT * FROM inventory_notes WHERE id = ?',
    [noteId],
  );
  const noteRow = noteRows[0];
  if (!noteRow) {
    return null;
  }
  const [itemRows, partnerRows] = await Promise.all([
    db.query<InventoryNoteItemDbRow>(
      'SELECT * FROM inventory_note_items WHERE note_id = ? ORDER BY id ASC',
      [noteId],
    ),
    noteRow.partner_id
      ? db.query<Pick<PartnerLocationDbRow, 'name' | 'business_model'>>(
          'SELECT name, business_model FROM partner_locations WHERE id = ?',
          [noteRow.partner_id],
        )
      : Promise.resolve([]),
  ]);

  const partnerRow = partnerRows[0];
  return {
    note: mapInventoryNoteRow(noteRow),
    partner: partnerRow
      ? { name: partnerRow.name, businessModel: partnerRow.business_model }
      : null,
    items: itemRows.map(mapInventoryNoteItemRow),
  };
}
