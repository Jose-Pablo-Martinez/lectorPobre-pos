/**
 * @file catalogTypes.ts
 * @description Contratos tipados de entrada para alta y edición de categorías, subcategorías,
 * productos padre (`pos_only` / `web_sync`) y variantes en `productRepository.ts`.
 * @satisfies RF-01, RF-02, RF-05
 */
import type { ProductScope } from '@/core/domain';

/** Entrada de atributo clave-valor para alta o edición de variantes en 3FN. */
export interface VariantAttributeInput {
  readonly attrName: string;
  readonly attrValue: string;
}

/** Datos para registrar una variante vendible asociada a un producto padre. */
export interface CreateProductVariantInput {
  readonly id?: string;
  readonly sanityVariantKey?: string | null;
  readonly sku?: string | null;
  readonly label: string;
  readonly isDefault?: boolean;
  readonly stock?: number;
  readonly priceCents: number;
  readonly costCents?: number;
  readonly isActive?: boolean;
  readonly lowStockThreshold?: number | null;
  readonly remoteImageUrl?: string | null;
  readonly localImagePath?: string | null;
  readonly sortOrder?: number;
  readonly attributes?: readonly VariantAttributeInput[];
}

export interface CreateCategoryInput {
  readonly id?: string;
  readonly sanityId?: string | null;
  readonly name: string;
  readonly slug: string;
  readonly sortOrder?: number;
}

export interface CreateSubcategoryInput extends CreateCategoryInput {
  readonly categoryId: string;
}

interface ProductMetadataFields {
  readonly slug?: string | null;
  readonly description?: string | null;
  readonly isActive?: boolean;
  readonly remoteImageUrl?: string | null;
  readonly localImagePath?: string | null;
  readonly subcategoryIds?: readonly string[];
  readonly keywords?: readonly string[];
}

export interface CreateProductInput extends ProductMetadataFields {
  readonly id?: string;
  readonly productScope?: ProductScope;
  readonly sanityId?: string | null;
  readonly name: string;
  readonly categoryId: string;
  readonly sku?: string | null;
  readonly stock?: number;
  readonly priceCents?: number;
  readonly costCents?: number;
  readonly variants?: readonly CreateProductVariantInput[];
}

export interface UpdateProductInput extends ProductMetadataFields {
  readonly name?: string;
  readonly categoryId?: string;
}

export interface UpdateVariantInput {
  readonly label?: string;
  readonly sku?: string | null;
  readonly priceCents?: number;
  readonly costCents?: number;
  readonly isActive?: boolean;
  readonly lowStockThreshold?: number | null;
  readonly remoteImageUrl?: string | null;
  readonly localImagePath?: string | null;
  readonly sortOrder?: number;
  readonly attributes?: readonly VariantAttributeInput[];
}
