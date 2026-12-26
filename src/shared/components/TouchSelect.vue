<script setup lang="ts">
/**
 * @file TouchSelect.vue
 * @description Selector táctil Neo-Pop de opción única que delega el disparador y diálogo centrado
 * a `TouchOptionField.vue` manteniendo compatibilidad total con los consumidores existentes.
 * @satisfies RF-06, RC-01, RC-02
 */
import { computed, ref } from 'vue';
import TouchOptionField from './TouchOptionField.vue';
import type { TouchOptionFieldBaseProps } from './touchOptionTypes';

export type { TouchSelectOption } from './touchOptionTypes';

const SINGLE_SEARCH_THRESHOLD = 8;

interface Props extends TouchOptionFieldBaseProps {
  readonly modelValue: string;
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

const open = ref(false);

const selectedOption = computed(
  () => options.find((option) => option.value === modelValue) ?? null,
);

function selectOption(value: string): void {
  emit('update:modelValue', value);
  open.value = false;
}
</script>

<template>
  <TouchOptionField
    :id="id"
    v-model:open="open"
    :options="options"
    :label="label"
    :selected-values="[modelValue]"
    :trigger-text="selectedOption?.label ?? placeholder"
    :trigger-tone="selectedOption ? 'value' : 'placeholder'"
    :empty-message="emptyMessage"
    :disabled="disabled"
    :hide-label="hideLabel"
    :aria-label="ariaLabel"
    :searchable="searchable"
    :search-placeholder="searchPlaceholder"
    :search-threshold="SINGLE_SEARCH_THRESHOLD"
    :invalid="invalid"
    @select="selectOption"
  />
</template>
