/**
 * @file csvCodec.ts
 * @description Parser RFC 4180 sobre PapaParse (UTF-8 con remoción de BOM, autodetección
 * de delimitador `,`/`;` y límites `P6.5-C`), serializador exclusivo `web_sync` y defensa
 * anti-CSV Formula Injection (`SEC-05`).
 * @satisfies RF-03, RF-04, RNF-05, RNF-08
 */
import Papa from 'papaparse';
import { AppError } from '../domain';
import type { CsvExportVariantRow, Product, ProductVariant } from '../domain';
import type { ParsedCsvTable } from './csvRowParsers';
import { formatPlainMxnAmount } from './money';
import { isExportableToWeb } from './stockRules';

export { buildCsvSetImportPlan } from './csvSetImportPlanner';
export { buildCsvDeltaImportPlan } from './csvDeltaImportPlanner';
export {
  areNormalizedTagListsEqual,
  computeExistingVariantChanges,
  detectParentConsistencyErrors,
  extractSetColumnFlags,
  formatChangedFieldsMessage,
} from './csvSetDiff';
export type { ExistingCatalogVariantRef, ParsedCsvTable } from './csvRowParsers';
export type { SetImportPlanOptions } from './csvSetImportPlanner';

/** Tamaño máximo permitido de archivo CSV según contrato `P6.5-C` (1 MiB). */
export const CSV_MAX_BYTES = 1_048_576;

/** Cantidad máxima de filas de datos permitida por intercambio CSV (`P6.5-C`). */
export const CSV_MAX_ROWS = 2_000;

/** Cantidad máxima de columnas soportada en importación CSV v2. */
export const CSV_MAX_COLUMNS = 15;

/** Marca BOM UTF-8 utilizada para compatibilidad con Excel en Windows. */
export const UTF8_BOM = '\uFEFF';

/** Cabeceras canónicas exactas para exportación `P6.5-C` v2 en modo `set`. */
export const P65C_EXPORT_HEADERS = [
  'sanity_id',
  'variant_key',
  'sku',
  'slug',
  'stock',
  'precio',
  'activo',
  'updated_at',
  'motivo',
] as const;

const DANGEROUS_FORMULA_PREFIXES: ReadonlySet<string> = new Set(['=', '+', '-', '@', '\t', '\r']);
const DEFAULT_EXPORT_REASON = 'Corte POS LectorPobre';
const CODE_TAB = 9;
const CODE_LF = 10;
const CODE_CR = 13;
const CODE_SPACE = 32;

/** Proyección de variante + producto padre lista para filtrar y serializar en CSV `P6.5-C`. */
export interface CsvExportableVariantSource {
  readonly product: Pick<Product, 'productScope' | 'sanityId' | 'slug' | 'isActive'>;
  readonly variant: Pick<
    ProductVariant,
    'sanityVariantKey' | 'sku' | 'stock' | 'priceCents' | 'isActive' | 'updatedAt'
  >;
  readonly reason?: string;
}

/** Opciones de serialización para exportación CSV `P6.5-C`. */
export interface SerializeP65cOptions {
  readonly includeBom?: boolean;
  readonly defaultReason?: string;
}

function hasBinaryControlBytes(text: string): boolean {
  for (const char of text) {
    const code = char.codePointAt(0) ?? 0;
    const allowedWhitespace = code === CODE_TAB || code === CODE_LF || code === CODE_CR;
    if (code === 0 || (code < CODE_SPACE && !allowedWhitespace)) {
      return true;
    }
  }
  return false;
}

function detectDelimiter(text: string): ',' | ';' {
  const firstLine = text.split(/\r?\n/, 1)[0] ?? '';
  let insideQuotes = false;
  let commas = 0;
  let semicolons = 0;

  for (const char of firstLine) {
    if (char === '"') {
      insideQuotes = !insideQuotes;
      continue;
    }
    if (insideQuotes) {
      continue;
    }
    if (char === ',') commas += 1;
    else if (char === ';') semicolons += 1;
  }

  return semicolons > commas ? ';' : ',';
}

