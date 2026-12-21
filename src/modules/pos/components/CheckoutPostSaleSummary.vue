<script setup lang="ts">
/**
 * @file CheckoutPostSaleSummary.vue
 * @description Resumen no bloqueante de venta confirmada con folio, fecha/hora local, importe
 * total en `tabular-nums` y desglose por método cuando se registró Pago Mixto (`RF-38`).
 * @satisfies RF-13, RF-38, RC-01, RC-02
 */
import { CheckCircle2 } from '@lucide/vue';
import type { TicketDetail } from '@/core/domain';
import { formatLocalDateTime } from '@/shared/utils/formatDate';
import { formatMoney } from '@/shared/utils/formatMoney';
import { PAYMENT_METHOD_LABELS, formatPaymentSummaryLabel } from '../utils/checkoutHelpers';

interface Props {
  readonly confirmedTicket: TicketDetail;
}

const { confirmedTicket } = defineProps<Props>();
</script>

<template>
  <div class="flex flex-col items-center gap-4 py-2 text-center">
    <CheckCircle2 class="h-12 w-12 text-status-ok" aria-hidden="true" />
    <div>
      <p class="font-display text-lg font-bold text-ink">
        {{ confirmedTicket.ticket.folio }}
      </p>
      <p class="text-xs tabular-nums text-ink-muted">
        {{ formatLocalDateTime(confirmedTicket.ticket.confirmedAt) }} ·
        {{ formatPaymentSummaryLabel(confirmedTicket.payments) }}
      </p>
    </div>

    <output class="font-display text-3xl font-bold tabular-nums text-ink">
      {{ formatMoney(confirmedTicket.totals.grossTotalCents) }}
      <span class="ml-1 text-sm font-semibold text-ink-muted">MXN</span>
    </output>

    <ul
      v-if="confirmedTicket.payments.length > 1"
      class="w-full rounded-xl border border-border-subtle/50 bg-surface-input p-3 text-left text-sm"
    >
      <li
        v-for="leg in confirmedTicket.payments"
        :key="leg.id"
        class="flex items-center justify-between py-1"
      >
        <span class="text-ink-muted">{{ PAYMENT_METHOD_LABELS[leg.paymentMethodCode] }}</span>
        <span class="font-semibold tabular-nums text-ink">{{ formatMoney(leg.amountCents) }}</span>
      </li>
    </ul>
  </div>
</template>
