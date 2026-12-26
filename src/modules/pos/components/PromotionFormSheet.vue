<script setup lang="ts">
/**
 * @file PromotionFormSheet.vue
 * @description Formulario táctil Neo-Pop para crear o editar reglas promocionales locales
 * (`promotions` + `promotion_targets`) usando `TouchSelect`, `TouchSwitch`, `DateRangePicker`
 * y validación detallada por campo con resaltado rojo (`RC-01`, `RC-02`).
 * @satisfies RF-32, RC-01, RC-02, RNF-06
 */
import { computed, onBeforeUnmount, ref, useId, watch } from 'vue';
import {
  PROMO_SCOPE_TYPES,
  PROMO_TYPES,
  type Category,
  type ProductWithVariants,
  type PromoScopeType,
  type PromoType,
  type PromotionWithTargets,
  type Subcategory,
} from '@/core/domain';
import { MAX_PROMOTION_NAME_LENGTH } from '@/core/services/promotionValidator';
import type {
  PromotionTargetInput,
  SavePromotionInput,
} from '@/database/repositories/promotionRepository';
import BottomSheet from '@/shared/components/BottomSheet.vue';
import CharCounter from '@/shared/components/CharCounter.vue';
import DateRangePicker, { type DateRangeValue } from '@/shared/components/DateRangePicker.vue';
import HelpTipButton from '@/shared/components/HelpTipButton.vue';
import TouchButton from '@/shared/components/TouchButton.vue';
import TouchSelect, { type TouchSelectOption } from '@/shared/components/TouchSelect.vue';
import TouchSwitch from '@/shared/components/TouchSwitch.vue';
import {
  PROMO_SCOPE_LABELS,
  PROMO_TYPE_LABELS,
  type PromotionFormDraft,
  type PromotionFormFieldKey,
  type PromotionRuleFieldKey,
  createPromotionFormDraft,
  resolvePromoTargetOptions,
} from '../utils/promotionFormHelpers';
import { validatePromotionFormDraft } from '../utils/promotionFormValidation';
import PromotionComboTargetsField from './PromotionComboTargetsField.vue';
import PromotionRuleFields from './PromotionRuleFields.vue';

interface Props {
  readonly open: boolean;
  readonly editingPromotion: PromotionWithTargets | null;
  readonly categories: readonly Category[];
  readonly subcategories: readonly Subcategory[];
  readonly products: readonly ProductWithVariants[];
  readonly busy?: boolean;
}

const {
  open,
  editingPromotion,
  categories,
  subcategories,
  products,
  busy = false,
} = defineProps<Props>();

const emit = defineEmits<{
  save: [input: SavePromotionInput];
  cancel: [];
}>();

const formId = useId();
const nameId = useId();
const typeId = useId();
const scopeId = useId();
const targetIdInput = useId();
const VALIDATION_ERROR_TIMEOUT_MS = 4500;
const errorMsg = ref<string | null>(null);
const invalidFields = ref<readonly PromotionFormFieldKey[]>([]);
const draft = ref<PromotionFormDraft>(createPromotionFormDraft(null));
let errorTimer: ReturnType<typeof setTimeout> | null = null;

function clearErrorTimer(): void {
  if (errorTimer !== null) {
    clearTimeout(errorTimer);
    errorTimer = null;
  }
}

function clearValidationState(): void {
  clearErrorTimer();
  errorMsg.value = null;
  invalidFields.value = [];
}

function showValidationError(
  message: string,
  fields: readonly PromotionFormFieldKey[],
): void {
  clearErrorTimer();
  errorMsg.value = message;
  invalidFields.value = fields;
  errorTimer = setTimeout(() => {
    errorMsg.value = null;
    invalidFields.value = [];
    errorTimer = null;
  }, VALIDATION_ERROR_TIMEOUT_MS);
}

function isInvalid(field: PromotionFormFieldKey): boolean {
  return invalidFields.value.includes(field);
}

watch(
  () => [open, editingPromotion] as const,
  ([isOpen, promo]) => {
    if (isOpen) {
      draft.value = createPromotionFormDraft(promo);
    }
    clearValidationState();
  },
  { immediate: true },
);

watch(
  draft,
  () => {
    if (errorMsg.value !== null || invalidFields.value.length > 0) {
      clearValidationState();
    }
  },
  { deep: true },
);

