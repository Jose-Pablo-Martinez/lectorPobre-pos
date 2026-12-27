/**
 * @file csvSetImportPlanner.ts
 * @description Planificador puro Dry-Run para importación CSV v2 en modo `set` (catálogo
 * padre + variantes `web_sync`, actualizaciones y herencia de miniatura sin tocar SQLite).
 * @satisfies RF-03, RNF-03, RNF-08
 */
import { AppError } from '../domain';
import type { CsvImportPlan, CsvPreviewRow, CsvSetColumnFlags, CsvStockRow } from '../domain';
import {
  type CatalogLookupMaps,
  type ExistingCatalogVariantRef,
  type ParsedCsvTable,
  buildLookupMaps,
  formatExistingVariantLabel,
  makeErrorPreviewRow,
  matchExistingVariant,
  parseAttributesCell,
  parseBooleanCell,
  parsePipeList,
  parseStockCell,
} from './csvRowParsers';
import {
  computeExistingVariantChanges,
  detectParentConsistencyErrors,
  extractSetColumnFlags,
  formatChangedFieldsMessage,
} from './csvSetDiff';
import { areRemoteImageUrlsEquivalent, normalizeRemoteImageUrl } from './imageUrl';
import { parseMxnInputToCents } from './money';

const MIN_PRODUCT_NAME_LENGTH = 2;
const MAX_PRODUCT_NAME_LENGTH = 120;

/** Opciones del operador al previsualizar una importación en modo `set`. */
export interface SetImportPlanOptions {
  readonly adoptCsvStock?: boolean;
}

interface ParsedSetFields {
  readonly rowNumber: number;
  readonly rawRow: Readonly<Record<string, string>>;
  readonly sanityId: string | null;
  readonly variantKey: string | null;
  readonly sku: string | null;
  readonly name: string;
  readonly variantLabel: string | null;
  readonly displayName: string;
  readonly stock: number;
  readonly priceCents: number;
  readonly parentRemoteUrl: string | null;
  readonly variantRemoteUrl: string | null;
  readonly reuseParentImage: boolean;
}

function buildCsvParentImagesMap(
  rows: readonly Readonly<Record<string, string>>[],
): ReadonlyMap<string, string> {
  const map = new Map<string, string>();
  for (const row of rows) {
    const sanityId = row.sanity_id?.trim() ?? '';
    const imageUrl = normalizeRemoteImageUrl(row.imagen_url);
    if (sanityId.length > 0 && imageUrl) {
      map.set(sanityId, imageUrl);
    }
  }
  return map;
}

function resolveSetPriceCents(
  rawPrice: string | undefined,
  fallbackPriceCents: number,
): number | null {
  const trimmed = rawPrice?.trim() ?? '';
  if (trimmed.length === 0) {
    return fallbackPriceCents;
  }
  try {
    return parseMxnInputToCents(trimmed);
  } catch {
    return null;
  }
}

function buildStockRow(
  fields: ParsedSetFields,
  sanityId: string,
  name: string,
  stock: number,
  isActive: boolean,
): CsvStockRow {
  return {
    rowNumber: fields.rowNumber,
    sanityId,
    variantKey: fields.variantKey,
    sku: fields.sku,
    slug: fields.rawRow.slug?.trim() || null,
    name,
    variantLabel: fields.variantLabel,
    attributes: parseAttributesCell(fields.rawRow.atributos),
    categoryName: fields.rawRow.categoria?.trim() || null,
    subcategoryNames: parsePipeList(fields.rawRow.subcategorias),
    stock,
    priceCents: fields.priceCents,
    isActive,
    remoteImageUrl: fields.parentRemoteUrl,
    variantRemoteImageUrl: fields.reuseParentImage ? null : fields.variantRemoteUrl,
    keywords: parsePipeList(fields.rawRow.palabras_clave),
  };
}

function failSetPreview(
  rowNumber: number,
  refs: { sanityId: string | null; variantKey: string | null; sku: string | null; label: string },
  message: string,
): { readonly preview: CsvPreviewRow } {
  return { preview: makeErrorPreviewRow(rowNumber, refs, message) };
}

