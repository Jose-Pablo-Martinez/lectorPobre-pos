/**
 * @file syncSetExecutor.ts
 * @description Ejecutor transaccional 3FN para aplicar planes Dry-Run CSV en modo `set`
 * (`web_sync`), delegando taxonomía a `syncTaxonomyOps.ts` e insertando/actualizando variantes.
 * @satisfies RF-03, RNF-03, RNF-08
 */
import type { CsvImportPlan, CsvPreviewRow, CsvStockRow } from '@/core/domain';
import type { IDatabaseTransaction } from '@/core/ports';
import { replaceVariantAttributes } from './productHydrator';
import { appendInventoryMovement, generateEntityId } from './sequenceHelper';
import { ensureParentProductFromGroup } from './syncTaxonomyOps';

export interface SetSyncExecutionStats {
  readonly createdVariants: number;
  readonly updatedVariants: number;
  readonly skippedRows: number;
}

async function insertImportedVariant(
  tx: IDatabaseTransaction,
  params: {
    readonly productId: string;
    readonly row: CsvStockRow;
    readonly isDefault: boolean;
    readonly sortOrder: number;
    readonly syncLogId: string;
    readonly nowIso: string;
  },
): Promise<void> {
  const { productId, row, isDefault, sortOrder, syncLogId, nowIso } = params;
  const variantId = generateEntityId();
  const label = row.variantLabel?.trim() || 'Estándar';

  await tx.execute(
    `INSERT INTO product_variants (
      id, product_id, sanity_variant_key, sku, label, is_default, stock,
      price_cents, cost_cents, is_active, low_stock_threshold, remote_image_url,
      local_image_path, sort_order, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?, NULL, ?, NULL, ?, ?, ?)`,
    [
      variantId,
      productId,
      row.variantKey,
      row.sku,
      label,
      isDefault ? 1 : 0,
      row.stock,
      row.priceCents,
      row.isActive ? 1 : 0,
      row.variantRemoteImageUrl,
      sortOrder,
      nowIso,
      nowIso,
    ],
  );
  if (row.attributes.length > 0) {
    await replaceVariantAttributes(tx, variantId, row.attributes);
  }
  if (row.stock > 0) {
    await appendInventoryMovement(tx, {
      variantId,
      movementType: 'csv_import',
      quantityDelta: row.stock,
      stockBefore: 0,
      stockAfter: row.stock,
      referenceType: 'sync_log',
      referenceId: syncLogId,
      reason: 'Alta inicial por importación CSV set',
      createdAt: nowIso,
    });
  }
}

async function applyVariantUpdateRow(
  tx: IDatabaseTransaction,
  params: {
    readonly variantId: string;
    readonly row: CsvStockRow;
    readonly adoptCsvStock: boolean;
    readonly syncLogId: string;
    readonly nowIso: string;
    readonly updatedParents: Set<string>;
  },
): Promise<void> {
  const { variantId, row, adoptCsvStock, syncLogId, nowIso, updatedParents } = params;
  const rows = await tx.query<{
    readonly product_id: string;
    readonly stock: number;
  }>('SELECT product_id, stock FROM product_variants WHERE id = ?', [variantId]);
  const current = rows[0]!;

  if (!updatedParents.has(current.product_id)) {
    updatedParents.add(current.product_id);
    await tx.execute(
      `UPDATE products
       SET name = COALESCE(NULLIF(?, ''), name),
           slug = COALESCE(?, slug),
           remote_image_url = COALESCE(?, remote_image_url),
           is_active = ?,
           updated_at = ?
       WHERE id = ?`,
      [row.name, row.slug, row.remoteImageUrl, row.isActive ? 1 : 0, nowIso, current.product_id],
    );
  }

  const nextStock = adoptCsvStock ? row.stock : current.stock;
  await tx.execute(
    `UPDATE product_variants
     SET label = COALESCE(NULLIF(?, ''), label),
         sku = COALESCE(?, sku),
         stock = ?,
         price_cents = ?,
         is_active = ?,
         remote_image_url = COALESCE(?, remote_image_url),
         updated_at = ?
     WHERE id = ?`,
    [
      row.variantLabel?.trim() ?? '',
      row.sku,
      nextStock,
      row.priceCents,
      row.isActive ? 1 : 0,
      row.variantRemoteImageUrl,
      nowIso,
      variantId,
    ],
  );
  if (row.attributes.length > 0) {
    await replaceVariantAttributes(tx, variantId, row.attributes);
  }
  if (adoptCsvStock && nextStock !== current.stock) {
    await appendInventoryMovement(tx, {
      variantId,
      movementType: 'csv_import',
      quantityDelta: nextStock - current.stock,
      stockBefore: current.stock,
      stockAfter: nextStock,
      referenceType: 'sync_log',
      referenceId: syncLogId,
      reason: 'Actualización de stock por CSV set',
      createdAt: nowIso,
    });
  }
}

function groupRowsBySanityId(
  previews: readonly CsvPreviewRow[],
  rowsByNumber: ReadonlyMap<number, CsvStockRow>,
): ReadonlyMap<string, readonly CsvStockRow[]> {
  const groups = new Map<string, CsvStockRow[]>();
  for (const preview of previews) {
    if (preview.action !== 'create_web_sync') {
      continue;
    }
    const row = rowsByNumber.get(preview.rowNumber)!;
    const list = groups.get(row.sanityId);
    if (list) {
      list.push(row);
    } else {
      groups.set(row.sanityId, [row]);
    }
  }
  return groups;
}

/**
 * Ejecuta en transacción `BEGIN IMMEDIATE` las altas `web_sync` agrupadas por `sanity_id`
 * y las actualizaciones de variantes marcadas en el plan Dry-Run `set`.
 */
export async function executeCsvSetImportInTx(
  tx: IDatabaseTransaction,
  plan: CsvImportPlan,
  options: { readonly adoptCsvStock: boolean; readonly syncLogId: string },
  nowIso: string,
): Promise<SetSyncExecutionStats> {
  const rowsByNumber = new Map(plan.setRows.map((row) => [row.rowNumber, row]));
  const createGroups = groupRowsBySanityId(plan.previewRows, rowsByNumber);
  const categoryCache = new Map<string, string>();
  const updatedParents = new Set<string>();
  let createdVariants = 0;
  let updatedVariants = 0;

  for (const groupRows of createGroups.values()) {
    const parent = await ensureParentProductFromGroup(tx, groupRows, categoryCache, nowIso);
    for (const [idx, row] of groupRows.entries()) {
      const isDefault = !parent.hasDefaultVariant && idx === 0;
      await insertImportedVariant(tx, {
        productId: parent.productId,
        row,
        isDefault,
        sortOrder: idx,
        syncLogId: options.syncLogId,
        nowIso,
      });
      createdVariants += 1;
    }
  }

  for (const preview of plan.previewRows) {
    if (preview.action !== 'update' || !preview.matchedVariantId) {
      continue;
    }
    const row = rowsByNumber.get(preview.rowNumber)!;
    await applyVariantUpdateRow(tx, {
      variantId: preview.matchedVariantId,
      row,
      adoptCsvStock: options.adoptCsvStock,
      syncLogId: options.syncLogId,
      nowIso,
      updatedParents,
    });
    updatedVariants += 1;
  }

  const skippedRows = plan.previewRows.filter(
    (row) => row.action === 'unchanged' || row.action === 'error',
  ).length;
  return { createdVariants, updatedVariants, skippedRows };
}
