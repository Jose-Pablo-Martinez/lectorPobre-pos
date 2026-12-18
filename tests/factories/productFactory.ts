/**
 * @file productFactory.ts
 * @description Fábricas tipadas con datos sintéticos del estudio Lector Pobre (llaveros, stickers, prints, pines).
 * @satisfies RF-01..RF-07
 */
import type {
  Category,
  Product,
  ProductVariant,
  ProductWithVariants,
  Subcategory,
  VariantAttribute,
} from '@/core/domain';

const DEFAULT_TIME = '2026-12-18T12:00:00.000Z';

export function makeCategory(overrides: Partial<Category> = {}): Category {
  return {
    id: 'cat-keychains',
    sanityId: 'sanity-cat-keychains',
    name: 'Llaveros',
    slug: 'llaveros',
    sortOrder: 1,
    updatedAt: DEFAULT_TIME,
    ...overrides,
  };
}

export function makeSubcategory(overrides: Partial<Subcategory> = {}): Subcategory {
  return {
    id: 'sub-acrylic',
    sanityId: 'sanity-sub-acrylic',
    categoryId: 'cat-keychains',
    name: 'Acrílico',
    slug: 'acrilico',
    sortOrder: 1,
    updatedAt: DEFAULT_TIME,
    ...overrides,
  };
}

export function makeVariantAttribute(overrides: Partial<VariantAttribute> = {}): VariantAttribute {
  return {
    variantId: 'var-default-1',
    attrName: 'Acabado',
    attrValue: 'Holográfico',
    ...overrides,
  };
}

export function makeVariant(overrides: Partial<ProductVariant> = {}): ProductVariant {
  return {
    id: 'var-default-1',
    productId: 'prod-1',
    sanityVariantKey: null,
    sku: 'LP-LLV-001',
    label: 'Estándar',
    isDefault: true,
    stock: 10,
    priceCents: 8500,
    costCents: 2500,
    isActive: true,
    lowStockThreshold: null,
    remoteImageUrl: null,
    localImagePath: null,
    sortOrder: 0,
    createdAt: DEFAULT_TIME,
    updatedAt: DEFAULT_TIME,
    ...overrides,
  };
}

export function makeProduct(overrides: Partial<Product> = {}): Product {
  return {
    id: 'prod-1',
    sanityId: null,
    name: 'Llavero Dragón Cósmico',
    slug: 'llavero-dragon-cosmico',
    description: null,
    categoryId: 'cat-keychains',
    isActive: true,
    productScope: 'pos_only',
    remoteImageUrl: null,
    localImagePath: '/thumbs/prod-1.webp',
    sanityRev: null,
    sanityUpdatedAt: null,
    createdAt: DEFAULT_TIME,
    updatedAt: DEFAULT_TIME,
    ...overrides,
  };
}

export function makeProductWithVariants(
  overrides: Partial<ProductWithVariants> = {},
): ProductWithVariants {
  const baseProduct = makeProduct(overrides);
  return {
    ...baseProduct,
    variants: overrides.variants ?? [makeVariant({ productId: baseProduct.id })],
    subcategoryIds: overrides.subcategoryIds ?? ['sub-acrylic'],
    keywords: overrides.keywords ?? ['dragon', 'cosmico'],
  };
}
