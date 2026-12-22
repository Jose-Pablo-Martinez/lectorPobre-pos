<script setup lang="ts">
/**
 * @file VariantAttributesEditor.vue
 * @description Sub-componente para capturar atributos clave-valor 3FN opcionales de una variante
 * (`variant_attributes`) dentro de `ProductVariantsEditor.vue`.
 * @satisfies RF-01, RF-02, RC-01
 */
import { Plus, Trash2 } from '@lucide/vue';
import TouchButton from '@/shared/components/TouchButton.vue';
import {
  ATTR_NAME_MAX_LENGTH,
  ATTR_VALUE_MAX_LENGTH,
  type AttributeDraftRow,
} from '../utils/productFormHelpers';

interface Props {
  readonly variantKey: string;
  readonly variantIndex: number;
  readonly attributes: readonly AttributeDraftRow[];
  readonly invalidFields: ReadonlySet<string>;
}

const { variantKey, variantIndex, attributes, invalidFields } = defineProps<Props>();

const emit = defineEmits<{
  'update:attributes': [next: readonly AttributeDraftRow[]];
}>();

const BASE_INPUT_CLASS =
  'min-h-touch w-full rounded-lg bg-surface-input px-3 text-sm text-ink placeholder:text-ink-muted focus:outline-none';

function fieldBorderClass(attrIndex: number): string {
  return invalidFields.has(`variant-${variantIndex}-attr-${attrIndex}`)
    ? 'border-2 border-status-danger focus:border-status-danger'
    : 'border border-border-subtle/70 focus:border-brand-primary';
}

function addAttribute(): void {
  emit('update:attributes', [...attributes, { attrName: '', attrValue: '' }]);
}

function updateAttribute(attrIndex: number, patch: Partial<AttributeDraftRow>): void {
  emit(
    'update:attributes',
    attributes.map((row, idx) => (idx === attrIndex ? { ...row, ...patch } : row)),
  );
}

function removeAttribute(attrIndex: number): void {
  emit(
    'update:attributes',
    attributes.filter((_, idx) => idx !== attrIndex),
  );
}
</script>

<template>
  <div class="flex flex-col gap-2 border-t border-border-subtle/35 pt-2.5">
    <div class="flex items-center justify-between gap-2">
      <span class="text-xs font-semibold text-ink-muted">Atributos opcionales</span>
      <TouchButton variant="ghost" @click="addAttribute">
        <Plus class="h-4 w-4 shrink-0" aria-hidden="true" />
        <span>Agregar atributo</span>
      </TouchButton>
    </div>

    <div
      v-for="(attr, attrIdx) in attributes"
      :key="`${variantKey}-attr-${attrIdx}`"
      class="flex flex-col gap-2 sm:flex-row sm:items-center"
    >
      <input
        :value="attr.attrName"
        type="text"
        :maxlength="ATTR_NAME_MAX_LENGTH"
        placeholder="Nombre (ej. Color)"
        :aria-label="`Nombre del atributo ${attrIdx + 1}`"
        :aria-invalid="invalidFields.has(`variant-${variantIndex}-attr-${attrIdx}`) ? 'true' : undefined"
        class="flex-1"
        :class="[BASE_INPUT_CLASS, fieldBorderClass(attrIdx)]"
        @input="updateAttribute(attrIdx, { attrName: ($event.target as HTMLInputElement).value })"
      />
      <input
        :value="attr.attrValue"
        type="text"
        :maxlength="ATTR_VALUE_MAX_LENGTH"
        placeholder="Valor (ej. Tornasol)"
        :aria-label="`Valor del atributo ${attrIdx + 1}`"
        :aria-invalid="invalidFields.has(`variant-${variantIndex}-attr-${attrIdx}`) ? 'true' : undefined"
        class="flex-1"
        :class="[BASE_INPUT_CLASS, fieldBorderClass(attrIdx)]"
        @input="updateAttribute(attrIdx, { attrValue: ($event.target as HTMLInputElement).value })"
      />
      <TouchButton
        variant="danger-subtle"
        icon-only
        :aria-label="`Quitar atributo ${attrIdx + 1}`"
        @click="removeAttribute(attrIdx)"
      >
        <Trash2 class="h-4 w-4" aria-hidden="true" />
      </TouchButton>
    </div>
  </div>
</template>
