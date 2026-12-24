<script setup lang="ts">
/**
 * @file ArchivedSessionDetailPane.vue
 * @description Panel de detalle inmutable de una sesión archivada. En móvil/tableta vertical
 * divide el contenido en sub-pestañas **`Resumen`** y **`Tickets (N)`** para evitar scroll
 * vertical excesivo; en *Split View* muestra ambas secciones juntas (`RF-21`, `RF-22`, `RF-23`).
 * @satisfies RF-21, RF-22, RF-23, RC-01, RC-02
 */
import { ref, watch } from 'vue';
import type { TicketDetail, WorkSession } from '@/core/domain';
import TouchButton from '@/shared/components/TouchButton.vue';
import { formatLocalDate, formatLocalDateTime } from '@/shared/utils/formatDate';
import { formatMoney } from '@/shared/utils/formatMoney';
import type { ArchivedSessionHydratedDetail } from '../store/sessionStore';
import { SESSION_PAYMENT_METHOD_LABELS, SESSION_TYPE_LABELS } from '../utils/sessionFormatters';
import ActiveSessionTicketsList from './ActiveSessionTicketsList.vue';

type DetailTab = 'summary' | 'tickets';

interface Props {
  readonly detail: ArchivedSessionHydratedDetail;
  readonly usesSplitView: boolean;
  readonly saving?: boolean;
}

const { detail, usesSplitView, saving = false } = defineProps<Props>();

const emit = defineEmits<{
  'view-ticket': [ticket: TicketDetail];
  'share-pdf': [ticketId: string];
  'request-purge': [session: WorkSession];
}>();

const mobileTab = ref<DetailTab>('summary');

watch(
  () => detail.session.id,
  () => {
    mobileTab.value = 'summary';
  },
);
</script>

<template>
  <section class="flex flex-col gap-4 rounded-2xl border border-border-subtle/50 bg-surface-elevated p-4">
    <header class="flex flex-col gap-2 border-b border-border-subtle/35 pb-3 sm:flex-row sm:items-start sm:justify-between">
      <div class="min-w-0">
        <h3 class="truncate font-display text-lg font-bold text-ink">
          {{ detail.session.name }}
        </h3>
        <p class="text-xs tabular-nums text-ink-muted">
          {{ SESSION_TYPE_LABELS[detail.session.sessionType] }}
          <span v-if="detail.session.location"> · {{ detail.session.location }}</span>
          · Cierre: {{ formatLocalDateTime(detail.session.closedAt) }}
        </p>
        <p class="text-xs tabular-nums text-ink-muted">
          Retención hasta: {{ formatLocalDate(detail.session.retentionExpiresAt) }}
        </p>
      </div>
      <TouchButton
        variant="danger-subtle"
        :disabled="saving"
        class="shrink-0"
        @click="emit('request-purge', detail.session)"
      >
        Eliminar sesión
      </TouchButton>
    </header>

    <div
      v-if="!usesSplitView"
      role="tablist"
      aria-label="Secciones del detalle archivado"
      class="grid grid-cols-2 gap-1.5 rounded-xl border border-border-subtle/50 bg-surface-input/60 p-1"
    >
      <button
        type="button"
        role="tab"
        :aria-selected="mobileTab === 'summary'"
        class="min-h-touch rounded-lg px-3 text-xs font-bold transition-colors duration-150 ease-pos"
        :class="
          mobileTab === 'summary'
            ? 'bg-brand-primary text-brand-primary-ink'
            : 'text-ink-muted hover:bg-surface-elevated hover:text-ink'
        "
        @click="mobileTab = 'summary'"
      >
        Resumen
      </button>
      <button
        type="button"
        role="tab"
        :aria-selected="mobileTab === 'tickets'"
        class="min-h-touch rounded-lg px-3 text-xs font-bold tabular-nums transition-colors duration-150 ease-pos"
        :class="
          mobileTab === 'tickets'
            ? 'bg-brand-primary text-brand-primary-ink'
            : 'text-ink-muted hover:bg-surface-elevated hover:text-ink'
        "
        @click="mobileTab = 'tickets'"
      >
        Tickets ({{ detail.tickets.length }})
      </button>
    </div>

    <template v-if="usesSplitView || mobileTab === 'summary'">
      <dl
        v-if="detail.cut"
        class="grid grid-cols-2 gap-2.5 rounded-xl border border-border-subtle/50 bg-surface-input/55 p-3 text-xs sm:grid-cols-3"
      >
        <div class="flex flex-col gap-0.5">
          <dt class="text-ink-muted">Efectivo físico</dt>
          <dd class="font-bold tabular-nums text-ink">
            {{ formatMoney(detail.cut.physicalCashGrossCents) }} MXN
          </dd>
        </div>
        <div class="flex flex-col gap-0.5">
          <dt class="text-ink-muted">Ingreso bruto</dt>
          <dd class="font-bold tabular-nums text-ink">
            {{ formatMoney(detail.cut.totalAllMethodsGrossCents) }} MXN
          </dd>
        </div>
        <div class="flex flex-col gap-0.5">
          <dt class="text-ink-muted">Ganancia neta</dt>
          <dd class="font-bold tabular-nums text-status-ok">
            {{ formatMoney(detail.cut.netProfitCents) }} MXN
          </dd>
        </div>
        <div class="flex flex-col gap-0.5">
          <dt class="text-ink-muted">Fondo inicial</dt>
          <dd class="tabular-nums text-ink">
            {{ formatMoney(detail.cut.openingCashFloatCents) }} MXN
          </dd>
        </div>
        <div class="flex flex-col gap-0.5">
          <dt class="text-ink-muted">Comisiones</dt>
          <dd class="tabular-nums text-status-danger">
            -{{ formatMoney(detail.cut.totalCommissionCents) }} MXN
          </dd>
        </div>
        <div class="flex flex-col gap-0.5">
          <dt class="text-ink-muted">Tickets</dt>
          <dd class="tabular-nums text-ink">
            {{ detail.cut.confirmedTicketsCount }} ok /
            {{ detail.cut.cancelledTicketsCount }} canc.
          </dd>
        </div>
      </dl>

      <ul
        v-if="detail.breakdowns.length > 0"
        aria-label="Desglose histórico por método"
        class="grid grid-cols-1 gap-2 sm:grid-cols-3"
      >
        <li
          v-for="row in detail.breakdowns"
          :key="row.paymentMethodCode"
          class="rounded-xl border border-border-subtle/40 bg-surface-base/60 px-3 py-2 text-xs"
        >
          <p class="font-bold text-ink">
            {{ SESSION_PAYMENT_METHOD_LABELS[row.paymentMethodCode] }}
          </p>
          <p class="tabular-nums text-ink-muted">{{ formatMoney(row.grossCents) }} MXN</p>
        </li>
      </ul>
    </template>

    <ActiveSessionTicketsList
      v-if="usesSplitView || mobileTab === 'tickets'"
      :tickets="detail.tickets"
      :allow-cancel="false"
      empty-message="Sin tickets históricos en esta sesión"
      @view-detail="emit('view-ticket', $event)"
      @share-pdf="emit('share-pdf', $event)"
    />
  </section>
</template>
