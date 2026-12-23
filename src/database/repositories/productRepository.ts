/**
 * @file productRepository.ts
 * @description Repositorio 3FN parametrizado de catálogo: categorías, subcategorías, alta
 * manual (`pos_only` por defecto con variante implícita `is_default = 1` o multi-variante),
 * edición con limpieza automática por triggers y vista `v_variant_available_stock`.
 * @satisfies RF-01, RF-02, RF-05, RNF-03, RNF-05, RNF-07
 */
import { AppError } from '@/core/domain';
import type { ProductScope, ProductVariant, ProductWithVariants } from '@/core/domain';
import type { IClock, IDatabaseAdapter, IDatabaseTransaction } from '@/core/ports';
import {
  type ProductDbRow,
  type ProductVariantDbRow,
  type VariantAttributeDbRow,
  mapProductVariantRow,
  mapVariantAttributeRow,
} from './catalogRowMappers';
import { createCatalogTaxonomyOps } from './catalogTaxonomyOps';
import type {
  CreateProductInput,
  CreateProductVariantInput,
  UpdateProductInput,
  UpdateVariantInput,
} from './catalogTypes';
import { resolveActiveFlag, resolvePatchValue } from './patchHelper';
import {
  hydrateProductsFromRows,
  insertProductVariantRow,
  replaceProductKeywords,
  replaceProductSubcategories,
  replaceVariantAttributes,
} from './productHydrator';
import { generateEntityId } from './sequenceHelper';

export type {
  CreateCategoryInput,
  CreateProductInput,
  CreateProductVariantInput,
  CreateSubcategoryInput,
  UpdateProductInput,
  UpdateVariantInput,
  VariantAttributeInput,
} from './catalogTypes';

/** Resultado al solicitar la eliminación de una variante existente en 3FN. */
export interface DeleteVariantResult {
  readonly outcome: 'deleted' | 'deactivated';
}

/** Resultado al solicitar la eliminación de un producto completo (hard-delete o baja lógica). */
export interface DeleteProductResult {
  readonly outcome: 'deleted' | 'deactivated';
  readonly orphanedImagePaths: readonly string[];
}

async function hasVariantOperationalHistory(
  tx: IDatabaseTransaction,
  variantId: string,
): Promise<boolean> {
  const checks: readonly string[] = [
    'SELECT 1 AS found FROM ticket_items WHERE variant_id = ? LIMIT 1',
    'SELECT 1 AS found FROM inventory_note_items WHERE variant_id = ? LIMIT 1',
    'SELECT 1 AS found FROM partner_settlement_items WHERE variant_id = ? LIMIT 1',
    "SELECT 1 AS found FROM inventory_movements WHERE variant_id = ? AND movement_type != 'initial_load' LIMIT 1",
  ];
  for (const sql of checks) {
    const rows = await tx.query<{ readonly found: number }>(sql, [variantId]);
    if (rows.length > 0) {
      return true;
    }
  }
  return false;
}

async function readHydratedVariant(
  db: IDatabaseAdapter,
  variantId: string,
): Promise<ProductVariant> {
  const rows = await db.query<ProductVariantDbRow>(
    'SELECT * FROM product_variants WHERE id = ?',
    [variantId],
  );
  const attrs = await db.query<VariantAttributeDbRow>(
    'SELECT variant_id, attr_name, attr_value FROM variant_attributes WHERE variant_id = ?',
    [variantId],
  );
  return mapProductVariantRow(rows[0]!, attrs.map(mapVariantAttributeRow));
}

function buildInitialVariants(input: CreateProductInput): readonly CreateProductVariantInput[] {
  if (input.variants && input.variants.length > 0) {
    return input.variants;
  }
  return [
    {
      label: 'Estándar',
      isDefault: true,
      sku: input.sku ?? null,
      stock: input.stock ?? 0,
      priceCents: input.priceCents ?? 0,
      costCents: input.costCents ?? 0,
      isActive: input.isActive ?? true,
    },
  ];
}

/**
 * Crea el repositorio parametrizado de catálogo (`categories`, `subcategories`, `products`, `product_variants`).
 *
 * @param db - Adaptador SQLite activo (`IDatabaseAdapter`).
 * @param clock - Reloj UTC inyectable para trazabilidad determinista.
 * @returns API del repositorio de productos y variantes.
 * @satisfies RF-01, RF-02, RF-05, RNF-05, RNF-07
 */
