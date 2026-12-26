<script setup lang="ts">
/**
 * @file VisualCatalogPicker.vue
 * @description Selector visual reutilizable que combina `CatalogFilterControls` (búsqueda difusa y
 * filtros adaptativos sin scroll horizontal), grid paginado con retorno suave al inicio y modal
 * rápido de variantes (`RF-06`, `RF-07`). Reutilizado por POS, Entradas y Remisiones sin acoplamiento.
 * @satisfies RF-06, RF-07, RNF-02, RNF-04, RC-01, RC-02
 */
import { computed, onBeforeUnmount, ref, useTemplateRef, watch } from 'vue';
import type { Category, ProductVariant, ProductWithVariants, Subcategory } from '@/core/domain';
import { buildCatalogSearchIndex, filterCatalogProducts } from '@/core/services/textNormalizer';
import { DEFAULT_LOW_STOCK_THRESHOLD } from '@/core/services/stockRules';
import { useViewportLayout } from '@/shared/composables/useViewportLayout';
import CatalogFilterControls from './CatalogFilterControls.vue';
import PaginationBar from './PaginationBar.vue';
import ProductSelectorCard from './ProductSelectorCard.vue';
import TouchButton from './TouchButton.vue';
import VariantQuickPickerModal from './VariantQuickPickerModal.vue';

const DEFAULT_SEARCH_PLACEHOLDER_COMPACT = 'Buscar producto o SKU';
const DEFAULT_SEARCH_PLACEHOLDER_WIDE = 'Buscar por producto, palabra clave o SKU';
const ADDED_HIGHLIGHT_MS = 380;

interface Props {
  readonly products: readonly ProductWithVariants[];
  readonly categories: readonly Category[];
  readonly subcategories?: readonly Subcategory[];
  readonly availableStockByVariantId?: Readonly<Record<string, number>>;
  readonly selectedQuantityByVariantId?: Readonly<Record<string, number>>;
  readonly defaultLowStockThreshold?: number;
  readonly allowOutOfStockSelection?: boolean;
  readonly pageSize?: number;
  readonly searchPlaceholder?: string;
  readonly embedded?: boolean;
  readonly paginationMode?: 'load-more' | 'pages';
}

const {
  products,
  categories,
  subcategories = [],
  availableStockByVariantId = undefined,
  selectedQuantityByVariantId = undefined,
  defaultLowStockThreshold = DEFAULT_LOW_STOCK_THRESHOLD,
  allowOutOfStockSelection = false,
  pageSize = 24,
  searchPlaceholder = undefined,
  embedded = false,
  paginationMode = undefined,
} = defineProps<Props>();

const emit = defineEmits<{
  'select-variant': [product: ProductWithVariants, variant: ProductVariant];
}>();

const { isPhonePortrait } = useViewportLayout();
const pickerTopRef = useTemplateRef<HTMLElement>('pickerTopRef');
const searchQuery = ref('');
const selectedCategoryId = ref<string | null>(null);
const selectedSubcategoryIds = ref<string[]>([]);
const visibleLimit = ref(pageSize);
const currentPage = ref(1);
const activeProductForVariants = ref<ProductWithVariants | null>(null);
const recentlyAddedProductId = ref<string | null>(null);
let addedHighlightTimer: ReturnType<typeof setTimeout> | null = null;

const effectivePaginationMode = computed<'load-more' | 'pages'>(
  () => paginationMode ?? (embedded ? 'pages' : 'load-more'),
);

const gridLayoutClass = computed(() =>
  embedded
    ? 'grid grid-cols-1 gap-3 sm:grid-cols-2'
    : 'grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4',
);

const effectiveSearchPlaceholder = computed(() => {
  if (searchPlaceholder !== undefined) {
    return searchPlaceholder;
  }
  return isPhonePortrait.value || embedded
    ? DEFAULT_SEARCH_PLACEHOLDER_COMPACT
    : DEFAULT_SEARCH_PLACEHOLDER_WIDE;
});

const searchIndex = computed(() => buildCatalogSearchIndex(products, categories, subcategories));

const categoryNameMap = computed(() => {
  const map = new Map<string, string>();
  for (const category of categories) {
    map.set(category.id, category.name);
  }
  return map;
});

const filteredProducts = computed(() =>
  filterCatalogProducts(
    products,
    {
      query: searchQuery.value,
      categoryId: selectedCategoryId.value,
      subcategoryIds: selectedSubcategoryIds.value,
    },
    searchIndex.value,
  ),
);

const totalPages = computed(() => Math.max(1, Math.ceil(filteredProducts.value.length / pageSize)));

const paginatedProducts = computed(() => {
  if (effectivePaginationMode.value === 'pages') {
    const start = (currentPage.value - 1) * pageSize;
    return filteredProducts.value.slice(start, start + pageSize);
  }
  return filteredProducts.value.slice(0, visibleLimit.value);
});

const showingFrom = computed(() => {
  if (filteredProducts.value.length === 0) {
    return 0;
  }
  return effectivePaginationMode.value === 'pages' ? (currentPage.value - 1) * pageSize + 1 : 1;
});

const showingTo = computed(() =>
  Math.min(
    filteredProducts.value.length,
    effectivePaginationMode.value === 'pages' ? currentPage.value * pageSize : visibleLimit.value,
  ),
);

const showRangeSummary = computed(
  () => effectivePaginationMode.value === 'pages' && totalPages.value > 1,
);

const hasMoreProducts = computed(
  () =>
    effectivePaginationMode.value === 'load-more' &&
    filteredProducts.value.length > visibleLimit.value,
);

function clearAddedHighlightTimer(): void {
  if (addedHighlightTimer !== null) {
    clearTimeout(addedHighlightTimer);
    addedHighlightTimer = null;
  }
}

