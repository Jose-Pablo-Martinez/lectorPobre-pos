<script setup lang="ts">
/**
 * @file PromotionComboTargetsField.vue
 * @description Constructor táctil de objetivos requeridos para promociones de tipo `combo`,
 * usando `TouchSelect` con búsqueda difusa, validación inline, toasts breves y botón de
 * eliminación estandarizado `TouchButton icon-only` (`>= 48×48 px`).
 * @satisfies RF-06, RF-32, RC-01, RC-02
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
import { MAX_PROMOTION_QTY } from '@/core/services/promotionValidator';
import type { PromotionTargetInput } from '@/database/repositories/promotionRepository';
import TouchButton from '@/shared/components/TouchButton.vue';
import TouchSelect, { type TouchSelectOption } from '@/shared/components/TouchSelect.vue';
import { showToast } from '@/shared/composables/useToast';
import { TOAST_DURATION_SHORT_MS, TOAST_MESSAGES } from '@/shared/utils/toastMessages';
import { UI_VALIDATION_MESSAGES } from '@/shared/utils/validationMessages';
import { PROMO_SCOPE_LABELS, resolvePromoTargetOptions } from '../utils/promotionFormHelpers';

interface Props {
  readonly targets: readonly PromotionTargetInput[];
  readonly categories: readonly Category[];
  readonly subcategories: readonly Subcategory[];
  readonly products: readonly ProductWithVariants[];
  readonly invalid?: boolean;
}

const { targets, categories, subcategories, products, invalid = false } = defineProps<Props>();

const emit = defineEmits<{
  add: [target: PromotionTargetInput];
  remove: [index: number];
}>();

const comboTargetType = ref<PromoTargetType>('category');
const comboTargetId = ref('');
const comboRequiredQty = ref('1');
const comboError = ref<string | null>(null);

const targetTypeOptions = computed<readonly TouchSelectOption[]>(() =>
  PROMO_TARGET_TYPES.map((type) => ({
    value: type,
    label: PROMO_SCOPE_LABELS[type],
  })),
);

const comboTargetOptions = computed<readonly TouchSelectOption[]>(() =>
  resolvePromoTargetOptions(comboTargetType.value, categories, subcategories, products).map(
    (option) => ({ value: option.id, label: option.label, searchText: option.searchText }),
  ),
);

watch(comboTargetType, () => {
  comboTargetId.value = '';
  comboError.value = null;
});

watch([comboTargetId, comboRequiredQty], () => {
  comboError.value = null;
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

function parseComboQty(raw: string): number | null {
  const trimmed = raw.trim();
  if (!/^\d+$/.test(trimmed)) {
    return null;
  }
  const parsed = Number(trimmed);
  if (!Number.isSafeInteger(parsed) || parsed < 1 || parsed > MAX_PROMOTION_QTY) {
    return null;
  }
  return parsed;
}

function addComboTarget(): void {
  comboError.value = null;
  if (!comboTargetId.value) {
    comboError.value = UI_VALIDATION_MESSAGES.missingComboEntity;
    return;
  }
  const qty = parseComboQty(comboRequiredQty.value);
  if (qty === null) {
    comboError.value = UI_VALIDATION_MESSAGES.invalidComboQty;
    return;
  }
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
  showToast(TOAST_MESSAGES.comboTargetAdded, 'success', TOAST_DURATION_SHORT_MS);
}

function removeComboTarget(index: number): void {
  emit('remove', index);
  showToast(TOAST_MESSAGES.comboTargetRemoved, 'info', TOAST_DURATION_SHORT_MS);
}
</script>

<template>
  <div
    class="rounded-xl border bg-surface-input p-3"
    :class="invalid ? 'border-2 border-status-danger' : 'border-border-subtle/50'"
  >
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
          :searchable="true"
          :search-placeholder="`Buscar ${PROMO_SCOPE_LABELS[comboTargetType].toLowerCase()}...`"
          :invalid="comboError === UI_VALIDATION_MESSAGES.missingComboEntity"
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
          :aria-invalid="comboError === UI_VALIDATION_MESSAGES.invalidComboQty ? 'true' : undefined"
          placeholder="1"
          class="min-h-touch w-20 rounded-lg border bg-surface-elevated px-3 text-center text-sm font-semibold tabular-nums text-ink"
          :class="
            comboError === UI_VALIDATION_MESSAGES.invalidComboQty
              ? 'border-2 border-status-danger'
              : 'border-border-subtle'
          "
        />
        <span class="min-w-0 flex-1 text-xs text-ink-muted">Piezas requeridas</span>
        <TouchButton variant="secondary" aria-label="Agregar objetivo" @click="addComboTarget">
          <Plus class="h-4 w-4" aria-hidden="true" />
          <span>Agregar</span>
        </TouchButton>
      </div>

      <p
        v-if="comboError"
        role="alert"
        class="rounded-lg border border-status-danger/40 bg-status-danger/10 px-2.5 py-1.5 text-xs font-medium text-status-danger"
      >
        {{ comboError }}
      </p>
    </div>

    <ul v-if="targets.length > 0" class="mt-2 flex flex-col gap-2">
      <li
        v-for="(target, index) in targets"
        :key="index"
        class="flex items-center justify-between gap-2 rounded-lg bg-surface-elevated py-1.5 pl-3 pr-1.5 text-xs text-ink"
      >
        <span class="min-w-0 flex-1 truncate">{{ resolveTargetLabel(target) }}</span>
        <TouchButton
          variant="danger-subtle"
          icon-only
          aria-label="Quitar objetivo"
          @click="removeComboTarget(index)"
        >
          <Trash2 class="h-4 w-4" aria-hidden="true" />
        </TouchButton>
      </li>
    </ul>
  </div>
</template>
