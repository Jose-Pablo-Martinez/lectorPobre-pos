<script setup lang="ts">
/**
 * @file TouchMultiSelect.vue
 * @description Selector múltiple táctil Neo-Pop que agrupa filtros secundarios en un borrador
 * local sobre `TouchOptionField.vue` con botones `Limpiar` y `Aplicar` en el pie del diálogo.
 * @satisfies RF-06, RC-01, RC-02
 */
import { computed, ref, watch } from 'vue';
import TouchButton from './TouchButton.vue';
import TouchOptionField from './TouchOptionField.vue';
import type { TouchOptionFieldBaseProps } from './touchOptionTypes';

const MULTI_SEARCH_THRESHOLD = 4;

interface Props extends TouchOptionFieldBaseProps {
  readonly modelValue: readonly string[];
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

const open = ref(false);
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

watch(open, (isOpen) => {
  if (isOpen) {
    draftValues.value = [...modelValue];
  }
});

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
  <TouchOptionField
    :id="id"
    v-model:open="open"
    :options="options"
    :label="label"
    :selected-values="draftValues"
    :trigger-text="triggerText"
    :trigger-tone="hasSelection ? 'active' : 'placeholder'"
    :empty-message="emptyMessage"
    :disabled="disabled"
    :hide-label="hideLabel"
    :aria-label="ariaLabel"
    :searchable="searchable"
    :search-placeholder="searchPlaceholder"
    :search-threshold="MULTI_SEARCH_THRESHOLD"
    @select="toggleDraft"
  >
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
  </TouchOptionField>
</template>
