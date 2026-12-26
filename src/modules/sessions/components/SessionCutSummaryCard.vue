<script setup lang="ts">
/**
 * @file SessionCutSummaryCard.vue
 * @description Tarjeta financiera del corte de sesión (`tabular-nums`): separa estrictamente
 * efectivo físico bruto (sin fondo inicial ni tarjeta/transferencia), efectivo esperado con
 * arqueo opcional en vivo, desglose por método, descuentos, utilidad bruta y ganancia neta.
 * @satisfies RF-18, RF-19, RF-20, RF-35, RF-37, RF-38, RNF-06, RC-01, RC-02
 */
import { computed, useId } from 'vue';
import type { SessionCutSummary } from '@/core/services/cutCalculator';
import HelpTipButton from '@/shared/components/HelpTipButton.vue';
import TouchButton from '@/shared/components/TouchButton.vue';
import { formatMoney } from '@/shared/utils/formatMoney';
import { MXN_INPUT_MAX_LENGTH } from '@/shared/utils/inputLimits';
import { UI_VALIDATION_MESSAGES } from '@/shared/utils/validationMessages';
import { SESSION_PAYMENT_METHOD_LABELS, parseOptionalMxnCents } from '../utils/sessionFormatters';

interface Props {
  readonly summary: SessionCutSummary;
  readonly countedCashRaw: string;
  readonly draftTicketsCount?: number;
  readonly showCloseCta?: boolean;
  readonly disabled?: boolean;
}

const {
  summary,
  countedCashRaw,
  draftTicketsCount = 0,
  showCloseCta = true,
  disabled = false,
} = defineProps<Props>();

const emit = defineEmits<{
  'update:countedCashRaw': [value: string];
  'request-close': [];
}>();

const countedInputId = useId();

const parsedCounted = computed(() => parseOptionalMxnCents(countedCashRaw));
const hasInvalidCounted = computed(() => !parsedCounted.value.ok);

const discrepancyInfo = computed(() => {
  if (!parsedCounted.value.ok || parsedCounted.value.value === null) {
    return null;
  }
  const diff = parsedCounted.value.value - summary.expectedPhysicalCashCents;
  if (diff === 0) {
    return {
      label: 'Cuadre exacto',
      amount: '$0.00 MXN',
      toneClass: 'border-status-ok/45 bg-status-ok/10 text-status-ok',
    };
  }
  if (diff > 0) {
    return {
      label: 'Sobrante en caja',
      amount: `+${formatMoney(diff)} MXN`,
      toneClass: 'border-brand-primary/45 bg-brand-primary/10 text-brand-primary',
    };
  }
  return {
    label: 'Faltante en caja',
    amount: `${formatMoney(diff)} MXN`,
    toneClass: 'border-status-danger/45 bg-status-danger/10 text-status-danger',
  };
});
</script>

