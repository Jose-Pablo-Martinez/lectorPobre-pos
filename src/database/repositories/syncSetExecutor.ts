/**
 * @file syncSetExecutor.ts
 * @description Ejecutor transaccional 3FN para aplicar planes Dry-Run CSV en modo `set`
 * (`web_sync`), delegando taxonomía a `syncTaxonomyOps.ts` e insertando/actualizando variantes.
 * @satisfies RF-03, RNF-03, RNF-08
 */
import type { CsvImportPlan, CsvPreviewRow, CsvSetColumnFlags, CsvStockRow } from '@/core/domain';
import type { IDatabaseTransaction } from '@/core/ports';
import { areRemoteImageUrlsEquivalent, isCachedThumbnailPath } from '@/core/services/imageUrl';
import { replaceVariantAttributes } from './productHydrator';
import { appendInventoryMovement, generateEntityId } from './sequenceHelper';
import { ensureParentProductFromGroup, updateParentTaxonomyInTx } from './syncTaxonomyOps';

export interface SetSyncExecutionStats {
  readonly createdVariants: number;
  readonly updatedVariants: number;
  readonly skippedRows: number;
  readonly changedImageParentIds: readonly string[];
  readonly changedImageVariantIds: readonly string[];
  readonly obsoleteThumbnailPaths: readonly string[];
}

const DEFAULT_SET_COLUMN_FLAGS: CsvSetColumnFlags = {
  hasCategory: true,
  hasSubcategories: true,
  hasKeywords: true,
  hasParentImage: true,
  hasVariantImage: true,
  hasSlug: true,
  hasAttributes: true,
  hasActive: true,
};

interface UpdateVariantQueryRow {
  readonly product_id: string;
  readonly category_id: string;
  readonly parent_is_active: number;
  readonly parent_remote_image_url: string | null;
  readonly parent_local_image_path: string | null;
  readonly variant_remote_image_url: string | null;
  readonly variant_local_image_path: string | null;
  readonly stock: number;
}

function resolveNextImageColumns(
  currentRemote: string | null,
  currentLocal: string | null,
  incomingRemote: string | null,
  hasColumn: boolean,
): {
  readonly nextRemote: string | null;
  readonly nextLocal: string | null;
  readonly needsCacheRefresh: boolean;
  readonly obsoleteLocalPath: string | null;
} {
  if (!hasColumn || areRemoteImageUrlsEquivalent(currentRemote, incomingRemote)) {
    return {
      nextRemote: currentRemote,
      nextLocal: currentLocal,
      needsCacheRefresh: false,
      obsoleteLocalPath: null,
    };
  }
  const isCachedLocal = Boolean(currentLocal) && isCachedThumbnailPath(currentLocal);
  const shouldInvalidateLocal = !currentLocal || isCachedLocal;
  const nextLocal = shouldInvalidateLocal ? null : currentLocal;
  return {
    nextRemote: incomingRemote,
    nextLocal,
    needsCacheRefresh: incomingRemote !== null && nextLocal === null,
    obsoleteLocalPath: isCachedLocal ? currentLocal : null,
  };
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
): Promise<string> {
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
  return variantId;
}

async function computeParentActiveStates(
  tx: IDatabaseTransaction,
  previews: readonly CsvPreviewRow[],
  rowsByNumber: ReadonlyMap<number, CsvStockRow>,
): Promise<ReadonlyMap<string, boolean>> {
  const plannedActiveByVariant = new Map<string, boolean>();
  for (const preview of previews) {
    if (preview.action === 'update' && preview.matchedVariantId) {
      const row = rowsByNumber.get(preview.rowNumber)!;
      plannedActiveByVariant.set(preview.matchedVariantId, row.isActive);
    }
  }
  if (plannedActiveByVariant.size === 0) {
    return new Map();
  }
  const allVariants = await tx.query<{
    readonly id: string;
    readonly product_id: string;
    readonly is_active: number;
  }>('SELECT id, product_id, is_active FROM product_variants');

  const parentActive = new Map<string, boolean>();
  for (const variant of allVariants) {
    const effectiveActive =
      plannedActiveByVariant.get(variant.id) ?? variant.is_active === 1;
    if (effectiveActive) {
      parentActive.set(variant.product_id, true);
    } else if (!parentActive.has(variant.product_id)) {
      parentActive.set(variant.product_id, false);
    }
  }
  return parentActive;
}

