<script setup lang="ts">
/**
 * @file PromotionFormSheet.vue
 * @description Formulario táctil para crear o editar reglas promocionales locales (`promotions`
 * + `promotion_targets`) en cualquiera de las 5 modalidades (`RF-32`), delegando parámetros
 * dinámicos a `PromotionRuleFields` y objetivos de combo a `PromotionComboTargetsField`.
 * @satisfies RF-32, RC-01, RC-02, RNF-06
 */
import { computed, ref, useId, watch } from 'vue';
import {
  PROMO_SCOPE_TYPES,
  PROMO_TYPES,
  type Category,
  type ProductWithVariants,
  type PromoScopeType,
  type PromotionWithTargets,
  type Subcategory,
} from '@/core/domain';
import type {
  PromotionTargetInput,
  SavePromotionInput,
} from '@/database/repositories/promotionRepository';
import BottomSheet from '@/shared/components/BottomSheet.vue';
import TouchButton from '@/shared/components/TouchButton.vue';
import {
  PROMO_SCOPE_LABELS,
  PROMO_TYPE_LABELS,
  type PromotionFormDraft,
  type PromotionRuleFieldKey,
  buildSavePromotionInput,
  createPromotionFormDraft,
  resolvePromoTargetOptions,
} from '../utils/promotionFormHelpers';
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
const errorMsg = ref<string | null>(null);
const draft = ref<PromotionFormDraft>(createPromotionFormDraft(null));

watch(
  () => [open, editingPromotion] as const,
  ([isOpen, promo]) => {
    if (isOpen) {
      draft.value = createPromotionFormDraft(promo);
      errorMsg.value = null;
    }
  },
  { immediate: true },
);

const availableScopes = computed<readonly PromoScopeType[]>(() =>
  draft.value.promoType === 'combo'
    ? ['combo']
    : PROMO_SCOPE_TYPES.filter((scope) => scope !== 'combo'),
);

