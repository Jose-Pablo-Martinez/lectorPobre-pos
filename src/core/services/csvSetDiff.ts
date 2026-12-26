/**
 * @file csvSetDiff.ts
 * @description Helpers puros de detección de columnas presentes, validación de consistencia
 * de metadatos padre entre variantes del mismo `sanity_id`, cálculo de diferencias (incluyendo
 * imágenes y taxonomía) y formato legible de cambios para el Dry-Run CSV `set`.
 * @satisfies RF-03, RNF-03, RNF-08, RNF-10
 */
import type { CsvSetColumnFlags, CsvStockRow } from '../domain';
import { areRemoteImageUrlsEquivalent } from './imageUrl';
import { type ExistingCatalogVariantRef, parsePipeList } from './csvRowParsers';
import { normalizeText } from './textNormalizer';

interface ParentConsistencySnapshot {
  readonly name: string;
  readonly category: string;
  readonly subcategories: readonly string[];
  readonly imageUrl: string;
}

/**
 * Construye banderas booleanas indicando qué columnas opcionales vinieron declaradas en el CSV.
 * Permite distinguir estrictamente columna ausente (no tocar SQLite) vs. celda vacía.
 *
 * @param headers - Cabeceras normalizadas en minúsculas devueltas por `parseIncomingCsv`.
 * @returns Banderas inmutables de presencia de columnas.
 * @satisfies RF-03, RNF-08
 */
export function extractSetColumnFlags(headers: readonly string[]): CsvSetColumnFlags {
  const headerSet = new Set(headers);
  return {
    hasCategory: headerSet.has('categoria'),
    hasSubcategories: headerSet.has('subcategorias'),
    hasKeywords: headerSet.has('palabras_clave'),
    hasParentImage: headerSet.has('imagen_url'),
    hasVariantImage: headerSet.has('imagen_variante_url'),
    hasSlug: headerSet.has('slug'),
    hasAttributes: headerSet.has('atributos'),
    hasActive: headerSet.has('activo'),
  };
}

function toNormalizedTagSet(items: readonly string[]): ReadonlySet<string> {
  const result = new Set<string>();
  for (const item of items) {
    const normalized = normalizeText(item);
    if (normalized.length > 0) {
      result.add(normalized);
    }
  }
  return result;
}

/**
 * Compara dos listas de etiquetas (subcategorías o palabras clave) ignorando orden,
 * duplicados, mayúsculas y acentos.
 *
 * @param left - Lista actual almacenada localmente.
 * @param right - Lista entrante del CSV.
 * @returns `true` cuando ambos conjuntos normalizados coinciden exactamente.
 * @satisfies RF-03
 */
export function areNormalizedTagListsEqual(
  left: readonly string[],
  right: readonly string[],
): boolean {
  const leftSet = toNormalizedTagSet(left);
  const rightSet = toNormalizedTagSet(right);
  if (leftSet.size !== rightSet.size) {
    return false;
  }
  for (const value of leftSet) {
    if (!rightSet.has(value)) {
      return false;
    }
  }
  return true;
}

function findSnapshotConflict(
  baseline: ParentConsistencySnapshot,
  candidate: ParentConsistencySnapshot,
  flags: CsvSetColumnFlags,
): string | null {
  if (baseline.name.length > 0 && candidate.name.length > 0 && baseline.name !== candidate.name) {
    return 'nombre';
  }
  if (
    flags.hasCategory &&
    baseline.category.length > 0 &&
    candidate.category.length > 0 &&
    normalizeText(baseline.category) !== normalizeText(candidate.category)
  ) {
    return 'categoría';
  }
  if (
    flags.hasSubcategories &&
    baseline.subcategories.length > 0 &&
    candidate.subcategories.length > 0 &&
    !areNormalizedTagListsEqual(baseline.subcategories, candidate.subcategories)
  ) {
    return 'subcategorías';
  }
  if (
    flags.hasParentImage &&
    baseline.imageUrl.length > 0 &&
    candidate.imageUrl.length > 0 &&
    !areRemoteImageUrlsEquivalent(baseline.imageUrl, candidate.imageUrl)
  ) {
    return 'imagen_url';
  }
  return null;
}

/**
 * Detecta divergencias de metadatos a nivel de producto padre entre filas que comparten
 * el mismo `sanity_id` dentro del archivo CSV (ej. categoría A vs. categoría B).
 *
 * @param rows - Filas crudas normalizadas desde `parseIncomingCsv`.
 * @param flags - Banderas de columnas presentes en el archivo.
 * @returns Mapa `rowNumber -> mensaje de error` para cada fila inconsistente.
 * @satisfies RF-03, RNF-08
 */
