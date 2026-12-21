<script setup lang="ts">
/**
 * @file PromotionComboTargetsField.vue
 * @description Constructor táctil de objetivos requeridos para promociones de tipo `combo`,
 * usando `TouchSelect` en español para seleccionar tipo y entidad sin `<select>` genéricos.
 * @satisfies RF-32, RC-01, RC-02
 */
import { Plus, Trash2 } from '@lucide/vue';
import { computed, ref, watch } from 'vue';
import {
  PROMO_TARGET_TYPES,
  type Category,
  type ProductWithVariants,
  type PromoTargetType,
  type Subcategory,
} from '@/core/domain';
import type { PromotionTargetInput } from '@/database/repositories/promotionRepository';
import TouchButton from '@/shared/components/TouchButton.vue';
import TouchSelect, { type TouchSelectOption } from '@/shared/components/TouchSelect.vue';
import { PROMO_SCOPE_LABELS, resolvePromoTargetOptions } from '../utils/promotionFormHelpers';

interface Props {
  readonly targets: readonly PromotionTargetInput[];
  readonly categories: readonly Category[];
  readonly subcategories: readonly Subcategory[];
  readonly products: readonly ProductWithVariants[];
}

const { targets, categories, subcategories, products } = defineProps<Props>();

const emit = defineEmits<{
  add: [target: PromotionTargetInput];
  remove: [index: number];
}>();

const comboTargetType = ref<PromoTargetType>('category');
const comboTargetId = ref('');
const comboRequiredQty = ref('1');

const targetTypeOptions = computed<readonly TouchSelectOption[]>(() =>
  PROMO_TARGET_TYPES.map((type) => ({
    value: type,
    label: PROMO_SCOPE_LABELS[type],
  })),
);

const comboTargetOptions = computed<readonly TouchSelectOption[]>(() =>
  resolvePromoTargetOptions(comboTargetType.value, categories, subcategories, products).map(
    (option) => ({ value: option.id, label: option.label }),
  ),
);

watch(comboTargetType, () => {
  comboTargetId.value = '';
});

function handleTargetTypeUpdate(value: string): void {
  comboTargetType.value = value as PromoTargetType;
}

function resolveTargetLabel(target: PromotionTargetInput): string {
  const id =
    target.categoryId ?? target.subcategoryId ?? target.productId ?? target.variantId ?? '';
  const options = resolvePromoTargetOptions(target.targetType, categories, subcategories, products);
  const match = options.find((opt) => opt.id === id);
  return match ? `${match.label} (×${target.requiredQty ?? 1})` : id;
}

function addComboTarget(): void {
  if (!comboTargetId.value) {
    return;
  }
  const qty = Math.max(1, Number.parseInt(comboRequiredQty.value, 10) || 1);
  emit('add', {
    targetType: comboTargetType.value,
    categoryId: comboTargetType.value === 'category' ? comboTargetId.value : null,
    subcategoryId: comboTargetType.value === 'subcategory' ? comboTargetId.value : null,
    productId: comboTargetType.value === 'product' ? comboTargetId.value : null,
    variantId: comboTargetType.value === 'variant' ? comboTargetId.value : null,
    requiredQty: qty,
  });
  comboTargetId.value = '';
  comboRequiredQty.value = '1';
}
</script>

<template>
  <div class="rounded-xl border border-border-subtle/50 bg-surface-input p-3">
    <p class="mb-2 text-xs font-semibold text-ink-muted">Objetivos del combo</p>
    <div class="flex flex-col gap-2">
      <div class="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <TouchSelect
          :model-value="comboTargetType"
          :options="targetTypeOptions"
          label="Tipo de objetivo"
          aria-label="Tipo de objetivo"
          hide-label
          @update:model-value="handleTargetTypeUpdate"
        />
        <TouchSelect
          v-model="comboTargetId"
          :options="comboTargetOptions"
          label="Entidad objetivo"
          aria-label="Entidad objetivo"
          placeholder="Seleccionar entidad"
          empty-message="Sin elementos en esta categoría"
          hide-label
        />
      </div>

      <div class="flex items-center gap-2">
        <input
          v-model="comboRequiredQty"
          type="text"
          inputmode="numeric"
          maxlength="4"
          aria-label="Cantidad requerida"
          placeholder="1"
          class="min-h-touch w-20 rounded-lg border border-border-subtle bg-surface-elevated px-3 text-center text-sm font-semibold tabular-nums text-ink"
        />
        <span class="min-w-0 flex-1 text-xs text-ink-muted">Piezas requeridas</span>
        <TouchButton variant="secondary" aria-label="Agregar objetivo" @click="addComboTarget">
          <Plus class="h-4 w-4" aria-hidden="true" />
          <span>Agregar</span>
        </TouchButton>
      </div>
    </div>

    <ul v-if="targets.length > 0" class="mt-2 flex flex-col gap-1">
      <li
        v-for="(target, index) in targets"
        :key="index"
        class="flex items-center justify-between rounded-lg bg-surface-elevated px-3 py-1.5 text-xs text-ink"
      >
        <span class="truncate">{{ resolveTargetLabel(target) }}</span>
        <button
          type="button"
          aria-label="Quitar objetivo"
          class="inline-flex min-h-8 min-w-8 items-center justify-center rounded-lg text-status-danger hover:bg-status-danger/10"
          @click="emit('remove', index)"
        >
          <Trash2 class="h-4 w-4" aria-hidden="true" />
        </button>
      </li>
    </ul>
  </div>
</template>
