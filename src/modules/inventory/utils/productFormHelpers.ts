/**
 * @file productFormHelpers.ts
 * @description Estructuras de borrador, límites de caracteres, conversión monetaria y armado de
 * payloads para alta/edición de productos y variantes en 3FN (`ProductFormSheet.vue`).
 * @satisfies RF-01, RF-02, RF-05, RNF-06
 */
import type { ProductScope, ProductVariant, ProductWithVariants } from '@/core/domain';
import { MAX_VARIANT_STOCK } from '@/core/services/stockRules';
import { OPERATIONAL_NOTE_MAX_LENGTH } from '@/shared/utils/inputLimits';

export const PRODUCT_NAME_MAX_LENGTH = 80;
export const PRODUCT_DESCRIPTION_MAX_LENGTH = 160;
export const SANITY_ID_MAX_LENGTH = 80;
export const SKU_MAX_LENGTH = 24;
export const VARIANT_LABEL_MAX_LENGTH = 32;
export const ATTR_NAME_MAX_LENGTH = 20;
export const ATTR_VALUE_MAX_LENGTH = 30;
export const KEYWORDS_MAX_LENGTH = 120;
export const STOCK_REASON_MAX_LENGTH = 80;
export const ENTRY_NOTE_NOTES_MAX_LENGTH = OPERATIONAL_NOTE_MAX_LENGTH;
export const MAX_UNIT_PRICE_CENTS = 99_999_900;
export { MAX_VARIANT_STOCK };

const CENTS_PER_PESO = 100;
const DECIMAL_MXN_REGEX = /^\d{1,7}(?:\.\d{1,2})?$/;
const DIGITS_ONLY_REGEX = /^\d+$/;

/** Resultado explícito al parsear un entero no negativo diferenciando formato vs tope máximo. */
export type UnsignedIntParseResult =
  | { readonly status: 'ok'; readonly value: number }
  | { readonly status: 'invalid' }
  | { readonly status: 'exceeds_max' };

/** Par atributo clave-valor editable para una variante. */
export interface AttributeDraftRow {
  readonly attrName: string;
  readonly attrValue: string;
}

/** Estado editable de una variante individual dentro del formulario de producto. */
export interface VariantDraftRow {
  readonly id: string | null;
  readonly key: string;
  readonly label: string;
  readonly isDefault: boolean;
  readonly sku: string;
  readonly priceRaw: string;
  readonly costRaw: string;
  readonly stockRaw: string;
  readonly lowStockThresholdRaw: string;
  readonly isActive: boolean;
  readonly localImagePath: string | null;
  readonly remoteImageUrl: string | null;
  readonly sortOrder: number;
  readonly attributes: readonly AttributeDraftRow[];
}

/** Estado editable completo del formulario de producto padre y sus variantes. */
export interface ProductFormDraft {
  readonly productId: string | null;
  readonly productScope: ProductScope;
  readonly sanityId: string;
  readonly name: string;
  readonly categoryId: string;
  readonly subcategoryIds: readonly string[];
  readonly description: string;
  readonly keywordsRaw: string;
  readonly isActive: boolean;
  readonly localImagePath: string | null;
  readonly remoteImageUrl: string | null;
  readonly multiVariant: boolean;
  readonly variants: readonly VariantDraftRow[];
}

let nextDraftKeySeq = 1;

/** Genera una clave estable de lista en Vue para variantes nuevas antes de persistirlas. */
export function nextVariantDraftKey(): string {
  const key = `draft-var-${nextDraftKeySeq}`;
  nextDraftKeySeq += 1;
  return key;
}

/** Formatea centavos enteros a cadena editable sin signo de moneda (`1250` → `"12.50"`). */
export function formatCentsForInput(cents: number): string {
  return (cents / CENTS_PER_PESO).toFixed(2);
}

/**
 * Convierte texto decimal MXN (`"95"` o `"95.50"`) a centavos enteros seguros.
 *
 * @param raw - Valor capturado por el operador.
 * @returns Centavos enteros o `null` si el formato es inválido o excede el tope.
 */
export function parseDecimalMxnToCents(raw: string): number | null {
  const clean = raw.trim().replaceAll(',', '');
  if (!DECIMAL_MXN_REGEX.test(clean)) {
    return null;
  }
  const [wholePart = '0', fracPart = ''] = clean.split('.');
  const cents = Number(wholePart) * CENTS_PER_PESO + Number(fracPart.padEnd(2, '0'));
  if (!Number.isSafeInteger(cents) || cents < 0 || cents > MAX_UNIT_PRICE_CENTS) {
    return null;
  }
  return cents;
}

/**
 * Parsea dígitos enteros sin signo distinguiendo entrada inválida frente a valores que superan `max`.
 *
 * @param raw - Cadena capturada por el operador.
 * @param max - Tope máximo permitido (`MAX_VARIANT_STOCK` por defecto).
 * @returns Estado estructurado (`'ok'`, `'invalid'` o `'exceeds_max'`).
 */
