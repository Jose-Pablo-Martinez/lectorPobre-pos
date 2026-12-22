/**
 * @file textNormalizer.ts
 * @description Normalización Unicode de texto, expansión de sinónimos artesanales alineada con
 * el catálogo web `lectorPobre`, búsqueda difusa tolerante a typos (Levenshtein acotada
 * anti-ReDoS) y filtrado combinado `AND` por categoría y subcategorías (`RF-06`).
 * @satisfies RF-06, RNF-04, RNF-05
 */
import type { Category, ProductWithVariants, Subcategory } from '../domain';

const MIN_FUZZY_TOKEN_LENGTH = 4;
const MIN_LONG_FUZZY_TOKEN_LENGTH = 7;
const MIN_PREFIX_LENGTH = 2;
const MAX_FUZZY_DISTANCE = 1;
const MAX_LONG_FUZZY_DISTANCE = 2;

/**
 * Grupos base de sinónimos compartidos con `lectorPobre` para el dominio de arte y manualidades.
 * @satisfies RF-06
 */
export const DEFAULT_SYNONYM_GROUPS: readonly (readonly string[])[] = [
  ['llavero', 'llaveros', 'keychain', 'yavero', 'yaveros', 'charm'],
  ['pin', 'pines', 'pins', 'broche', 'prendedor', 'badge'],
  ['sticker', 'stickers', 'calcomania', 'calcomanias', 'pegatina', 'vinil', 'vinilo'],
  ['print', 'prints', 'ilustracion', 'poster', 'lamina'],
  ['acrilico', 'acrilicos', 'transparente', 'acrylic'],
  ['resina', 'epoxica', 'epoxi', 'epoxy', 'domo'],
  ['gato', 'gatito', 'michi', 'felino'],
];

const SYNONYM_LOOKUP: ReadonlyMap<string, readonly string[]> = buildSynonymLookup();

/** Parámetros de búsqueda y filtrado `AND` sobre el catálogo local. */
export interface CatalogFilterInput {
  readonly query: string;
  readonly categoryId?: string | null;
  readonly subcategoryIds?: readonly string[];
  readonly includeInactive?: boolean;
}

function buildSynonymLookup(): ReadonlyMap<string, readonly string[]> {
  const map = new Map<string, readonly string[]>();
  for (const group of DEFAULT_SYNONYM_GROUPS) {
    for (const term of group) {
      map.set(term, group);
    }
  }
  return map;
}

/**
 * Normaliza un texto a minúsculas ASCII removiendo diacríticos NFD y puntuación mediante regexes lineales (`S5852`).
 *
 * @param value - Cadena original (ej. `"Llavero Dragón (Ed. Limitada)"`).
 * @returns Texto limpio en minúsculas con espacios colapsados.
 * @satisfies RF-06, RNF-05
 */
export function normalizeText(value: string): string {
  if (!value) {
    return '';
  }
  return value
    .toLowerCase()
    .normalize('NFD')
    .replaceAll(/[\u0300-\u036f]/g, '')
    .replaceAll(/[^a-z0-9\s]/g, ' ')
    .replaceAll(/\s+/g, ' ')
    .trim();
}

/**
 * Divide una consulta o texto normalizado en tokens individuales no vacíos.
 *
 * @param query - Texto de búsqueda capturado por el operador.
 * @returns Arreglo de tokens normalizados deduplicados preservando orden.
 * @satisfies RF-06
 */
export function tokenizeQuery(query: string): readonly string[] {
  const normalized = normalizeText(query);
  if (normalized.length === 0) {
    return [];
  }
  return Array.from(new Set(normalized.split(' ').filter((token) => token.length > 0)));
}

/**
 * Calcula la distancia de edición Levenshtein iterativa en `O(min(m, n))` de memoria.
 *
 * @param a - Primer token normalizado.
 * @param b - Segundo token normalizado.
 * @returns Número entero mínimo de ediciones entre ambas cadenas.
 * @satisfies RF-06, RNF-04
 */
