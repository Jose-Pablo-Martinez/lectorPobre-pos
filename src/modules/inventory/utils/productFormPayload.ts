/**
 * @file productFormPayload.ts
 * @description Conversión de borradores validados (`ProductFormDraft`) a solicitudes tipadas
 * de alta o actualización (`SaveProductRequest`) con detección de imágenes huérfanas (`RNF-03`).
 * @satisfies RF-01, RF-02, RNF-03
 */
import type { ProductWithVariants } from '@/core/domain';
import type {
  CreateProductInput,
  CreateProductVariantInput,
  UpdateProductInput,
  UpdateVariantInput,
  VariantAttributeInput,
} from '@/database/repositories/catalogTypes';
import {
  type AttributeDraftRow,
  type ProductFormDraft,
  type VariantDraftRow,
  parseDecimalMxnToCents,
  parseKeywordsInput,
  parseNonNegativeInteger,
  parseOptionalNonNegativeInteger,
} from './productFormHelpers';

/** Operación de actualización de variante existente en edición. */
export interface VariantUpdateEntry {
  readonly variantId: string;
  readonly patch: UpdateVariantInput;
}

/** Solicitud tipada lista para ejecutarse desde `inventoryStore.saveProduct`. */
export type SaveProductRequest =
  | { readonly mode: 'create'; readonly input: CreateProductInput }
  | {
      readonly mode: 'update';
      readonly productId: string;
      readonly patch: UpdateProductInput;
      readonly variantUpdates: readonly VariantUpdateEntry[];
      readonly newVariants: readonly CreateProductVariantInput[];
      readonly deletedVariantIds: readonly string[];
      readonly previousImagePaths: readonly string[];
    };

function cleanAttributes(rows: readonly AttributeDraftRow[]): readonly VariantAttributeInput[] {
  return rows
    .map((row) => ({ attrName: row.attrName.trim(), attrValue: row.attrValue.trim() }))
    .filter((row) => row.attrName.length > 0 && row.attrValue.length > 0);
}

function parseThresholdValue(raw: string): number | null {
  const parsed = parseOptionalNonNegativeInteger(raw);
  return parsed.ok ? parsed.value : null;
}

function buildCreateVariantPayload(
  variant: VariantDraftRow,
  index: number,
  isSimple: boolean,
): CreateProductVariantInput {
  return {
    label: isSimple ? 'Estándar' : variant.label.trim(),
    isDefault: isSimple || variant.isDefault,
    sku: variant.sku.trim() || null,
    priceCents: parseDecimalMxnToCents(variant.priceRaw) ?? 0,
    costCents: parseDecimalMxnToCents(variant.costRaw) ?? 0,
    stock: parseNonNegativeInteger(variant.stockRaw) ?? 0,
    lowStockThreshold: parseThresholdValue(variant.lowStockThresholdRaw),
    isActive: variant.isActive,
    localImagePath: variant.localImagePath,
    remoteImageUrl: variant.remoteImageUrl,
    sortOrder: index,
    attributes: isSimple ? [] : cleanAttributes(variant.attributes),
  };
}

/**
 * Transforma un borrador validado en la solicitud exacta de alta o actualización para el store.
 *
 * @param draft - Borrador validado previamente con `validateProductFormDraft`.
 * @param original - Entidad original en caso de edición (para detectar imágenes huérfanas).
 * @param removedVariantIds - IDs de variantes existentes marcadas para eliminar o desactivar.
 * @returns `SaveProductRequest` lista para persistir en SQLite 3FN.
 * @satisfies RF-01, RF-02, RNF-03
 */
export function buildSaveProductRequest(
  draft: ProductFormDraft,
  original: ProductWithVariants | null,
  removedVariantIds: readonly string[] = [],
): SaveProductRequest {
  const keywords = parseKeywordsInput(draft.keywordsRaw);
  const description = draft.description.trim() || null;
  const isSimple = !draft.multiVariant;
  const activeVariants = isSimple ? draft.variants.slice(0, 1) : draft.variants;

  if (!original || !draft.productId) {
    const scope = draft.productScope;
    return {
      mode: 'create',
      input: {
        name: draft.name.trim(),
        categoryId: draft.categoryId,
        subcategoryIds: draft.subcategoryIds,
        description,
        keywords,
        productScope: scope,
        sanityId: scope === 'web_sync' ? draft.sanityId.trim() : null,
        isActive: draft.isActive,
        localImagePath: draft.localImagePath,
        remoteImageUrl: draft.remoteImageUrl,
        variants: activeVariants.map((variant, index) =>
          buildCreateVariantPayload(variant, index, isSimple),
        ),
      },
    };
  }

  const previousImagePaths: string[] = [];
  if (original.localImagePath && original.localImagePath !== draft.localImagePath) {
    previousImagePaths.push(original.localImagePath);
  }
  const origVariantImageMap = new Map(
    original.variants.map((variant) => [variant.id, variant.localImagePath]),
  );
  const deletedVariantIds = Array.from(
    new Set(removedVariantIds.filter((variantId) => origVariantImageMap.has(variantId))),
  );
  for (const deletedId of deletedVariantIds) {
    const deletedImg = origVariantImageMap.get(deletedId);
    if (deletedImg) {
      previousImagePaths.push(deletedImg);
    }
  }
  const variantUpdates: VariantUpdateEntry[] = [];
  const newVariants: CreateProductVariantInput[] = [];

  activeVariants.forEach((variant, index) => {
    if (!variant.id) {
      newVariants.push(buildCreateVariantPayload(variant, index, isSimple));
      return;
    }
    const prevPath = origVariantImageMap.get(variant.id);
    // En productos simples, la foto principal vive en `products.local_image_path` para evitar sombras.
    const nextVariantImagePath = isSimple && draft.localImagePath ? null : variant.localImagePath;
    if (prevPath && prevPath !== nextVariantImagePath) {
      previousImagePaths.push(prevPath);
    }
    variantUpdates.push({
      variantId: variant.id,
      patch: {
        label: isSimple ? variant.label.trim() || 'Estándar' : variant.label.trim(),
        sku: variant.sku.trim() || null,
        priceCents: parseDecimalMxnToCents(variant.priceRaw) ?? 0,
        costCents: parseDecimalMxnToCents(variant.costRaw) ?? 0,
        isActive: variant.isActive,
        lowStockThreshold: parseThresholdValue(variant.lowStockThresholdRaw),
        localImagePath: nextVariantImagePath,
        remoteImageUrl: variant.remoteImageUrl,
        sortOrder: index,
        attributes: isSimple ? [] : cleanAttributes(variant.attributes),
      },
    });
  });

  return {
    mode: 'update',
    productId: draft.productId,
    patch: {
      name: draft.name.trim(),
      categoryId: draft.categoryId,
      subcategoryIds: draft.subcategoryIds,
      description,
      keywords,
      isActive: draft.isActive,
      localImagePath: draft.localImagePath,
      remoteImageUrl: draft.remoteImageUrl,
    },
    variantUpdates,
    newVariants,
    deletedVariantIds,
    previousImagePaths: Array.from(new Set(previousImagePaths)),
  };
}
