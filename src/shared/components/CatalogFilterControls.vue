<script setup lang="ts">
/**
 * @file CatalogFilterControls.vue
 * @description Controles adaptativos de búsqueda difusa y filtros de categoría/subcategoría para
 * `VisualCatalogPicker.vue`: en móvil vertical, modo embebido o catálogos extensos (`> 4`) agrupa
 * categoría (`TouchSelect`) y subcategorías (`TouchMultiSelect`) en una sola fila compacta sin
 * scroll horizontal ni pilas largas de chips.
 * @satisfies RF-06, RF-07, RC-01, RC-02
 */
import { Search } from '@lucide/vue';
import { computed, useId } from 'vue';
import type { Category, Subcategory } from '@/core/domain';
import { useViewportLayout } from '@/shared/composables/useViewportLayout';
import CloseButton from './CloseButton.vue';
import TouchButton from './TouchButton.vue';
import TouchMultiSelect from './TouchMultiSelect.vue';
import TouchSelect, { type TouchSelectOption } from './TouchSelect.vue';

const ALL_CATEGORIES_VALUE = '__all__';
const COMPACT_FILTER_PILLS_LIMIT = 4;

interface Props {
  readonly searchQuery: string;
  readonly selectedCategoryId: string | null;
  readonly selectedSubcategoryIds: readonly string[];
  readonly categories: readonly Category[];
  readonly subcategories: readonly Subcategory[];
  readonly searchPlaceholder: string;
  readonly embedded?: boolean;
  readonly totalMatchedCount: number;
  readonly showingFrom: number;
  readonly showingTo: number;
  readonly showRangeSummary?: boolean;
}

const {
  searchQuery,
  selectedCategoryId,
  selectedSubcategoryIds,
  categories,
  subcategories,
  searchPlaceholder,
  embedded = false,
  totalMatchedCount,
  showingFrom,
  showingTo,
  showRangeSummary = false,
} = defineProps<Props>();

const emit = defineEmits<{
  'update:searchQuery': [value: string];
  'select-category': [categoryId: string | null];
  'toggle-subcategory': [subcategoryId: string];
  'update:selectedSubcategoryIds': [ids: readonly string[]];
  'clear-filters': [];
}>();

const searchInputId = useId();
const { isPhonePortrait, isPhoneLandscape } = useViewportLayout();
const isCompactPhone = computed(() => isPhonePortrait.value || isPhoneLandscape.value);

const visibleSubcategories = computed(() => {
  if (!selectedCategoryId) {
    return [];
  }
  return subcategories.filter((sub) => sub.categoryId === selectedCategoryId);
});

const useCategorySelect = computed(
  () => isCompactPhone.value || embedded || categories.length > COMPACT_FILTER_PILLS_LIMIT,
);

const useSubcategorySelect = computed(
  () =>
    isCompactPhone.value || embedded || visibleSubcategories.value.length > COMPACT_FILTER_PILLS_LIMIT,
);

const showCompactDropdownRow = computed(() => useCategorySelect.value);

const categorySelectOptions = computed<readonly TouchSelectOption[]>(() => [
  { value: ALL_CATEGORIES_VALUE, label: 'Todas las categorías' },
  ...categories.map((cat) => ({ value: cat.id, label: cat.name, searchText: cat.slug })),
]);

const subcategorySelectOptions = computed<readonly TouchSelectOption[]>(() =>
  visibleSubcategories.value.map((sub) => ({
    value: sub.id,
    label: sub.name,
    searchText: sub.slug,
  })),
);

const hasActiveFilters = computed(
  () =>
    searchQuery.trim().length > 0 ||
    selectedCategoryId !== null ||
    selectedSubcategoryIds.length > 0,
);

const summaryText = computed(() => {
  if (totalMatchedCount === 0) {
    return '';
  }
  if (showRangeSummary) {
    return `Mostrando ${showingFrom}–${showingTo} de ${totalMatchedCount}`;
  }
  if (hasActiveFilters.value) {
    return totalMatchedCount === 1 ? '1 producto' : `${totalMatchedCount} productos`;
  }
  return '';
});

function handleCategorySelectChange(value: string): void {
  emit('select-category', value === ALL_CATEGORIES_VALUE ? null : value);
}

function handleSearchInput(event: Event): void {
  emit('update:searchQuery', (event.target as HTMLInputElement).value);
}
</script>