function buildSetCreateResult(fields: ParsedSetFields): {
  readonly preview: CsvPreviewRow;
  readonly stockRow?: CsvStockRow;
} {
  const validName =
    fields.name.length >= MIN_PRODUCT_NAME_LENGTH && fields.name.length <= MAX_PRODUCT_NAME_LENGTH;
  if (!fields.sanityId || !validName) {
    return failSetPreview(
      fields.rowNumber,
      {
        sanityId: fields.sanityId,
        variantKey: fields.variantKey,
        sku: fields.sku,
        label: fields.displayName,
      },
      'Alta nueva web requiere sanity_id y nombre (2 a 120 caracteres).',
    );
  }
  const stockRow = buildStockRow(
    fields,
    fields.sanityId,
    fields.name,
    fields.stock,
    parseBooleanCell(fields.rawRow.activo, true),
  );
  return {
    stockRow,
    preview: {
      rowNumber: fields.rowNumber,
      action: 'create_web_sync',
      matchedVariantId: null,
      sanityId: fields.sanityId,
      variantKey: fields.variantKey,
      sku: fields.sku,
      displayName: fields.displayName,
      currentStock: null,
      nextStock: fields.stock,
      reuseParentImage: fields.reuseParentImage,
      message: 'Se creará como producto web sincronizable.',
    },
  };
}

function buildSetUpdateResult(
  fields: ParsedSetFields,
  existing: ExistingCatalogVariantRef,
  adoptCsvStock: boolean,
  flags: CsvSetColumnFlags,
): { readonly preview: CsvPreviewRow; readonly stockRow: CsvStockRow } {
  const nextStock = adoptCsvStock ? fields.stock : existing.stock;
  const stockRow = buildStockRow(
    fields,
    existing.sanityId ?? fields.sanityId ?? '',
    fields.name || existing.name,
    nextStock,
    parseBooleanCell(fields.rawRow.activo, existing.isActive),
  );
  const changedFields = computeExistingVariantChanges(existing, stockRow, { adoptCsvStock, flags });
  const changed = changedFields.length > 0;
  const label = formatExistingVariantLabel(existing);

  return {
    stockRow,
    preview: {
      rowNumber: fields.rowNumber,
      action: changed ? 'update' : 'unchanged',
      matchedVariantId: existing.variantId,
      sanityId: existing.sanityId,
      variantKey: existing.sanityVariantKey,
      sku: existing.sku ?? fields.sku,
      displayName: label,
      currentStock: existing.stock,
      nextStock: stockRow.stock,
      reuseParentImage: fields.reuseParentImage,
      message: formatChangedFieldsMessage(changedFields),
      changedFields,
    },
  };
}

interface EvaluateRowContext {
  readonly maps: CatalogLookupMaps;
  readonly csvParentImages: ReadonlyMap<string, string>;
  readonly flags: CsvSetColumnFlags;
  readonly adoptCsvStock: boolean;
}

function validateOptionalImageUrl(
  rawUrl: string | undefined,
  columnName: 'imagen_url' | 'imagen_variante_url',
): string | null {
  const trimmed = rawUrl?.trim() ?? '';
  if (trimmed.length === 0) {
    return null;
  }
  return normalizeRemoteImageUrl(trimmed)
    ? null
    : `URL de imagen inválida en ${columnName} (se requiere https:// válido).`;
}

function resolveRowImageUrls(
  rawRow: Readonly<Record<string, string>>,
  sanityId: string | null,
  existing: ExistingCatalogVariantRef | null,
  ctx: EvaluateRowContext,
): {
  readonly parentRemoteUrl: string | null;
  readonly variantRemoteUrl: string | null;
  readonly reuseParentImage: boolean;
} {
  let parentRemoteUrl: string | null;
  if (ctx.flags.hasParentImage) {
    const csvImg = sanityId ? (ctx.csvParentImages.get(sanityId) ?? null) : null;
    // Una celda vacía en una fila existente conserva la imagen padre previa para no borrarla por accidente.
    parentRemoteUrl =
      normalizeRemoteImageUrl(rawRow.imagen_url) ?? csvImg ?? existing?.remoteImageUrl ?? null;
  } else {
    parentRemoteUrl =
      existing?.remoteImageUrl ??
      (sanityId ? (ctx.maps.parentImagesBySanityId.get(sanityId) ?? null) : null);
  }

  const variantRemoteUrl = ctx.flags.hasVariantImage
    ? normalizeRemoteImageUrl(rawRow.imagen_variante_url)
    : (existing?.variantRemoteImageUrl ?? null);

  const reuseParentImage =
    variantRemoteUrl === null || areRemoteImageUrlsEquivalent(parentRemoteUrl, variantRemoteUrl);

  return { parentRemoteUrl, variantRemoteUrl, reuseParentImage };
}

