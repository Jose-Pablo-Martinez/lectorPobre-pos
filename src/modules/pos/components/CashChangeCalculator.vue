<script setup lang="ts">
/**
 * @file CashChangeCalculator.vue
 * @description Calculadora rápida offline de cambio en efectivo (`RF-36`) con botón `Exacto`
 * iluminado por defecto, denominaciones táctiles `>= 48×48 px` y resultado `tabular-nums`
 * anunciado en vivo (`aria-live="polite"`).
 * @satisfies RF-36, RC-01, RC-02, RNF-06
 */
import { computed, ref, useId, watch } from 'vue';
import { calculateCashChangeCents, formatPlainMxnAmount } from '@/core/services/money';
import { formatMoney } from '@/shared/utils/formatMoney';
import { MXN_INPUT_MAX_LENGTH } from '@/shared/utils/inputLimits';
import {
  CASH_QUICK_DENOMINATIONS_CENTS,
  parseOptionalMxnCents,
} from '../utils/checkoutHelpers';

type SelectionMode = 'exact' | 'denomination' | 'custom';

interface Props {
  readonly dueCents: number;
}

const { dueCents } = defineProps<Props>();

const inputId = useId();
const tenderedRaw = ref('');
const selectionMode = ref<SelectionMode>('exact');
const selectedDenomination = ref<number | null>(null);

const parsedTenderedCents = computed(() => parseOptionalMxnCents(tenderedRaw.value));
const isInvalid = computed(() => parsedTenderedCents.value === null);
const hasInput = computed(() => tenderedRaw.value.trim().length > 0);

const changeCents = computed<number | null>(() => {
  if (!hasInput.value || parsedTenderedCents.value === null) {
    return null;
  }
  return calculateCashChangeCents(dueCents, parsedTenderedCents.value);
});

watch(
  () => dueCents,
  (nextDue) => {
    if (selectionMode.value === 'exact' && tenderedRaw.value.trim().length > 0) {
      tenderedRaw.value = formatPlainMxnAmount(nextDue);
    }
  },
);

function selectExact(): void {
  selectionMode.value = 'exact';
  selectedDenomination.value = null;
  tenderedRaw.value = formatPlainMxnAmount(dueCents);
}

function selectDenomination(cents: number): void {
  selectionMode.value = 'denomination';
  selectedDenomination.value = cents;
  tenderedRaw.value = formatPlainMxnAmount(cents);
}

function handleManualInput(event: Event): void {
  const value = (event.target as HTMLInputElement).value;
  tenderedRaw.value = value;
  selectedDenomination.value = null;
  selectionMode.value = value.trim().length === 0 ? 'exact' : 'custom';
}

function quickButtonClass(isActive: boolean): string {
  return isActive
    ? 'border-2 border-brand-primary bg-brand-primary/15 text-brand-primary'
    : 'border border-border-subtle bg-surface-elevated text-ink hover:bg-surface-input';
}
</script>

<template>
  <section
    aria-label="Calculadora de cambio"
    class="flex flex-col gap-3 rounded-xl border border-border-subtle/50 bg-surface-input p-3"
  >
    <div class="flex flex-wrap gap-2">
      <button
        type="button"
        :aria-pressed="selectionMode === 'exact'"
        class="min-h-touch rounded-lg px-3 text-xs font-semibold transition-colors duration-150 ease-pos active:scale-[0.98]"
        :class="quickButtonClass(selectionMode === 'exact')"
        @click="selectExact"
      >
        Exacto
      </button>
      <button
        v-for="amount in CASH_QUICK_DENOMINATIONS_CENTS"
        :key="amount"
        type="button"
        :aria-pressed="selectionMode === 'denomination' && selectedDenomination === amount"
        class="min-h-touch rounded-lg px-3 text-xs font-semibold tabular-nums transition-colors duration-150 ease-pos active:scale-[0.98]"
        :class="quickButtonClass(selectionMode === 'denomination' && selectedDenomination === amount)"
        @click="selectDenomination(amount)"
      >
        {{ formatMoney(amount).replace('.00', '') }}
      </button>
    </div>

    <div class="flex flex-col gap-1.5">
      <label :for="inputId" class="text-xs font-medium text-ink-muted">
        Efectivo recibido ($ MXN)
      </label>
      <input
        :id="inputId"
        :value="tenderedRaw"
        type="text"
        inputmode="decimal"
        :maxlength="MXN_INPUT_MAX_LENGTH"
        :aria-invalid="isInvalid ? 'true' : undefined"
        placeholder="0.00"
        class="min-h-touch w-full rounded-lg bg-surface-elevated px-3 text-sm font-semibold tabular-nums text-ink placeholder:text-ink-muted focus:outline-none"
        :class="
          isInvalid
            ? 'border-2 border-status-danger focus:border-status-danger'
            : 'border border-border-subtle focus:border-brand-primary'
        "
        @input="handleManualInput"
      />
    </div>

    <output
      aria-live="polite"
      class="flex min-h-10 items-center justify-between rounded-lg border border-border-subtle/40 bg-surface-elevated px-3 py-2 text-sm font-bold tabular-nums"
    >
      <template v-if="isInvalid">
        <span class="text-status-danger">Importe no válido</span>
      </template>
      <template v-else-if="selectionMode === 'exact'">
        <span class="text-xs font-semibold text-status-ok">Pago exacto</span>
        <span class="text-status-ok">Cambio: $0.00</span>
      </template>
      <template v-else-if="changeCents !== null && changeCents >= 0">
        <span class="text-xs font-medium text-ink-muted">Cambio a entregar</span>
        <span class="text-status-ok">{{ formatMoney(changeCents) }}</span>
      </template>
      <template v-else-if="changeCents !== null">
        <span class="text-xs font-medium text-ink-muted">Faltante</span>
        <span class="text-status-danger">{{ formatMoney(Math.abs(changeCents)) }}</span>
      </template>
    </output>
  </section>
</template>
