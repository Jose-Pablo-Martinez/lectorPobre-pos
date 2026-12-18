/**
 * @file csvDeltaImportPlanner.ts
 * @description Planificador puro Dry-Run para importación CSV v2 en modo `delta` (`+N`/`-N`),
 * compatible con productos `web_sync` y `pos_only` por `sku`, validando cotas de stock.
 * @satisfies RF-03, RF-28, RNF-08
 */
import { AppError } from '../domain';
import type { CsvDeltaRow, CsvImportPlan, CsvPreviewRow } from '../domain';
import {
  type CatalogLookupMaps,
  type ExistingCatalogVariantRef,
  type ParsedCsvTable,
  buildLookupMaps,
  formatExistingVariantLabel,
  makeErrorPreviewRow,
  matchExistingVariant,
} from './csvRowParsers';
import { MAX_VARIANT_STOCK } from './stockRules';

const DELTA_PATTERN = /^[+-]?\d{1,6}$/;

function parseDeltaInt(raw: string | undefined): number | null {
  const trimmed = raw?.trim() ?? '';
  if (!DELTA_PATTERN.test(trimmed)) {
    return null;
  }
  const value = Number(trimmed);
  if (!Number.isSafeInteger(value) || value === 0) {
    return null;
  }
  return value;
}

function evaluateDeltaRow(
  rawRow: Readonly<Record<string, string>>,
  rowNumber: number,
  maps: CatalogLookupMaps,
): { readonly preview: CsvPreviewRow; readonly deltaRow?: CsvDeltaRow } {
  const sanityId = rawRow.sanity_id?.trim() || null;
  const variantKey = rawRow.variant_key?.trim() || null;
  const sku = rawRow.sku?.trim() || null;
  const existing = matchExistingVariant(sanityId, variantKey, sku, maps);
  const label = existing
    ? formatExistingVariantLabel(existing)
    : (sku ?? sanityId ?? `Fila ${rowNumber}`);

  if (!existing) {
    return {
      preview: makeErrorPreviewRow(
        rowNumber,
        { sanityId, variantKey, sku, label },
        'No se encontró la variante en inventario local para aplicar ajuste delta.',
      ),
    };
  }

  const existingRefs = {
    sanityId: existing.sanityId,
    variantKey: existing.sanityVariantKey,
    sku: existing.sku,
    label,
  };

  const delta = parseDeltaInt(rawRow.delta);
  if (delta === null) {
    return {
      preview: makeErrorPreviewRow(
        rowNumber,
        existingRefs,
        'El ajuste delta debe ser un entero distinto de 0 (ej. +10 o -2).',
      ),
    };
  }

  const nextStock = existing.stock + delta;
  if (nextStock < 0 || nextStock > MAX_VARIANT_STOCK) {
    return {
      preview: makeErrorPreviewRow(
        rowNumber,
        existingRefs,
        `Stock resultante fuera de rango (${existing.stock} + ${delta} = ${nextStock}).`,
      ),
    };
  }

  const reason = rawRow.motivo?.trim() || null;
  return {
    deltaRow: {
      rowNumber,
      sanityId: existing.sanityId,
      variantKey: existing.sanityVariantKey,
      sku: existing.sku ?? sku,
      delta,
      reason,
    },
    preview: {
      rowNumber,
      action: 'update',
      matchedVariantId: existing.variantId,
      sanityId: existing.sanityId,
      variantKey: existing.sanityVariantKey,
      sku: existing.sku ?? sku,
      displayName: label,
      currentStock: existing.stock,
      nextStock,
      reuseParentImage: true,
      message: delta > 0 ? `Entrada rápida +${delta} pzas.` : `Salida rápida ${delta} pzas.`,
    },
  };
}

/**
 * Construye el plan Dry-Run de ajuste rápido en modo `delta` (`+N`/`-N`) soportando
 * artículos `web_sync` y `pos_only` por `sku`, detectando si existen entradas positivas (`RF-03`, `RF-28`).
 *
 * @param parsed - Tabla CSV validada desde `parseIncomingCsv`.
 * @param existingCatalog - Catálogo completo de variantes locales (`web_sync` y `pos_only`).
 * @returns Plan Dry-Run para revisión antes de ejecutar transacción ACID.
 * @throws {AppError} `INVALID_CSV_HEADER` si faltan columnas mínimas de modo `delta`.
 * @satisfies RF-03, RF-28, RNF-08
 */
export function buildCsvDeltaImportPlan(
  parsed: ParsedCsvTable,
  existingCatalog: readonly ExistingCatalogVariantRef[],
): CsvImportPlan {
  const hasIdHeader = parsed.headers.includes('sku') || parsed.headers.includes('sanity_id');
  if (!hasIdHeader || !parsed.headers.includes('delta')) {
    throw new AppError(
      'INVALID_CSV_HEADER',
      'El CSV en modo delta requiere columnas "delta" y al menos "sku" o "sanity_id".',
    );
  }

  const maps = buildLookupMaps(existingCatalog, parsed.rows);
  const previewRows: CsvPreviewRow[] = [];
  const deltaRows: CsvDeltaRow[] = [];
  let updateCount = 0;
  let errorCount = 0;
  let hasPositiveEntries = false;

  parsed.rows.forEach((rawRow, index) => {
    const result = evaluateDeltaRow(rawRow, index + 2, maps);
    previewRows.push(result.preview);
    if (result.deltaRow) {
      deltaRows.push(result.deltaRow);
      updateCount += 1;
      if (result.deltaRow.delta > 0) {
        hasPositiveEntries = true;
      }
    } else {
      errorCount += 1;
    }
  });

  return {
    mode: 'delta',
    totalRows: parsed.rows.length,
    createCount: 0,
    updateCount,
    unchangedCount: 0,
    errorCount,
    hasPositiveEntries,
    previewRows,
    setRows: [],
    deltaRows,
  };
}
