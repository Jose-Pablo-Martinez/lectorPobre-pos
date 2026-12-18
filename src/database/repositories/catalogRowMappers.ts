/**
 * @file catalogRowMappers.ts
 * @description Filas SQLite tipadas y mapeadores puros 1:1 para catálogo (`categories`,
 * `subcategories`, `products`, `product_variants`, `variant_attributes`, disponibilidad y Kardex).
 * @satisfies RF-01, RF-02, RF-05, RNF-07
 */
import type {
  Category,
  InventoryMovement,
  MovementType,
  Product,
  ProductScope,
  ProductVariant,
  Subcategory,
  VariantAttribute,
  VariantStockAvailability,
} from '@/core/domain';

export interface CategoryDbRow {
  readonly id: string;
  readonly sanity_id: string | null;
  readonly name: string;
  readonly slug: string;
  readonly sort_order: number;
  readonly updated_at: string;
}

export interface SubcategoryDbRow extends CategoryDbRow {
  readonly category_id: string;
}

export interface ProductDbRow {
  readonly id: string;
  readonly sanity_id: string | null;
  readonly name: string;
  readonly slug: string | null;
  readonly description: string | null;
  readonly category_id: string;
  readonly is_active: number;
  readonly product_scope: ProductScope;
  readonly remote_image_url: string | null;
  readonly local_image_path: string | null;
  readonly sanity_rev: string | null;
  readonly sanity_updated_at: string | null;
  readonly created_at: string;
  readonly updated_at: string;
}

export interface ProductVariantDbRow {
  readonly id: string;
  readonly product_id: string;
  readonly sanity_variant_key: string | null;
  readonly sku: string | null;
  readonly label: string;
  readonly is_default: number;
  readonly stock: number;
  readonly price_cents: number;
  readonly cost_cents: number;
  readonly is_active: number;
  readonly low_stock_threshold: number | null;
  readonly remote_image_url: string | null;
  readonly local_image_path: string | null;
  readonly sort_order: number;
  readonly created_at: string;
  readonly updated_at: string;
}

export interface VariantAttributeDbRow {
  readonly variant_id: string;
  readonly attr_name: string;
  readonly attr_value: string;
}

export interface VariantAvailabilityDbRow {
  readonly variant_id: string;
  readonly product_id: string;
  readonly physical_stock: number;
  readonly reserved_in_drafts: number;
  readonly available_stock: number;
}

export interface InventoryMovementDbRow {
  readonly id: string;
  readonly variant_id: string;
  readonly movement_type: MovementType;
  readonly quantity_delta: number;
  readonly stock_before: number;
  readonly stock_after: number;
  readonly reference_type: string | null;
  readonly reference_id: string | null;
  readonly reason: string | null;
  readonly created_at: string;
}

/** Convierte una fila `categories` a entidad `Category`. */
export function mapCategoryRow(row: CategoryDbRow): Category {
  return {
    id: row.id,
    sanityId: row.sanity_id,
    name: row.name,
    slug: row.slug,
    sortOrder: row.sort_order,
    updatedAt: row.updated_at,
  };
}

/** Convierte una fila `subcategories` a entidad `Subcategory`. */
export function mapSubcategoryRow(row: SubcategoryDbRow): Subcategory {
  return {
    ...mapCategoryRow(row),
    categoryId: row.category_id,
  };
}

/** Convierte una fila `products` a entidad `Product`. */
export function mapProductRow(row: ProductDbRow): Product {
  return {
    id: row.id,
    sanityId: row.sanity_id,
    name: row.name,
    slug: row.slug,
    description: row.description,
    categoryId: row.category_id,
    isActive: row.is_active === 1,
    productScope: row.product_scope,
    remoteImageUrl: row.remote_image_url,
    localImagePath: row.local_image_path,
    sanityRev: row.sanity_rev,
    sanityUpdatedAt: row.sanity_updated_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

/** Convierte una fila `variant_attributes` a entidad `VariantAttribute`. */
export function mapVariantAttributeRow(row: VariantAttributeDbRow): VariantAttribute {
  return {
    variantId: row.variant_id,
    attrName: row.attr_name,
    attrValue: row.attr_value,
  };
}

/** Convierte una fila `product_variants` y sus atributos 3FN a entidad `ProductVariant`. */
export function mapProductVariantRow(
  row: ProductVariantDbRow,
  attributes: readonly VariantAttribute[],
): ProductVariant {
  return {
    id: row.id,
    productId: row.product_id,
    sanityVariantKey: row.sanity_variant_key,
    sku: row.sku,
    label: row.label,
    isDefault: row.is_default === 1,
    stock: row.stock,
    priceCents: row.price_cents,
    costCents: row.cost_cents,
    isActive: row.is_active === 1,
    lowStockThreshold: row.low_stock_threshold,
    remoteImageUrl: row.remote_image_url,
    localImagePath: row.local_image_path,
    sortOrder: row.sort_order,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    attributes,
  };
}

/** Convierte una fila `v_variant_available_stock` a `VariantStockAvailability`. */
export function mapVariantAvailabilityRow(row: VariantAvailabilityDbRow): VariantStockAvailability {
  return {
    variantId: row.variant_id,
    productId: row.product_id,
    physicalStock: row.physical_stock,
    reservedInDrafts: row.reserved_in_drafts,
    availableStock: row.available_stock,
  };
}

/** Convierte una fila `inventory_movements` a entidad `InventoryMovement`. */
export function mapInventoryMovementRow(row: InventoryMovementDbRow): InventoryMovement {
  return {
    id: row.id,
    variantId: row.variant_id,
    movementType: row.movement_type,
    quantityDelta: row.quantity_delta,
    stockBefore: row.stock_before,
    stockAfter: row.stock_after,
    referenceType: row.reference_type,
    referenceId: row.reference_id,
    reason: row.reason,
    createdAt: row.created_at,
  };
}
