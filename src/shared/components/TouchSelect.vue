<script setup lang="ts">
/**
 * @file TouchSelect.vue
 * @description Selector táctil Neo-Pop que reemplaza `<select>` nativo desalineado en móvil y
 * tableta, abriendo un diálogo centrado (`BottomSheet placement="center" max-width="sm"`) con
 * filas `>= 48 px`, marca de opción activa y búsqueda difusa (`textNormalizer.ts`: tildes,
 * mayúsculas, typos y sinónimos).
 * @satisfies RF-06, RC-01, RC-02
 */
import { Check, ChevronDown, Search, X } from '@lucide/vue';
import { computed, ref, useId, watch } from 'vue';
import { matchesSearchTokens, tokenizeQuery } from '@/core/services/textNormalizer';
import BottomSheet from './BottomSheet.vue';

const SEARCH_THRESHOLD = 8;

export interface TouchSelectOption {
  readonly value: string;
  readonly label: string;
  readonly description?: string;
  readonly searchText?: string;
}

interface Props {
  readonly modelValue: string;
  readonly options: readonly TouchSelectOption[];
  readonly label: string;
  readonly placeholder?: string;
  readonly emptyMessage?: string;
  readonly disabled?: boolean;
  readonly id?: string;
  readonly hideLabel?: boolean;
  readonly ariaLabel?: string;
  readonly searchable?: boolean | 'auto';
  readonly searchPlaceholder?: string;
  readonly invalid?: boolean;
}

const {
  modelValue,
  options,
  label,
  placeholder = 'Seleccionar opción',
  emptyMessage = 'Sin opciones disponibles',
  disabled = false,
  id = undefined,
  hideLabel = false,
  ariaLabel = undefined,
  searchable = 'auto',
  searchPlaceholder = 'Buscar...',
  invalid = false,
} = defineProps<Props>();

const emit = defineEmits<{
  'update:modelValue': [value: string];
}>();

const fallbackId = useId();
const searchInputId = useId();
const triggerId = computed(() => id ?? fallbackId);
const open = ref(false);
const searchQuery = ref('');

const selectedOption = computed(
  () => options.find((option) => option.value === modelValue) ?? null,
);

const showSearch = computed(
  () => searchable === true || (searchable === 'auto' && options.length > SEARCH_THRESHOLD),
);

const indexedOptions = computed(() =>
  options.map((option) => ({
    option,
    tokens: tokenizeQuery(
      [option.label, option.description ?? '', option.searchText ?? ''].join(' '),
    ),
  })),
);

const filteredOptions = computed(() => {
  const queryTokens = tokenizeQuery(searchQuery.value);
  if (!showSearch.value || queryTokens.length === 0) {
    return options;
  }
  return indexedOptions.value
    .filter((entry) => matchesSearchTokens(entry.tokens, queryTokens))
    .map((entry) => entry.option);
});

watch(open, (isOpen) => {
  if (!isOpen) {
    searchQuery.value = '';
  }
});

function openDialog(): void {
  if (!disabled) {
    open.value = true;
  }
}

function selectOption(value: string): void {
  emit('update:modelValue', value);
  open.value = false;
}
</script>

<template>
  <div class="flex flex-col gap-1.5">
    <label v-if="!hideLabel" :for="triggerId" class="text-xs font-semibold text-ink">
      {{ label }}
    </label>

    <button
      :id="triggerId"
      type="button"
      :disabled="disabled"
      :aria-label="ariaLabel ?? (hideLabel ? label : undefined)"
      :aria-invalid="invalid ? 'true' : undefined"
      aria-haspopup="dialog"
      :aria-expanded="open"
      class="flex min-h-touch w-full items-center justify-between gap-2 rounded-lg border bg-surface-input px-3 text-left text-sm transition-[background-color,border-color] duration-150 ease-pos hover:bg-surface-elevated disabled:cursor-not-allowed disabled:opacity-55"
      :class="invalid ? 'border-2 border-status-danger' : 'border-border-subtle'"
      @click="openDialog"
    >
      <span
        class="min-w-0 truncate"
        :class="selectedOption ? 'font-medium text-ink' : 'text-ink-muted'"
      >
        {{ selectedOption?.label ?? placeholder }}
      </span>
      <ChevronDown class="h-4 w-4 shrink-0 text-ink-muted" aria-hidden="true" />
    </button>

    <BottomSheet
      :open="open"
      :title="label"
      placement="center"
      max-width="sm"
      @close="open = false"
    >
      <div class="flex flex-col gap-3">
        <div v-if="showSearch" class="relative flex items-center">
          <Search
            class="pointer-events-none absolute left-3 h-4 w-4 text-ink-muted"
            aria-hidden="true"
          />
          <label :for="searchInputId" class="sr-only">Filtrar opciones</label>
          <input
            :id="searchInputId"
            v-model="searchQuery"
            type="search"
            :placeholder="searchPlaceholder"
            class="min-h-touch w-full rounded-lg border border-border-subtle bg-surface-input pl-9 pr-12 text-sm text-ink placeholder:text-ink-muted"
          />
          <button
            v-if="searchQuery.length > 0"
            type="button"
            aria-label="Limpiar búsqueda"
            class="absolute right-0 inline-flex min-h-touch min-w-touch items-center justify-center rounded-lg text-ink-muted hover:text-ink"
            @click="searchQuery = ''"
          >
            <X class="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <p
          v-if="filteredOptions.length === 0"
          class="rounded-xl border border-border-subtle/50 bg-surface-input px-4 py-6 text-center text-sm text-ink-muted"
        >
          {{ emptyMessage }}
        </p>

        <ul v-else class="flex flex-col gap-2" :aria-label="`Opciones de ${label}`">
          <li v-for="option in filteredOptions" :key="option.value">
            <button
              type="button"
              :aria-pressed="option.value === modelValue"
              class="flex min-h-touch w-full items-center justify-between gap-3 rounded-lg border px-3 py-2 text-left text-sm transition-[background-color,border-color] duration-150 ease-pos"
              :class="
                option.value === modelValue
                  ? 'border-2 border-brand-primary bg-brand-primary/15 font-bold text-ink'
                  : 'border-border-subtle/50 bg-surface-elevated font-medium text-ink hover:bg-surface-input'
              "
              @click="selectOption(option.value)"
            >
              <span class="min-w-0 flex-1">
                <span class="block truncate">{{ option.label }}</span>
                <span
                  v-if="option.description"
                  class="block truncate text-xs font-normal text-ink-muted"
                >
                  {{ option.description }}
                </span>
              </span>
              <Check
                v-if="option.value === modelValue"
                class="h-4 w-4 shrink-0 text-brand-primary"
                aria-hidden="true"
              />
            </button>
          </li>
        </ul>
      </div>
    </BottomSheet>
  </div>
</template>
