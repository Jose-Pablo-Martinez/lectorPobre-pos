<script setup lang="ts">
/**
 * @file VariantAttributesEditor.vue
 * @description Editor en 2 pasos de atributos clave-valor 3FN (`variant_attributes`):
 * valida `Nombre` y `Valor` antes de agregar a la lista y exige confirmación inline antes de quitar.
 * @satisfies RF-01, RF-02, RC-01, RC-03
 */
import { Plus, Trash2 } from '@lucide/vue';
import { ref } from 'vue';
import CharCounter from '@/shared/components/CharCounter.vue';
import TouchButton from '@/shared/components/TouchButton.vue';
import { showToast } from '@/shared/composables/useToast';
import { TOAST_DURATION_SHORT_MS, TOAST_MESSAGES } from '@/shared/utils/toastMessages';
import { UI_VALIDATION_MESSAGES } from '@/shared/utils/validationMessages';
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

const draftName = ref('');
const draftValue = ref('');
const draftError = ref<string | null>(null);
const pendingRemoveIndex = ref<number | null>(null);

const BASE_INPUT_CLASS =
  'min-h-touch w-full rounded-lg bg-surface-input px-3 text-sm text-ink placeholder:text-ink-muted focus:outline-none';

function addAttribute(): void {
  const cleanName = draftName.value.trim();
  const cleanValue = draftValue.value.trim();
  if (cleanName.length === 0 || cleanValue.length === 0) {
    draftError.value = UI_VALIDATION_MESSAGES.incompleteVariantAttribute;
    showToast(UI_VALIDATION_MESSAGES.incompleteVariantAttribute, 'error');
    return;
  }
  draftError.value = null;
  emit('update:attributes', [...attributes, { attrName: cleanName, attrValue: cleanValue }]);
  draftName.value = '';
  draftValue.value = '';
  showToast(TOAST_MESSAGES.attributeAdded, 'success', TOAST_DURATION_SHORT_MS);
}

function confirmRemoveAttribute(attrIndex: number): void {
  pendingRemoveIndex.value = null;
  emit(
    'update:attributes',
    attributes.filter((_, idx) => idx !== attrIndex),
  );
  showToast(TOAST_MESSAGES.attributeRemoved, 'info', TOAST_DURATION_SHORT_MS);
}
</script>

<template>
  <div class="flex flex-col gap-2.5 border-t border-border-subtle/35 pt-2.5">
    <span class="text-xs font-semibold text-ink-muted">Atributos opcionales</span>

    <ul v-if="attributes.length > 0" class="flex flex-col gap-2">
      <li
        v-for="(attr, attrIdx) in attributes"
        :key="`${variantKey}-attr-${attrIdx}`"
        class="flex flex-col gap-2 rounded-lg border border-border-subtle/50 bg-surface-elevated p-2.5 sm:flex-row sm:items-center sm:justify-between"
        :class="
          invalidFields.has(`variant-${variantIndex}-attr-${attrIdx}`)
            ? 'border-2 border-status-danger'
            : ''
        "
      >
        <span class="min-w-0 flex-1 text-sm text-ink">
          <strong class="font-semibold">{{ attr.attrName }}:</strong>
          <span class="ml-1 text-ink-muted">{{ attr.attrValue }}</span>
        </span>

        <div v-if="pendingRemoveIndex === attrIdx" class="flex items-center gap-2">
          <TouchButton variant="secondary" @click="pendingRemoveIndex = null">Cancelar</TouchButton>
          <TouchButton variant="danger" @click="confirmRemoveAttribute(attrIdx)">
            Quitar
          </TouchButton>
        </div>
        <TouchButton
          v-else
          variant="danger-subtle"
          icon-only
          :aria-label="`Quitar atributo ${attrIdx + 1}`"
          @click="pendingRemoveIndex = attrIdx"
        >
          <Trash2 class="h-4 w-4" aria-hidden="true" />
        </TouchButton>
      </li>
    </ul>

    <div class="flex flex-col gap-2 rounded-lg border border-dashed border-border-subtle/70 bg-surface-elevated/50 p-2.5">
      <div class="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <div class="flex flex-col gap-1">
          <div class="flex items-center justify-between text-xs">
            <span class="font-semibold text-ink">Nombre</span>
            <CharCounter :current="draftName.length" :max="ATTR_NAME_MAX_LENGTH" />
          </div>
          <input
            v-model="draftName"
            type="text"
            :maxlength="ATTR_NAME_MAX_LENGTH"
            placeholder="Ej. Color"
            aria-label="Nombre del nuevo atributo"
            :aria-invalid="draftError ? 'true' : undefined"
            :class="[
              BASE_INPUT_CLASS,
              draftError
                ? 'border-2 border-status-danger focus:border-status-danger'
                : 'border border-border-subtle/70 focus:border-brand-primary',
            ]"
            @input="draftError = null"
          />
        </div>
        <div class="flex flex-col gap-1">
          <div class="flex items-center justify-between text-xs">
            <span class="font-semibold text-ink">Valor</span>
            <CharCounter :current="draftValue.length" :max="ATTR_VALUE_MAX_LENGTH" />
          </div>
          <input
            v-model="draftValue"
            type="text"
            :maxlength="ATTR_VALUE_MAX_LENGTH"
            placeholder="Ej. Tornasol"
            aria-label="Valor del nuevo atributo"
            :aria-invalid="draftError ? 'true' : undefined"
            :class="[
              BASE_INPUT_CLASS,
              draftError
                ? 'border-2 border-status-danger focus:border-status-danger'
                : 'border border-border-subtle/70 focus:border-brand-primary',
            ]"
            @input="draftError = null"
          />
        </div>
      </div>
      <p v-if="draftError" role="alert" class="text-xs font-medium text-status-danger">
        {{ draftError }}
      </p>
      <TouchButton variant="secondary" full-width @click="addAttribute">
        <Plus class="h-4 w-4 shrink-0" aria-hidden="true" />
        <span>Agregar atributo</span>
      </TouchButton>
    </div>
  </div>
</template>
