<script setup lang="ts">
/**
 * @file ProductVariantsEditor.vue
 * @description Orquestador ligero de variantes vendibles en `ProductFormSheet.vue`: delega
 * cada fila plegable y su confirmación de borrado en 2 pasos a `CollapsibleVariantItem.vue`.
 * @satisfies RF-01, RF-02, RF-05, RNF-03, RC-01, RC-03
 */
import { Plus } from '@lucide/vue';
import TouchButton from '@/shared/components/TouchButton.vue';
import type { VariantDraftRow } from '../utils/productFormHelpers';
import CollapsibleVariantItem from './CollapsibleVariantItem.vue';

interface Props {
  readonly variants: readonly VariantDraftRow[];
  readonly multiVariant: boolean;
  readonly globalLowStockThreshold?: number;
  readonly invalidFields: ReadonlySet<string>;
  readonly fieldErrors?: Readonly<Record<string, string>>;
}

const {
  variants,
  multiVariant,
  globalLowStockThreshold,
  invalidFields,
  fieldErrors = {},
} = defineProps<Props>();

const emit = defineEmits<{
  'update-variant': [index: number, patch: Partial<VariantDraftRow>];
  'add-variant': [];
  'remove-variant': [index: number];
  'pick-variant-image': [index: number];
  'remove-variant-image': [index: number];
}>();
</script>

<template>
  <div class="flex flex-col gap-3">
    <CollapsibleVariantItem
      v-for="(variant, index) in variants"
      :key="variant.key"
      :variant="variant"
      :index="index"
      :multi-variant="multiVariant"
      :global-low-stock-threshold="globalLowStockThreshold"
      :can-delete="multiVariant && variants.length > 1"
      :invalid-fields="invalidFields"
      :field-errors="fieldErrors"
      @update="emit('update-variant', index, $event)"
      @remove="emit('remove-variant', index)"
      @pick-image="emit('pick-variant-image', index)"
      @remove-image="emit('remove-variant-image', index)"
    />

    <TouchButton
      v-if="multiVariant"
      variant="secondary"
      full-width
      @click="emit('add-variant')"
    >
      <Plus class="h-4 w-4 shrink-0" aria-hidden="true" />
      <span>Agregar variante</span>
    </TouchButton>
  </div>
</template>
