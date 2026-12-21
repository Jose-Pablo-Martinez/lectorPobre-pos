<script setup lang="ts">
/**
 * @file PromotionRuleFields.vue
 * @description Campos dinámicos de parámetros cuantitativos según la modalidad promocional
 * seleccionada (`bundle_price`, `buy_x_get_y`, `percent_off`, `fixed_amount_off`, `combo`).
 * @satisfies RF-32, RC-01, RC-02, RNF-06
 */
import type { PromotionFormDraft, PromotionRuleFieldKey } from '../utils/promotionFormHelpers';

interface Props {
  readonly formId: string;
  readonly draft: PromotionFormDraft;
}

const { formId, draft } = defineProps<Props>();

const emit = defineEmits<{
  'update-field': [field: PromotionRuleFieldKey, value: string];
}>();

function handleInput(field: PromotionRuleFieldKey, event: Event): void {
  emit('update-field', field, (event.target as HTMLInputElement).value);
}
</script>

<template>
  <div v-if="draft.promoType === 'bundle_price'" class="grid grid-cols-2 gap-3">
    <div class="flex flex-col gap-1.5">
      <label :for="`${formId}-min-qty`" class="text-xs font-semibold text-ink">Cantidad (N)</label>
      <input
        :id="`${formId}-min-qty`"
        :value="draft.minQty"
        type="text"
        inputmode="numeric"
        maxlength="4"
        placeholder="3"
        class="min-h-touch w-full rounded-lg border border-border-subtle bg-surface-input px-3 text-sm tabular-nums text-ink"
        @input="handleInput('minQty', $event)"
      />
    </div>
    <div class="flex flex-col gap-1.5">
      <label :for="`${formId}-bundle-price`" class="text-xs font-semibold text-ink">
        Precio paquete ($ MXN)
      </label>
      <input
        :id="`${formId}-bundle-price`"
        :value="draft.bundlePriceMxn"
        type="text"
        inputmode="decimal"
        maxlength="10"
        placeholder="50.00"
        class="min-h-touch w-full rounded-lg border border-border-subtle bg-surface-input px-3 text-sm tabular-nums text-ink"
        @input="handleInput('bundlePriceMxn', $event)"
      />
    </div>
  </div>

  <div v-else-if="draft.promoType === 'buy_x_get_y'" class="grid grid-cols-2 gap-3">
    <div class="flex flex-col gap-1.5">
      <label :for="`${formId}-buy-qty`" class="text-xs font-semibold text-ink">Lleva (X)</label>
      <input
        :id="`${formId}-buy-qty`"
        :value="draft.buyQty"
        type="text"
        inputmode="numeric"
        maxlength="4"
        placeholder="3"
        class="min-h-touch w-full rounded-lg border border-border-subtle bg-surface-input px-3 text-sm tabular-nums text-ink"
        @input="handleInput('buyQty', $event)"
      />
    </div>
    <div class="flex flex-col gap-1.5">
      <label :for="`${formId}-pay-qty`" class="text-xs font-semibold text-ink">Paga (Y)</label>
      <input
        :id="`${formId}-pay-qty`"
        :value="draft.payQty"
        type="text"
        inputmode="numeric"
        maxlength="4"
        placeholder="2"
        class="min-h-touch w-full rounded-lg border border-border-subtle bg-surface-input px-3 text-sm tabular-nums text-ink"
        @input="handleInput('payQty', $event)"
      />
    </div>
  </div>

  <div v-else-if="draft.promoType === 'percent_off'" class="grid grid-cols-2 gap-3">
    <div class="flex flex-col gap-1.5">
      <label :for="`${formId}-percent`" class="text-xs font-semibold text-ink">Porcentaje (%)</label>
      <input
        :id="`${formId}-percent`"
        :value="draft.discountPercent"
        type="text"
        inputmode="decimal"
        maxlength="6"
        placeholder="15"
        class="min-h-touch w-full rounded-lg border border-border-subtle bg-surface-input px-3 text-sm tabular-nums text-ink"
        @input="handleInput('discountPercent', $event)"
      />
    </div>
    <div class="flex flex-col gap-1.5">
      <label :for="`${formId}-percent-min`" class="text-xs font-semibold text-ink">
        Mínimo piezas
      </label>
      <input
        :id="`${formId}-percent-min`"
        :value="draft.minQty"
        type="text"
        inputmode="numeric"
        maxlength="4"
        placeholder="Opcional"
        class="min-h-touch w-full rounded-lg border border-border-subtle bg-surface-input px-3 text-sm tabular-nums text-ink"
        @input="handleInput('minQty', $event)"
      />
    </div>
  </div>

  <div v-else-if="draft.promoType === 'fixed_amount_off'" class="grid grid-cols-2 gap-3">
    <div class="flex flex-col gap-1.5">
      <label :for="`${formId}-fixed`" class="text-xs font-semibold text-ink">
        Descuento ($ MXN)
      </label>
      <input
        :id="`${formId}-fixed`"
        :value="draft.discountAmountMxn"
        type="text"
        inputmode="decimal"
        maxlength="10"
        placeholder="20.00"
        class="min-h-touch w-full rounded-lg border border-border-subtle bg-surface-input px-3 text-sm tabular-nums text-ink"
        @input="handleInput('discountAmountMxn', $event)"
      />
    </div>
    <div class="flex flex-col gap-1.5">
      <label :for="`${formId}-fixed-min`" class="text-xs font-semibold text-ink">
        Mínimo piezas
      </label>
      <input
        :id="`${formId}-fixed-min`"
        :value="draft.minQty"
        type="text"
        inputmode="numeric"
        maxlength="4"
        placeholder="Opcional"
        class="min-h-touch w-full rounded-lg border border-border-subtle bg-surface-input px-3 text-sm tabular-nums text-ink"
        @input="handleInput('minQty', $event)"
      />
    </div>
  </div>

  <div v-else class="flex flex-col gap-1.5">
    <label :for="`${formId}-combo-price`" class="text-xs font-semibold text-ink">
      Precio combo ($ MXN)
    </label>
    <input
      :id="`${formId}-combo-price`"
      :value="draft.bundlePriceMxn"
      type="text"
      inputmode="decimal"
      maxlength="10"
      placeholder="120.00"
      class="min-h-touch w-full rounded-lg border border-border-subtle bg-surface-input px-3 text-sm tabular-nums text-ink"
      @input="handleInput('bundlePriceMxn', $event)"
    />
  </div>
</template>
