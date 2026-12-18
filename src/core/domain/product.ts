/**
 * @file product.ts
 * @description Entidades inmutables de catálogo (categorías, subcategorías, productos padre
 * y variantes vendibles en 3FN sin piezas defectuosas ni `quality_grade`).
 * @satisfies RF-01, RF-02, RF-04, RF-05, RF-06, RNF-03
 */

/** Alcance de sincronización web del producto padre (`web_sync` exporta en P6.5-C; `pos_only` solo local). */
export const PRODUCT_SCOPES = ['web_sync', 'pos_only'] as const;

export type ProductScope = (typeof PRODUCT_SCOPES)[number];

/** Estados del semáforo de disponibilidad para variante o producto padre. */
export const STOCK_STATUSES = ['out_of_stock', 'low_stock', 'available'] as const;

export type StockStatus = (typeof STOCK_STATUSES)[number];

/** Categoría principal alineada con `categories` en SQLite y Sanity. */
export interface Category {
  readonly id: string;
  readonly sanityId: string | null;
  readonly name: string;
  readonly slug: string;
  readonly sortOrder: number;
  readonly updatedAt: string;
}

/** Subcategoría temática perteneciente a una categoría padre (`subcategories`). */
export interface Subcategory {
  readonly id: string;
  readonly sanityId: string | null;
  readonly categoryId: string;
  readonly name: string;
  readonly slug: string;
  readonly sortOrder: number;
  readonly updatedAt: string;
}

/** Par clave-valor atómico que describe una variante en 3FN (`variant_attributes`). */
export interface VariantAttribute {
  readonly variantId: string;
  readonly attrName: string;
  readonly attrValue: string;
}

/** Unidad vendible e inventariable asociada a un producto padre (`product_variants`). */
export interface ProductVariant {
  readonly id: string;
  readonly productId: string;
  readonly sanityVariantKey: string | null;
  readonly sku: string | null;
  readonly label: string;
  readonly isDefault: boolean;
  readonly stock: number;
  readonly priceCents: number;
  readonly costCents: number;
  readonly isActive: boolean;
  readonly lowStockThreshold: number | null;
  readonly remoteImageUrl: string | null;
  readonly localImagePath: string | null;
  readonly sortOrder: number;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly attributes?: readonly VariantAttribute[];
}

/** Entidad comercial padre (`products`) que agrupa una o más variantes vendibles. */
export interface Product {
  readonly id: string;
  readonly sanityId: string | null;
  readonly name: string;
  readonly slug: string | null;
  readonly description: string | null;
  readonly categoryId: string;
  readonly isActive: boolean;
  readonly productScope: ProductScope;
  readonly remoteImageUrl: string | null;
  readonly localImagePath: string | null;
  readonly sanityRev: string | null;
  readonly sanityUpdatedAt: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}

/** Proyección de producto completo con variantes, subcategorías y palabras clave para selector/inventario. */
export interface ProductWithVariants extends Product {
  readonly variants: readonly ProductVariant[];
  readonly subcategoryIds: readonly string[];
  readonly keywords: readonly string[];
}

/** Disponibilidad en tiempo real por variante considerando reservas en borradores abiertos (`v_variant_available_stock`). */
export interface VariantStockAvailability {
  readonly variantId: string;
  readonly productId: string;
  readonly physicalStock: number;
  readonly reservedInDrafts: number;
  readonly availableStock: number;
}
