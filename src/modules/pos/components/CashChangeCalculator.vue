<script setup lang="ts">
/**
 * @file CashChangeCalculator.vue
 * @description Calculadora rápida offline de cambio en efectivo (`RF-36`) con denominaciones
 * táctiles `>= 48×48 px` y resultado `tabular-nums` anunciado en vivo (`aria-live="polite"`).
 * @satisfies RF-36, RC-01, RC-02, RNF-06
 */
import { computed, ref, useId } from 'vue';
import { calculateCashChangeCents, formatPlainMxnAmount } from '@/core/services/money';
import { formatMoney } from '@/shared/utils/formatMoney';
import {
  CASH_QUICK_DENOMINATIONS_CENTS,
  parseOptionalMxnCents,
} from '../utils/checkoutHelpers';

interface Props {
  readonly dueCents: number;
}

const { dueCents } = defineProps<Props>();

const inputId = useId();
const tenderedRaw = ref('');

const parsedTenderedCents = computed(() => parseOptionalMxnCents(tenderedRaw.value));
const isInvalid = computed(() => parsedTenderedCents.value === null);
const hasInput = computed(() => tenderedRaw.value.trim().length > 0);

const changeCents = computed<number | null>(() => {
  if (!hasInput.value || parsedTenderedCents.value === null) {
    return null;
  }
  return calculateCashChangeCents(dueCents, parsedTenderedCents.value);
});

function selectExact(): void {
  tenderedRaw.value = formatPlainMxnAmount(dueCents);
}

function selectDenomination(cents: number): void {
  tenderedRaw.value = formatPlainMxnAmount(cents);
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
        class="min-h-touch rounded-lg border border-border-subtle bg-surface-elevated px-3 text-xs font-semibold text-ink transition-colors duration-150 ease-pos hover:bg-surface-input active:scale-[0.98]"
        @click="selectExact"
      >
        Exacto
      </button>
      <button
        v-for="amount in CASH_QUICK_DENOMINATIONS_CENTS"
        :key="amount"
        type="button"
        class="min-h-touch rounded-lg border border-border-subtle bg-surface-elevated px-3 text-xs font-semibold tabular-nums text-ink transition-colors duration-150 ease-pos hover:bg-surface-input active:scale-[0.98]"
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
        v-model="tenderedRaw"
        type="text"
        inputmode="decimal"
        placeholder="0.00"
        class="min-h-touch w-full rounded-lg border border-border-subtle bg-surface-elevated px-3 text-sm font-semibold tabular-nums text-ink placeholder:text-ink-muted"
      />
    </div>

    <output
      aria-live="polite"
      class="flex min-h-10 items-center justify-between rounded-lg border border-border-subtle/40 bg-surface-elevated px-3 py-2 text-sm font-bold tabular-nums"
    >
      <template v-if="isInvalid">
        <span class="text-status-danger">Importe no válido</span>
      </template>
      <template v-else-if="changeCents === null">
        <span class="text-xs font-medium text-ink-muted">Sin importe recibido</span>
      </template>
      <template v-else-if="changeCents >= 0">
        <span class="text-xs font-medium text-ink-muted">Cambio a entregar</span>
        <span class="text-status-ok">{{ formatMoney(changeCents) }}</span>
      </template>
      <template v-else>
        <span class="text-xs font-medium text-ink-muted">Faltante</span>
        <span class="text-status-danger">{{ formatMoney(Math.abs(changeCents)) }}</span>
      </template>
    </output>
  </section>
</template>