onBeforeUnmount(() => {
  clearErrorTimer();
});

const promoTypeOptions = computed<readonly TouchSelectOption[]>(() =>
  PROMO_TYPES.map((type) => ({
    value: type,
    label: PROMO_TYPE_LABELS[type],
  })),
);

const availableScopes = computed<readonly PromoScopeType[]>(() => {
  if (draft.value.promoType === 'combo') {
    return ['combo'];
  }
  if (draft.value.promoType === 'bundle_price') {
    return PROMO_SCOPE_TYPES.filter((scope) => scope !== 'combo' && scope !== 'all');
  }
  return PROMO_SCOPE_TYPES.filter((scope) => scope !== 'combo');
});

const scopeOptions = computed<readonly TouchSelectOption[]>(() =>
  availableScopes.value.map((scope) => ({
    value: scope,
    label: PROMO_SCOPE_LABELS[scope],
  })),
);

const scopeTargetOptions = computed<readonly TouchSelectOption[]>(() =>
  draft.value.scopeType === 'all' || draft.value.scopeType === 'combo'
    ? []
    : resolvePromoTargetOptions(draft.value.scopeType, categories, subcategories, products).map(
        (option) => ({ value: option.id, label: option.label, searchText: option.searchText }),
      ),
);

function handleRuleFieldUpdate(field: PromotionRuleFieldKey, value: string): void {
  draft.value = { ...draft.value, [field]: value };
}

function handleAddComboTarget(target: PromotionTargetInput): void {
  draft.value = {
    ...draft.value,
    comboTargets: [...draft.value.comboTargets, target],
  };
}

function handleRemoveComboTarget(index: number): void {
  draft.value = {
    ...draft.value,
    comboTargets: draft.value.comboTargets.filter((_, idx) => idx !== index),
  };
}

function resolveDefaultScopeForType(promoType: PromoType): PromoScopeType {
  if (promoType === 'combo') {
    return 'combo';
  }
  return promoType === 'bundle_price' ? 'category' : 'all';
}

function handleTypeChange(nextValue: string): void {
  const nextType = nextValue as PromoType;
  draft.value = {
    ...draft.value,
    promoType: nextType,
    scopeType: resolveDefaultScopeForType(nextType),
    targetId: '',
  };
}

function handleScopeChange(nextValue: string): void {
  draft.value = {
    ...draft.value,
    scopeType: nextValue as PromoScopeType,
    targetId: '',
  };
}

function handleRangeUpdate(range: DateRangeValue): void {
  draft.value = {
    ...draft.value,
    startsDate: range.startDate,
    endsDate: range.endDate,
  };
}

function handleSubmit(): void {
  clearValidationState();
  const result = validatePromotionFormDraft(draft.value, products);
  if (!result.ok) {
    showValidationError(result.message, result.invalidFields);
    return;
  }
  emit('save', result.payload);
}
</script>

