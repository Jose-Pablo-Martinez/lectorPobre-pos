/**
 * @file useInventoryCatalogFilters.ts
 * @description Composable de estado y filtrado combinado (`AND`) del catálogo de Inventario:
 * búsqueda difusa, categoría, subcategorías, semáforo de existencias, origen (`Web`/`Solo POS`),
 * paginación y resumen de filtros para exportación PDF (`RF-06`, `RF-39`, `RNF-02`).
 * @satisfies RF-05, RF-06, RF-39, RNF-02
 */
import { computed, ref } from 'vue';
import type { Category, ProductWithVariants, Subcategory } from '@/core/domain';
import type { InventoryStockPdfFiltersSummary } from '@/core/services/inventoryStockPdfBuilder';
import { evaluateVariantStockStatus } from '@/core/services/stockRules';
import { buildCatalogSearchIndex, filterCatalogProducts } from '@/core/services/textNormalizer';
import type {
  ScopeFilterValue,
  StockFilterValue,
} from '../components/InventoryFiltersBar.vue';
import type { StockPdfScopeMode } from '../components/StockPdfExportModal.vue';
import { PRODUCT_SCOPE_LABELS } from '../utils/inventoryFormatters';

export const INVENTORY_PAGE_SIZE = 24;

const STOCK_FILTER_PDF_LABELS: Readonly<Record<StockFilterValue, string | undefined>> = {
  all: undefined,
  available: 'Disponible',
  low_stock: 'Pocas piezas',
  out_of_stock: 'Agotado',
};

/** Encapsula filtros reactivos, paginación y armado de metadatos PDF del catálogo. */
export function useInventoryCatalogFilters(params: {
  readonly getProducts: () => readonly ProductWithVariants[];
  readonly getCategories: () => readonly Category[];
  readonly getSubcategories: () => readonly Subcategory[];
  readonly getIncludeInactive: () => boolean;
  readonly getDefaultThreshold: () => number;
}) {
  const searchQuery = ref('');
  const selectedCategoryId = ref('');
  const selectedSubcategoryIds = ref<string[]>([]);
  const stockFilter = ref<StockFilterValue>('all');
  const scopeFilter = ref<ScopeFilterValue>('all');
  const visibleLimit = ref(INVENTORY_PAGE_SIZE);

  const categoryNameMap = computed(() => {
    const map: Record<string, string> = {};
    for (const cat of params.getCategories()) {
      map[cat.id] = cat.name;
    }
    return map;
  });

  const searchIndex = computed(() =>
    buildCatalogSearchIndex(
      params.getProducts(),
      params.getCategories(),
      params.getSubcategories(),
    ),
  );

  const activeCatalogProducts = computed(() =>
    params.getProducts().filter((product) => product.isActive),
  );

  const filteredProducts = computed(() => {
    const includeInactive = params.getIncludeInactive();
    const defaultThreshold = params.getDefaultThreshold();
    const baseList = filterCatalogProducts(
      params.getProducts(),
      {
        query: searchQuery.value,
        categoryId: selectedCategoryId.value || null,
        subcategoryIds: selectedSubcategoryIds.value,
        includeInactive,
      },
      searchIndex.value,
    );
    return baseList.filter((product) => {
      if (scopeFilter.value !== 'all' && product.productScope !== scopeFilter.value) {
        return false;
      }
      if (stockFilter.value === 'all') {
        return true;
      }
      return product.variants.some((variant) => {
        if (!includeInactive && !variant.isActive) {
          return false;
        }
        const threshold = variant.lowStockThreshold ?? defaultThreshold;
        return evaluateVariantStockStatus(variant.stock, threshold) === stockFilter.value;
      });
    });
  });

  const paginatedProducts = computed(() => filteredProducts.value.slice(0, visibleLimit.value));
  const hasMoreProducts = computed(() => filteredProducts.value.length > visibleLimit.value);

  function resetPagination(): void {
    visibleLimit.value = INVENTORY_PAGE_SIZE;
  }

  function handleCategoryChange(categoryId: string): void {
    selectedCategoryId.value = categoryId;
    selectedSubcategoryIds.value = [];
    resetPagination();
  }

  function toggleSubcategory(subcategoryId: string): void {
    const exists = selectedSubcategoryIds.value.includes(subcategoryId);
    selectedSubcategoryIds.value = exists
      ? selectedSubcategoryIds.value.filter((id) => id !== subcategoryId)
      : [...selectedSubcategoryIds.value, subcategoryId];
    resetPagination();
  }

  function clearFilters(): void {
    searchQuery.value = '';
    selectedCategoryId.value = '';
    selectedSubcategoryIds.value = [];
    stockFilter.value = 'all';
    scopeFilter.value = 'all';
    resetPagination();
  }

  function buildPdfFiltersSummary(
    scopeMode: StockPdfScopeMode,
  ): InventoryStockPdfFiltersSummary {
    if (scopeMode === 'all_active') {
      return { scopeModeLabel: 'Todo el catálogo activo' };
    }
    const subcategoryLabels = params
      .getSubcategories()
      .filter((sub) => selectedSubcategoryIds.value.includes(sub.id))
      .map((sub) => sub.name);
    return {
      scopeModeLabel: 'Resultados filtrados',
      categoryLabel: selectedCategoryId.value
        ? categoryNameMap.value[selectedCategoryId.value]
        : undefined,
      subcategoryLabels,
      stockStatusLabel: STOCK_FILTER_PDF_LABELS[stockFilter.value],
      productScopeLabel:
        scopeFilter.value === 'all' ? undefined : PRODUCT_SCOPE_LABELS[scopeFilter.value],
      searchQuery: searchQuery.value,
    };
  }

  return {
    searchQuery,
    selectedCategoryId,
    selectedSubcategoryIds,
    stockFilter,
    scopeFilter,
    visibleLimit,
    categoryNameMap,
    activeCatalogProducts,
    filteredProducts,
    paginatedProducts,
    hasMoreProducts,
    resetPagination,
    handleCategoryChange,
    toggleSubcategory,
    clearFilters,
    buildPdfFiltersSummary,
  };
}
