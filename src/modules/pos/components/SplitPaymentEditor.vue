<script setup lang="ts">
/**
 * @file SplitPaymentEditor.vue
 * @description Editor táctil de Pago Mixto (`RF-38`): habilita 2–3 métodos únicos, captura
 * importes en MXN con botón `TouchButton` `"Completar resto"`, señala métodos inválidos y muestra
 * comisiones y `"Saldo restante"` en vivo.
 * @satisfies RF-35, RF-38, RC-01, RC-02, RNF-06
 */
import { computed } from 'vue';
import { PAYMENT_METHOD_CODES, type PaymentMethodCode } from '@/core/domain';
import TouchButton from '@/shared/components/TouchButton.vue';
import TouchSwitch from '@/shared/components/TouchSwitch.vue';
import { formatMoney } from '@/shared/utils/formatMoney';
import { MXN_INPUT_MAX_LENGTH } from '@/shared/utils/inputLimits';
import { UI_VALIDATION_MESSAGES } from '@/shared/utils/validationMessages';
import { PAYMENT_METHOD_LABELS } from '../utils/checkoutHelpers';

interface Props {
  readonly enabledMethods: readonly PaymentMethodCode[];
  readonly splitRaw: Readonly<Record<PaymentMethodCode, string>>;
  readonly feeByCode: Readonly<Record<PaymentMethodCode, number>>;
  readonly remainingSplitCents: number;
  readonly invalidMethods?: readonly PaymentMethodCode[];
}

const { enabledMethods, splitRaw, feeByCode, remainingSplitCents, invalidMethods = [] } =
  defineProps<Props>();

const emit = defineEmits<{
  'toggle-method': [code: PaymentMethodCode];
  'update-amount': [code: PaymentMethodCode, value: string];
  'fill-remainder': [code: PaymentMethodCode];
}>();

const hasInvalidSplitInput = computed(() => invalidMethods.length > 0);
const invalidSummary = computed(() =>
  UI_VALIDATION_MESSAGES.invalidSplitMethods(
    invalidMethods.map((code) => PAYMENT_METHOD_LABELS[code]),
  ),
);

function handleAmountInput(code: PaymentMethodCode, event: Event): void {
  emit('update-amount', code, (event.target as HTMLInputElement).value);
}
</script>

<template>
  <fieldset class="flex flex-col gap-3 border-0 p-0">
    <legend class="sr-only">Configurar tramos de pago mixto</legend>
    <div
      v-for="code in PAYMENT_METHOD_CODES"
      :key="code"
      class="flex flex-col gap-2 rounded-xl border border-border-subtle/50 bg-surface-input p-3"
    >
      <div class="flex items-center justify-between gap-2">
        <div class="min-w-0 flex-1">
          <TouchSwitch
            :model-value="enabledMethods.includes(code)"
            :label="PAYMENT_METHOD_LABELS[code]"
            @update:model-value="emit('toggle-method', code)"
          />
        </div>
        <span
          v-if="enabledMethods.includes(code) && feeByCode[code] > 0"
          class="shrink-0 text-xs tabular-nums text-ink-muted"
        >
          Comisión: {{ formatMoney(feeByCode[code]) }}
        </span>
      </div>

      <div v-if="enabledMethods.includes(code)" class="flex items-center gap-2">
        <input
          :value="splitRaw[code]"
          type="text"
          inputmode="decimal"
          :maxlength="MXN_INPUT_MAX_LENGTH"
          :aria-label="`Monto en ${PAYMENT_METHOD_LABELS[code]}`"
          :aria-invalid="invalidMethods.includes(code) ? 'true' : undefined"
          placeholder="0.00"
          class="min-h-touch min-w-0 flex-1 rounded-lg border bg-surface-elevated px-3 text-sm font-semibold tabular-nums text-ink placeholder:text-ink-muted"
          :class="
            invalidMethods.includes(code)
              ? 'border-2 border-status-danger'
              : 'border-border-subtle'
          "
          @input="handleAmountInput(code, $event)"
        />
        <TouchButton
          v-if="remainingSplitCents > 0"
          variant="secondary"
          class="shrink-0"
          @click="emit('fill-remainder', code)"
        >
          Completar resto
        </TouchButton>
      </div>
    </div>

    <output
      aria-live="polite"
      class="flex items-center justify-between gap-2 rounded-lg border px-3 py-2.5 text-sm font-bold tabular-nums"
      :class="
        remainingSplitCents === 0 && !hasInvalidSplitInput
          ? 'border-status-ok/50 bg-status-ok/10 text-status-ok'
          : 'border-status-danger/50 bg-status-danger/10 text-status-danger'
      "
    >
      <span>{{ hasInvalidSplitInput ? invalidSummary : 'Saldo restante' }}</span>
      <span v-if="!hasInvalidSplitInput">{{ formatMoney(remainingSplitCents) }}</span>
    </output>
  </fieldset>
</template>