export function levenshteinDistance(a: string, b: string): number {
  if (a === b) {
    return 0;
  }
  if (a.length === 0) {
    return b.length;
  }
  if (b.length === 0) {
    return a.length;
  }

  const [shorter, longer] = a.length <= b.length ? [a, b] : [b, a];
  let prev = Array.from({ length: shorter.length + 1 }, (_, index) => index);
  let curr = new Array<number>(shorter.length + 1).fill(0);

  for (let i = 1; i <= longer.length; i += 1) {
    curr[0] = i;
    const longerChar = longer[i - 1];
    for (let j = 1; j <= shorter.length; j += 1) {
      const cost = longerChar === shorter[j - 1] ? 0 : 1;
      const deletion = (prev[j] ?? 0) + 1;
      const insertion = (curr[j - 1] ?? 0) + 1;
      const substitution = (prev[j - 1] ?? 0) + cost;
      curr[j] = Math.min(deletion, insertion, substitution);
    }
    [prev, curr] = [curr, prev];
  }

  return prev[shorter.length] ?? longer.length;
}

function tokenMatchesCandidate(candidate: string, haystackTokens: readonly string[]): boolean {
  const maxDistance =
    candidate.length >= MIN_LONG_FUZZY_TOKEN_LENGTH
      ? MAX_LONG_FUZZY_DISTANCE
      : MAX_FUZZY_DISTANCE;
  for (const word of haystackTokens) {
    if (word === candidate) {
      return true;
    }
    if (candidate.length >= MIN_PREFIX_LENGTH && word.startsWith(candidate)) {
      return true;
    }
    const allowFuzzy =
      candidate.length >= MIN_FUZZY_TOKEN_LENGTH &&
      word.length >= MIN_FUZZY_TOKEN_LENGTH &&
      Math.abs(word.length - candidate.length) <= maxDistance;
    if (allowFuzzy && levenshteinDistance(candidate, word) <= maxDistance) {
      return true;
    }
  }
  return false;
}

/**
 * Evalúa si cada token de la consulta coincide (exacto, sinónimo, prefijo o typo distancia <= 1)
 * con alguno de los tokens indexados del producto y sus variantes (`RF-06`).
 *
 * @param haystackTokens - Tokens normalizados del producto (nombre, variantes, SKU y keywords).
 * @param queryTokens - Tokens normalizados de la consulta.
 * @returns `true` si la consulta está vacía o todos los tokens encuentran coincidencia.
 * @satisfies RF-06
 */
export function matchesSearchTokens(
  haystackTokens: readonly string[],
  queryTokens: readonly string[],
): boolean {
  if (queryTokens.length === 0) {
    return true;
  }
  if (haystackTokens.length === 0) {
    return false;
  }
  return queryTokens.every((token) => {
    const candidates = SYNONYM_LOOKUP.get(token) ?? [token];
    return candidates.some((candidate) => tokenMatchesCandidate(candidate, haystackTokens));
  });
}

/**
 * Construye el índice de tokens normalizados de un producto padre incluyendo etiquetas,
 * atributos y SKUs de sus variantes activas (`RF-06`).
 *
 * @param product - Producto completo con variantes, atributos y palabras clave.
 * @returns Lista deduplicada de tokens normalizados listos para filtrar en `< 100 ms`.
 * @satisfies RF-06, RNF-04
 */
export function buildProductSearchTokens(
  product: ProductWithVariants,
  extraTerms: readonly string[] = [],
): readonly string[] {
  const tokens = new Set<string>();
  const addFromText = (text: string | null | undefined): void => {
    if (!text) {
      return;
    }
    for (const token of tokenizeQuery(text)) {
      tokens.add(token);
    }
  };

  addFromText(product.name);
  addFromText(product.slug);
  for (const term of extraTerms) {
    addFromText(term);
  }
  for (const keyword of product.keywords) {
    addFromText(keyword);
  }
  for (const variant of product.variants) {
    if (!variant.isActive) {
      continue;
    }
    addFromText(variant.label);
    addFromText(variant.sku);
    for (const attr of variant.attributes ?? []) {
      addFromText(attr.attrValue);
    }
  }
  return Array.from(tokens);
}

