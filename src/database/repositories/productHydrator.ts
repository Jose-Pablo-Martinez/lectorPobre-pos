/**
 * @file productHydrator.ts
 * @description Helpers de hidratación por lotes (cero consultas N+1) e inserción normalizada
 * en 3FN para variantes, atributos, subcategorías y palabras clave en `productRepository.ts`.
 * @satisfies RF-01, RF-02, RF-06, RNF-02, RNF-03
 */
import type { ProductVariant, ProductWithVariants, VariantAttribute } from '@/core/domain';
import type { IDatabaseAdapter, IDatabaseTransaction } from '@/core/ports';
import { type CreateProductVariantInput, type VariantAttributeInput } from './catalogTypes';
import {
  type ProductDbRow,
  type ProductVariantDbRow,
  type VariantAttributeDbRow,
  mapProductRow,
  mapProductVariantRow,
  mapVariantAttributeRow,
} from './catalogRowMappers';
import { appendInventoryMovement, generateEntityId } from './sequenceHelper';
import { rethrowMappedSqliteError } from './sqliteErrorMapper';

interface SubcategoryLinkRow {
  readonly product_id: string;
  readonly subcategory_id: string;
}

interface KeywordLinkRow {
  readonly product_id: string;
  readonly keyword: string;
}

function appendToMapArray<T>(map: Map<string, T[]>, key: string, item: T): void {
  const existing = map.get(key);
  if (existing) {
    existing.push(item);
    return;
  }
  map.set(key, [item]);
}

/**
 * Reemplaza los atributos clave-valor 3FN de una variante (`variant_attributes`).
 *
 * @param tx - Transacción SQLite activa.
 * @param variantId - Identificador de `product_variants`.
 * @param attributes - Pares clave-valor limpios.
 */
export async function replaceVariantAttributes(
  tx: IDatabaseTransaction,
  variantId: string,
  attributes: readonly VariantAttributeInput[],
): Promise<void> {
  await tx.execute('DELETE FROM variant_attributes WHERE variant_id = ?', [variantId]);
  // Deduplica por clave insensible a mayúsculas evitando violar PK (variant_id, attr_name).
  const deduped = new Map<string, { readonly attrName: string; readonly attrValue: string }>();
  for (const attr of attributes) {
    const attrName = attr.attrName.trim();
    const attrValue = attr.attrValue.trim();
    if (attrName.length === 0 || attrValue.length === 0) {
      continue;
    }
    deduped.set(attrName.toLowerCase(), { attrName, attrValue });
  }
  for (const attr of deduped.values()) {
    await tx.execute(
      'INSERT INTO variant_attributes (variant_id, attr_name, attr_value) VALUES (?, ?, ?)',
      [variantId, attr.attrName, attr.attrValue],
    );
  }
}

/**
 * Reemplaza las subcategorías ligadas a un producto validando la jerarquía padre-hija vía triggers 3FN.
 *
 * @param tx - Transacción SQLite activa.
 * @param productId - Identificador de `products`.
 * @param subcategoryIds - Lista de subcategorías pertenecientes a la categoría padre.
 * @throws {AppError} `SUBCATEGORY_CATEGORY_MISMATCH` si alguna subcategoría pertenece a otra categoría.
 */
export async function replaceProductSubcategories(
  tx: IDatabaseTransaction,
  productId: string,
  subcategoryIds: readonly string[],
): Promise<void> {
  await tx.execute('DELETE FROM product_subcategories WHERE product_id = ?', [productId]);
  const uniqueIds = new Set(subcategoryIds);
  for (const subcategoryId of uniqueIds) {
    try {
      await tx.execute(
        'INSERT INTO product_subcategories (product_id, subcategory_id) VALUES (?, ?)',
        [productId, subcategoryId],
      );
    } catch (error) {
      rethrowMappedSqliteError(error);
    }
  }
}

/**
 * Reemplaza las palabras clave indexadas de un producto (`product_keywords`).
 *
 * @param tx - Transacción SQLite activa.
 * @param productId - Identificador de `products`.
 * @param keywords - Términos de búsqueda.
 */
export async function replaceProductKeywords(
  tx: IDatabaseTransaction,
  productId: string,
  keywords: readonly string[],
): Promise<void> {
  await tx.execute('DELETE FROM product_keywords WHERE product_id = ?', [productId]);
  const seen = new Set<string>();
  for (const rawKeyword of keywords) {
    const clean = rawKeyword.trim();
    if (clean.length === 0 || seen.has(clean)) {
      continue;
    }
    seen.add(clean);
    await tx.execute('INSERT INTO product_keywords (product_id, keyword) VALUES (?, ?)', [
      productId,
      clean,
    ]);
  }
}