export function createProductRepository(db: IDatabaseAdapter, clock: IClock) {
  const taxonomy = createCatalogTaxonomyOps(db, clock);

  async function getProductById(productId: string): Promise<ProductWithVariants | null> {
    const rows = await db.query<ProductDbRow>('SELECT * FROM products WHERE id = ?', [productId]);
    const hydrated = await hydrateProductsFromRows(db, rows, false);
    return hydrated[0] ?? null;
  }

  async function listProductsWithVariants(
    includeInactive = false,
  ): Promise<readonly ProductWithVariants[]> {
    const sql = includeInactive
      ? 'SELECT * FROM products ORDER BY name ASC'
      : 'SELECT * FROM products WHERE is_active = 1 ORDER BY name ASC';
    const rows = await db.query<ProductDbRow>(sql);
    return hydrateProductsFromRows(db, rows, !includeInactive);
  }

  async function createProduct(input: CreateProductInput): Promise<ProductWithVariants> {
    const productId = input.id ?? generateEntityId();
    const scope: ProductScope = input.productScope ?? 'pos_only';
    const sanityId = scope === 'web_sync' ? (input.sanityId?.trim() ?? null) : null;
    const nowIso = clock.nowIso();
    const variantsToCreate = buildInitialVariants(input);

    await db.runTransaction(async (tx) => {
      await tx.execute(
        `INSERT INTO products (
          id, sanity_id, name, slug, description, category_id, is_active,
          product_scope, remote_image_url, local_image_path, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          productId,
          sanityId,
          input.name.trim(),
          input.slug ?? null,
          input.description ?? null,
          input.categoryId,
          input.isActive === false ? 0 : 1,
          scope,
          input.remoteImageUrl ?? null,
          input.localImagePath ?? null,
          nowIso,
          nowIso,
        ],
      );
      if (input.subcategoryIds && input.subcategoryIds.length > 0) {
        await replaceProductSubcategories(tx, productId, input.subcategoryIds);
      }
      if (input.keywords && input.keywords.length > 0) {
        await replaceProductKeywords(tx, productId, input.keywords);
      }
      for (const variant of variantsToCreate) {
        await insertProductVariantRow(tx, productId, variant, nowIso);
      }
    });

    const created = await getProductById(productId);
    return created!;
  }

  async function updateProduct(
    productId: string,
    patch: UpdateProductInput,
  ): Promise<ProductWithVariants> {
    const nowIso = clock.nowIso();
    await db.runTransaction(async (tx) => {
      const existingRows = await tx.query<ProductDbRow>('SELECT * FROM products WHERE id = ?', [
        productId,
      ]);
      const current = existingRows[0];
      if (!current) {
        throw new AppError('PRODUCT_NOT_FOUND', `No existe el producto "${productId}".`);
      }
      await tx.execute(
        `UPDATE products
         SET name = ?, slug = ?, description = ?, category_id = ?, is_active = ?,
             remote_image_url = ?, local_image_path = ?, updated_at = ?
         WHERE id = ?`,
        [
          patch.name !== undefined ? patch.name.trim() : current.name,
          resolvePatchValue(patch.slug, current.slug),
          resolvePatchValue(patch.description, current.description),
          patch.categoryId ?? current.category_id,
          resolveActiveFlag(patch.isActive, current.is_active),
          resolvePatchValue(patch.remoteImageUrl, current.remote_image_url),
          resolvePatchValue(patch.localImagePath, current.local_image_path),
          nowIso,
          productId,
        ],
      );
      if (patch.subcategoryIds !== undefined) {
        await replaceProductSubcategories(tx, productId, patch.subcategoryIds);
      }
      if (patch.keywords !== undefined) {
        await replaceProductKeywords(tx, productId, patch.keywords);
      }
    });

    const updated = await getProductById(productId);
    return updated!;
  }

  async function updateVariant(
    variantId: string,
    patch: UpdateVariantInput,
  ): Promise<ProductVariant> {
    const nowIso = clock.nowIso();
    await db.runTransaction(async (tx) => {
      const rows = await tx.query<ProductVariantDbRow>(
        'SELECT * FROM product_variants WHERE id = ?',
        [variantId],
      );
      const current = rows[0];
      if (!current) {
        throw new AppError('VARIANT_NOT_FOUND', `No existe la variante "${variantId}".`);
      }
      await tx.execute(
        `UPDATE product_variants
         SET label = ?, sku = ?, price_cents = ?, cost_cents = ?, is_active = ?,
             low_stock_threshold = ?, remote_image_url = ?, local_image_path = ?,
             sort_order = ?, updated_at = ?
         WHERE id = ?`,
        [
          patch.label !== undefined ? patch.label.trim() : current.label,
          resolvePatchValue(patch.sku, current.sku),
          patch.priceCents ?? current.price_cents,
          patch.costCents ?? current.cost_cents,
          resolveActiveFlag(patch.isActive, current.is_active),
          resolvePatchValue(patch.lowStockThreshold, current.low_stock_threshold),
          resolvePatchValue(patch.remoteImageUrl, current.remote_image_url),
          resolvePatchValue(patch.localImagePath, current.local_image_path),
          patch.sortOrder ?? current.sort_order,
          nowIso,
          variantId,
        ],
      );
      if (patch.attributes !== undefined) {
        await replaceVariantAttributes(tx, variantId, patch.attributes);
      }
    });

    return readHydratedVariant(db, variantId);
  }

  async function addVariant(
    productId: string,
    input: CreateProductVariantInput,
  ): Promise<ProductVariant> {
    const nowIso = clock.nowIso();
    const variantId = await db.runTransaction(async (tx) => {
      const existing = await tx.query<{ readonly id: string }>(
        'SELECT id FROM products WHERE id = ?',
        [productId],
      );
      if (!existing[0]) {
        throw new AppError('PRODUCT_NOT_FOUND', `No existe el producto "${productId}".`);
      }
      const createdId = await insertProductVariantRow(tx, productId, input, nowIso);
      await tx.execute('UPDATE products SET updated_at = ? WHERE id = ?', [nowIso, productId]);
      return createdId;
    });

    return readHydratedVariant(db, variantId);
  }

  async function deleteVariant(variantId: string): Promise<DeleteVariantResult> {
    const nowIso = clock.nowIso();
    return db.runTransaction(async (tx) => {
      const targetRows = await tx.query<{
        readonly id: string;
        readonly product_id: string;
        readonly is_default: number;
      }>('SELECT id, product_id, is_default FROM product_variants WHERE id = ?', [variantId]);
      const target = targetRows[0];
      if (!target) {
        throw new AppError('VARIANT_NOT_FOUND', `No existe la variante "${variantId}".`);
      }

      const countRows = await tx.query<{ readonly total: number }>(
        'SELECT COUNT(*) AS total FROM product_variants WHERE product_id = ?',
        [target.product_id],
      );
      if ((countRows[0]?.total ?? 0) <= 1) {
        throw new AppError('INVALID_AMOUNT', 'El producto debe conservar al menos una variante.');
      }

      const hasHistory = await hasVariantOperationalHistory(tx, variantId);
      if (hasHistory) {
        // SQLite protege integridad contable (`ON DELETE RESTRICT`); se desactiva en lugar de borrar.
        await tx.execute(
          'UPDATE product_variants SET is_active = 0, updated_at = ? WHERE id = ?',
          [nowIso, variantId],
        );
        await tx.execute('UPDATE products SET updated_at = ? WHERE id = ?', [
          nowIso,
          target.product_id,
        ]);
        return { outcome: 'deactivated' as const };
      }

      await tx.execute(
        "DELETE FROM inventory_movements WHERE variant_id = ? AND movement_type = 'initial_load'",
        [variantId],
      );
      await tx.execute('DELETE FROM product_variants WHERE id = ?', [variantId]);

      if (target.is_default === 1) {
        const siblings = await tx.query<{ readonly id: string }>(
          'SELECT id FROM product_variants WHERE product_id = ? ORDER BY sort_order ASC, created_at ASC LIMIT 1',
          [target.product_id],
        );
        const replacement = siblings[0];
        if (replacement) {
          await tx.execute(
            'UPDATE product_variants SET is_default = 1, updated_at = ? WHERE id = ?',
            [nowIso, replacement.id],
          );
        }
      }

      await tx.execute('UPDATE products SET updated_at = ? WHERE id = ?', [
        nowIso,
        target.product_id,
      ]);
      return { outcome: 'deleted' as const };
    });
  }

  async function deleteProduct(productId: string): Promise<DeleteProductResult> {
    const nowIso = clock.nowIso();
    return db.runTransaction(async (tx) => {
      const productRows = await tx.query<{
        readonly id: string;
        readonly local_image_path: string | null;
      }>('SELECT id, local_image_path FROM products WHERE id = ?', [productId]);
      const productRow = productRows[0];
      if (!productRow) {
        throw new AppError('PRODUCT_NOT_FOUND', `No existe el producto "${productId}".`);
      }

      const variantRows = await tx.query<{
        readonly id: string;
        readonly local_image_path: string | null;
      }>('SELECT id, local_image_path FROM product_variants WHERE product_id = ?', [productId]);

      let hasHistory = false;
      for (const variant of variantRows) {
        if (await hasVariantOperationalHistory(tx, variant.id)) {
          hasHistory = true;
          break;
        }
      }

      if (hasHistory) {
        // SQLite protege integridad contable (`ON DELETE RESTRICT`); se desactiva todo el producto.
        await tx.execute('UPDATE products SET is_active = 0, updated_at = ? WHERE id = ?', [
          nowIso,
          productId,
        ]);
        await tx.execute(
          'UPDATE product_variants SET is_active = 0, updated_at = ? WHERE product_id = ?',
          [nowIso, productId],
        );
        return { outcome: 'deactivated' as const, orphanedImagePaths: [] };
      }

      const orphanedImagePaths: string[] = [];
      if (productRow.local_image_path) {
        orphanedImagePaths.push(productRow.local_image_path);
      }
      for (const variant of variantRows) {
        if (variant.local_image_path) {
          orphanedImagePaths.push(variant.local_image_path);
        }
        await tx.execute(
          "DELETE FROM inventory_movements WHERE variant_id = ? AND movement_type = 'initial_load'",
          [variant.id],
        );
      }
      await tx.execute('DELETE FROM product_variants WHERE product_id = ?', [productId]);
      await tx.execute('DELETE FROM products WHERE id = ?', [productId]);
      return { outcome: 'deleted' as const, orphanedImagePaths };
    });
  }

  return {
    ...taxonomy,
    createProduct,
    updateProduct,
    deleteProduct,
    addVariant,
    updateVariant,
    deleteVariant,
    getProductById,
    listProductsWithVariants,
  };
}
