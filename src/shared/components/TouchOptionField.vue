<script setup lang="ts">
/**
 * @file TouchOptionField.vue
 * @description Núcleo compartido para selectores táctiles Neo-Pop (`TouchSelect` y
 * `TouchMultiSelect`): disparador accesible `>= 48 px`, diálogo centrado (`BottomSheet`),
 * búsqueda difusa (`textNormalizer.ts`), estado vacío y lista de opciones reutilizable.
 * @satisfies RF-06, RC-01, RC-02
 */
import { Check, ChevronDown, Search } from '@lucide/vue';
import { computed, ref, useId, watch } from 'vue';
import { matchesSearchTokens, tokenizeQuery } from '@/core/services/textNormalizer';
import BottomSheet from './BottomSheet.vue';
import CloseButton from './CloseButton.vue';
import type { TouchOptionFieldBaseProps } from './touchOptionTypes';

export type TouchTriggerTone = 'placeholder' | 'value' | 'active';

interface Props extends Omit<TouchOptionFieldBaseProps, 'placeholder'> {
  readonly open: boolean;
  readonly selectedValues: readonly string[];
  readonly triggerText: string;
  readonly triggerTone?: TouchTriggerTone;
  readonly searchThreshold?: number;
  readonly invalid?: boolean;
}

const {
  open,
  selectedValues,
  triggerText,
  triggerTone = 'placeholder',
  searchThreshold = 8,
  invalid = false,
  options,
  label,
  emptyMessage = 'Sin opciones disponibles',
  disabled = false,
  id = undefined,
  hideLabel = false,
  ariaLabel = undefined,
  searchable = 'auto',
  searchPlaceholder = 'Buscar...',
} = defineProps<Props>();

const emit = defineEmits<{
  'update:open': [value: boolean];
  select: [value: string];
}>();

const fallbackId = useId();
const searchInputId = useId();
const triggerId = computed(() => id ?? fallbackId);
const searchQuery = ref('');

const showSearch = computed(
  () => searchable === true || (searchable === 'auto' && options.length > searchThreshold),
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

const triggerClasses = computed(() => {
  if (invalid) {
    return 'border-2 border-status-danger bg-surface-input text-ink';
  }
  if (triggerTone === 'active') {
    return 'border-2 border-brand-primary bg-brand-primary/15 font-bold text-ink';
  }
  if (triggerTone === 'value') {
    return 'border border-border-subtle bg-surface-input font-medium text-ink';
  }
  return 'border border-border-subtle bg-surface-input font-normal text-ink-muted';
});

watch(
  () => open,
  (isOpen) => {
    if (!isOpen) {
      searchQuery.value = '';
    }
  },
);

function openDialog(): void {
  if (!disabled) {
    emit('update:open', true);
  }
}

function isSelected(value: string): boolean {
  return selectedValues.includes(value);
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
      :aria-invalid="invalid ? 'true' : undefined"
      aria-haspopup="dialog"
      :aria-expanded="open"
      class="flex min-h-touch w-full items-center justify-between gap-2 rounded-lg px-3 text-left text-sm transition-[background-color,border-color] duration-150 ease-pos hover:bg-surface-elevated disabled:cursor-not-allowed disabled:opacity-55"
      :class="triggerClasses"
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
      @close="emit('update:open', false)"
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
              :aria-pressed="isSelected(option.value)"
              class="flex min-h-touch w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-left text-sm transition-[background-color,border-color] duration-150 ease-pos"
              :class="
                isSelected(option.value)
                  ? 'border-2 border-brand-primary bg-brand-primary/15 font-bold text-ink'
                  : 'border border-border-subtle/50 bg-surface-elevated font-medium text-ink hover:bg-surface-input'
              "
              @click="emit('select', option.value)"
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
                v-if="isSelected(option.value)"
                class="h-4 w-4 shrink-0 text-brand-primary"
                aria-hidden="true"
              />
            </button>
          </li>
        </ul>
      </div>

      <template v-if="$slots.footer" #footer>
        <slot name="footer" />
      </template>
    </BottomSheet>
  </div>
</template>