function evaluateSetRow(
  rawRow: Readonly<Record<string, string>>,
  rowNumber: number,
  ctx: EvaluateRowContext,
): { readonly preview: CsvPreviewRow; readonly stockRow?: CsvStockRow } {
  const sanityId = rawRow.sanity_id?.trim() || null;
  const variantKey = rawRow.variant_key?.trim() || null;
  const sku = rawRow.sku?.trim() || null;
  const name = rawRow.nombre?.trim() ?? '';
  const variantLabel = rawRow.variante?.trim() || null;
  const labelBase = name || sku || `Fila ${rowNumber}`;
  const displayName = variantLabel ? `${labelBase} · ${variantLabel}` : labelBase;
  const rowRefs = { sanityId, variantKey, sku, label: displayName };

  if (!sanityId && !sku) {
    return failSetPreview(
      rowNumber,
      rowRefs,
      'Falta sanity_id o sku para identificar el artículo.',
    );
  }

  const stock = parseStockCell(rawRow.stock);
  if (stock === null) {
    return failSetPreview(rowNumber, rowRefs, 'Stock inválido: debe ser entero entre 0 y 99999.');
  }

  const parentUrlError = ctx.flags.hasParentImage
    ? validateOptionalImageUrl(rawRow.imagen_url, 'imagen_url')
    : null;
  if (parentUrlError) {
    return failSetPreview(rowNumber, rowRefs, parentUrlError);
  }

  const variantUrlError = ctx.flags.hasVariantImage
    ? validateOptionalImageUrl(rawRow.imagen_variante_url, 'imagen_variante_url')
    : null;
  if (variantUrlError) {
    return failSetPreview(rowNumber, rowRefs, variantUrlError);
  }

  const existing = matchExistingVariant(sanityId, variantKey, sku, ctx.maps);
  const priceCents = resolveSetPriceCents(rawRow.precio, existing?.priceCents ?? 0);
  if (priceCents === null) {
    return failSetPreview(rowNumber, rowRefs, `Precio MXN inválido: "${rawRow.precio ?? ''}".`);
  }

  const images = resolveRowImageUrls(rawRow, sanityId, existing, ctx);
  const fields: ParsedSetFields = {
    rowNumber,
    rawRow,
    sanityId,
    variantKey,
    sku,
    name,
    variantLabel,
    displayName,
    stock,
    priceCents,
    ...images,
  };

  return existing
    ? buildSetUpdateResult(fields, existing, ctx.adoptCsvStock, ctx.flags)
    : buildSetCreateResult(fields);
}

function registerNewRowDuplicateError(
  stockRow: CsvStockRow,
  seenNewSanityKeys: Set<string>,
  seenNewSkus: Set<string>,
): string | null {
  const sanityKey = `${stockRow.sanityId}::${stockRow.variantKey ?? ''}`;
  if (seenNewSanityKeys.has(sanityKey)) {
    return 'Clave duplicada (sanity_id + variant_key) dentro del mismo CSV.';
  }
  const normalizedSku = stockRow.sku?.trim().toUpperCase() ?? '';
  if (normalizedSku.length > 0 && seenNewSkus.has(normalizedSku)) {
    return `SKU duplicado dentro del mismo CSV: "${stockRow.sku}".`;
  }
  seenNewSanityKeys.add(sanityKey);
  if (normalizedSku.length > 0) {
    seenNewSkus.add(normalizedSku);
  }
  return null;
}

