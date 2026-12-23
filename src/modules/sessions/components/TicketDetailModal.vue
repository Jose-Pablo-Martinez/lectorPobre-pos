<script setup lang="ts">
/**
 * @file TicketDetailModal.vue
 * @description Modal de detalle completo para tickets confirmados o cancelados (renglones,
 * descuentos congelados, tramos de pago único o Pago Mixto, total y motivo de cancelación),
 * con acción **"Compartir Ticket PDF"** (`RF-16`) y disparo opcional de cancelación (`RF-14`).
 * @satisfies RF-14, RF-16, RF-38, RC-01, RC-02
 */
import { FileDown } from '@lucide/vue';
import type { TicketDetail } from '@/core/domain';
import BottomSheet from '@/shared/components/BottomSheet.vue';
import TouchButton from '@/shared/components/TouchButton.vue';
import { formatLocalDateTime } from '@/shared/utils/formatDate';
import { formatMoney } from '@/shared/utils/formatMoney';
import { SESSION_PAYMENT_METHOD_LABELS, TICKET_STATUS_LABELS } from '../utils/sessionFormatters';

interface Props {
  readonly detail: TicketDetail | null;
  readonly allowCancel?: boolean;
}

const { detail, allowCancel = false } = defineProps<Props>();

const emit = defineEmits<{
  close: [];
  'share-pdf': [ticketId: string];
  'request-cancel': [detail: TicketDetail];
}>();
</script>

<template>
  <BottomSheet
    :open="detail !== null"
    :title="detail ? `Ticket ${detail.ticket.folio}` : 'Detalle de ticket'"
    :description="
      detail
        ? `${TICKET_STATUS_LABELS[detail.ticket.status]} · ${formatLocalDateTime(detail.ticket.confirmedAt ?? detail.ticket.createdAt)}`
        : undefined
    "
    placement="center"
    max-width="md"
    @close="emit('close')"
  >
    <div v-if="detail" class="flex flex-col gap-3">
      <p v-if="detail.ticket.customerLabel" class="text-xs font-semibold text-ink">
        Referencia: {{ detail.ticket.customerLabel }}
      </p>

      <p
        v-if="detail.ticket.status === 'cancelled'"
        class="rounded-xl border border-status-danger/45 bg-status-danger/10 px-3 py-2 text-xs font-semibold text-status-danger"
      >
        Ticket cancelado
        <span v-if="detail.ticket.cancelReason">
          · {{ detail.ticket.cancelReason }}
        </span>
      </p>

      <ul aria-label="Artículos del ticket" class="flex flex-col gap-2">
        <li
          v-for="item in detail.items"
          :key="item.id"
          class="flex items-center justify-between gap-2 rounded-xl border border-border-subtle/40 bg-surface-input/60 p-2.5 text-sm"
        >
          <div class="min-w-0 flex-1">
            <p class="truncate font-semibold text-ink">{{ item.productNameSnapshot }}</p>
            <p class="truncate text-xs text-ink-muted">{{ item.variantLabelSnapshot }}</p>
          </div>
          <span class="shrink-0 font-bold tabular-nums text-ink">
            {{ item.quantity }} × {{ formatMoney(item.unitPriceCentsSnapshot) }} MXN
          </span>
        </li>
      </ul>

      <div
        v-if="detail.discounts.length > 0"
        class="flex flex-col gap-1 rounded-xl border border-status-ok/35 bg-status-ok/10 p-2.5 text-xs"
      >
        <p class="font-bold text-status-ok">Descuentos y promociones</p>
        <div
          v-for="discount in detail.discounts"
          :key="discount.id"
          class="flex justify-between gap-2"
        >
          <span class="truncate text-ink">{{ discount.labelSnapshot }}</span>
          <span class="shrink-0 font-semibold tabular-nums text-status-ok">
            -{{ formatMoney(discount.appliedAmountCents) }} MXN
          </span>
        </div>
      </div>

      <dl class="flex flex-col gap-1 rounded-xl border border-border-subtle/50 bg-surface-base/60 p-3 text-xs">
        <div class="flex justify-between">
          <dt class="text-ink-muted">Subtotal</dt>
          <dd class="tabular-nums text-ink">{{ formatMoney(detail.totals.subtotalCents) }} MXN</dd>
        </div>
        <div class="flex justify-between text-sm font-bold">
          <dt class="text-ink">Total</dt>
          <dd class="font-display tabular-nums text-ink">
            {{ formatMoney(detail.totals.grossTotalCents) }} MXN
          </dd>
        </div>
        <div
          v-for="leg in detail.payments"
          :key="`${leg.ticketId}-${leg.paymentMethodCode}`"
          class="flex justify-between pt-0.5 text-ink-muted"
        >
          <dt>{{ SESSION_PAYMENT_METHOD_LABELS[leg.paymentMethodCode] }}</dt>
          <dd class="tabular-nums">{{ formatMoney(leg.amountCents) }} MXN</dd>
        </div>
      </dl>

      <div class="flex flex-col gap-2 pt-1 sm:flex-row sm:justify-between">
        <TouchButton
          v-if="allowCancel && detail.ticket.status === 'confirmed'"
          variant="danger-subtle"
          @click="emit('request-cancel', detail)"
        >
          Cancelar ticket
        </TouchButton>
        <div class="grid grid-cols-2 gap-2 sm:ml-auto sm:flex">
          <TouchButton variant="secondary" @click="emit('close')">Cerrar</TouchButton>
          <TouchButton variant="primary" @click="emit('share-pdf', detail.ticket.id)">
            <FileDown class="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Compartir PDF</span>
          </TouchButton>
        </div>
      </div>
    </div>
  </BottomSheet>
</template>
