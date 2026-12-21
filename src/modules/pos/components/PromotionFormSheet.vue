<script setup lang="ts">
/**
 * @file PromotionFormSheet.vue
 * @description Formulario táctil para crear o editar reglas promocionales locales (`promotions`
 * + `promotion_targets`) en cualquiera de las 5 modalidades (`RF-32`).
 * @satisfies RF-32, RC-01, RC-02, RNF-06
 */
import { Plus, Trash2 } from '@lucide/vue';
import { computed, ref, useId, watch } from 'vue';
import {
  PROMO_SCOPE_TYPES,
  PROMO_TARGET_TYPES,
  PROMO_TYPES,
  type Category,
  type ProductWithVariants,
  type PromoScopeType,
  type PromoTargetType,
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
  buildSavePromotionInput,
  createPromotionFormDraft,
} from '../utils/promotionFormHelpers';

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
const comboTargetType = ref<PromoTargetType>('category');
const comboTargetId = ref('');
const comboRequiredQty = ref('1');

watch(
  () => [open, editingPromotion] as const,
  ([isOpen, promo]) => {
    if (isOpen) {
      draft.value = createPromotionFormDraft(promo);
      errorMsg.value = null;
      comboTargetType.value = 'category';
      comboTargetId.value = '';
      comboRequiredQty.value = '1';
    }
  },
  { immediate: true },
);

const availableScopes = computed<readonly PromoScopeType[]>(() =>
  draft.value.promoType === 'combo'
    ? ['combo']
    : PROMO_SCOPE_TYPES.filter((scope) => scope !== 'combo'),
);

function getOptionsForTargetType(targetType: PromoTargetType) {
  if (targetType === 'category') {
    return categories.map((item) => ({ id: item.id, label: item.name }));
  }
  if (targetType === 'subcategory') {
    return subcategories.map((item) => ({ id: item.id, label: item.name }));
  }
  if (targetType === 'product') {
    return products.map((item) => ({ id: item.id, label: item.name }));
  }
  return products.flatMap((product) =>
    product.variants.map((variant) => ({
      id: variant.id,
      label: `${product.name} · ${variant.label}`,
    })),
  );
}

const scopeTargetOptions = computed(() =>
  draft.value.scopeType === 'all' || draft.value.scopeType === 'combo'
    ? []
    : getOptionsForTargetType(draft.value.scopeType),
);

const comboTargetOptions = computed(() => getOptionsForTargetType(comboTargetType.value));

function resolveTargetLabel(target: PromotionTargetInput): string {
  const id =
    target.categoryId ?? target.subcategoryId ?? target.productId ?? target.variantId ?? '';
  const match = getOptionsForTargetType(target.targetType).find((opt) => opt.id === id);
  return match ? `${match.label} (×${target.requiredQty ?? 1})` : id;
}

function addComboTarget(): void {
  if (!comboTargetId.value) {
    return;
  }
  const qty = Math.max(1, Number.parseInt(comboRequiredQty.value, 10) || 1);
  const nextTarget: PromotionTargetInput = {
    targetType: comboTargetType.value,
    categoryId: comboTargetType.value === 'category' ? comboTargetId.value : null,
    subcategoryId: comboTargetType.value === 'subcategory' ? comboTargetId.value : null,
    productId: comboTargetType.value === 'product' ? comboTargetId.value : null,
    variantId: comboTargetType.value === 'variant' ? comboTargetId.value : null,
    requiredQty: qty,
  };
  draft.value = {
    ...draft.value,
    comboTargets: [...draft.value.comboTargets, nextTarget],
  };
  comboTargetId.value = '';
  comboRequiredQty.value = '1';
}

