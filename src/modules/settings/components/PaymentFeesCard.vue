<script setup lang="ts">
/**
 * @file PaymentFeesCard.vue
 * @description Editor plegable de comisiones de terminal (`commission_bps`, `fixed_fee_cents`,
 * `commission_tax_bps`) con presets en cuadrícula limpia, ayuda sobre el cálculo del IVA sobre
 * comisión, desglose en vivo en `$100.00 MXN` y reporte de cambios sin guardar (`RF-35`, `RNF-06`).
 * @satisfies RF-35, RNF-06, RC-01, RC-02
 */
import { computed, ref, useId, watch } from 'vue';
import type { PaymentFeeConfig, PaymentMethod, PaymentMethodCode } from '@/core/domain';
import HelpTipButton from '@/shared/components/HelpTipButton.vue';
import TouchButton from '@/shared/components/TouchButton.vue';
import { useTransientFormError } from '@/shared/composables/useTransientFormError';
import { formatMoney } from '@/shared/utils/formatMoney';
import { MXN_INPUT_MAX_LENGTH, PERCENT_INPUT_MAX_LENGTH } from '@/shared/utils/inputLimits';
import {
  PAYMENT_FEE_PRESETS,
  type PaymentFeePreset,
  calculateCommissionBreakdown,
  formatBpsToInput,
  formatFeeCentsInput,
  validatePaymentFeeDraft,
} from '../utils/settingsValidation';
import SettingsAccordionCard from './SettingsAccordionCard.vue';

const SAMPLE_SALE_CENTS = 10_000;
const BASE_INPUT_CLASS =
  'min-h-touch w-full rounded-lg bg-surface-input px-3 text-sm tabular-nums text-ink placeholder:text-ink-muted focus:outline-none';

interface Props {
  readonly paymentMethods: readonly PaymentMethod[];
  readonly saving?: boolean;
  readonly highlightUnsaved?: boolean;
}

const { paymentMethods, saving = false, highlightUnsaved = false } = defineProps<Props>();
const expanded = defineModel<boolean>('expanded', { default: false });

const emit = defineEmits<{
  'save-fees': [code: PaymentMethodCode, config: PaymentFeeConfig];
  'dirty-change': [fields: readonly string[]];
}>();

const pctId = useId();
const fixedId = useId();
const taxId = useId();

const commissionPercentRaw = ref('5');
const fixedFeeRaw = ref('0.00');
const taxPercentRaw = ref('0');
const savedSnapshot = ref({ commissionPercentRaw: '5', fixedFeeRaw: '0.00', taxPercentRaw: '0' });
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
    const next = {
      commissionPercentRaw: formatBpsToInput(method.commissionBps),
      fixedFeeRaw: formatFeeCentsInput(method.fixedFeeCents),
      taxPercentRaw: formatBpsToInput(method.commissionTaxBps),
    };
    commissionPercentRaw.value = next.commissionPercentRaw;
    fixedFeeRaw.value = next.fixedFeeRaw;
    taxPercentRaw.value = next.taxPercentRaw;
    savedSnapshot.value = next;
  },
  { immediate: true },
);

const dirtyFields = computed<readonly string[]>(() => {
  const dirty: string[] = [];
  if (commissionPercentRaw.value.trim() !== savedSnapshot.value.commissionPercentRaw) {
    dirty.push('commissionPercent');
  }
  if (fixedFeeRaw.value.trim() !== savedSnapshot.value.fixedFeeRaw) {
    dirty.push('fixedFee');
  }
  if (taxPercentRaw.value.trim() !== savedSnapshot.value.taxPercentRaw) {
    dirty.push('taxPercent');
  }
  return dirty;
});

watch(
  dirtyFields,
  (fields) => {
    emit('dirty-change', fields);
  },
  { immediate: true },
);

const cardSummary = computed(() => {
  const pct = savedSnapshot.value.commissionPercentRaw;
  const parts = [`Terminal: ${pct} %`];
  if (terminalMethod.value && terminalMethod.value.fixedFeeCents > 0) {
    parts.push(`$${formatFeeCentsInput(terminalMethod.value.fixedFeeCents)}`);
  }
  if (terminalMethod.value && terminalMethod.value.commissionTaxBps > 0) {
    parts.push(`${savedSnapshot.value.taxPercentRaw} % IVA`);
  }
  return parts.join(' + ');
});

const previewBreakdown = computed(() => {
  const checked = validatePaymentFeeDraft({
    commissionPercentRaw: commissionPercentRaw.value,
    fixedFeeRaw: fixedFeeRaw.value,
    taxPercentRaw: taxPercentRaw.value,
  });
  if (!checked.valid) {
    return null;
  }
  return calculateCommissionBreakdown(SAMPLE_SALE_CENTS, checked.config);
});

const previewText = computed(() => {
  const b = previewBreakdown.value;
  if (!b) {
    return '';
  }
  if (b.taxCents > 0) {
    return `-${formatMoney(b.totalCents)} (${formatMoney(b.baseCents)} base + ${formatMoney(b.taxCents)} IVA)`;
  }
  return `-${formatMoney(b.totalCents)} comisión`;
});

