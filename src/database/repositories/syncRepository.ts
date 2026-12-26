/**
 * @file syncRepository.ts
 * @description Repositorio 3FN ACID del puente bidireccional CSV `P6.5-C` v2 (`set` y `delta`
 * con Nota de Entrada `ENT-` opcional), exportación filtrada exclusivamente a `web_sync` y
 * bitácora de auditoría `sync_logs`.
 * @satisfies RF-03, RF-04, RF-28, RNF-03, RNF-05, RNF-08
 */
import { AppError } from '@/core/domain';
import type { CsvImportPlan, ProductScope } from '@/core/domain';
import type { IClock, IDatabaseAdapter } from '@/core/ports';
import type {
  CsvExportableVariantSource,
  ExistingCatalogVariantRef,
} from '@/core/services/csvCodec';
import { generateEntityId } from './sequenceHelper';
import { rethrowMappedSqliteError } from './sqliteErrorMapper';
import {
  buildImportSyncLogEntry,
  executeCsvDeltaImportInTx,
  insertSyncLogInTx,
} from './syncDeltaExecutor';
import { type SyncLogDbRow, type SyncLogRecord, mapSyncLogRow } from './syncRowMappers';
import { executeCsvSetImportInTx } from './syncSetExecutor';
import {
  type CachedThumbnailEntry,
  type PendingThumbnailTarget,
  type ThumbnailEntityScope,
  clearOrphanThumbnailPath,
  countPendingThumbnails,
  listCachedThumbnailEntries,
  listPendingThumbnailTargets,
  updateEntityLocalImagePath,
} from './thumbnailSyncOps';

export type { SyncLogRecord } from './syncRowMappers';
export type {
  CachedThumbnailEntry,
  PendingThumbnailTarget,
  ThumbnailEntityScope,
} from './thumbnailSyncOps';

interface CatalogVariantQueryRow {
  readonly variant_id: string;
  readonly product_id: string;
  readonly product_scope: ProductScope;
  readonly sanity_id: string | null;
  readonly sanity_variant_key: string | null;
  readonly sku: string | null;
  readonly name: string;
  readonly variant_label: string;
  readonly stock: number;
  readonly price_cents: number;
  readonly product_is_active: number;
  readonly variant_is_active: number;
  readonly parent_remote_image_url: string | null;
  readonly variant_remote_image_url: string | null;
  readonly parent_local_image_path: string | null;
  readonly variant_local_image_path: string | null;
  readonly category_name: string;
}

interface ProductSubcategoryNameRow {
  readonly product_id: string;
  readonly subcategory_name: string;
}

interface ProductKeywordRow {
  readonly product_id: string;
  readonly keyword: string;
}

function groupStringsByProduct(
  entries: readonly { readonly productId: string; readonly value: string }[],
): ReadonlyMap<string, readonly string[]> {
  const map = new Map<string, string[]>();
  for (const entry of entries) {
    const existing = map.get(entry.productId);
    if (existing) {
      existing.push(entry.value);
    } else {
      map.set(entry.productId, [entry.value]);
    }
  }
  return map;
}

interface ExportVariantQueryRow {
  readonly product_scope: ProductScope;
  readonly sanity_id: string;
  readonly slug: string | null;
  readonly parent_is_active: number;
  readonly sanity_variant_key: string | null;
  readonly sku: string | null;
  readonly stock: number;
  readonly price_cents: number;
  readonly variant_is_active: number;
  readonly updated_at: string;
}

export interface ApplyCsvSetOptions {
  readonly fileName: string;
  readonly adoptCsvStock?: boolean;
  readonly fileSha256?: string | null;
  readonly onObsoleteThumbnails?: (paths: readonly string[]) => void;
}

export interface ApplyCsvDeltaOptions {
  readonly fileName: string;
  readonly createEntryNote?: boolean;
  readonly entryNoteNotes?: string | null;
  readonly fileSha256?: string | null;
}

export interface ApplyCsvDeltaResult {
  readonly syncLog: SyncLogRecord;
  readonly entryNoteId: string | null;
}

/**
 * Crea el repositorio parametrizado de sincronización CSV v2 (`set` / `delta`) y exportación `P6.5-C`.
 *
 * @param db - Adaptador SQLite activo.
 * @param clock - Reloj UTC inyectable.
 * @returns Operaciones ACID de importación Dry-Run, consulta exportable `web_sync` y logs.
 * @satisfies RF-03, RF-04, RF-28, RNF-08
 */