async function updateParentRowInTx(
  tx: IDatabaseTransaction,
  current: UpdateVariantQueryRow,
  params: {
    readonly row: CsvStockRow;
    readonly flags: CsvSetColumnFlags;
    readonly categoryCache: Map<string, string>;
    readonly parentActiveById: ReadonlyMap<string, boolean>;
    readonly nowIso: string;
    readonly changedImageParentIds: Set<string>;
    readonly obsoleteThumbnailPaths: Set<string>;
  },
): Promise<void> {
  const {
    row,
    flags,
    categoryCache,
    parentActiveById,
    nowIso,
    changedImageParentIds,
    obsoleteThumbnailPaths,
  } = params;
  if (flags.hasCategory || flags.hasSubcategories || flags.hasKeywords) {
    await updateParentTaxonomyInTx(tx, {
      productId: current.product_id,
      currentCategoryId: current.category_id,
      row,
      flags,
      categoryCache,
      nowIso,
    });
  }
  const parentImg = resolveNextImageColumns(
    current.parent_remote_image_url,
    current.parent_local_image_path,
    row.remoteImageUrl,
    flags.hasParentImage,
  );
  if (parentImg.needsCacheRefresh) {
    changedImageParentIds.add(current.product_id);
  }
  if (parentImg.obsoleteLocalPath) {
    obsoleteThumbnailPaths.add(parentImg.obsoleteLocalPath);
  }
  const nextParentActive = flags.hasActive
    ? (parentActiveById.get(current.product_id) ?? row.isActive)
    : current.parent_is_active === 1;
  await tx.execute(
    `UPDATE products
     SET name = COALESCE(NULLIF(?, ''), name),
         slug = CASE WHEN ? = 1 THEN COALESCE(?, slug) ELSE slug END,
         remote_image_url = ?,
         local_image_path = ?,
         is_active = ?,
         updated_at = ?
     WHERE id = ?`,
    [
      row.name,
      flags.hasSlug ? 1 : 0,
      row.slug,
      parentImg.nextRemote,
      parentImg.nextLocal,
      nextParentActive ? 1 : 0,
      nowIso,
      current.product_id,
    ],
  );
}

