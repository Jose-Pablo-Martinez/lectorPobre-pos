<script setup lang="ts">
/**
 * @file InventoryFiltersBar.vue
 * @description Barra de búsqueda difusa y filtros combinables (`AND`) para Inventario:
 * categoría con buscador, chips multi-selección de subcategorías, estado de existencias,
 * origen (`Web`/`Solo POS`) y conmutador de productos inactivos.
 * @satisfies RF-05, RF-06, RC-01, RC-02
 */
import { Search } from '@lucide/vue';
import { computed, useId } from 'vue';
import type { Category, ProductScope, StockStatus, Subcategory } from '@/core/domain';
import CloseButton from '@/shared/components/CloseButton.vue';
import TouchButton from '@/shared/components/TouchButton.vue';
import TouchSelect, { type TouchSelectOption } from '@/shared/components/TouchSelect.vue';
import TouchSwitch from '@/shared/components/TouchSwitch.vue';
import { useViewportLayout } from '@/shared/composables/useViewportLayout';
import { SCOPE_FILTER_OPTIONS, STOCK_FILTER_OPTIONS } from '../utils/inventoryFormatters';

export type StockFilterValue = 'all' | StockStatus;
export type ScopeFilterValue = 'all' | ProductScope;

interface Props {
  readonly searchQuery: string;
  readonly selectedCategoryId: string;
  readonly selectedSubcategoryIds: readonly string[];
  readonly stockFilter: StockFilterValue;
  readonly scopeFilter: ScopeFilterValue;
  readonly showInactive: boolean;
  readonly categories: readonly Category[];
  readonly subcategories: readonly Subcategory[];
}

const {
  searchQuery,
  selectedCategoryId,
  selectedSubcategoryIds,
  stockFilter,
  scopeFilter,
  showInactive,
  categories,
  subcategories,
} = defineProps<Props>();

const emit = defineEmits<{
  'update:searchQuery': [value: string];
  'update:selectedCategoryId': [value: string];
  'toggle-subcategory': [subcategoryId: string];
  'update:stockFilter': [value: StockFilterValue];
  'update:scopeFilter': [value: ScopeFilterValue];
  'update:showInactive': [value: boolean];
  'clear-filters': [];
}>();

const searchInputId = useId();
const { isPhonePortrait } = useViewportLayout();

const searchPlaceholder = computed(() =>
  isPhonePortrait.value ? 'Buscar producto o SKU' : 'Buscar por producto, palabra clave o SKU',
);

const categoryOptions = computed<readonly TouchSelectOption[]>(() => [
  { value: '', label: 'Todas las categorías' },
  ...categories.map((cat) => ({
    value: cat.id,
    label: cat.name,
    searchText: cat.slug,
  })),
]);

const visibleSubcategories = computed(() => {
  if (!selectedCategoryId) {
    return [];
  }
  return subcategories.filter((sub) => sub.categoryId === selectedCategoryId);
});

const hasActiveFilters = computed(
  () =>
    searchQuery.trim().length > 0 ||
    selectedCategoryId.length > 0 ||
    selectedSubcategoryIds.length > 0 ||
    stockFilter !== 'all' ||
    scopeFilter !== 'all',
);
</script>

<template>
  <section
    aria-label="Filtros del catálogo de inventario"
    class="flex flex-col gap-3 rounded-2xl border border-border-subtle/50 bg-surface-elevated p-3.5"
  >
    <div class="relative flex items-center">
      <Search
        class="pointer-events-none absolute left-3 h-4 w-4 text-ink-muted"
        aria-hidden="true"
      />
      <input
        :id="searchInputId"
        :value="searchQuery"
        type="search"
        :placeholder="searchPlaceholder"
        aria-label="Buscar en inventario"
        class="min-h-touch w-full rounded-lg border border-border-subtle/70 bg-surface-input pl-9 pr-12 text-sm text-ink placeholder:text-ink-muted focus:border-brand-primary focus:outline-none"
        @input="emit('update:searchQuery', ($event.target as HTMLInputElement).value)"
      />
      <div v-if="searchQuery.length > 0" class="absolute right-0.5">
        <CloseButton
          label="Limpiar búsqueda"
          icon-size="sm"
          @click="emit('update:searchQuery', '')"
        />
      </div>
    </div>

    <div class="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
      <TouchSelect
        :model-value="selectedCategoryId"
        :options="categoryOptions"
        label="Categoría"
        placeholder="Todas las categorías"
        :searchable="true"
        search-placeholder="Buscar categoría"
        @update:model-value="emit('update:selectedCategoryId', $event)"
      />

      <TouchSelect
        :model-value="stockFilter"
        :options="STOCK_FILTER_OPTIONS"
        label="Existencias"
        :searchable="false"
        @update:model-value="emit('update:stockFilter', $event as StockFilterValue)"
      />

      <TouchSelect
        :model-value="scopeFilter"
        :options="SCOPE_FILTER_OPTIONS"
        label="Origen"
        :searchable="false"
        @update:model-value="emit('update:scopeFilter', $event as ScopeFilterValue)"
      />
    </div>

    <fieldset
      v-if="visibleSubcategories.length > 0"
      aria-label="Filtrar por subcategorías"
      class="flex flex-wrap gap-2 border-0 p-0"
    >
      <button
        v-for="sub in visibleSubcategories"
        :key="sub.id"
        type="button"
        :aria-pressed="selectedSubcategoryIds.includes(sub.id)"
        class="inline-flex min-h-touch items-center rounded-lg border px-3 text-xs font-semibold transition-colors duration-150 ease-pos"
        :class="
          selectedSubcategoryIds.includes(sub.id)
            ? 'border-brand-primary bg-brand-primary/15 text-brand-primary'
            : 'border-border-subtle/60 bg-surface-input text-ink hover:bg-surface-base'
        "
        @click="emit('toggle-subcategory', sub.id)"
      >
        {{ sub.name }}
      </button>
    </fieldset>

    <div class="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
      <div class="sm:w-72">
        <TouchSwitch
          :model-value="showInactive"
          label="Mostrar inactivos"
          @update:model-value="emit('update:showInactive', $event)"
        />
      </div>

      <TouchButton
        v-if="hasActiveFilters"
        variant="ghost"
        @click="emit('clear-filters')"
      >
        Limpiar filtros
      </TouchButton>
    </div>
  </section>
</template>