function evaluateSetRowWithGuards(
  rawRow: Readonly<Record<string, string>>,
  rowNumber: number,
  ctx: EvaluateRowContext,
  consistencyErrors: ReadonlyMap<number, string>,
  seenNewSanityKeys: Set<string>,
  seenNewSkus: Set<string>,
): { readonly preview: CsvPreviewRow; readonly stockRow?: CsvStockRow } {
  const result = evaluateSetRow(rawRow, rowNumber, ctx);
  if (result.preview.action === 'create_web_sync' && result.stockRow) {
    const duplicateReason = registerNewRowDuplicateError(
      result.stockRow,
      seenNewSanityKeys,
      seenNewSkus,
    );
    if (duplicateReason) {
      return failSetPreview(
        result.preview.rowNumber,
        {
          sanityId: result.preview.sanityId,
          variantKey: result.preview.variantKey,
          sku: result.preview.sku,
          label: result.preview.displayName,
        },
        duplicateReason,
      );
    }
  }
  const consistencyReason = consistencyErrors.get(rowNumber);
  if (consistencyReason && result.preview.action !== 'error') {
    return failSetPreview(
      rowNumber,
      {
        sanityId: result.preview.sanityId,
        variantKey: result.preview.variantKey,
        sku: result.preview.sku,
        label: result.preview.displayName,
      },
      consistencyReason,
    );
  }
  return result;
}

/**
 * Construye el plan Dry-Run de importación en modo `set` agrupando altas `web_sync` por
 * `sanity_id`, detectando actualizaciones de precios, stock, imágenes y taxonomía sin tocar SQLite (`RF-03`).
 *
 * @param parsed - Tabla CSV validada desde `parseIncomingCsv`.
 * @param existingCatalog - Catálogo local proyectado para emparejamiento.
 * @param options - Permite conservar stock local (`adoptCsvStock: false`).
 * @returns Plan Dry-Run completo con conteos, filas clasificadas y banderas de columnas.
 * @throws {AppError} `INVALID_CSV_HEADER` si faltan cabeceras esenciales (`stock` y clave).
 * @satisfies RF-03, RNF-03, RNF-08
 */
export function buildCsvSetImportPlan(
  parsed: ParsedCsvTable,
  existingCatalog: readonly ExistingCatalogVariantRef[],
  options?: SetImportPlanOptions,
): CsvImportPlan {
  const hasIdHeader = parsed.headers.includes('sanity_id') || parsed.headers.includes('sku');
  if (!hasIdHeader || !parsed.headers.includes('stock')) {
    throw new AppError(
      'INVALID_CSV_HEADER',
      'El CSV en modo set requiere columnas "stock" y al menos "sanity_id" o "sku".',
    );
  }

  const flags = extractSetColumnFlags(parsed.headers);
  const ctx: EvaluateRowContext = {
    maps: buildLookupMaps(existingCatalog, parsed.rows),
    csvParentImages: buildCsvParentImagesMap(parsed.rows),
    flags,
    adoptCsvStock: options?.adoptCsvStock ?? true,
  };
  const consistencyErrors = detectParentConsistencyErrors(parsed.rows, flags);
  const previewRows: CsvPreviewRow[] = [];
  const setRows: CsvStockRow[] = [];
  const seenNewSanityKeys = new Set<string>();
  const seenNewSkus = new Set<string>();
  let createCount = 0;
  let updateCount = 0;
  let unchangedCount = 0;
  let errorCount = 0;

  parsed.rows.forEach((rawRow, index) => {
    const result = evaluateSetRowWithGuards(
      rawRow,
      index + 2,
      ctx,
      consistencyErrors,
      seenNewSanityKeys,
      seenNewSkus,
    );
    previewRows.push(result.preview);
    if (result.stockRow) {
      setRows.push(result.stockRow);
    }
    if (result.preview.action === 'create_web_sync') createCount += 1;
    else if (result.preview.action === 'update') updateCount += 1;
    else if (result.preview.action === 'unchanged') unchangedCount += 1;
    else errorCount += 1;
  });

  const hasCategoryChanges = previewRows.some(
    (row) => row.action === 'update' && (row.changedFields?.includes('categoría') ?? false),
  );

  return {
    mode: 'set',
    totalRows: parsed.rows.length,
    createCount,
    updateCount,
    unchangedCount,
    errorCount,
    hasPositiveEntries: false,
    previewRows,
    setRows,
    deltaRows: [],
    setColumnFlags: flags,
    hasCategoryChanges,
  };
}