async function applyVariantUpdateRow(
  tx: IDatabaseTransaction,
  params: {
    readonly variantId: string;
    readonly row: CsvStockRow;
    readonly adoptCsvStock: boolean;
    readonly syncLogId: string;
    readonly nowIso: string;
    readonly flags: CsvSetColumnFlags;
    readonly categoryCache: Map<string, string>;
    readonly updatedParents: Set<string>;
    readonly parentActiveById: ReadonlyMap<string, boolean>;
    readonly changedImageParentIds: Set<string>;
    readonly changedImageVariantIds: Set<string>;
    readonly obsoleteThumbnailPaths: Set<string>;
  },
): Promise<void> {
  const { variantId, row, adoptCsvStock, syncLogId, nowIso, flags, updatedParents } = params;
  const rows = await tx.query<UpdateVariantQueryRow>(
    `SELECT pv.product_id, p.category_id, p.is_active AS parent_is_active,
            p.remote_image_url AS parent_remote_image_url,
            p.local_image_path AS parent_local_image_path,
            pv.remote_image_url AS variant_remote_image_url,
            pv.local_image_path AS variant_local_image_path,
            pv.stock
     FROM product_variants pv
     JOIN products p ON p.id = pv.product_id
     WHERE pv.id = ?`,
    [variantId],
  );
  const current = rows[0]!;

  if (!updatedParents.has(current.product_id)) {
    updatedParents.add(current.product_id);
    await updateParentRowInTx(tx, current, params);
  }

  const variantImg = resolveNextImageColumns(
    current.variant_remote_image_url,
    current.variant_local_image_path,
    row.variantRemoteImageUrl,
    flags.hasVariantImage,
  );
  if (variantImg.needsCacheRefresh) {
    params.changedImageVariantIds.add(variantId);
  }
  if (variantImg.obsoleteLocalPath) {
    params.obsoleteThumbnailPaths.add(variantImg.obsoleteLocalPath);
  }
  const nextStock = adoptCsvStock ? row.stock : current.stock;
  await tx.execute(
    `UPDATE product_variants
     SET label = COALESCE(NULLIF(?, ''), label),
         sku = COALESCE(?, sku),
         stock = ?,
         price_cents = ?,
         is_active = ?,
         remote_image_url = ?,
         local_image_path = ?,
         updated_at = ?
     WHERE id = ?`,
    [
      row.variantLabel?.trim() ?? '',
      row.sku,
      nextStock,
      row.priceCents,
      row.isActive ? 1 : 0,
      variantImg.nextRemote,
      variantImg.nextLocal,
      nowIso,
      variantId,
    ],
  );
  if (flags.hasAttributes && row.attributes.length > 0) {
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
  const flags = plan.setColumnFlags ?? DEFAULT_SET_COLUMN_FLAGS;
  const rowsByNumber = new Map(plan.setRows.map((row) => [row.rowNumber, row]));
  const createGroups = groupRowsBySanityId(plan.previewRows, rowsByNumber);
  const categoryCache = new Map<string, string>();
  const updatedParents = new Set<string>();
  const changedImageParentIds = new Set<string>();
  const changedImageVariantIds = new Set<string>();
  const obsoleteThumbnailPaths = new Set<string>();
  const parentActiveById = flags.hasActive
    ? await computeParentActiveStates(tx, plan.previewRows, rowsByNumber)
    : new Map<string, boolean>();
  let createdVariants = 0;
  let updatedVariants = 0;

  for (const groupRows of createGroups.values()) {
    const parent = await ensureParentProductFromGroup(tx, groupRows, categoryCache, nowIso);
    const groupRemoteImage = groupRows[0]?.remoteImageUrl ?? null;
    if (groupRemoteImage) {
      // Si el padre ya existía sin URL remota, se completa al agregar nuevas variantes que la incluyen.
      await tx.execute(
        `UPDATE products
         SET remote_image_url = ?, updated_at = ?
         WHERE id = ? AND (remote_image_url IS NULL OR trim(remote_image_url) = '')`,
        [groupRemoteImage, nowIso, parent.productId],
      );
      changedImageParentIds.add(parent.productId);
    }
    for (const [idx, row] of groupRows.entries()) {
      const isDefault = !parent.hasDefaultVariant && idx === 0;
      const variantId = await insertImportedVariant(tx, {
        productId: parent.productId,
        row,
        isDefault,
        sortOrder: idx,
        syncLogId: options.syncLogId,
        nowIso,
      });
      if (row.variantRemoteImageUrl) {
        changedImageVariantIds.add(variantId);
      }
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
      flags,
      categoryCache,
      updatedParents,
      parentActiveById,
      changedImageParentIds,
      changedImageVariantIds,
      obsoleteThumbnailPaths,
    });
    updatedVariants += 1;
  }

  const skippedRows = plan.previewRows.filter(
    (row) => row.action === 'unchanged' || row.action === 'error',
  ).length;
  return {
    createdVariants,
    updatedVariants,
    skippedRows,
    changedImageParentIds: Array.from(changedImageParentIds),
    changedImageVariantIds: Array.from(changedImageVariantIds),
    obsoleteThumbnailPaths: Array.from(obsoleteThumbnailPaths),
  };
}