<template>
  <div class="flex flex-col gap-2.5">
    <div
      :class="
        categories.length > 0 && showCompactDropdownRow && !embedded
          ? 'grid grid-cols-1 gap-2.5 lg:grid-cols-12'
          : 'flex flex-col gap-2.5'
      "
    >
      <div
        class="relative flex min-w-0 items-center"
        :class="
          categories.length > 0 && showCompactDropdownRow && !embedded ? 'lg:col-span-6' : ''
        "
      >
        <label :for="searchInputId" class="sr-only">Buscar en el catálogo</label>
        <Search
          class="pointer-events-none absolute left-3 h-5 w-5 text-ink-muted"
          aria-hidden="true"
        />
        <input
          :id="searchInputId"
          :value="searchQuery"
          type="search"
          :placeholder="searchPlaceholder"
          class="min-h-touch w-full rounded-lg border border-border-subtle bg-surface-input pl-10 pr-12 text-sm text-ink placeholder:text-ink-muted"
          @input="handleSearchInput"
        />
        <CloseButton
          v-if="searchQuery.length > 0"
          label="Limpiar búsqueda"
          icon-size="sm"
          class="absolute right-0"
          @click="emit('update:searchQuery', '')"
        />
      </div>

      <div
        v-if="categories.length > 0 && showCompactDropdownRow"
        class="grid min-w-0 gap-2"
        :class="[
          !embedded ? 'lg:col-span-6' : '',
          visibleSubcategories.length > 0 && useSubcategorySelect ? 'grid-cols-2' : 'grid-cols-1',
        ]"
      >
        <TouchSelect
          :model-value="selectedCategoryId ?? ALL_CATEGORIES_VALUE"
          :options="categorySelectOptions"
          label="Categoría"
          :hide-label="true"
          aria-label="Categoría"
          :searchable="isCompactPhone || embedded || categories.length > 5"
          search-placeholder="Buscar categoría"
          @update:model-value="handleCategorySelectChange"
        />
        <TouchMultiSelect
          v-if="visibleSubcategories.length > 0 && useSubcategorySelect"
          :model-value="selectedSubcategoryIds"
          :options="subcategorySelectOptions"
          label="Subcategorías"
          placeholder="Subcategorías"
          :hide-label="true"
          aria-label="Subcategorías"
          search-placeholder="Buscar subcategoría"
          @update:model-value="emit('update:selectedSubcategoryIds', $event)"
        />
      </div>
    </div>

    <fieldset v-if="categories.length > 0 && !showCompactDropdownRow" class="min-w-0 border-0 p-0">
      <legend class="sr-only">Filtrar por categoría</legend>
      <div class="flex flex-wrap gap-2">
        <button
          type="button"
          :aria-pressed="selectedCategoryId === null"
          class="min-h-touch shrink-0 rounded-lg px-3 text-sm transition-colors duration-150 ease-pos"
          :class="
            selectedCategoryId === null
              ? 'border-2 border-brand-primary bg-brand-primary/15 font-bold text-ink'
              : 'border border-border-subtle bg-surface-elevated font-semibold text-ink hover:bg-surface-input'
          "
          @click="emit('select-category', null)"
        >
          Todas
        </button>
        <button
          v-for="category in categories"
          :key="category.id"
          type="button"
          :aria-pressed="selectedCategoryId === category.id"
          class="min-h-touch shrink-0 rounded-lg px-3 text-sm transition-colors duration-150 ease-pos"
          :class="
            selectedCategoryId === category.id
              ? 'border-2 border-brand-primary bg-brand-primary/15 font-bold text-ink'
              : 'border border-border-subtle bg-surface-elevated font-semibold text-ink hover:bg-surface-input'
          "
          @click="emit('select-category', category.id)"
        >
          {{ category.name }}
        </button>
      </div>
    </fieldset>

    <template v-if="visibleSubcategories.length > 0">
      <TouchMultiSelect
        v-if="useSubcategorySelect && !showCompactDropdownRow"
        :model-value="selectedSubcategoryIds"
        :options="subcategorySelectOptions"
        label="Subcategorías"
        placeholder="Filtrar subcategorías"
        :hide-label="true"
        aria-label="Subcategorías"
        search-placeholder="Buscar subcategoría"
        @update:model-value="emit('update:selectedSubcategoryIds', $event)"
      />
      <fieldset v-else-if="!useSubcategorySelect" class="border-0 p-0">
        <legend class="sr-only">Filtrar por subcategoría</legend>
        <div class="flex flex-wrap gap-2">
          <button
            v-for="sub in visibleSubcategories"
            :key="sub.id"
            type="button"
            :aria-pressed="selectedSubcategoryIds.includes(sub.id)"
            class="min-h-touch rounded-lg px-3 text-xs transition-colors duration-150 ease-pos"
            :class="
              selectedSubcategoryIds.includes(sub.id)
                ? 'border-2 border-brand-primary bg-brand-primary/15 font-bold text-ink'
                : 'border border-border-subtle bg-surface-elevated font-semibold text-ink hover:bg-surface-input'
            "
            @click="emit('toggle-subcategory', sub.id)"
          >
            {{ sub.name }}
          </button>
        </div>
      </fieldset>
    </template>

    <div
      v-if="summaryText || (hasActiveFilters && totalMatchedCount > 0)"
      class="flex flex-wrap items-center justify-between gap-2 text-xs text-ink-muted"
    >
      <span v-if="summaryText" class="font-medium tabular-nums">{{ summaryText }}</span>
      <span v-else />
      <TouchButton
        v-if="hasActiveFilters && totalMatchedCount > 0"
        variant="ghost"
        @click="emit('clear-filters')"
      >
        Limpiar filtros
      </TouchButton>
    </div>
  </div>
</template>
