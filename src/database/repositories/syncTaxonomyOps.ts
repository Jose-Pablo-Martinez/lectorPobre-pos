/**
 * @file syncTaxonomyOps.ts
 * @description Resolución y alta transaccional de categorías, subcategorías y producto padre
 * `web_sync` para la importación CSV en modo `set` (`syncSetExecutor.ts`).
 * @satisfies RF-03, RF-05, RNF-03
 */
import type { CsvStockRow } from '@/core/domain';
import type { IDatabaseTransaction } from '@/core/ports';
import { normalizeText } from '@/core/services/textNormalizer';
import { replaceProductKeywords, replaceProductSubcategories } from './productHydrator';
import { generateEntityId } from './sequenceHelper';

function toSafeSlug(value: string, fallback: string): string {
  const normalized = normalizeText(value).replaceAll(' ', '-');
  return normalized || fallback;
}

async function resolveOrCreateCategoryId(
  tx: IDatabaseTransaction,
  rawCategoryName: string | null,
  nowIso: string,
  cache: Map<string, string>,
): Promise<string> {
  const name = rawCategoryName?.trim() || 'General';
  const slug = toSafeSlug(name, 'general');
  const cacheKey = `${name.toLowerCase()}::${slug}`;
  const cached = cache.get(cacheKey);
  if (cached) {
    return cached;
  }
  const existing = await tx.query<{ readonly id: string }>(
    'SELECT id FROM categories WHERE lower(trim(name)) = lower(trim(?)) OR slug = ? LIMIT 1',
    [name, slug],
  );
  if (existing[0]) {
    cache.set(cacheKey, existing[0].id);
    return existing[0].id;
  }
  const id = generateEntityId();
  await tx.execute(
    'INSERT INTO categories (id, sanity_id, name, slug, sort_order, updated_at) VALUES (?, NULL, ?, ?, 0, ?)',
    [id, name, slug, nowIso],
  );
  cache.set(cacheKey, id);
  return id;
}

async function resolveOrCreateSubcategoryIds(
  tx: IDatabaseTransaction,
  categoryId: string,
  names: readonly string[],
  nowIso: string,
): Promise<readonly string[]> {
  const uniqueIds = new Set<string>();
  for (const rawName of names) {
    const clean = rawName.trim();
    if (clean.length === 0) {
      continue;
    }
    const slug = toSafeSlug(clean, 'subcategoria');
    const existing = await tx.query<{ readonly id: string }>(
      'SELECT id FROM subcategories WHERE category_id = ? AND (lower(trim(name)) = lower(trim(?)) OR slug = ?) LIMIT 1',
      [categoryId, clean, slug],
    );
    if (existing[0]) {
      uniqueIds.add(existing[0].id);
      continue;
    }
    const id = generateEntityId();
    await tx.execute(
      'INSERT INTO subcategories (id, sanity_id, category_id, name, slug, sort_order, updated_at) VALUES (?, NULL, ?, ?, ?, 0, ?)',
      [id, categoryId, clean, slug, nowIso],
    );
    uniqueIds.add(id);
  }
  return Array.from(uniqueIds);
}

async function insertNewParentProduct(
  tx: IDatabaseTransaction,
  first: CsvStockRow,
  categoryCache: Map<string, string>,
  nowIso: string,
): Promise<string> {
  const productId = generateEntityId();
  const categoryId = await resolveOrCreateCategoryId(tx, first.categoryName, nowIso, categoryCache);
  const subcategoryIds = await resolveOrCreateSubcategoryIds(
    tx,
    categoryId,
    first.subcategoryNames,
    nowIso,
  );
  await tx.execute(
    `INSERT INTO products (
      id, sanity_id, name, slug, description, category_id, is_active,
      product_scope, remote_image_url, local_image_path, created_at, updated_at
    ) VALUES (?, ?, ?, ?, NULL, ?, ?, 'web_sync', ?, NULL, ?, ?)`,
    [
      productId,
      first.sanityId,
      first.name,
      first.slug,
      categoryId,
      first.isActive ? 1 : 0,
      first.remoteImageUrl,
      nowIso,
      nowIso,
    ],
  );
  if (subcategoryIds.length > 0) {
    await replaceProductSubcategories(tx, productId, subcategoryIds);
  }
  if (first.keywords.length > 0) {
    await replaceProductKeywords(tx, productId, first.keywords);
  }
  return productId;
}

/**
 * Resuelve el producto padre `web_sync` asociado a un `sanity_id` o lo crea con su taxonomía
 * (`categories`, `subcategories`, `product_subcategories`, `product_keywords`).
 */
export async function ensureParentProductFromGroup(
  tx: IDatabaseTransaction,
  groupRows: readonly CsvStockRow[],
  categoryCache: Map<string, string>,
  nowIso: string,
): Promise<{ readonly productId: string; readonly hasDefaultVariant: boolean }> {
  const first = groupRows[0]!;
  const existingParent = await tx.query<{ readonly id: string }>(
    'SELECT id FROM products WHERE sanity_id = ? LIMIT 1',
    [first.sanityId],
  );
  if (existingParent[0]) {
    const defaultRow = await tx.query<{ readonly id: string }>(
      'SELECT id FROM product_variants WHERE product_id = ? AND is_default = 1 LIMIT 1',
      [existingParent[0].id],
    );
    return { productId: existingParent[0].id, hasDefaultVariant: Boolean(defaultRow[0]) };
  }
  const productId = await insertNewParentProduct(tx, first, categoryCache, nowIso);
  return { productId, hasDefaultVariant: false };
}
