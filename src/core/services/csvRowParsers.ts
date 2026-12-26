/**
 * @file csvRowParsers.ts
 * @description Tipos compartidos, índices de emparejamiento y parseadores puros de celdas
 * para los planificadores Dry-Run de importación CSV v2 (`set` y `delta`).
 * @satisfies RF-03, RF-28, RNF-03, RNF-08
 */
import type { CsvPreviewRow, ProductScope, VariantAttribute } from '../domain';
import { MAX_VARIANT_STOCK } from './stockRules';

const STOCK_INT_PATTERN = /^\d{1,6}$/;

/** Tabla CSV normalizada producida por `parseIncomingCsv`. */
export interface ParsedCsvTable {
  readonly headers: readonly string[];
  readonly rows: readonly Readonly<Record<string, string>>[];
  readonly delimiter: ',' | ';';
}

/** Proyección mínima de variantes existentes en SQLite para planificar importaciones Dry-Run. */
export interface ExistingCatalogVariantRef {
  readonly variantId: string;
  readonly productId: string;
  readonly productScope: ProductScope;
  readonly sanityId: string | null;
  readonly sanityVariantKey: string | null;
  readonly sku: string | null;
  readonly name: string;
  readonly variantLabel: string;
  readonly stock: number;
  readonly priceCents: number;
  readonly isActive: boolean;
  readonly remoteImageUrl: string | null;
  readonly variantRemoteImageUrl: string | null;
  readonly categoryName?: string | null;
  readonly subcategoryNames?: readonly string[];
  readonly keywords?: readonly string[];
  readonly parentLocalImagePath?: string | null;
  readonly variantLocalImagePath?: string | null;
}

/** Índices en memoria para resolver coincidencias CSV sin consultas N+1. */
export interface CatalogLookupMaps {
  readonly bySanityKey: ReadonlyMap<string, ExistingCatalogVariantRef>;
  readonly bySku: ReadonlyMap<string, ExistingCatalogVariantRef>;
  readonly parentImagesBySanityId: ReadonlyMap<string, string>;
}

function makeSanityCompositeKey(sanityId: string, variantKey: string | null): string {
  return `${sanityId}::${variantKey ?? ''}`;
}

/**
 * Construye mapas de búsqueda rápida por clave Sanity (`sanityId + variantKey`), `SKU`
 * e imagen padre compartida entre filas del CSV entrante.
 *
 * @param existingCatalog - Proyección actual del catálogo en SQLite.
 * @param incomingRows - Filas parseadas del archivo CSV.
 * @returns Índices inmutables listos para consulta O(1).
 * @satisfies RF-03, RNF-03
 */
export function buildLookupMaps(
  existingCatalog: readonly ExistingCatalogVariantRef[],
  incomingRows: readonly Readonly<Record<string, string>>[],
): CatalogLookupMaps {
  const bySanityKey = new Map<string, ExistingCatalogVariantRef>();
  const bySku = new Map<string, ExistingCatalogVariantRef>();
  const parentImagesBySanityId = new Map<string, string>();

  for (const item of existingCatalog) {
    if (item.sanityId) {
      bySanityKey.set(makeSanityCompositeKey(item.sanityId, item.sanityVariantKey), item);
      if (item.remoteImageUrl) {
        parentImagesBySanityId.set(item.sanityId, item.remoteImageUrl);
      }
    }
    if (item.sku) {
      bySku.set(item.sku.trim().toUpperCase(), item);
    }
  }

  for (const row of incomingRows) {
    const sanityId = row.sanity_id?.trim() ?? '';
    const imageUrl = row.imagen_url?.trim() ?? '';
    if (sanityId.length > 0 && imageUrl.length > 0) {
      parentImagesBySanityId.set(sanityId, imageUrl);
    }
  }

  return { bySanityKey, bySku, parentImagesBySanityId };
}

/**
 * Resuelve si una fila CSV corresponde a una variante local existente por clave compuesta
 * de Sanity o por SKU normalizado en mayúsculas.
 *
 * @param sanityId - Identificador de producto en Sanity si existe.
 * @param variantKey - Clave de variante en Sanity si existe.
 * @param sku - SKU alterno para emparejamiento (`web_sync` o `pos_only`).
 * @param maps - Índices precomputados por `buildLookupMaps`.
 * @returns Variante existente coincidente o `null` si es registro nuevo.
 * @satisfies RF-03
 */
