<script setup lang="ts">
/**
 * @file TouchMultiSelect.vue
 * @description Selector múltiple táctil Neo-Pop que agrupa filtros secundarios (ej. subcategorías)
 * en un diálogo centrado (`BottomSheet placement="center" max-width="sm"`) evitando pilas de chips
 * y scroll horizontal en pantallas compactas (`360×800`). Incluye búsqueda difusa y botones `>= 48 px`.
 * @satisfies RF-06, RC-01, RC-02
 */
import { Check, ChevronDown, Search } from '@lucide/vue';
import { computed, ref, useId, watch } from 'vue';
import { matchesSearchTokens, tokenizeQuery } from '@/core/services/textNormalizer';
import BottomSheet from './BottomSheet.vue';
import CloseButton from './CloseButton.vue';
import TouchButton from './TouchButton.vue';
import type { TouchSelectOption } from './TouchSelect.vue';

const AUTO_SEARCH_THRESHOLD = 4;

interface Props {
  readonly modelValue: readonly string[];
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
}

const {
  modelValue,
  options,
  label,
  placeholder = 'Seleccionar opciones',
  emptyMessage = 'Sin opciones disponibles',
  disabled = false,
  id = undefined,
  hideLabel = false,
  ariaLabel = undefined,
  searchable = 'auto',
  searchPlaceholder = 'Buscar...',
} = defineProps<Props>();

const emit = defineEmits<{
  'update:modelValue': [values: readonly string[]];
}>();

const fallbackId = useId();
const searchInputId = useId();
const triggerId = computed(() => id ?? fallbackId);
const open = ref(false);
const searchQuery = ref('');
const draftValues = ref<string[]>([]);

const hasSelection = computed(() => modelValue.length > 0);

const triggerText = computed(() => {
  if (modelValue.length === 0) {
    return placeholder;
  }
  if (modelValue.length === 1) {
    const match = options.find((option) => option.value === modelValue[0]);
    return match?.label ?? `${label} (1)`;
  }
  return `${label} (${modelValue.length})`;
});

const showSearch = computed(
  () => searchable === true || (searchable === 'auto' && options.length > AUTO_SEARCH_THRESHOLD),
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
  if (isOpen) {
    draftValues.value = [...modelValue];
    return;
  }
  searchQuery.value = '';
});

function openDialog(): void {
  if (!disabled) {
    open.value = true;
  }
}

function toggleDraft(value: string): void {
  if (draftValues.value.includes(value)) {
    draftValues.value = draftValues.value.filter((item) => item !== value);
    return;
  }
  draftValues.value = [...draftValues.value, value];
}

function clearDraft(): void {
  draftValues.value = [];
}

function applySelection(): void {
  emit('update:modelValue', [...draftValues.value]);
  open.value = false;
}
</script>

<template>
  <div class="flex min-w-0 flex-col gap-1.5">
    <label v-if="!hideLabel" :for="triggerId" class="text-xs font-semibold text-ink">
      {{ label }}
    </label>

    <button
      :id="triggerId"
      type="button"
      :disabled="disabled"
      :aria-label="ariaLabel ?? (hideLabel ? label : undefined)"
      aria-haspopup="dialog"
      :aria-expanded="open"
      class="flex min-h-touch w-full items-center justify-between gap-2 rounded-lg px-3 text-left text-sm transition-[background-color,border-color] duration-150 ease-pos hover:bg-surface-elevated disabled:cursor-not-allowed disabled:opacity-55"
      :class="
        hasSelection
          ? 'border-2 border-brand-primary bg-brand-primary/15 font-bold text-ink'
          : 'border border-border-subtle bg-surface-input font-normal text-ink-muted'
      "
      @click="openDialog"
    >
      <span class="min-w-0 truncate tabular-nums">{{ triggerText }}</span>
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
          <CloseButton
            v-if="searchQuery.length > 0"
            label="Limpiar búsqueda"
            icon-size="sm"
            class="absolute right-0"
            @click="searchQuery = ''"
          />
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
              :aria-pressed="draftValues.includes(option.value)"
              class="flex min-h-touch w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-left text-sm transition-[background-color,border-color] duration-150 ease-pos"
              :class="
                draftValues.includes(option.value)
                  ? 'border-2 border-brand-primary bg-brand-primary/15 font-bold text-ink'
                  : 'border border-border-subtle/50 bg-surface-elevated font-medium text-ink hover:bg-surface-input'
              "
              @click="toggleDraft(option.value)"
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
                v-if="draftValues.includes(option.value)"
                class="h-4 w-4 shrink-0 text-brand-primary"
                aria-hidden="true"
              />
            </button>
          </li>
        </ul>
      </div>

      <template #footer>
        <div class="grid grid-cols-2 gap-2">
          <TouchButton
            variant="secondary"
            :disabled="draftValues.length === 0"
            @click="clearDraft"
          >
            Limpiar
          </TouchButton>
          <TouchButton variant="primary" @click="applySelection">
            Aplicar
          </TouchButton>
        </div>
      </template>
    </BottomSheet>
  </div>
</template>
