<script setup lang="ts">
/**
 * @file PaymentFeesCard.vue
 * @description Editor de comisiones de terminal (`commission_bps`, `fixed_fee_cents`,
 * `commission_tax_bps`) con presets rápidos (*5 % plano*, *Clip Tap*, *Stripe*) y vista previa
 * en vivo sobre `$100.00 MXN` (`RF-35`, `RNF-06`).
 * @satisfies RF-35, RNF-06, RC-01, RC-02
 */
import { computed, ref, useId, watch } from 'vue';
import type { PaymentFeeConfig, PaymentMethod, PaymentMethodCode } from '@/core/domain';
import { calculateCommissionCents } from '@/core/services/money';
import TouchButton from '@/shared/components/TouchButton.vue';
import { useTransientFormError } from '@/shared/composables/useTransientFormError';
import { formatMoney } from '@/shared/utils/formatMoney';
import {
  PAYMENT_FEE_PRESETS,
  type PaymentFeePreset,
  formatBpsToInput,
  formatFeeCentsInput,
  validatePaymentFeeDraft,
} from '../utils/settingsValidation';

const SAMPLE_SALE_CENTS = 10_000;
const BASE_INPUT_CLASS =
  'min-h-touch w-full rounded-lg bg-surface-input px-3 text-sm tabular-nums text-ink placeholder:text-ink-muted focus:outline-none';

interface Props {
  readonly paymentMethods: readonly PaymentMethod[];
  readonly saving?: boolean;
}

const { paymentMethods, saving = false } = defineProps<Props>();

const emit = defineEmits<{
  'save-fees': [code: PaymentMethodCode, config: PaymentFeeConfig];
}>();

const pctId = useId();
const fixedId = useId();
const taxId = useId();

const commissionPercentRaw = ref('5');
const fixedFeeRaw = ref('0.00');
const taxPercentRaw = ref('0');
const { errorText, invalidFields, fieldErrors, clearError, showFormError } =
  useTransientFormError();

const terminalMethod = computed(
  () => paymentMethods.find((method) => method.code === 'terminal') ?? null,
);

watch(
  terminalMethod,
  (method) => {
    if (!method) {
      return;
    }
    commissionPercentRaw.value = formatBpsToInput(method.commissionBps);
    fixedFeeRaw.value = formatFeeCentsInput(method.fixedFeeCents);
    taxPercentRaw.value = formatBpsToInput(method.commissionTaxBps);
  },
  { immediate: true },
);

const previewCommissionCents = computed<number | null>(() => {
  const checked = validatePaymentFeeDraft({
    commissionPercentRaw: commissionPercentRaw.value,
    fixedFeeRaw: fixedFeeRaw.value,
    taxPercentRaw: taxPercentRaw.value,
  });
  if (!checked.valid) {
    return null;
  }
  return calculateCommissionCents(SAMPLE_SALE_CENTS, checked.config);
});

function fieldBorderClass(key: string): string {
  return invalidFields.value.has(key)
    ? 'border-2 border-status-danger focus:border-status-danger'
    : 'border border-border-subtle/70 focus:border-brand-primary';
}

function applyPreset(preset: PaymentFeePreset): void {
  clearError();
  commissionPercentRaw.value = formatBpsToInput(preset.config.commissionBps);
  fixedFeeRaw.value = formatFeeCentsInput(preset.config.fixedFeeCents);
  taxPercentRaw.value = formatBpsToInput(preset.config.commissionTaxBps);
}

function handleSave(): void {
  const result = validatePaymentFeeDraft({
    commissionPercentRaw: commissionPercentRaw.value,
    fixedFeeRaw: fixedFeeRaw.value,
    taxPercentRaw: taxPercentRaw.value,
  });
  if (!result.valid) {
    showFormError(result.message, result.invalidFields, result.fieldErrors);
    return;
  }
  clearError();
  emit('save-fees', 'terminal', result.config);
}
</script>

