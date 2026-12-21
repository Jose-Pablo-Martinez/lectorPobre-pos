<script setup lang="ts">
/**
 * @file SplitPaymentEditor.vue
 * @description Editor táctil de Pago Mixto (`RF-38`): habilita 2–3 métodos únicos, captura
 * importes en MXN con botón `"Completar resto"` y muestra comisiones y `"Saldo restante"` en vivo.
 * @satisfies RF-35, RF-38, RC-01, RC-02, RNF-06
 */
import { PAYMENT_METHOD_CODES, type PaymentMethodCode } from '@/core/domain';
import { formatMoney } from '@/shared/utils/formatMoney';
import { PAYMENT_METHOD_LABELS } from '../utils/checkoutHelpers';

interface Props {
  readonly enabledMethods: readonly PaymentMethodCode[];
  readonly splitRaw: Readonly<Record<PaymentMethodCode, string>>;
  readonly feeByCode: Readonly<Record<PaymentMethodCode, number>>;
  readonly remainingSplitCents: number;
  readonly hasInvalidSplitInput: boolean;
}

const { enabledMethods, splitRaw, feeByCode, remainingSplitCents, hasInvalidSplitInput } =
  defineProps<Props>();

const emit = defineEmits<{
  'toggle-method': [code: PaymentMethodCode];
  'update-amount': [code: PaymentMethodCode, value: string];
  'fill-remainder': [code: PaymentMethodCode];
}>();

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
        <label class="flex min-h-touch cursor-pointer items-center gap-2 text-sm font-semibold text-ink">
          <input
            type="checkbox"
            :checked="enabledMethods.includes(code)"
            class="h-5 w-5 accent-brand-primary"
            @change="emit('toggle-method', code)"
          />
          <span>{{ PAYMENT_METHOD_LABELS[code] }}</span>
        </label>
        <span
          v-if="enabledMethods.includes(code) && feeByCode[code] > 0"
          class="text-xs tabular-nums text-ink-muted"
        >
          Comisión: {{ formatMoney(feeByCode[code]) }}
        </span>
      </div>

      <div v-if="enabledMethods.includes(code)" class="flex items-center gap-2">
        <input
          :value="splitRaw[code]"
          type="text"
          inputmode="decimal"
          :aria-label="`Monto en ${PAYMENT_METHOD_LABELS[code]}`"
          placeholder="0.00"
          class="min-h-touch min-w-0 flex-1 rounded-lg border border-border-subtle bg-surface-elevated px-3 text-sm font-semibold tabular-nums text-ink placeholder:text-ink-muted"
          @input="handleAmountInput(code, $event)"
        />
        <button
          v-if="remainingSplitCents > 0"
          type="button"
          class="min-h-touch shrink-0 rounded-lg border border-border-subtle bg-surface-elevated px-3 text-xs font-semibold text-ink hover:bg-surface-input"
          @click="emit('fill-remainder', code)"
        >
          Completar resto
        </button>
      </div>
    </div>

    <output
      aria-live="polite"
      class="flex items-center justify-between rounded-lg border px-3 py-2.5 text-sm font-bold tabular-nums"
      :class="
        remainingSplitCents === 0 && !hasInvalidSplitInput
          ? 'border-status-ok/50 bg-status-ok/10 text-status-ok'
          : 'border-status-danger/50 bg-status-danger/10 text-status-danger'
      "
    >
      <span>Saldo restante</span>
      <span>{{ hasInvalidSplitInput ? 'Inválido' : formatMoney(remainingSplitCents) }}</span>
    </output>
  </fieldset>
</template>