export function parseUnsignedIntegerStatus(
  raw: string,
  max = MAX_VARIANT_STOCK,
): UnsignedIntParseResult {
  const clean = raw.trim();
  if (!DIGITS_ONLY_REGEX.test(clean)) {
    return { status: 'invalid' };
  }
  const normalized = clean.replace(/^0+/, '') || '0';
  if (normalized.length > String(max).length) {
    return { status: 'exceeds_max' };
  }
  const value = Number(normalized);
  if (!Number.isSafeInteger(value)) {
    return { status: 'exceeds_max' };
  }
  if (value > max) {
    return { status: 'exceeds_max' };
  }
  return { status: 'ok', value };
}

/** Parsea un entero no negativo estricto (`0..max`). */
export function parseNonNegativeInteger(raw: string, max = MAX_VARIANT_STOCK): number | null {
  const parsed = parseUnsignedIntegerStatus(raw, max);
  return parsed.status === 'ok' ? parsed.value : null;
}

/** Parsea un entero opcional no negativo (`""` → `null`). */
export function parseOptionalNonNegativeInteger(
  raw: string,
  max = MAX_VARIANT_STOCK,
): { readonly ok: true; readonly value: number | null } | { readonly ok: false } {
  const clean = raw.trim();
  if (clean.length === 0) {
    return { ok: true, value: null };
  }
  const parsed = parseNonNegativeInteger(clean, max);
  if (parsed === null) {
    return { ok: false };
  }
  return { ok: true, value: parsed };
}

/** Divide y deduplica palabras clave separadas por coma. */
export function parseKeywordsInput(raw: string): readonly string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const part of raw.split(',')) {
    const clean = part.trim();
    if (clean.length === 0 || seen.has(clean.toLowerCase())) {
      continue;
    }
    seen.add(clean.toLowerCase());
    result.push(clean);
  }
  return result;
}

/** Crea un borrador vacío para agregar una nueva variante. */
export function createEmptyVariantDraft(overrides?: Partial<VariantDraftRow>): VariantDraftRow {
  return {
    id: null,
    key: nextVariantDraftKey(),
    label: overrides?.label ?? '',
    isDefault: overrides?.isDefault ?? false,
    sku: overrides?.sku ?? '',
    priceRaw: overrides?.priceRaw ?? '',
    costRaw: overrides?.costRaw ?? '',
    stockRaw: overrides?.stockRaw ?? '',
    lowStockThresholdRaw: overrides?.lowStockThresholdRaw ?? '',
    isActive: overrides?.isActive ?? true,
    localImagePath: overrides?.localImagePath ?? null,
    remoteImageUrl: overrides?.remoteImageUrl ?? null,
    sortOrder: overrides?.sortOrder ?? 0,
    attributes: overrides?.attributes ?? [],
  };
}

/** Crea el borrador inicial de un producto nuevo (`pos_only` por defecto). */
export function createEmptyProductDraft(defaultCategoryId = ''): ProductFormDraft {
  return {
    productId: null,
    productScope: 'pos_only',
    sanityId: '',
    name: '',
    categoryId: defaultCategoryId,
    subcategoryIds: [],
    description: '',
    keywordsRaw: '',
    isActive: true,
    localImagePath: null,
    remoteImageUrl: null,
    multiVariant: false,
    variants: [createEmptyVariantDraft({ label: 'Estándar', isDefault: true, sortOrder: 0 })],
  };
}

function mapVariantToDraft(variant: ProductVariant): VariantDraftRow {
  return {
    id: variant.id,
    key: variant.id,
    label: variant.label,
    isDefault: variant.isDefault,
    sku: variant.sku ?? '',
    priceRaw: formatCentsForInput(variant.priceCents),
    costRaw: formatCentsForInput(variant.costCents),
    stockRaw: String(variant.stock),
    lowStockThresholdRaw:
      variant.lowStockThreshold === null ? '' : String(variant.lowStockThreshold),
    isActive: variant.isActive,
    localImagePath: variant.localImagePath,
    remoteImageUrl: variant.remoteImageUrl,
    sortOrder: variant.sortOrder,
    attributes: (variant.attributes ?? []).map((attr) => ({
      attrName: attr.attrName,
      attrValue: attr.attrValue,
    })),
  };
}

/** Hidrata un borrador editable a partir de un producto existente de SQLite. */
export function createProductDraftFromEntity(product: ProductWithVariants): ProductFormDraft {
  const mappedVariants = product.variants.map(mapVariantToDraft);
  const multiVariant =
    mappedVariants.length > 1 || (mappedVariants[0] !== undefined && !mappedVariants[0].isDefault);
  const primaryVariant = mappedVariants[0];
  return {
    productId: product.id,
    productScope: product.productScope,
    sanityId: product.sanityId ?? '',
    name: product.name,
    categoryId: product.categoryId,
    subcategoryIds: [...product.subcategoryIds],
    description: product.description ?? '',
    keywordsRaw: product.keywords.join(', '),
    isActive: product.isActive,
    // En productos simples, recupera la imagen aunque haya quedado guardada en la variante implícita.
    localImagePath: multiVariant
      ? product.localImagePath
      : (product.localImagePath ?? primaryVariant?.localImagePath ?? null),
    remoteImageUrl: multiVariant
      ? product.remoteImageUrl
      : (product.remoteImageUrl ?? primaryVariant?.remoteImageUrl ?? null),
    multiVariant,
    variants:
      mappedVariants.length > 0
        ? mappedVariants
        : [createEmptyVariantDraft({ label: 'Estándar', isDefault: true })],
  };
}