function removeComboTarget(index: number): void {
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
    const payload = buildSavePromotionInput(draft.value);
    emit('save', payload);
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

      <div
        v-if="draft.promoType === 'bundle_price'"
        class="grid grid-cols-2 gap-3"
      >
        <div class="flex flex-col gap-1.5">
          <label :for="`${formId}-min-qty`" class="text-xs font-semibold text-ink">Cantidad (N)</label>
          <input
            :id="`${formId}-min-qty`"
            v-model="draft.minQty"
            type="text"
            inputmode="numeric"
            placeholder="3"
            class="min-h-touch w-full rounded-lg border border-border-subtle bg-surface-input px-3 text-sm tabular-nums text-ink"
          />
        </div>
        <div class="flex flex-col gap-1.5">
          <label :for="`${formId}-bundle-price`" class="text-xs font-semibold text-ink">Precio paquete ($)</label>
          <input
            :id="`${formId}-bundle-price`"
            v-model="draft.bundlePriceMxn"
            type="text"
            inputmode="decimal"
            placeholder="50.00"
            class="min-h-touch w-full rounded-lg border border-border-subtle bg-surface-input px-3 text-sm tabular-nums text-ink"
          />
        </div>
      </div>

      <div v-if="draft.promoType === 'buy_x_get_y'" class="grid grid-cols-2 gap-3">
        <div class="flex flex-col gap-1.5">
          <label :for="`${formId}-buy-qty`" class="text-xs font-semibold text-ink">Lleva (X)</label>
          <input
            :id="`${formId}-buy-qty`"
            v-model="draft.buyQty"
            type="text"
            inputmode="numeric"
            placeholder="3"
            class="min-h-touch w-full rounded-lg border border-border-subtle bg-surface-input px-3 text-sm tabular-nums text-ink"
          />
        </div>
        <div class="flex flex-col gap-1.5">
          <label :for="`${formId}-pay-qty`" class="text-xs font-semibold text-ink">Paga (Y)</label>
          <input
            :id="`${formId}-pay-qty`"
            v-model="draft.payQty"
            type="text"
            inputmode="numeric"
            placeholder="2"
            class="min-h-touch w-full rounded-lg border border-border-subtle bg-surface-input px-3 text-sm tabular-nums text-ink"
          />
        </div>
      </div>

      <div v-if="draft.promoType === 'percent_off'" class="grid grid-cols-2 gap-3">
        <div class="flex flex-col gap-1.5">
          <label :for="`${formId}-percent`" class="text-xs font-semibold text-ink">Porcentaje (%)</label>
          <input
            :id="`${formId}-percent`"
            v-model="draft.discountPercent"
            type="text"
            inputmode="decimal"
            placeholder="15"
            class="min-h-touch w-full rounded-lg border border-border-subtle bg-surface-input px-3 text-sm tabular-nums text-ink"
          />
        </div>
        <div class="flex flex-col gap-1.5">
          <label :for="`${formId}-percent-min`" class="text-xs font-semibold text-ink">Mínimo piezas</label>
          <input
            :id="`${formId}-percent-min`"
            v-model="draft.minQty"
            type="text"
            inputmode="numeric"
            placeholder="Opcional"
            class="min-h-touch w-full rounded-lg border border-border-subtle bg-surface-input px-3 text-sm tabular-nums text-ink"
          />
        </div>
      </div>

      <div v-if="draft.promoType === 'fixed_amount_off'" class="grid grid-cols-2 gap-3">
        <div class="flex flex-col gap-1.5">
          <label :for="`${formId}-fixed`" class="text-xs font-semibold text-ink">Descuento ($ MXN)</label>
          <input
            :id="`${formId}-fixed`"
            v-model="draft.discountAmountMxn"
            type="text"
            inputmode="decimal"
            placeholder="20.00"
            class="min-h-touch w-full rounded-lg border border-border-subtle bg-surface-input px-3 text-sm tabular-nums text-ink"
          />
        </div>
        <div class="flex flex-col gap-1.5">
          <label :for="`${formId}-fixed-min`" class="text-xs font-semibold text-ink">Mínimo piezas</label>
          <input
            :id="`${formId}-fixed-min`"
            v-model="draft.minQty"
            type="text"
            inputmode="numeric"
            placeholder="Opcional"
            class="min-h-touch w-full rounded-lg border border-border-subtle bg-surface-input px-3 text-sm tabular-nums text-ink"
          />
        </div>
      </div>

      <div v-if="draft.promoType === 'combo'" class="flex flex-col gap-2">
        <div class="flex flex-col gap-1.5">
          <label :for="`${formId}-combo-price`" class="text-xs font-semibold text-ink">Precio combo ($ MXN)</label>
          <input
            :id="`${formId}-combo-price`"
            v-model="draft.bundlePriceMxn"
            type="text"
            inputmode="decimal"
            placeholder="120.00"
            class="min-h-touch w-full rounded-lg border border-border-subtle bg-surface-input px-3 text-sm tabular-nums text-ink"
          />
        </div>
        <div class="rounded-xl border border-border-subtle/50 bg-surface-input p-3">
          <p class="mb-2 text-xs font-semibold text-ink-muted">Objetivos del combo</p>
          <div class="flex flex-wrap gap-2">
            <select
              v-model="comboTargetType"
              aria-label="Tipo de objetivo"
              class="min-h-touch rounded-lg border border-border-subtle bg-surface-elevated px-2 text-xs text-ink"
            >
              <option v-for="t in PROMO_TARGET_TYPES" :key="t" :value="t">{{ t }}</option>
            </select>
            <select
              v-model="comboTargetId"
              aria-label="Entidad objetivo"
              class="min-h-touch min-w-0 flex-1 rounded-lg border border-border-subtle bg-surface-elevated px-2 text-xs text-ink"
            >
              <option value="">Seleccionar...</option>
              <option v-for="opt in comboTargetOptions" :key="opt.id" :value="opt.id">
                {{ opt.label }}
              </option>
            </select>
            <input
              v-model="comboRequiredQty"
              type="text"
              inputmode="numeric"
              aria-label="Cantidad requerida"
              class="min-h-touch w-14 rounded-lg border border-border-subtle bg-surface-elevated px-2 text-center text-xs tabular-nums text-ink"
            />
            <TouchButton variant="secondary" @click="addComboTarget">
              <Plus class="h-4 w-4" aria-hidden="true" />
            </TouchButton>
          </div>
          <ul v-if="draft.comboTargets.length > 0" class="mt-2 flex flex-col gap-1">
            <li
              v-for="(target, index) in draft.comboTargets"
              :key="index"
              class="flex items-center justify-between rounded-lg bg-surface-elevated px-3 py-1.5 text-xs text-ink"
            >
              <span class="truncate">{{ resolveTargetLabel(target) }}</span>
              <button
                type="button"
                aria-label="Quitar objetivo"
                class="inline-flex min-h-8 min-w-8 items-center justify-center rounded-lg text-status-danger hover:bg-status-danger/10"
                @click="removeComboTarget(index)"
              >
                <Trash2 class="h-4 w-4" aria-hidden="true" />
              </button>
            </li>
          </ul>
        </div>
      </div>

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
          <label :for="`${formId}-min-subtotal`" class="text-xs font-semibold text-ink">Subtotal mín. ($)</label>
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
          <label :for="`${formId}-starts`" class="text-xs font-semibold text-ink">Inicio (opcional)</label>
          <input
            :id="`${formId}-starts`"
            v-model="draft.startsDate"
            type="date"
            class="min-h-touch w-full rounded-lg border border-border-subtle bg-surface-input px-3 text-xs text-ink"
          />
        </div>
        <div class="flex flex-col gap-1.5">
          <label :for="`${formId}-ends`" class="text-xs font-semibold text-ink">Fin (opcional)</label>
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