export function createSyncRepository(db: IDatabaseAdapter, clock: IClock) {
  async function getSyncLogById(syncLogId: string): Promise<SyncLogRecord> {
    const rows = await db.query<SyncLogDbRow>('SELECT * FROM sync_logs WHERE id = ?', [syncLogId]);
    return mapSyncLogRow(rows[0]!);
  }

  async function listExistingCatalogForCsv(): Promise<readonly ExistingCatalogVariantRef[]> {
    const [rows, subcatRows, keywordRows] = await Promise.all([
      db.query<CatalogVariantQueryRow>(
        `SELECT pv.id AS variant_id, pv.product_id, p.product_scope, p.sanity_id,
                pv.sanity_variant_key, pv.sku, p.name, pv.label AS variant_label,
                pv.stock, pv.price_cents, p.is_active AS product_is_active,
                pv.is_active AS variant_is_active,
                p.remote_image_url AS parent_remote_image_url,
                pv.remote_image_url AS variant_remote_image_url,
                p.local_image_path AS parent_local_image_path,
                pv.local_image_path AS variant_local_image_path,
                c.name AS category_name
         FROM product_variants pv
         JOIN products p ON p.id = pv.product_id
         JOIN categories c ON c.id = p.category_id
         ORDER BY p.name ASC, pv.sort_order ASC`,
      ),
      db.query<ProductSubcategoryNameRow>(
        `SELECT ps.product_id, s.name AS subcategory_name
         FROM product_subcategories ps
         JOIN subcategories s ON s.id = ps.subcategory_id`,
      ),
      db.query<ProductKeywordRow>('SELECT product_id, keyword FROM product_keywords'),
    ]);
    const subcatsByProduct = groupStringsByProduct(
      subcatRows.map((entry) => ({ productId: entry.product_id, value: entry.subcategory_name })),
    );
    const keywordsByProduct = groupStringsByProduct(
      keywordRows.map((entry) => ({ productId: entry.product_id, value: entry.keyword })),
    );
    return rows.map((row) => ({
      variantId: row.variant_id,
      productId: row.product_id,
      productScope: row.product_scope,
      sanityId: row.sanity_id,
      sanityVariantKey: row.sanity_variant_key,
      sku: row.sku,
      name: row.name,
      variantLabel: row.variant_label,
      stock: row.stock,
      priceCents: row.price_cents,
      isActive: row.product_is_active === 1 && row.variant_is_active === 1,
      remoteImageUrl: row.parent_remote_image_url,
      variantRemoteImageUrl: row.variant_remote_image_url,
      categoryName: row.category_name,
      subcategoryNames: subcatsByProduct.get(row.product_id) ?? [],
      keywords: keywordsByProduct.get(row.product_id) ?? [],
      parentLocalImagePath: row.parent_local_image_path,
      variantLocalImagePath: row.variant_local_image_path,
    }));
  }

  async function applyCsvSetPlan(
    plan: CsvImportPlan,
    options: ApplyCsvSetOptions,
  ): Promise<SyncLogRecord> {
    if (plan.mode !== 'set') {
      throw new AppError('INVALID_CSV_FORMAT', 'Se esperaba un plan de importación en modo set.');
    }
    const syncLogId = generateEntityId();
    const nowIso = clock.nowIso();
    let obsoleteThumbnailPaths: readonly string[] = [];

    try {
      await db.runTransaction(async (tx) => {
        await insertSyncLogInTx(tx, buildImportSyncLogEntry(syncLogId, 'set', plan, options, nowIso));
        const stats = await executeCsvSetImportInTx(
          tx,
          plan,
          { adoptCsvStock: options.adoptCsvStock ?? true, syncLogId },
          nowIso,
        );
        obsoleteThumbnailPaths = stats.obsoleteThumbnailPaths;
        await tx.execute(
          'UPDATE sync_logs SET rows_created = ?, rows_updated = ?, rows_skipped = ? WHERE id = ?',
          [stats.createdVariants, stats.updatedVariants, stats.skippedRows, syncLogId],
        );
      });
    } catch (error) {
      rethrowMappedSqliteError(error);
    }

    if (obsoleteThumbnailPaths.length > 0) {
      options.onObsoleteThumbnails?.(obsoleteThumbnailPaths);
    }
    return getSyncLogById(syncLogId);
  }

  async function applyCsvDeltaPlan(
    plan: CsvImportPlan,
    options: ApplyCsvDeltaOptions,
  ): Promise<ApplyCsvDeltaResult> {
    if (plan.mode !== 'delta') {
      throw new AppError('INVALID_CSV_FORMAT', 'Se esperaba un plan de importación en modo delta.');
    }
    const syncLogId = generateEntityId();
    const nowIso = clock.nowIso();
    let entryNoteId: string | null = null;

    await db.runTransaction(async (tx) => {
      await insertSyncLogInTx(
        tx,
        buildImportSyncLogEntry(syncLogId, 'delta', plan, options, nowIso),
      );
      const result = await executeCsvDeltaImportInTx(
        tx,
        plan,
        {
          syncLogId,
          createEntryNote: options.createEntryNote ?? false,
          entryNoteNotes: options.entryNoteNotes?.trim() || null,
        },
        nowIso,
      );
      entryNoteId = result.entryNoteId;
      await tx.execute('UPDATE sync_logs SET rows_updated = ?, rows_skipped = ? WHERE id = ?', [
        result.updatedCount,
        plan.unchangedCount + plan.errorCount,
        syncLogId,
      ]);
    });

    return {
      syncLog: await getSyncLogById(syncLogId),
      entryNoteId,
    };
  }

  async function findWebExportableVariants(): Promise<readonly CsvExportableVariantSource[]> {
    const rows = await db.query<ExportVariantQueryRow>(
      `SELECT p.product_scope, p.sanity_id, p.slug, p.is_active AS parent_is_active,
              pv.sanity_variant_key, pv.sku, pv.stock, pv.price_cents,
              pv.is_active AS variant_is_active, pv.updated_at
       FROM product_variants pv
       JOIN products p ON p.id = pv.product_id
       WHERE p.product_scope = 'web_sync'
         AND p.sanity_id IS NOT NULL
         AND trim(p.sanity_id) != ''
       ORDER BY p.name ASC, pv.sort_order ASC, pv.label ASC`,
    );
    return rows.map((row) => ({
      product: {
        productScope: row.product_scope,
        sanityId: row.sanity_id,
        slug: row.slug,
        isActive: row.parent_is_active === 1,
      },
      variant: {
        sanityVariantKey: row.sanity_variant_key,
        sku: row.sku,
        stock: row.stock,
        priceCents: row.price_cents,
        isActive: row.variant_is_active === 1,
        updatedAt: row.updated_at,
      },
    }));
  }

  async function insertStandaloneSyncLog(
    entry: Omit<
      Parameters<typeof insertSyncLogInTx>[1],
      'id' | 'createdAt' | 'rowsSkipped' | 'rowsFailed' | 'status'
    >,
  ): Promise<SyncLogRecord> {
    const syncLogId = generateEntityId();
    const nowIso = clock.nowIso();
    await db.runTransaction((tx) =>
      insertSyncLogInTx(tx, {
        id: syncLogId,
        ...entry,
        rowsSkipped: 0,
        rowsFailed: 0,
        status: 'success',
        createdAt: nowIso,
      }),
    );
    return getSyncLogById(syncLogId);
  }

  function recordExportSyncLog(input: {
    readonly fileName: string;
    readonly exportedRowsCount: number;
    readonly fileSha256?: string | null;
  }): Promise<SyncLogRecord> {
    return insertStandaloneSyncLog({
      direction: 'export',
      mode: 'set',
      fileName: input.fileName,
      fileSha256: input.fileSha256 ?? null,
      rowsTotal: input.exportedRowsCount,
      rowsCreated: 0,
      rowsUpdated: input.exportedRowsCount,
    });
  }

  function recordDemoImportSyncLog(input: {
    readonly fileName: string;
    readonly rowsTotal: number;
    readonly rowsCreated: number;
    readonly rowsUpdated: number;
  }): Promise<SyncLogRecord> {
    return insertStandaloneSyncLog({
      direction: 'import',
      mode: 'set',
      fileName: input.fileName,
      fileSha256: null,
      rowsTotal: input.rowsTotal,
      rowsCreated: input.rowsCreated,
      rowsUpdated: input.rowsUpdated,
    });
  }

  async function listSyncLogs(limit = 50): Promise<readonly SyncLogRecord[]> {
    const rows = await db.query<SyncLogDbRow>(
      'SELECT * FROM sync_logs ORDER BY created_at DESC LIMIT ?',
      [limit],
    );
    return rows.map(mapSyncLogRow);
  }

  return {
    listExistingCatalogForCsv,
    applyCsvSetPlan,
    applyCsvDeltaPlan,
    findWebExportableVariants,
    recordExportSyncLog,
    recordDemoImportSyncLog,
    listSyncLogs,
    listPendingThumbnailTargets: (): Promise<readonly PendingThumbnailTarget[]> =>
      listPendingThumbnailTargets(db),
    listCachedThumbnailEntries: (): Promise<readonly CachedThumbnailEntry[]> =>
      listCachedThumbnailEntries(db),
    countPendingThumbnails: (): Promise<number> => countPendingThumbnails(db),
    updateEntityLocalImagePath: (input: {
      readonly scope: ThumbnailEntityScope;
      readonly entityId: string;
      readonly localPath: string | null;
    }): Promise<void> => updateEntityLocalImagePath(db, clock, input),
    clearOrphanThumbnailPath: (target: {
      readonly scope: ThumbnailEntityScope;
      readonly entityId: string;
    }): Promise<void> => clearOrphanThumbnailPath(db, clock, target),
  };
}