function matchesMetadataFilters(product: ProductWithVariants, filter: CatalogFilterInput): boolean {
  if (!filter.includeInactive && !product.isActive) {
    return false;
  }
  if (filter.categoryId && product.categoryId !== filter.categoryId) {
    return false;
  }
  for (const subId of filter.subcategoryIds ?? []) {
    if (!product.subcategoryIds.includes(subId)) {
      return false;
    }
  }
  return true;
}

/**
 * Construye en una sola pasada el índice en memoria `product.id -> tokens` para búsquedas `< 100 ms`
 * sobre catálogos de `2,000+` variantes (`RF-06`, `RNF-04`).
 *
 * @param products - Catálogo enriquecido cargado desde SQLite.
 * @returns Mapa inmutable de tokens normalizados por producto.
 * @satisfies RF-06, RNF-04
 */
export function buildCatalogSearchIndex(
  products: readonly ProductWithVariants[],
  categories: readonly Pick<Category, 'id' | 'name'>[] = [],
  subcategories: readonly Pick<Subcategory, 'id' | 'name'>[] = [],
): ReadonlyMap<string, readonly string[]> {
  const categoryNames = new Map(categories.map((item) => [item.id, item.name]));
  const subcategoryNames = new Map(subcategories.map((item) => [item.id, item.name]));
  const index = new Map<string, readonly string[]>();
  for (const product of products) {
    const extraTerms: string[] = [];
    const categoryName = categoryNames.get(product.categoryId);
    if (categoryName) {
      extraTerms.push(categoryName);
    }
    for (const subId of product.subcategoryIds) {
      const subName = subcategoryNames.get(subId);
      if (subName) {
        extraTerms.push(subName);
      }
    }
    index.set(product.id, buildProductSearchTokens(product, extraTerms));
  }
  return index;
}

/**
 * Filtra un arreglo completo de productos en una sola tokenización de consulta, reutilizando
 * opcionalmente un índice precomputado con `buildCatalogSearchIndex` (`RF-06`, `RNF-04`).
 *
 * @param products - Catálogo de productos padre con variantes.
 * @param filter - Filtros de estado, categoría, subcategorías `AND` y texto difuso.
 * @param searchIndex - Índice opcional precomputado al cargar el catálogo.
 * @returns Productos que satisfacen todos los filtros combinados.
 * @satisfies RF-06, RNF-04
 */
export function filterCatalogProducts(
  products: readonly ProductWithVariants[],
  filter: CatalogFilterInput,
  searchIndex?: ReadonlyMap<string, readonly string[]>,
): readonly ProductWithVariants[] {
  const queryTokens = tokenizeQuery(filter.query);
  return products.filter((product) => {
    if (!matchesMetadataFilters(product, filter)) {
      return false;
    }
    if (queryTokens.length === 0) {
      return true;
    }
    const tokens = searchIndex?.get(product.id) ?? buildProductSearchTokens(product);
    return matchesSearchTokens(tokens, queryTokens);
  });
}

/**
 * Evalúa si un producto satisface simultáneamente visibilidad, categoría, todas las
 * subcategorías seleccionadas (`AND`) y la consulta difusa (`RF-06`).
 *
 * @param product - Producto padre enriquecido.
 * @param filter - Filtros activos del selector visual o catálogo de Inventario.
 * @returns `true` si cumple todos los criterios conjuntivos.
 * @satisfies RF-06
 */
export function matchesCatalogFilters(
  product: ProductWithVariants,
  filter: CatalogFilterInput,
): boolean {
  if (!matchesMetadataFilters(product, filter)) {
    return false;
  }
  const queryTokens = tokenizeQuery(filter.query);
  if (queryTokens.length === 0) {
    return true;
  }
  return matchesSearchTokens(buildProductSearchTokens(product), queryTokens);
}
