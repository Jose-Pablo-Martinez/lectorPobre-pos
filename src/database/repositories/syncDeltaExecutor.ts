/**
 * @file syncDeltaExecutor.ts
 * @description Ejecutor transaccional 3FN para importaciones CSV en modo `delta` (`+N`/`-N`)
 * con guardia atómica `stock + delta >= 0`, Kardex `csv_import` y Nota de Entrada `ENT-` opcional.
 * @satisfies RF-03, RF-28, RNF-05, RNF-08
 */
import { AppError } from '@/core/domain';
import type { CsvDeltaRow, CsvImportPlan } from '@/core/domain';
import type { IDatabaseTransaction } from '@/core/ports';
import { MAX_VARIANT_STOCK } from '@/core/services/stockRules';
import { type InventoryNoteLineInput, recordEntryNoteInTx } from './inventoryNoteOps';
import { appendInventoryMovement } from './sequenceHelper';
import type { SyncLogRecord } from './syncRowMappers';

export type InsertSyncLogInput = Pick<
  SyncLogRecord,
  | 'id'
  | 'direction'
  | 'mode'
  | 'fileName'
  | 'fileSha256'
  | 'rowsTotal'
  | 'rowsCreated'
  | 'rowsUpdated'
  | 'rowsSkipped'
  | 'rowsFailed'
  | 'status'
  | 'createdAt'
>;

export async function insertSyncLogInTx(
  tx: IDatabaseTransaction,
  params: InsertSyncLogInput,
): Promise<void> {
  await tx.execute(
    `INSERT INTO sync_logs (
      id, direction, mode, file_name, file_sha256, idempotency_key,
      rows_total, rows_created, rows_updated, rows_skipped, rows_failed, status, summary_json, created_at
    ) VALUES (?, ?, ?, ?, ?, NULL, ?, ?, ?, ?, ?, ?, NULL, ?)`,
    [
      params.id,
      params.direction,
      params.mode,
      params.fileName,
      params.fileSha256,
      params.rowsTotal,
      params.rowsCreated,
      params.rowsUpdated,
      params.rowsSkipped,
      params.rowsFailed,
      params.status,
      params.createdAt,
    ],
  );
}

export function buildImportSyncLogEntry(
  syncLogId: string,
  mode: 'set' | 'delta',
  plan: CsvImportPlan,
  options: { readonly fileName: string; readonly fileSha256?: string | null },
  nowIso: string,
): InsertSyncLogInput {
  return {
    id: syncLogId,
    direction: 'import',
    mode,
    fileName: options.fileName,
    fileSha256: options.fileSha256 ?? null,
    rowsTotal: plan.totalRows,
    rowsCreated: 0,
    rowsUpdated: 0,
    rowsSkipped: 0,
    rowsFailed: plan.errorCount,
    status: plan.errorCount > 0 ? 'partial' : 'success',
    createdAt: nowIso,
  };
}

export interface DeltaSyncExecutionResult {
  readonly updatedCount: number;
  readonly entryNoteId: string | null;
}

function formatDeltaReason(row: CsvDeltaRow): string {
  if (row.reason) {
    return row.reason;
  }
  const signedDelta = row.delta > 0 ? `+${row.delta}` : String(row.delta);
  return `Ajuste CSV delta (${signedDelta})`;
}

async function resolveDeltaTargetVariant(
  tx: IDatabaseTransaction,
  row: CsvDeltaRow,
): Promise<{ readonly id: string; readonly stock: number } | null> {
  if (row.sanityId) {
    const rows = await tx.query<{ readonly id: string; readonly stock: number }>(
      `SELECT pv.id, pv.stock
       FROM product_variants pv
       JOIN products p ON p.id = pv.product_id
       WHERE p.sanity_id = ? AND COALESCE(pv.sanity_variant_key, '') = COALESCE(?, '')
       LIMIT 1`,
      [row.sanityId, row.variantKey],
    );
    if (rows[0]) {
      return rows[0];
    }
  }
  if (row.sku) {
    const rows = await tx.query<{ readonly id: string; readonly stock: number }>(
      'SELECT id, stock FROM product_variants WHERE upper(trim(sku)) = upper(trim(?)) LIMIT 1',
      [row.sku],
    );
    return rows[0] ?? null;
  }
  return null;
}

/**
 * Aplica atómicamente los deltas de inventario dentro de `BEGIN IMMEDIATE` y opcionalmente
 * genera una Nota de Entrada `ENT-` referenciada sin duplicar la suma de existencias.
 */
export async function executeCsvDeltaImportInTx(
  tx: IDatabaseTransaction,
  plan: CsvImportPlan,
  options: {
    readonly syncLogId: string;
    readonly createEntryNote: boolean;
    readonly entryNoteNotes: string | null;
  },
  nowIso: string,
): Promise<DeltaSyncExecutionResult> {
  const positiveEntryItems: InventoryNoteLineInput[] = [];
  let updatedCount = 0;

  for (const row of plan.deltaRows) {
    const target = await resolveDeltaTargetVariant(tx, row);
    if (!target) {
      throw new AppError(
        'VARIANT_NOT_FOUND',
        `No se encontró variante para aplicar delta en fila ${row.rowNumber}.`,
      );
    }
    const nextStock = target.stock + row.delta;
    if (nextStock > MAX_VARIANT_STOCK) {
      throw new AppError(
        'INVALID_AMOUNT',
        `El ajuste delta en fila ${row.rowNumber} supera ${MAX_VARIANT_STOCK} unidades.`,
      );
    }
    const updated = await tx.execute(
      'UPDATE product_variants SET stock = stock + ?, updated_at = ? WHERE id = ? AND (stock + ?) >= 0',
      [row.delta, nowIso, target.id, row.delta],
    );
    if (updated.changes === 0) {
      throw new AppError(
        'INSUFFICIENT_STOCK',
        `El ajuste delta (${row.delta}) dejaría existencias negativas en la fila ${row.rowNumber}.`,
      );
    }
    await appendInventoryMovement(tx, {
      variantId: target.id,
      movementType: 'csv_import',
      quantityDelta: row.delta,
      stockBefore: target.stock,
      stockAfter: nextStock,
      referenceType: 'sync_log',
      referenceId: options.syncLogId,
      reason: formatDeltaReason(row),
      createdAt: nowIso,
    });
    updatedCount += 1;
    if (row.delta > 0) {
      positiveEntryItems.push({ variantId: target.id, quantity: row.delta });
    }
  }

  let entryNoteId: string | null = null;
  if (options.createEntryNote && positiveEntryItems.length > 0) {
    entryNoteId = await recordEntryNoteInTx(tx, {
      items: positiveEntryItems,
      source: 'csv_delta',
      syncLogId: options.syncLogId,
      notes: options.entryNoteNotes ?? 'Entrada rápida generada desde CSV delta',
      nowIso,
      applyStockDelta: false,
    });
  }

  return { updatedCount, entryNoteId };
}