export function matchExistingVariant(
  sanityId: string | null,
  variantKey: string | null,
  sku: string | null,
  maps: CatalogLookupMaps,
): ExistingCatalogVariantRef | null {
  if (sanityId) {
    const byKey = maps.bySanityKey.get(makeSanityCompositeKey(sanityId, variantKey));
    if (byKey) {
      return byKey;
    }
  }
  if (sku) {
    return maps.bySku.get(sku.toUpperCase()) ?? null;
  }
  return null;
}

/**
 * Formatea el nombre visible de una variante existente concatenando su etiqueta cuando existe.
 *
 * @param existing - Referencia de variante existente en inventario.
 * @returns Etiqueta legible libre de ternarios o plantillas anidadas.
 * @satisfies RF-03
 */
export function formatExistingVariantLabel(existing: ExistingCatalogVariantRef): string {
  if (existing.variantLabel.length > 0) {
    return `${existing.name} · ${existing.variantLabel}`;
  }
  return existing.name;
}

/**
 * Divide una celda delimitada por `|` descartando segmentos vacíos tras recortar espacios.
 *
 * @param raw - Valor crudo de celda CSV.
 * @returns Arreglo de elementos no vacíos.
 */
export function parsePipeList(raw: string | undefined): readonly string[] {
  if (!raw || raw.trim().length === 0) {
    return [];
  }
  return raw
    .split('|')
    .map((entry) => entry.trim())
    .filter((entry) => entry.length > 0);
}

/**
 * Parsea la celda `atributos` con pares `clave=valor` separados por `|` hacia modelo 3FN.
 *
 * @param raw - Texto de atributos de la fila CSV.
 * @returns Pares `{ attrName, attrValue }` válidos.
 * @satisfies RF-03
 */
export function parseAttributesCell(
  raw: string | undefined,
): readonly Pick<VariantAttribute, 'attrName' | 'attrValue'>[] {
  const result: Pick<VariantAttribute, 'attrName' | 'attrValue'>[] = [];
  for (const segment of parsePipeList(raw)) {
    const eqIndex = segment.indexOf('=');
    if (eqIndex <= 0) {
      continue;
    }
    const attrName = segment.slice(0, eqIndex).trim();
    const attrValue = segment.slice(eqIndex + 1).trim();
    if (attrName.length > 0 && attrValue.length > 0) {
      result.push({ attrName, attrValue });
    }
  }
  return result;
}

/**
 * Interpreta valores booleanos comunes en español/inglés (`true`, `1`, `si`, `sí`) con respaldo.
 *
 * @param raw - Texto de la celda booleana.
 * @param fallback - Valor por defecto cuando la celda está vacía.
 * @returns Bandera booleana normalizada.
 */
export function parseBooleanCell(raw: string | undefined, fallback = true): boolean {
  const normalized = raw?.trim().toLowerCase() ?? '';
  if (normalized.length === 0) {
    return fallback;
  }
  return normalized === 'true' || normalized === '1' || normalized === 'si' || normalized === 'sí';
}

/**
 * Valida y convierte una celda entera de stock (`0` a `MAX_VARIANT_STOCK`).
 *
 * @param raw - Texto crudo de stock en CSV.
 * @returns Entero válido o `null` si incumple rango/formato.
 * @satisfies RF-03
 */
export function parseStockCell(raw: string | undefined): number | null {
  const trimmed = raw?.trim() ?? '';
  if (!STOCK_INT_PATTERN.test(trimmed)) {
    return null;
  }
  const value = Number(trimmed);
  if (!Number.isSafeInteger(value) || value < 0 || value > MAX_VARIANT_STOCK) {
    return null;
  }
  return value;
}

/**
 * Construye una fila de error estandarizada para la tabla de previsualización Dry-Run.
 *
 * @param rowNumber - Número de línea 1-based en el archivo CSV original.
 * @param refs - Claves identificadoras y etiqueta legible disponibles en la fila.
 * @param message - Descripción accionable del error en español.
 * @returns Fila `CsvPreviewRow` con acción `'error'`.
 * @satisfies RF-03
 */
export function makeErrorPreviewRow(
  rowNumber: number,
  refs: { sanityId: string | null; variantKey: string | null; sku: string | null; label: string },
  message: string,
): CsvPreviewRow {
  return {
    rowNumber,
    action: 'error',
    matchedVariantId: null,
    sanityId: refs.sanityId,
    variantKey: refs.variantKey,
    sku: refs.sku,
    displayName: refs.label,
    currentStock: null,
    nextStock: null,
    reuseParentImage: true,
    message,
  };
}