<template>
  <section
    aria-label="Resumen financiero del corte"
    class="flex flex-col gap-3.5 rounded-2xl border border-border-subtle/50 bg-surface-elevated p-4 text-ink"
  >
    <div class="flex items-start justify-between gap-2">
      <div class="min-w-0">
        <div class="flex items-center gap-1.5">
          <h3 class="font-display text-base font-bold text-ink">Resumen del corte</h3>
          <HelpTipButton
            title="Cálculo del corte de caja"
            description="Separa el efectivo físico en caja de las ganancias netas y de los movimientos con aliados."
            :details="[
              'Efectivo esperado = Fondo inicial + ventas en efectivo (sin tarjeta ni transferencia).',
              'Ganancia neta = Ingreso bruto − Costo de producción − Comisiones.',
              'Las entradas de almacén y remisiones con aliados se llevan en un libro independiente.',
            ]"
          />
        </div>
        <p class="text-xs tabular-nums text-ink-muted">
          {{ summary.confirmedTicketsCount }}
          {{ summary.confirmedTicketsCount === 1 ? 'confirmado' : 'confirmados' }} ·
          {{ summary.cancelledTicketsCount }}
          {{ summary.cancelledTicketsCount === 1 ? 'cancelado' : 'cancelados' }}
        </p>
      </div>
      <span
        v-if="draftTicketsCount > 0"
        class="shrink-0 rounded-md border border-status-warn/45 bg-status-warn/15 px-2 py-0.5 text-[11px] font-bold tabular-nums text-status-warn"
      >
        {{ draftTicketsCount }} {{ draftTicketsCount === 1 ? 'borrador' : 'borradores' }}
      </span>
    </div>

    <div class="flex flex-col gap-2 rounded-xl border border-brand-primary/35 bg-brand-primary/10 p-3">
      <div class="flex items-center justify-between gap-2 text-xs">
        <span class="font-semibold text-ink">Venta bruta en efectivo físico</span>
        <span class="font-display text-base font-bold tabular-nums text-ink">
          {{ formatMoney(summary.physicalCashGrossCents) }} MXN
        </span>
      </div>
      <div class="flex items-center justify-between gap-2 text-xs text-ink-muted">
        <span>Fondo inicial en caja</span>
        <span class="font-semibold tabular-nums text-ink">
          {{ formatMoney(summary.openingCashFloatCents) }} MXN
        </span>
      </div>
      <div class="flex items-center justify-between gap-2 border-t border-border-subtle/35 pt-2 text-xs font-bold">
        <span class="text-ink">Efectivo esperado en caja</span>
        <span class="tabular-nums text-brand-primary">
          {{ formatMoney(summary.expectedPhysicalCashCents) }} MXN
        </span>
      </div>
    </div>

    <div class="flex flex-col gap-1.5">
      <label :for="countedInputId" class="text-xs font-semibold text-ink">
        Efectivo físico contado (opcional, $ MXN)
      </label>
      <input
        :id="countedInputId"
        :value="countedCashRaw"
        type="text"
        inputmode="decimal"
        :maxlength="MXN_INPUT_MAX_LENGTH"
        placeholder="Ej. 500.00"
        :aria-invalid="hasInvalidCounted ? 'true' : undefined"
        class="min-h-touch w-full rounded-lg bg-surface-input px-3 text-sm tabular-nums text-ink placeholder:text-ink-muted focus:outline-none"
        :class="
          hasInvalidCounted
            ? 'border-2 border-status-danger'
            : 'border border-border-subtle/70 focus:border-brand-primary'
        "
        @input="emit('update:countedCashRaw', ($event.target as HTMLInputElement).value)"
      />
      <p v-if="hasInvalidCounted" role="alert" class="text-xs font-medium text-status-danger">
        {{ UI_VALIDATION_MESSAGES.invalidCountedCash }}
      </p>
      <div
        v-else-if="discrepancyInfo"
        class="flex items-center justify-between rounded-lg border px-3 py-2 text-xs font-bold"
        :class="discrepancyInfo.toneClass"
      >
        <span>{{ discrepancyInfo.label }}</span>
        <span class="tabular-nums">{{ discrepancyInfo.amount }}</span>
      </div>
    </div>

    <ul aria-label="Desglose por método de pago" class="flex flex-col gap-2">
      <li
        v-for="row in summary.breakdowns"
        :key="row.paymentMethodCode"
        class="flex flex-col gap-1 rounded-xl border border-border-subtle/45 bg-surface-input/55 px-3 py-2.5 text-xs"
      >
        <div class="flex items-center justify-between gap-2 font-bold">
          <span class="text-ink">
            {{ SESSION_PAYMENT_METHOD_LABELS[row.paymentMethodCode] }}
            <span class="font-normal tabular-nums text-ink-muted">
              ({{ row.ticketsCount }})
            </span>
          </span>
          <span class="tabular-nums text-ink">{{ formatMoney(row.grossCents) }} MXN</span>
        </div>
        <div
          v-if="row.commissionCents > 0"
          class="flex items-center justify-between gap-2 text-[11px] text-ink-muted"
        >
          <span>Comisión absorbida: -{{ formatMoney(row.commissionCents) }}</span>
          <span class="font-semibold tabular-nums text-ink">
            Neto: {{ formatMoney(row.netCents) }} MXN
          </span>
        </div>
      </li>
    </ul>

    <dl class="flex flex-col gap-1.5 border-t border-border-subtle/35 pt-3 text-xs">
      <div class="flex justify-between gap-2">
        <dt class="text-ink-muted">Ingreso bruto (todos los métodos)</dt>
        <dd class="font-semibold tabular-nums text-ink">
          {{ formatMoney(summary.totalAllMethodsGrossCents) }} MXN
        </dd>
      </div>
      <div class="flex justify-between gap-2">
        <dt class="text-ink-muted">Descuentos y cortesías otorgados</dt>
        <dd class="font-semibold tabular-nums text-ink-muted">
          {{ formatMoney(summary.totalDiscountCents) }} MXN
        </dd>
      </div>
      <div class="flex justify-between gap-2">
        <dt class="text-ink-muted">Costo de producción</dt>
        <dd class="tabular-nums text-ink-muted">
          -{{ formatMoney(summary.totalProductionCostCents) }} MXN
        </dd>
      </div>
      <div class="flex justify-between gap-2">
        <dt class="text-ink-muted">Utilidad bruta (antes de comisión)</dt>
        <dd class="font-semibold tabular-nums text-ink">
          {{ formatMoney(summary.grossProfitBeforeFeesCents) }} MXN
        </dd>
      </div>
      <div class="flex justify-between gap-2">
        <dt class="text-ink-muted">Comisiones totales</dt>
        <dd class="tabular-nums text-status-danger">
          -{{ formatMoney(summary.totalCommissionCents) }} MXN
        </dd>
      </div>
      <div class="flex justify-between gap-2 border-t border-border-subtle/35 pt-2 text-sm font-bold">
        <dt class="text-ink">Ganancia neta</dt>
        <dd
          class="font-display tabular-nums"
          :class="summary.netProfitCents >= 0 ? 'text-status-ok' : 'text-status-danger'"
        >
          {{ formatMoney(summary.netProfitCents) }} MXN
        </dd>
      </div>
    </dl>

    <p class="text-[11px] leading-snug text-ink-muted">
      Este corte excluye entradas de almacén, envíos, devoluciones y liquidaciones de aliados en
      consignación.
    </p>

    <TouchButton
      v-if="showCloseCta"
      variant="cta"
      full-width
      :disabled="disabled || hasInvalidCounted"
      @click="emit('request-close')"
    >
      Realizar corte
    </TouchButton>
  </section>
</template>