/**
 * Inserta una variante vendible, sus atributos 3FN y el movimiento `initial_load` si nace con stock.
 *
 * @param tx - Transacción SQLite activa.
 * @param productId - Producto padre propietario.
 * @param variant - Datos de entrada de la variante.
 * @param nowIso - Marca temporal ISO-8601 UTC.
 * @returns Identificador final asignado a la variante.
 */
export async function insertProductVariantRow(
  tx: IDatabaseTransaction,
  productId: string,
  variant: CreateProductVariantInput,
  nowIso: string,
): Promise<string> {
  const variantId = variant.id ?? generateEntityId();
  const initialStock = variant.stock ?? 0;

  await tx.execute(
    `INSERT INTO product_variants (
      id, product_id, sanity_variant_key, sku, label, is_default, stock,
      price_cents, cost_cents, is_active, low_stock_threshold,
      remote_image_url, local_image_path, sort_order, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      variantId,
      productId,
      variant.sanityVariantKey ?? null,
      variant.sku ?? null,
      variant.label.trim(),
      variant.isDefault ? 1 : 0,
      initialStock,
      variant.priceCents,
      variant.costCents ?? 0,
      variant.isActive === false ? 0 : 1,
      variant.lowStockThreshold ?? null,
      variant.remoteImageUrl ?? null,
      variant.localImagePath ?? null,
      variant.sortOrder ?? 0,
      nowIso,
      nowIso,
    ],
  );

  if (variant.attributes && variant.attributes.length > 0) {
    await replaceVariantAttributes(tx, variantId, variant.attributes);
  }

  if (initialStock > 0) {
    await appendInventoryMovement(tx, {
      variantId,
      movementType: 'initial_load',
      quantityDelta: initialStock,
      stockBefore: 0,
      stockAfter: initialStock,
      referenceType: 'product',
      referenceId: productId,
      reason: 'Carga inicial de producto',
      createdAt: nowIso,
    });
  }

  return variantId;
}

/**
 * Hidrata productos con variantes, atributos, subcategorías y palabras clave en 5 consultas planas.
 *
 * @param db - Adaptador o transacción SQLite.
 * @param productRows - Filas base de `products` ya filtradas/ordenadas.
 * @param onlyActiveVariants - Si es `true`, omite variantes inactivas.
 * @returns Arreglo inmutable de `ProductWithVariants`.
 * @satisfies RF-01, RNF-02
 */
export async function hydrateProductsFromRows(
  db: Pick<IDatabaseAdapter, 'query'>,
  productRows: readonly ProductDbRow[],
  onlyActiveVariants: boolean,
): Promise<readonly ProductWithVariants[]> {
  if (productRows.length === 0) {
    return [];
  }
  const variantSql = onlyActiveVariants
    ? 'SELECT * FROM product_variants WHERE is_active = 1 ORDER BY sort_order ASC, label ASC'
    : 'SELECT * FROM product_variants ORDER BY sort_order ASC, label ASC';

  const [variantRows, attrRows, subcatRows, keywordRows] = await Promise.all([
    db.query<ProductVariantDbRow>(variantSql),
    db.query<VariantAttributeDbRow>(
      'SELECT variant_id, attr_name, attr_value FROM variant_attributes',
    ),
    db.query<SubcategoryLinkRow>('SELECT product_id, subcategory_id FROM product_subcategories'),
    db.query<KeywordLinkRow>('SELECT product_id, keyword FROM product_keywords'),
  ]);

  const attrsByVariant = new Map<string, VariantAttribute[]>();
  for (const attr of attrRows) {
    appendToMapArray(attrsByVariant, attr.variant_id, mapVariantAttributeRow(attr));
  }

  const variantsByProduct = new Map<string, ProductVariant[]>();
  for (const variant of variantRows) {
    const mapped = mapProductVariantRow(variant, attrsByVariant.get(variant.id) ?? []);
    appendToMapArray(variantsByProduct, variant.product_id, mapped);
  }

  const subcatsByProduct = new Map<string, string[]>();
  for (const link of subcatRows) {
    appendToMapArray(subcatsByProduct, link.product_id, link.subcategory_id);
  }

  const keywordsByProduct = new Map<string, string[]>();
  for (const link of keywordRows) {
    appendToMapArray(keywordsByProduct, link.product_id, link.keyword);
  }

  return productRows.map((row) => ({
    ...mapProductRow(row),
    variants: variantsByProduct.get(row.id) ?? [],
    subcategoryIds: subcatsByProduct.get(row.id) ?? [],
    keywords: keywordsByProduct.get(row.id) ?? [],
  }));
}
