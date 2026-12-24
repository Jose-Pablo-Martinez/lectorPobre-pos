<script setup lang="ts">
/**
 * @file VisualCatalogPicker.vue
 * @description Selector visual reutilizable con búsqueda difusa normalizada, filtros combinables
 * `AND` por categoría y subcategorías, grid paginado y modal rápido de variantes (`RF-06`, `RF-07`).
 * Reutilizado por POS, Entradas de Inventario y Remisiones a Aliados sin acoplar módulos.
 * @satisfies RF-06, RF-07, RNF-02, RNF-04, RC-01, RC-02
 */
import { Search } from '@lucide/vue';
import { computed, onBeforeUnmount, ref, useId, watch } from 'vue';
import type { Category, ProductVariant, ProductWithVariants, Subcategory } from '@/core/domain';
import { buildCatalogSearchIndex, filterCatalogProducts } from '@/core/services/textNormalizer';
import { DEFAULT_LOW_STOCK_THRESHOLD } from '@/core/services/stockRules';
import { useViewportLayout } from '@/shared/composables/useViewportLayout';
import CloseButton from './CloseButton.vue';
import PaginationBar from './PaginationBar.vue';
import ProductSelectorCard from './ProductSelectorCard.vue';
import TouchButton from './TouchButton.vue';
import TouchSelect, { type TouchSelectOption } from './TouchSelect.vue';
import VariantQuickPickerModal from './VariantQuickPickerModal.vue';

const DEFAULT_SEARCH_PLACEHOLDER_COMPACT = 'Buscar producto o SKU';
const DEFAULT_SEARCH_PLACEHOLDER_WIDE = 'Buscar por producto, palabra clave o SKU';
const ADDED_HIGHLIGHT_MS = 380;
const ALL_CATEGORIES_VALUE = '__all__';
const COMPACT_CATEGORY_PILLS_LIMIT = 4;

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

const { isPhonePortrait } = useViewportLayout();
const effectivePaginationMode = computed<'load-more' | 'pages'>(
  () => paginationMode ?? (embedded ? 'pages' : 'load-more'),
);
const useCategorySelect = computed(
  () => embedded || categories.length > COMPACT_CATEGORY_PILLS_LIMIT,
);
const categorySelectOptions = computed<readonly TouchSelectOption[]>(() => [
  { value: ALL_CATEGORIES_VALUE, label: 'Todas las categorías' },
  ...categories.map((cat) => ({ value: cat.id, label: cat.name })),
]);
const gridLayoutClass = computed(() =>
  embedded
    ? 'grid grid-cols-1 gap-3 sm:grid-cols-2'
    : 'grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4',
);
const effectiveSearchPlaceholder = computed(() => {
  if (searchPlaceholder !== undefined) {
    return searchPlaceholder;
  }
  return isPhonePortrait.value || embedded
    ? DEFAULT_SEARCH_PLACEHOLDER_COMPACT
    : DEFAULT_SEARCH_PLACEHOLDER_WIDE;
});

const emit = defineEmits<{
  'select-variant': [product: ProductWithVariants, variant: ProductVariant];
}>();

const searchInputId = useId();
const searchQuery = ref('');
const selectedCategoryId = ref<string | null>(null);
const selectedSubcategoryIds = ref<string[]>([]);
const visibleLimit = ref(pageSize);
const currentPage = ref(1);
const activeProductForVariants = ref<ProductWithVariants | null>(null);
const recentlyAddedProductId = ref<string | null>(null);
let addedHighlightTimer: ReturnType<typeof setTimeout> | null = null;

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

const searchIndex = computed(() => buildCatalogSearchIndex(products, categories, subcategories));

const categoryNameMap = computed(() => {
  const map = new Map<string, string>();
  for (const category of categories) {
    map.set(category.id, category.name);
  }
  return map;
});