function buildCsvDataRows(
  headers: readonly string[],
  rawRows: readonly (readonly string[])[],
): readonly Readonly<Record<string, string>>[] {
  return rawRows.map((cells) => {
    if (cells.length !== headers.length) {
      throw new AppError(
        'INVALID_CSV_FORMAT',
        'El número de columnas no coincide con la cabecera del CSV.',
      );
    }
    const record: Record<string, string> = {};
    headers.forEach((header, colIndex) => {
      record[header] = (cells[colIndex] ?? '').trim();
    });
    return record;
  });
}

function validateParsedHeaders(rawHeaderRow: readonly string[]): readonly string[] {
  if (rawHeaderRow.length > CSV_MAX_COLUMNS) {
    throw new AppError(
      'CSV_LIMIT_EXCEEDED',
      `El CSV supera el límite de ${CSV_MAX_COLUMNS} columnas.`,
    );
  }
  const headers = rawHeaderRow.map((header) => header.trim().toLowerCase());
  if (headers.length === 0 || headers.some((header) => header.length === 0)) {
    throw new AppError('INVALID_CSV_HEADER', 'El archivo CSV contiene cabeceras vacías.');
  }
  if (new Set(headers).size !== headers.length) {
    throw new AppError('INVALID_CSV_HEADER', 'El archivo CSV contiene cabeceras duplicadas.');
  }
  return headers;
}

/**
 * Parsea y valida un CSV UTF-8 entrante removiendo BOM, rechazando binarios y verificando
 * topes estrictos (`<= 1 MB`, `<= 2,000` filas, `<= 15` columnas) (`RF-03`, `RNF-08`).
 *
 * @param rawText - Contenido textual del CSV seleccionado.
 * @param byteSize - Tamaño original del archivo en bytes.
 * @returns Tabla estructurada con cabeceras normalizadas en minúsculas y filas asociativas.
 * @throws {AppError} `CSV_LIMIT_EXCEEDED`, `INVALID_CSV_FORMAT` o `INVALID_CSV_HEADER`.
 * @satisfies RF-03, RNF-05, RNF-08
 */
export function parseIncomingCsv(
  rawText: string,
  byteSize = new TextEncoder().encode(rawText).byteLength,
): ParsedCsvTable {
  if (byteSize > CSV_MAX_BYTES) {
    throw new AppError(
      'CSV_LIMIT_EXCEEDED',
      `El archivo CSV supera el tamaño máximo de ${CSV_MAX_BYTES} bytes.`,
    );
  }
  if (hasBinaryControlBytes(rawText)) {
    throw new AppError(
      'INVALID_CSV_FORMAT',
      'El archivo contiene bytes binarios o de control no válidos para CSV UTF-8.',
    );
  }

  const withoutBom = rawText.startsWith(UTF8_BOM) ? rawText.slice(1) : rawText;
  if (withoutBom.trim().length === 0) {
    throw new AppError('INVALID_CSV_FORMAT', 'El archivo CSV está vacío.');
  }

  const delimiter = detectDelimiter(withoutBom);
  const parsed = Papa.parse<string[]>(withoutBom, {
    delimiter,
    skipEmptyLines: 'greedy',
    header: false,
  });

  if (parsed.errors.some((error) => error.type === 'Quotes')) {
    throw new AppError('INVALID_CSV_FORMAT', 'Comillas sin cerrar o estructura RFC 4180 inválida.');
  }

  const headerRow = parsed.data[0];
  if (!headerRow) {
    throw new AppError('INVALID_CSV_FORMAT', 'El CSV no contiene fila de cabeceras.');
  }
  const dataRows = parsed.data.slice(1);
  if (dataRows.length > CSV_MAX_ROWS) {
    throw new AppError(
      'CSV_LIMIT_EXCEEDED',
      `El CSV supera el límite de ${CSV_MAX_ROWS} filas de datos.`,
    );
  }

  const headers = validateParsedHeaders(headerRow);
  const rows = buildCsvDataRows(headers, dataRows);
  return { headers, rows, delimiter };
}