function isUnsavedField(key: string): boolean {
  return highlightUnsaved && dirtyFields.value.includes(key);
}

function fieldBorderClass(key: string): string {
  if (invalidFields.value.has(key)) {
    return 'border-2 border-status-danger focus:border-status-danger';
  }
  if (isUnsavedField(key)) {
    return 'border-2 border-status-warn focus:border-status-warn';
  }
  return 'border border-border-subtle/70 focus:border-brand-primary';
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
  <SettingsAccordionCard
    v-model="expanded"
    aria-label="Comisiones de pago"
    title="Comisiones de terminal"
    subtitle="Efectivo y transferencia operan al 0 %. Los cambios aplican únicamente a ventas futuras."
    :summary="cardSummary"
    :dirty="dirtyFields.length > 0"
  >
    <template #header-extra>
      <HelpTipButton
        title="¿Cómo se calcula el IVA de comisión?"
        description="El IVA no se suma al porcentaje de venta: se cobra únicamente sobre la comisión que descuenta la terminal."
        :details="[
          'Comisión base = (venta × porcentaje) + cuota fija.',
          'IVA = comisión base × tasa de IVA (ej. 16 %).',
          'Ejemplo en $100 con 5 % y 16 % IVA: $5.00 base + $0.80 IVA = $5.80.',
        ]"
      />
    </template>

    <div class="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
      <button
        v-for="preset in PAYMENT_FEE_PRESETS"
        :key="preset.id"
        type="button"
        class="flex min-h-touch flex-col items-start justify-center rounded-lg border border-border-subtle/70 bg-surface-input px-3 py-2 text-left transition-colors duration-150 ease-pos hover:border-brand-primary active:scale-[0.98]"
        @click="applyPreset(preset)"
      >
        <span class="text-xs font-bold text-ink">{{ preset.shortLabel }}</span>
        <span class="text-[11px] tabular-nums text-ink-muted">{{ preset.formulaLabel }}</span>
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
            autocomplete="off"
            :maxlength="PERCENT_INPUT_MAX_LENGTH"
            placeholder="0"
            :data-unsaved-field="isUnsavedField('commissionPercent') ? 'true' : undefined"
            :aria-invalid="invalidFields.has('commissionPercent') ? 'true' : undefined"
            :class="[BASE_INPUT_CLASS, fieldBorderClass('commissionPercent')]"
            @input="clearError"
          />
          <p v-if="fieldErrors.commissionPercent" role="alert" class="text-[11px] text-status-danger">
            {{ fieldErrors.commissionPercent }}
          </p>
          <p v-else-if="isUnsavedField('commissionPercent')" class="text-[11px] font-semibold text-status-warn">
            Sin guardar
          </p>
        </div>

        <div class="flex flex-col gap-1">
          <label :for="fixedId" class="text-xs font-semibold text-ink">Cuota fija ($ MXN)</label>
          <input
            :id="fixedId"
            v-model="fixedFeeRaw"
            type="text"
            inputmode="decimal"
            autocomplete="off"
            :maxlength="MXN_INPUT_MAX_LENGTH"
            placeholder="0.00"
            :data-unsaved-field="isUnsavedField('fixedFee') ? 'true' : undefined"
            :aria-invalid="invalidFields.has('fixedFee') ? 'true' : undefined"
            :class="[BASE_INPUT_CLASS, fieldBorderClass('fixedFee')]"
            @input="clearError"
          />
          <p v-if="fieldErrors.fixedFee" role="alert" class="text-[11px] text-status-danger">
            {{ fieldErrors.fixedFee }}
          </p>
          <p v-else-if="isUnsavedField('fixedFee')" class="text-[11px] font-semibold text-status-warn">
            Sin guardar
          </p>
        </div>

        <div class="flex flex-col gap-1">
          <label :for="taxId" class="text-xs font-semibold text-ink">IVA comisión (%)</label>
          <input
            :id="taxId"
            v-model="taxPercentRaw"
            type="text"
            inputmode="decimal"
            autocomplete="off"
            :maxlength="PERCENT_INPUT_MAX_LENGTH"
            placeholder="0"
            :data-unsaved-field="isUnsavedField('taxPercent') ? 'true' : undefined"
            :aria-invalid="invalidFields.has('taxPercent') ? 'true' : undefined"
            :class="[BASE_INPUT_CLASS, fieldBorderClass('taxPercent')]"
            @input="clearError"
          />
          <p v-if="fieldErrors.taxPercent" role="alert" class="text-[11px] text-status-danger">
            {{ fieldErrors.taxPercent }}
          </p>
          <p v-else-if="isUnsavedField('taxPercent')" class="text-[11px] font-semibold text-status-warn">
            Sin guardar
          </p>
        </div>
      </div>

      <div
        v-if="previewBreakdown !== null"
        class="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-brand-primary/35 bg-brand-primary/10 px-3 py-2.5 text-xs"
      >
        <span class="text-ink-muted">En una venta de $100.00 MXN:</span>
        <span class="font-bold tabular-nums text-ink">{{ previewText }}</span>
      </div>

      <TouchButton type="submit" variant="primary" full-width :loading="saving">
        Guardar comisiones
      </TouchButton>
    </form>
  </SettingsAccordionCard>
</template>