const visibleSubcategories = computed(() => {
  if (!selectedCategoryId.value) {
    return [];
  }
  return subcategories.filter((sub) => sub.categoryId === selectedCategoryId.value);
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
const hasMoreProducts = computed(
  () =>
    effectivePaginationMode.value === 'load-more' &&
    filteredProducts.value.length > visibleLimit.value,
);

watch([searchQuery, selectedCategoryId, selectedSubcategoryIds, () => products.length], () => {
  currentPage.value = 1;
});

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

function handleCategorySelectChange(value: string): void {
  selectCategory(value === ALL_CATEGORIES_VALUE ? null : value);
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

function clearFilters(): void {
  searchQuery.value = '';
  selectCategory(null);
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
  <section aria-label="Selector visual de productos" class="flex flex-col gap-3">
    <div class="relative flex items-center">
      <label :for="searchInputId" class="sr-only">Buscar en el catálogo</label>
      <Search
        class="pointer-events-none absolute left-3 h-5 w-5 text-ink-muted"
        aria-hidden="true"
      />
      <input
        :id="searchInputId"
        v-model="searchQuery"
        type="search"
        :placeholder="effectiveSearchPlaceholder"
        class="min-h-touch w-full rounded-lg border border-border-subtle bg-surface-input pl-10 pr-12 text-sm text-ink placeholder:text-ink-muted"
      />
      <CloseButton
        v-if="searchQuery.length > 0"
        label="Limpiar búsqueda"
        icon-size="sm"
        class="absolute right-0"
        @click="searchQuery = ''"
      />
    </div>

    <template v-if="categories.length > 0">
      <TouchSelect
        v-if="useCategorySelect"
        :model-value="selectedCategoryId ?? ALL_CATEGORIES_VALUE"
        :options="categorySelectOptions"
        label="Categoría"
        :searchable="embedded || categories.length > 5"
        search-placeholder="Buscar categoría"
        @update:model-value="handleCategorySelectChange"
      />
      <fieldset v-else class="min-w-0 border-0 p-0">
        <legend class="sr-only">Filtrar por categoría</legend>
        <div class="flex flex-wrap gap-2">
          <button
            type="button"
            :aria-pressed="selectedCategoryId === null"
            class="min-h-touch shrink-0 rounded-lg border px-3 text-sm font-semibold transition-colors duration-150 ease-pos"
            :class="
              selectedCategoryId === null
                ? 'border-brand-primary bg-brand-primary text-brand-primary-ink'
                : 'border-border-subtle bg-surface-elevated text-ink hover:bg-surface-input'
            "
            @click="selectCategory(null)"
          >
            Todas
          </button>
          <button
            v-for="category in categories"
            :key="category.id"
            type="button"
            :aria-pressed="selectedCategoryId === category.id"
            class="min-h-touch shrink-0 rounded-lg border px-3 text-sm font-semibold transition-colors duration-150 ease-pos"
            :class="
              selectedCategoryId === category.id
                ? 'border-brand-primary bg-brand-primary text-brand-primary-ink'
                : 'border-border-subtle bg-surface-elevated text-ink hover:bg-surface-input'
            "
            @click="selectCategory(category.id)"
          >
            {{ category.name }}
          </button>
        </div>
      </fieldset>
    </template>

    <fieldset v-if="visibleSubcategories.length > 0" class="border-0 p-0">
      <legend class="sr-only">Filtrar por subcategoría</legend>
      <div class="flex flex-wrap gap-2">
        <button
          v-for="sub in visibleSubcategories"
          :key="sub.id"
          type="button"
          :aria-pressed="selectedSubcategoryIds.includes(sub.id)"
          class="min-h-touch rounded-lg border px-3 text-xs font-semibold transition-colors duration-150 ease-pos"
          :class="
            selectedSubcategoryIds.includes(sub.id)
              ? 'border-brand-accent bg-brand-accent text-white'
              : 'border-border-subtle bg-surface-elevated text-ink hover:bg-surface-input'
          "
          @click="toggleSubcategory(sub.id)"
        >
          {{ sub.name }}
        </button>
      </div>
    </fieldset>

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
      @update:current-page="currentPage = $event"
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