const scopeTargetOptions = computed(() =>
  draft.value.scopeType === 'all' || draft.value.scopeType === 'combo'
    ? []
    : resolvePromoTargetOptions(draft.value.scopeType, categories, subcategories, products),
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

function handleTypeChange(event: Event): void {
  const nextType = (event.target as HTMLSelectElement).value as PromotionFormDraft['promoType'];
  draft.value = {
    ...draft.value,
    promoType: nextType,
    scopeType: nextType === 'combo' ? 'combo' : 'all',
    targetId: '',
  };
}

function handleSubmit(): void {
  errorMsg.value = null;
  try {
    emit('save', buildSavePromotionInput(draft.value));
  } catch (error) {
    errorMsg.value = error instanceof Error ? error.message : 'Los datos no son válidos';
  }
}
</script>

<template>
  <BottomSheet
    :open="open"
    :title="editingPromotion ? 'Editar promoción' : 'Nueva promoción'"
    placement="auto"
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
        <label :for="nameId" class="text-xs font-semibold text-ink">Nombre</label>
        <input
          :id="nameId"
          v-model="draft.name"
          type="text"
          maxlength="60"
          placeholder="Ej. 3 stickers por $50"
          class="min-h-touch w-full rounded-lg border border-border-subtle bg-surface-input px-3 text-sm text-ink placeholder:text-ink-muted"
        />
      </div>

      <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div class="flex flex-col gap-1.5">
          <label :for="typeId" class="text-xs font-semibold text-ink">Tipo</label>
          <select
            :id="typeId"
            :value="draft.promoType"
            class="min-h-touch w-full rounded-lg border border-border-subtle bg-surface-input px-3 text-sm text-ink"
            @change="handleTypeChange"
          >
            <option v-for="type in PROMO_TYPES" :key="type" :value="type">
              {{ PROMO_TYPE_LABELS[type] }}
            </option>
          </select>
        </div>

        <div class="flex flex-col gap-1.5">
          <label :for="scopeId" class="text-xs font-semibold text-ink">Alcance</label>
          <select
            :id="scopeId"
            v-model="draft.scopeType"
            class="min-h-touch w-full rounded-lg border border-border-subtle bg-surface-input px-3 text-sm text-ink"
          >
            <option v-for="scope in availableScopes" :key="scope" :value="scope">
              {{ PROMO_SCOPE_LABELS[scope] }}
            </option>
          </select>
        </div>
      </div>

      <PromotionRuleFields
        :form-id="formId"
        :draft="draft"
        @update-field="handleRuleFieldUpdate"
      />

      <PromotionComboTargetsField
        v-if="draft.promoType === 'combo'"
        :targets="draft.comboTargets"
        :categories="categories"
        :subcategories="subcategories"
        :products="products"
        @add="handleAddComboTarget"
        @remove="handleRemoveComboTarget"
      />

      <div
        v-if="draft.scopeType !== 'all' && draft.scopeType !== 'combo'"
        class="flex flex-col gap-1.5"
      >
        <label :for="targetIdInput" class="text-xs font-semibold text-ink">
          {{ PROMO_SCOPE_LABELS[draft.scopeType] }} objetivo
        </label>
        <select
          :id="targetIdInput"
          v-model="draft.targetId"
          class="min-h-touch w-full rounded-lg border border-border-subtle bg-surface-input px-3 text-sm text-ink"
        >
          <option value="">Seleccionar...</option>
          <option v-for="opt in scopeTargetOptions" :key="opt.id" :value="opt.id">
            {{ opt.label }}
          </option>
        </select>
      </div>

      <div class="grid grid-cols-2 gap-3">
        <div class="flex flex-col gap-1.5">
          <label :for="`${formId}-priority`" class="text-xs font-semibold text-ink">Prioridad</label>
          <input
            :id="`${formId}-priority`"
            v-model="draft.priority"
            type="text"
            inputmode="numeric"
            placeholder="100"
            class="min-h-touch w-full rounded-lg border border-border-subtle bg-surface-input px-3 text-sm tabular-nums text-ink"
          />
        </div>
        <div class="flex flex-col gap-1.5">
          <label :for="`${formId}-min-subtotal`" class="text-xs font-semibold text-ink">
            Subtotal mín. ($)
          </label>
          <input
            :id="`${formId}-min-subtotal`"
            v-model="draft.minSubtotalMxn"
            type="text"
            inputmode="decimal"
            placeholder="0.00"
            class="min-h-touch w-full rounded-lg border border-border-subtle bg-surface-input px-3 text-sm tabular-nums text-ink"
          />
        </div>
      </div>

      <div class="grid grid-cols-2 gap-3">
        <div class="flex flex-col gap-1.5">
          <label :for="`${formId}-starts`" class="text-xs font-semibold text-ink">
            Inicio (opcional)
          </label>
          <input
            :id="`${formId}-starts`"
            v-model="draft.startsDate"
            type="date"
            class="min-h-touch w-full rounded-lg border border-border-subtle bg-surface-input px-3 text-xs text-ink"
          />
        </div>
        <div class="flex flex-col gap-1.5">
          <label :for="`${formId}-ends`" class="text-xs font-semibold text-ink">
            Fin (opcional)
          </label>
          <input
            :id="`${formId}-ends`"
            v-model="draft.endsDate"
            type="date"
            class="min-h-touch w-full rounded-lg border border-border-subtle bg-surface-input px-3 text-xs text-ink"
          />
        </div>
      </div>

      <div class="flex flex-col gap-2 pt-1">
        <label class="flex min-h-touch cursor-pointer items-center gap-3 rounded-lg border border-border-subtle/50 bg-surface-input px-3 text-sm font-medium text-ink">
          <input v-model="draft.isAutoApply" type="checkbox" class="h-5 w-5 accent-brand-primary" />
          <span>Aplicación automática en caja</span>
        </label>
        <label class="flex min-h-touch cursor-pointer items-center gap-3 rounded-lg border border-border-subtle/50 bg-surface-input px-3 text-sm font-medium text-ink">
          <input v-model="draft.isStackable" type="checkbox" class="h-5 w-5 accent-brand-primary" />
          <span>Acumulable con otras promociones</span>
        </label>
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
