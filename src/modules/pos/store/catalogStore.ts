/**
 * @file catalogStore.ts
 * @description Setup Store Pinia del catálogo local para el selector visual POS (`RF-06`, `RF-07`):
 * usa `shallowRef` en colecciones grandes (`<= 150 MB` RAM), índice precomputado para filtrado
 * `< 100 ms` y mapa reactivo de stock disponible (`v_variant_available_stock`).
 * @satisfies RF-05, RF-06, RF-07, RNF-02, RNF-04
 */
import { defineStore } from 'pinia';
import { computed, ref, shallowRef } from 'vue';
import type {
  Category,
  ProductVariant,
  ProductWithVariants,
  Subcategory,
  VariantStockAvailability,
} from '@/core/domain';
import {
  type CatalogFilterInput,
  buildCatalogSearchIndex,
  filterCatalogProducts,
} from '@/core/services/textNormalizer';
import { getAppServices } from '@/platform/appServices';
import { DEFAULT_LOW_STOCK_THRESHOLD } from '@/shared/utils/envConfig';
import { getUserErrorMessage } from '@/shared/utils/errorMessages';

/** Instantánea mínima de una variante dentro de su producto padre. */
export interface CatalogVariantSnapshot {
  readonly product: ProductWithVariants;
  readonly variant: ProductVariant;
}

function buildAvailabilityMap(
  rows: readonly VariantStockAvailability[],
): Readonly<Record<string, number>> {
  const next: Record<string, number> = {};
  for (const row of rows) {
    next[row.variantId] = row.availableStock;
  }
  return next;
}

export const useCatalogStore = defineStore('catalog', () => {
  const products = shallowRef<readonly ProductWithVariants[]>([]);
  const categories = shallowRef<readonly Category[]>([]);
  const subcategories = shallowRef<readonly Subcategory[]>([]);
  const availabilityMap = shallowRef<Readonly<Record<string, number>>>({});
  const lowStockThreshold = ref(DEFAULT_LOW_STOCK_THRESHOLD);
  const loading = ref(false);
  const errorMessage = ref<string | null>(null);

  const searchIndex = computed(() => buildCatalogSearchIndex(products.value));

  async function refreshAvailability(): Promise<void> {
    const { repos } = getAppServices();
    const rows = await repos.products.listVariantStockAvailability();
    availabilityMap.value = buildAvailabilityMap(rows);
  }

  async function loadCatalog(): Promise<void> {
    loading.value = true;
    errorMessage.value = null;
    try {
      const { repos } = getAppServices();
      const [loadedProducts, loadedCategories, loadedSubcategories, availRows, threshold] =
        await Promise.all([
          repos.products.listProductsWithVariants(false),
          repos.products.listCategories(),
          repos.products.listSubcategories(),
          repos.products.listVariantStockAvailability(),
          repos.settings.getLowStockThreshold(),
        ]);
      products.value = loadedProducts;
      categories.value = loadedCategories;
      subcategories.value = loadedSubcategories;
      availabilityMap.value = buildAvailabilityMap(availRows);
      lowStockThreshold.value = threshold;
    } catch (error) {
      errorMessage.value = getUserErrorMessage(error);
    } finally {
      loading.value = false;
    }
  }

  function filterProducts(filter: CatalogFilterInput): readonly ProductWithVariants[] {
    return filterCatalogProducts(products.value, filter, searchIndex.value);
  }

  function getAvailableStockForVariant(variantId: string): number {
    return availabilityMap.value[variantId] ?? 0;
  }

  function findVariantSnapshot(variantId: string): CatalogVariantSnapshot | null {
    for (const product of products.value) {
      const variant = product.variants.find((item) => item.id === variantId);
      if (variant) {
        return { product, variant };
      }
    }
    return null;
  }

  function reset(): void {
    products.value = [];
    categories.value = [];
    subcategories.value = [];
    availabilityMap.value = {};
    lowStockThreshold.value = DEFAULT_LOW_STOCK_THRESHOLD;
    loading.value = false;
    errorMessage.value = null;
  }

  return {
    products,
    categories,
    subcategories,
    availabilityMap,
    lowStockThreshold,
    loading,
    errorMessage,
    searchIndex,
    loadCatalog,
    refreshAvailability,
    filterProducts,
    getAvailableStockForVariant,
    findVariantSnapshot,
    reset,
  };
});