export function detectParentConsistencyErrors(
  rows: readonly Readonly<Record<string, string>>[],
  flags: CsvSetColumnFlags,
): ReadonlyMap<number, string> {
  const baselineBySanityId = new Map<string, ParentConsistencySnapshot>();
  const errors = new Map<number, string>();

  rows.forEach((rawRow, index) => {
    const sanityId = rawRow.sanity_id?.trim() ?? '';
    if (sanityId.length === 0) {
      return;
    }
    const candidate: ParentConsistencySnapshot = {
      name: rawRow.nombre?.trim() ?? '',
      category: rawRow.categoria?.trim() ?? '',
      subcategories: parsePipeList(rawRow.subcategorias),
      imageUrl: rawRow.imagen_url?.trim() ?? '',
    };
    const existing = baselineBySanityId.get(sanityId);
    if (!existing) {
      baselineBySanityId.set(sanityId, candidate);
      return;
    }
    const conflictField = findSnapshotConflict(existing, candidate, flags);
    if (conflictField) {
      errors.set(
        index + 2,
        `Metadatos del producto padre inconsistentes con otra fila del mismo sanity_id (${conflictField}).`,
      );
      return;
    }
    baselineBySanityId.set(sanityId, {
      name: existing.name || candidate.name,
      category: existing.category || candidate.category,
      subcategories: existing.subcategories.length > 0 ? existing.subcategories : candidate.subcategories,
      imageUrl: existing.imageUrl || candidate.imageUrl,
    });
  });

  return errors;
}

function appendVariantCoreChanges(
  changes: string[],
  existing: ExistingCatalogVariantRef,
  row: CsvStockRow,
  options: { readonly adoptCsvStock: boolean; readonly flags: CsvSetColumnFlags },
): void {
  if (options.adoptCsvStock && row.stock !== existing.stock) {
    changes.push('existencias');
  }
  if (row.priceCents !== existing.priceCents) {
    changes.push('precio');
  }
  if (row.name.length > 0 && row.name !== existing.name) {
    changes.push('nombre');
  }
  if (
    row.variantLabel !== null &&
    row.variantLabel.length > 0 &&
    row.variantLabel !== existing.variantLabel
  ) {
    changes.push('variante');
  }
  if (options.flags.hasActive && row.isActive !== existing.isActive) {
    changes.push('estado');
  }
}

function appendImageAndTaxonomyChanges(
  changes: string[],
  existing: ExistingCatalogVariantRef,
  row: CsvStockRow,
  flags: CsvSetColumnFlags,
): void {
  if (
    flags.hasParentImage &&
    !areRemoteImageUrlsEquivalent(existing.remoteImageUrl, row.remoteImageUrl)
  ) {
    changes.push('imagen');
  }
  if (
    flags.hasVariantImage &&
    !areRemoteImageUrlsEquivalent(existing.variantRemoteImageUrl, row.variantRemoteImageUrl)
  ) {
    changes.push('imagen de variante');
  }
  if (
    flags.hasCategory &&
    existing.categoryName !== undefined &&
    row.categoryName !== null &&
    row.categoryName.length > 0 &&
    normalizeText(row.categoryName) !== normalizeText(existing.categoryName ?? '')
  ) {
    changes.push('categoría');
  }
  if (
    flags.hasSubcategories &&
    existing.subcategoryNames !== undefined &&
    !areNormalizedTagListsEqual(existing.subcategoryNames, row.subcategoryNames)
  ) {
    changes.push('subcategorías');
  }
  if (
    flags.hasKeywords &&
    existing.keywords !== undefined &&
    !areNormalizedTagListsEqual(existing.keywords, row.keywords)
  ) {
    changes.push('palabras clave');
  }
}

/**
 * Calcula la lista exacta de campos modificados entre una variante existente en SQLite
 * y la fila entrante del CSV en modo `set`, respetando la presencia de columnas opcionales.
 *
 * @param existing - Proyección local actual del catálogo.
 * @param row - Fila normalizada del CSV.
 * @param options - Control de adopción de stock y banderas de columnas presentes.
 * @returns Arreglo de etiquetas legibles en español (vacío si no hay cambios).
 * @satisfies RF-03, RNF-03
 */
export function computeExistingVariantChanges(
  existing: ExistingCatalogVariantRef,
  row: CsvStockRow,
  options: { readonly adoptCsvStock: boolean; readonly flags: CsvSetColumnFlags },
): readonly string[] {
  const changes: string[] = [];
  appendVariantCoreChanges(changes, existing, row, options);
  appendImageAndTaxonomyChanges(changes, existing, row, options.flags);
  return changes;
}

/**
 * Redacta el mensaje descriptivo de la fila en la tabla Dry-Run a partir de los campos cambiados.
 *
 * @param changedFields - Etiquetas devueltas por `computeExistingVariantChanges`.
 * @returns Frase concisa e impersonal en español.
 * @satisfies RF-03
 */
export function formatChangedFieldsMessage(changedFields: readonly string[]): string {
  if (changedFields.length === 0) {
    return 'Sin cambios respecto a SQLite local.';
  }
  return `Se actualizará: ${changedFields.join(', ')}.`;
}