function markProductAdded(productId: string): void {
  clearAddedHighlightTimer();
  recentlyAddedProductId.value = productId;
  addedHighlightTimer = setTimeout(() => {
    recentlyAddedProductId.value = null;
    addedHighlightTimer = null;
  }, ADDED_HIGHLIGHT_MS);
}

function getSelectedCount(product: ProductWithVariants): number {
  if (!selectedQuantityByVariantId) {
    return 0;
  }
  let total = 0;
  for (const variant of product.variants) {
    total += selectedQuantityByVariantId[variant.id] ?? 0;
  }
  return total;
}

onBeforeUnmount(clearAddedHighlightTimer);

watch([searchQuery, selectedCategoryId, selectedSubcategoryIds, () => products.length], () => {
  currentPage.value = 1;
});

watch(
  () => pageSize,
  (nextSize) => {
    visibleLimit.value = nextSize;
    currentPage.value = 1;
  },
);

watch(totalPages, (pages) => {
  if (currentPage.value > pages) {
    currentPage.value = pages;
  }
});

function selectCategory(categoryId: string | null): void {
  selectedCategoryId.value = categoryId;
  selectedSubcategoryIds.value = [];
  visibleLimit.value = pageSize;
  currentPage.value = 1;
}

function toggleSubcategory(subcategoryId: string): void {
  if (selectedSubcategoryIds.value.includes(subcategoryId)) {
    selectedSubcategoryIds.value = selectedSubcategoryIds.value.filter(
      (id) => id !== subcategoryId,
    );
  } else {
    selectedSubcategoryIds.value = [...selectedSubcategoryIds.value, subcategoryId];
  }
  visibleLimit.value = pageSize;
  currentPage.value = 1;
}

function setSelectedSubcategories(ids: readonly string[]): void {
  selectedSubcategoryIds.value = [...ids];
  visibleLimit.value = pageSize;
  currentPage.value = 1;
}

function clearFilters(): void {
  searchQuery.value = '';
  selectCategory(null);
}

function handlePageChange(page: number): void {
  currentPage.value = page;
  if (pickerTopRef.value && typeof pickerTopRef.value.scrollIntoView === 'function') {
    pickerTopRef.value.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
}

function handleSimpleSelect(product: ProductWithVariants, variant: ProductVariant): void {
  markProductAdded(product.id);
  emit('select-variant', product, variant);
}

function handleVariantSelect(variant: ProductVariant): void {
  const product = activeProductForVariants.value;
  if (!product) {
    return;
  }
  activeProductForVariants.value = null;
  markProductAdded(product.id);
  emit('select-variant', product, variant);
}
</script>

<template>
  <section
    ref="pickerTopRef"
    aria-label="Selector visual de productos"
    class="flex scroll-mt-4 flex-col gap-3"
  >
    <CatalogFilterControls
      :search-query="searchQuery"
      :selected-category-id="selectedCategoryId"
      :selected-subcategory-ids="selectedSubcategoryIds"
      :categories="categories"
      :subcategories="subcategories"
      :search-placeholder="effectiveSearchPlaceholder"
      :embedded="embedded"
      :total-matched-count="filteredProducts.length"
      :showing-from="showingFrom"
      :showing-to="showingTo"
      :show-range-summary="showRangeSummary"
      @update:search-query="searchQuery = $event"
      @select-category="selectCategory"
      @toggle-subcategory="toggleSubcategory"
      @update:selected-subcategory-ids="setSelectedSubcategories"
      @clear-filters="clearFilters"
    />

    <div v-if="paginatedProducts.length > 0" :class="gridLayoutClass">
      <ProductSelectorCard
        v-for="product in paginatedProducts"
        :key="product.id"
        :product="product"
        :category-name="categoryNameMap.get(product.categoryId) ?? ''"
        :available-stock-by-variant-id="availableStockByVariantId"
        :selected-count="getSelectedCount(product)"
        :recently-added="recentlyAddedProductId === product.id"
        :default-low-stock-threshold="defaultLowStockThreshold"
        :allow-out-of-stock-selection="allowOutOfStockSelection"
        @select-simple="handleSimpleSelect(product, $event)"
        @open-variants="activeProductForVariants = $event"
      />
    </div>

    <div
      v-else
      class="flex flex-col items-center gap-3 rounded-2xl border border-border-subtle/50 bg-surface-elevated p-6 text-center"
    >
      <p class="text-sm font-medium text-ink-muted">
        Lo sentimos, el Periquito no encontró productos con los filtros actuales
      </p>
      <TouchButton
        v-if="searchQuery || selectedCategoryId || selectedSubcategoryIds.length > 0"
        variant="secondary"
        @click="clearFilters"
      >
        Limpiar filtros
      </TouchButton>
    </div>

    <PaginationBar
      v-if="effectivePaginationMode === 'pages'"
      :current-page="currentPage"
      :total-pages="totalPages"
      @update:current-page="handlePageChange"
    />

    <div v-else-if="hasMoreProducts" class="flex justify-center pt-1">
      <TouchButton variant="secondary" @click="visibleLimit += pageSize">
        Mostrar más ({{ filteredProducts.length - visibleLimit }} restantes)
      </TouchButton>
    </div>

    <VariantQuickPickerModal
      :open="activeProductForVariants !== null"
      :product="activeProductForVariants"
      :available-stock-by-variant-id="availableStockByVariantId"
      :default-low-stock-threshold="defaultLowStockThreshold"
      :allow-out-of-stock-selection="allowOutOfStockSelection"
      @select="handleVariantSelect"
      @close="activeProductForVariants = null"
    />
  </section>
</template>