<template>
  <section
    aria-label="Comisiones de pago"
    class="flex flex-col gap-3.5 rounded-2xl border border-border-subtle/50 bg-surface-elevated p-4 text-ink"
  >
    <div class="flex flex-col gap-1">
      <h3 class="font-display text-base font-bold text-ink">Comisiones de terminal</h3>
      <p class="text-xs text-ink-muted">
        Efectivo y transferencia operan al 0 %. Los cambios aplican únicamente a ventas futuras
        sin alterar cortes pasados.
      </p>
    </div>

    <div class="flex flex-wrap gap-2">
      <button
        v-for="preset in PAYMENT_FEE_PRESETS"
        :key="preset.id"
        type="button"
        class="min-h-touch rounded-lg border border-border-subtle/70 bg-surface-input px-3 text-xs font-semibold text-ink transition-colors duration-150 ease-pos hover:border-brand-primary hover:text-brand-primary active:scale-[0.98]"
        @click="applyPreset(preset)"
      >
        {{ preset.label }}
      </button>
    </div>

    <p
      v-if="errorText"
      role="alert"
      class="rounded-xl border border-status-danger/50 bg-status-danger/10 px-3 py-2 text-xs font-semibold text-status-danger"
    >
      {{ errorText }}
    </p>

    <form class="flex flex-col gap-3" @submit.prevent="handleSave">
      <div class="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div class="flex flex-col gap-1">
          <label :for="pctId" class="text-xs font-semibold text-ink">Porcentaje (%)</label>
          <input
            :id="pctId"
            v-model="commissionPercentRaw"
            type="text"
            inputmode="decimal"
            :aria-invalid="invalidFields.has('commissionPercent') ? 'true' : undefined"
            :class="[BASE_INPUT_CLASS, fieldBorderClass('commissionPercent')]"
            @input="clearError"
          />
          <p v-if="fieldErrors.commissionPercent" role="alert" class="text-[11px] text-status-danger">
            {{ fieldErrors.commissionPercent }}
          </p>
        </div>

        <div class="flex flex-col gap-1">
          <label :for="fixedId" class="text-xs font-semibold text-ink">Cuota fija ($ MXN)</label>
          <input
            :id="fixedId"
            v-model="fixedFeeRaw"
            type="text"
            inputmode="decimal"
            :aria-invalid="invalidFields.has('fixedFee') ? 'true' : undefined"
            :class="[BASE_INPUT_CLASS, fieldBorderClass('fixedFee')]"
            @input="clearError"
          />
          <p v-if="fieldErrors.fixedFee" role="alert" class="text-[11px] text-status-danger">
            {{ fieldErrors.fixedFee }}
          </p>
        </div>

        <div class="flex flex-col gap-1">
          <label :for="taxId" class="text-xs font-semibold text-ink">IVA comisión (%)</label>
          <input
            :id="taxId"
            v-model="taxPercentRaw"
            type="text"
            inputmode="decimal"
            :aria-invalid="invalidFields.has('taxPercent') ? 'true' : undefined"
            :class="[BASE_INPUT_CLASS, fieldBorderClass('taxPercent')]"
            @input="clearError"
          />
          <p v-if="fieldErrors.taxPercent" role="alert" class="text-[11px] text-status-danger">
            {{ fieldErrors.taxPercent }}
          </p>
        </div>
      </div>

      <div
        v-if="previewCommissionCents !== null"
        class="flex items-center justify-between rounded-xl border border-brand-primary/35 bg-brand-primary/10 px-3 py-2.5 text-xs"
      >
        <span class="text-ink-muted">En una venta de $100.00 MXN:</span>
        <span class="font-bold tabular-nums text-ink">
          -{{ formatMoney(previewCommissionCents) }} comisión
        </span>
      </div>

      <TouchButton type="submit" variant="primary" full-width :loading="saving">
        Guardar comisiones
      </TouchButton>
    </form>
  </section>
</template>
