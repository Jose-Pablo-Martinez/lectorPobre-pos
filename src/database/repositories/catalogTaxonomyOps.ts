/**
 * @file catalogTaxonomyOps.ts
 * @description Consultas y altas parametrizadas de categorías, subcategorías y disponibilidad
 * (`v_variant_available_stock`) separadas de `productRepository.ts` para mantener cohesión (`<= 300` líneas).
 * @satisfies RF-01, RF-05, RF-09
 */
import type { Category, Subcategory, VariantStockAvailability } from '@/core/domain';
import type { IClock, IDatabaseAdapter } from '@/core/ports';
import {
  type CategoryDbRow,
  type SubcategoryDbRow,
  type VariantAvailabilityDbRow,
  mapCategoryRow,
  mapSubcategoryRow,
  mapVariantAvailabilityRow,
} from './catalogRowMappers';
import type { CreateCategoryInput, CreateSubcategoryInput } from './catalogTypes';
import { generateEntityId } from './sequenceHelper';

/**
 * Crea operaciones parametrizadas de taxonomía (`categories`, `subcategories`) y disponibilidad.
 *
 * @param db - Adaptador SQLite activo.
 * @param clock - Reloj UTC inyectable.
 * @returns Métodos de lectura y creación de taxonomía y disponibilidad en vivo.
 */
export function createCatalogTaxonomyOps(db: IDatabaseAdapter, clock: IClock) {
  async function createCategory(input: CreateCategoryInput): Promise<Category> {
    const id = input.id ?? generateEntityId();
    const updatedAt = clock.nowIso();
    await db.execute(
      'INSERT INTO categories (id, sanity_id, name, slug, sort_order, updated_at) VALUES (?, ?, ?, ?, ?, ?)',
      [
        id,
        input.sanityId ?? null,
        input.name.trim(),
        input.slug.trim(),
        input.sortOrder ?? 0,
        updatedAt,
      ],
    );
    const rows = await db.query<CategoryDbRow>('SELECT * FROM categories WHERE id = ?', [id]);
    return mapCategoryRow(rows[0]!);
  }

  async function listCategories(): Promise<readonly Category[]> {
    const rows = await db.query<CategoryDbRow>(
      'SELECT * FROM categories ORDER BY sort_order ASC, name ASC',
    );
    return rows.map(mapCategoryRow);
  }

  async function createSubcategory(input: CreateSubcategoryInput): Promise<Subcategory> {
    const id = input.id ?? generateEntityId();
    const updatedAt = clock.nowIso();
    const sanityId = input.sanityId ?? null;
    const cleanName = input.name.trim();
    const cleanSlug = input.slug.trim();
    const sortOrder = input.sortOrder ?? 0;

    await db.execute(
      'INSERT INTO subcategories (id, sanity_id, category_id, name, slug, sort_order, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [id, sanityId, input.categoryId, cleanName, cleanSlug, sortOrder, updatedAt],
    );
    return {
      id,
      sanityId,
      categoryId: input.categoryId,
      name: cleanName,
      slug: cleanSlug,
      sortOrder,
      updatedAt,
    };
  }

  async function listSubcategories(categoryId?: string): Promise<readonly Subcategory[]> {
    const sql = categoryId
      ? 'SELECT * FROM subcategories WHERE category_id = ? ORDER BY sort_order ASC, name ASC'
      : 'SELECT * FROM subcategories ORDER BY sort_order ASC, name ASC';
    const params = categoryId ? [categoryId] : [];
    const rows = await db.query<SubcategoryDbRow>(sql, params);
    return rows.map(mapSubcategoryRow);
  }

  async function getVariantStockAvailability(
    variantId: string,
  ): Promise<VariantStockAvailability | null> {
    const rows = await db.query<VariantAvailabilityDbRow>(
      'SELECT * FROM v_variant_available_stock WHERE variant_id = ?',
      [variantId],
    );
    return rows[0] ? mapVariantAvailabilityRow(rows[0]) : null;
  }

  async function listVariantStockAvailability(): Promise<readonly VariantStockAvailability[]> {
    const rows = await db.query<VariantAvailabilityDbRow>(
      'SELECT * FROM v_variant_available_stock',
    );
    return rows.map(mapVariantAvailabilityRow);
  }

  return {
    createCategory,
    listCategories,
    createSubcategory,
    listSubcategories,
    getVariantStockAvailability,
    listVariantStockAvailability,
  };
}