<template>
  <BottomSheet
    :open="open"
    :title="editingPromotion ? 'Editar promoción' : 'Nueva promoción'"
    placement="form"
    max-width="xl"
    @close="emit('cancel')"
  >
    <form :id="formId" class="flex flex-col gap-3" @submit.prevent="handleSubmit">
      <p
        v-if="errorMsg"
        role="alert"
        class="rounded-lg border border-status-danger/40 bg-status-danger/10 px-3 py-2 text-xs font-medium text-status-danger"
      >
        {{ errorMsg }}
      </p>

      <div class="flex flex-col gap-1.5">
        <div class="flex items-center justify-between gap-2">
          <label :for="nameId" class="text-xs font-semibold text-ink">Nombre</label>
          <CharCounter
            data-testid="promo-name-counter"
            :current="draft.name.length"
            :max="MAX_PROMOTION_NAME_LENGTH"
          />
        </div>
        <input
          :id="nameId"
          v-model="draft.name"
          type="text"
          :maxlength="MAX_PROMOTION_NAME_LENGTH"
          :aria-invalid="isInvalid('name') ? 'true' : undefined"
          placeholder="Ej. 3 stickers por $50"
          class="min-h-touch w-full rounded-lg border bg-surface-input px-3 text-sm text-ink placeholder:text-ink-muted"
          :class="isInvalid('name') ? 'border-2 border-status-danger' : 'border-border-subtle'"
        />
      </div>

      <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <TouchSelect
          :id="typeId"
          :model-value="draft.promoType"
          :options="promoTypeOptions"
          label="Tipo"
          @update:model-value="handleTypeChange"
        />

        <TouchSelect
          :id="scopeId"
          :model-value="draft.scopeType"
          :options="scopeOptions"
          label="Alcance"
          @update:model-value="handleScopeChange"
        />
      </div>

      <PromotionRuleFields
        :form-id="formId"
        :draft="draft"
        :invalid-fields="invalidFields"
        @update-field="handleRuleFieldUpdate"
      />

      <PromotionComboTargetsField
        v-if="draft.promoType === 'combo'"
        :targets="draft.comboTargets"
        :categories="categories"
        :subcategories="subcategories"
        :products="products"
        :invalid="isInvalid('comboTargets')"
        @add="handleAddComboTarget"
        @remove="handleRemoveComboTarget"
      />

      <TouchSelect
        v-if="draft.scopeType !== 'all' && draft.scopeType !== 'combo'"
        :id="targetIdInput"
        v-model="draft.targetId"
        :options="scopeTargetOptions"
        :label="`${PROMO_SCOPE_LABELS[draft.scopeType]} objetivo`"
        :searchable="true"
        :search-placeholder="`Buscar ${PROMO_SCOPE_LABELS[draft.scopeType].toLowerCase()}...`"
        :invalid="isInvalid('targetId')"
        placeholder="Seleccionar objetivo"
        empty-message="Sin elementos disponibles en este alcance"
      />

      <div class="grid grid-cols-2 gap-3">
        <div class="flex flex-col gap-1.5">
          <div class="flex items-center gap-1.5">
            <label :for="`${formId}-priority`" class="text-xs font-semibold text-ink">
              Prioridad
            </label>
            <HelpTipButton
              title="Prioridad y acumulación"
              description="Determina el orden en que se evalúan las promociones automáticas activas en el ticket."
              :details="[
                'El número menor se evalúa primero (ej. 10 antes que 100).',
                'Una promoción acumulable puede sumarse junto a otras compatibles.',
              ]"
            />
          </div>
          <input
            :id="`${formId}-priority`"
            v-model="draft.priority"
            type="text"
            inputmode="numeric"
            maxlength="4"
            :aria-invalid="isInvalid('priority') ? 'true' : undefined"
            placeholder="100"
            class="min-h-touch w-full rounded-lg border bg-surface-input px-3 text-sm tabular-nums text-ink"
            :class="isInvalid('priority') ? 'border-2 border-status-danger' : 'border-border-subtle'"
          />
        </div>
        <div class="flex flex-col gap-1.5">
          <label :for="`${formId}-min-subtotal`" class="text-xs font-semibold text-ink">
            Subtotal mín. ($ MXN)
          </label>
          <input
            :id="`${formId}-min-subtotal`"
            v-model="draft.minSubtotalMxn"
            type="text"
            inputmode="decimal"
            maxlength="10"
            :aria-invalid="isInvalid('minSubtotalMxn') ? 'true' : undefined"
            placeholder="0.00"
            class="min-h-touch w-full rounded-lg border bg-surface-input px-3 text-sm tabular-nums text-ink"
            :class="
              isInvalid('minSubtotalMxn') ? 'border-2 border-status-danger' : 'border-border-subtle'
            "
          />
        </div>
      </div>

      <DateRangePicker
        :start-date="draft.startsDate"
        :end-date="draft.endsDate"
        label="Vigencia"
        placeholder="Sin fecha límite"
        @update:range="handleRangeUpdate"
      />

      <div class="flex flex-col gap-2 pt-1">
        <TouchSwitch v-model="draft.isAutoApply" label="Aplicación automática en caja" />
        <TouchSwitch v-model="draft.isStackable" label="Acumulable con otras promociones" />
      </div>
    </form>

    <template #footer>
      <div class="grid grid-cols-2 gap-3 sm:flex sm:justify-end">
        <TouchButton variant="secondary" :disabled="busy" @click="emit('cancel')">
          Cancelar
        </TouchButton>
        <TouchButton type="submit" variant="primary" :loading="busy" :form="formId">
          Guardar promoción
        </TouchButton>
      </div>
    </template>
  </BottomSheet>
</template>