/**
 * Neutraliza celdas textuales que inician con prefijos ejecutables en Excel (`=`, `+`, `-`, `@`, `\t`, `\r`)
 * anteponiendo `'` en O(1) para prevenir CSV Formula Injection (`SEC-05`).
 *
 * @param value - Texto original de la celda a exportar.
 * @returns Cadena segura para hojas de cálculo.
 * @satisfies RNF-05, RNF-08
 */
export function sanitizeCsvCell(value: string): string {
  if (value.length === 0) {
    return '';
  }
  const firstChar = value.charAt(0);
  return DANGEROUS_FORMULA_PREFIXES.has(firstChar) ? `'${value}` : value;
}

function toExportRow(
  source: CsvExportableVariantSource,
  defaultReason: string,
): CsvExportVariantRow {
  return {
    sanityId: source.product.sanityId?.trim() ?? '',
    variantKey: source.variant.sanityVariantKey,
    sku: source.variant.sku,
    slug: source.product.slug,
    stock: source.variant.stock,
    priceCents: source.variant.priceCents,
    isActive: source.product.isActive && source.variant.isActive,
    updatedAt: source.variant.updatedAt,
    reason: source.reason ?? defaultReason,
  };
}

/**
 * Serializa únicamente variantes de productos `web_sync` con `sanity_id` válido al formato
 * exacto `P6.5-C` v2 en modo `set` aplicando defensa anti-inyección de fórmulas (`RF-04`, `SEC-05`).
 *
 * @param sources - Catálogo completo candidato (incluye `pos_only` que serán excluidos).
 * @param options - Control opcional de BOM UTF-8 y motivo por defecto.
 * @returns Contenido CSV UTF-8 listo para compartir hacia el Panel Web `P6.5-C`.
 * @throws {AppError} `CSV_LIMIT_EXCEEDED` si supera `2,000` filas o `1 MB`.
 * @satisfies RF-04, RNF-05, RNF-08
 */
export function serializeP65cExportCsv(
  sources: readonly CsvExportableVariantSource[],
  options?: SerializeP65cOptions,
): string {
  const defaultReason = options?.defaultReason ?? DEFAULT_EXPORT_REASON;
  const exportRows = sources
    .filter((source) => isExportableToWeb(source.product))
    .map((source) => toExportRow(source, defaultReason));

  if (exportRows.length > CSV_MAX_ROWS) {
    throw new AppError(
      'CSV_LIMIT_EXCEEDED',
      `La exportación supera el límite de ${CSV_MAX_ROWS} filas para P6.5-C.`,
    );
  }

  const matrix = exportRows.map((row) => [
    sanitizeCsvCell(row.sanityId),
    sanitizeCsvCell(row.variantKey ?? ''),
    sanitizeCsvCell(row.sku ?? ''),
    sanitizeCsvCell(row.slug ?? ''),
    String(row.stock),
    formatPlainMxnAmount(row.priceCents),
    row.isActive ? 'true' : 'false',
    row.updatedAt,
    sanitizeCsvCell(row.reason),
  ]);

  const body = Papa.unparse(
    {
      fields: [...P65C_EXPORT_HEADERS],
      data: matrix,
    },
    { newline: '\r\n' },
  );

  const output = options?.includeBom === false ? body : `${UTF8_BOM}${body}`;
  const byteSize = new TextEncoder().encode(output).byteLength;
  if (byteSize > CSV_MAX_BYTES) {
    throw new AppError(
      'CSV_LIMIT_EXCEEDED',
      `El CSV generado supera el límite máximo de ${CSV_MAX_BYTES} bytes.`,
    );
  }
  return output;
}
