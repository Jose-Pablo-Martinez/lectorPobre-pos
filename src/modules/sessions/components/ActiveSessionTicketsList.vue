<script setup lang="ts">
/**
 * @file ActiveSessionTicketsList.vue
 * @description Historial cronológico paginado de tickets confirmados y cancelados de la sesión
 * activa (`usePagination` + `PaginationBar`), con buscador por folio/cliente/método, filtro por
 * estado, `tabular-nums`, detalle, descarga PDF (`RF-16`) y cancelación segura (`RF-14`).
 * @satisfies RF-14, RF-16, RF-38, RC-01, RC-02
 */
import { FileDown, ReceiptText, Search } from '@lucide/vue';
import { computed, ref, useId, watch } from 'vue';
import type { TicketDetail } from '@/core/domain';
import { normalizeText } from '@/core/services/textNormalizer';
import CloseButton from '@/shared/components/CloseButton.vue';
import PaginationBar from '@/shared/components/PaginationBar.vue';
import TouchButton from '@/shared/components/TouchButton.vue';
import { usePagination } from '@/shared/composables/usePagination';
import { formatLocalDateTime } from '@/shared/utils/formatDate';
import { formatMoney } from '@/shared/utils/formatMoney';
import { SEARCH_INPUT_MAX_LENGTH } from '@/shared/utils/inputLimits';
import { TICKET_STATUS_LABELS, formatTicketPaymentLabel } from '../utils/sessionFormatters';

type TicketFilter = 'all' | 'confirmed' | 'cancelled';

const TICKETS_PAGE_SIZE = 6;

interface Props {
  readonly tickets: readonly TicketDetail[];
  readonly allowCancel?: boolean;
  readonly emptyMessage?: string;
}

const {
  tickets,
  allowCancel = true,
  emptyMessage = 'Sin tickets registrados en esta sesión',
} = defineProps<Props>();

const emit = defineEmits<{
  'view-detail': [detail: TicketDetail];
  'share-pdf': [ticketId: string];
  'request-cancel': [detail: TicketDetail];
}>();

const searchInputId = useId();
const statusFilter = ref<TicketFilter>('all');
const searchQuery = ref('');

const filteredTickets = computed(() => {
  const byStatus =
    statusFilter.value === 'all'
      ? tickets
      : tickets.filter((detail) => detail.ticket.status === statusFilter.value);
  const needle = normalizeText(searchQuery.value);
  if (!needle) {
    return byStatus;
  }
  return byStatus.filter((detail) => {
    const paymentLabel = formatTicketPaymentLabel(detail.payments);
    const haystack = normalizeText(
      `${detail.ticket.folio} ${detail.ticket.customerLabel ?? ''} ${paymentLabel}`,
    );
    return haystack.includes(needle);
  });
});

const pager = usePagination(() => filteredTickets.value, TICKETS_PAGE_SIZE);

watch([statusFilter, searchQuery], () => {
  pager.resetPage();
});

const filterOptions: readonly { readonly value: TicketFilter; readonly label: string }[] = [
  { value: 'all', label: 'Todos' },
  { value: 'confirmed', label: 'Confirmados' },
  { value: 'cancelled', label: 'Cancelados' },
];
</script>

<template>
  <section aria-label="Tickets de la sesión" class="flex flex-col gap-3">
    <div class="flex flex-wrap items-center justify-between gap-2">
      <h3 class="font-display text-base font-bold text-ink">Tickets de la sesión</h3>
      <span class="text-xs font-semibold tabular-nums text-ink-muted">
        {{ filteredTickets.length }}
        {{ filteredTickets.length === 1 ? 'ticket' : 'tickets' }}
      </span>
    </div>

    <div class="relative flex items-center">
      <Search
        class="pointer-events-none absolute left-3 h-4 w-4 text-ink-muted"
        aria-hidden="true"
      />
      <label :for="searchInputId" class="sr-only">Buscar ticket por folio, cliente o pago</label>
      <input
        :id="searchInputId"
        v-model="searchQuery"
        type="search"
        :maxlength="SEARCH_INPUT_MAX_LENGTH"
        placeholder="Buscar folio, cliente o método de pago"
        class="min-h-touch w-full rounded-xl border border-border-subtle/70 bg-surface-elevated pl-9 pr-12 text-sm text-ink placeholder:text-ink-muted focus:border-brand-primary focus:outline-none"
      />
      <CloseButton
        v-if="searchQuery.length > 0"
        label="Limpiar búsqueda de tickets"
        icon-size="sm"
        class="absolute right-0.5"
        @click="searchQuery = ''"
      />
    </div>

    <div
      role="tablist"
      aria-label="Filtrar tickets por estado"
      class="grid grid-cols-3 gap-1.5 rounded-xl border border-border-subtle/50 bg-surface-elevated p-1"
    >
      <button
        v-for="option in filterOptions"
        :key="option.value"
        type="button"
        role="tab"
        :aria-selected="statusFilter === option.value"
        class="min-h-touch rounded-lg px-2 text-xs font-bold transition-colors duration-150 ease-pos"
        :class="
          statusFilter === option.value
            ? 'bg-brand-primary text-brand-primary-ink'
            : 'text-ink-muted hover:bg-surface-input hover:text-ink'
        "
        @click="statusFilter = option.value"
      >
        {{ option.label }}
      </button>
    </div>

    <div
      v-if="filteredTickets.length === 0"
      class="flex flex-col items-center gap-2 rounded-2xl border border-border-subtle/50 bg-surface-elevated p-8 text-center"
    >
      <ReceiptText class="h-8 w-8 text-ink-muted" aria-hidden="true" />
      <p class="text-sm font-semibold text-ink">
        {{
          searchQuery.trim().length > 0
            ? 'Sin tickets que coincidan con la búsqueda'
            : emptyMessage
        }}
      </p>
    </div>

    <ul v-else aria-label="Listado de tickets" class="flex flex-col gap-2.5">
      <li
        v-for="detail in pager.paginatedItems.value"
        :key="detail.ticket.id"
        class="flex flex-col gap-2.5 rounded-2xl border border-border-subtle/50 bg-surface-elevated p-3.5"
        :class="detail.ticket.status === 'cancelled' ? 'opacity-75' : ''"
      >
        <div class="flex items-start justify-between gap-2">
          <div class="min-w-0">
            <div class="flex flex-wrap items-center gap-1.5">
              <h4 class="font-display text-sm font-bold tabular-nums text-ink">
                {{ detail.ticket.folio }}
              </h4>
              <span
                class="rounded-md border px-2 py-0.5 text-[11px] font-bold leading-none"
                :class="
                  detail.ticket.status === 'confirmed'
                    ? 'border-status-ok/40 bg-status-ok/10 text-status-ok'
                    : 'border-status-danger/40 bg-status-danger/10 text-status-danger'
                "
              >
                {{ TICKET_STATUS_LABELS[detail.ticket.status] }}
              </span>
            </div>
            <p class="mt-0.5 text-xs tabular-nums text-ink-muted">
              {{ formatLocalDateTime(detail.ticket.confirmedAt ?? detail.ticket.createdAt) }} ·
              {{ formatTicketPaymentLabel(detail.payments) }}
            </p>
            <p v-if="detail.ticket.customerLabel" class="truncate text-xs text-ink-muted">
              {{ detail.ticket.customerLabel }}
            </p>
          </div>

          <div class="flex shrink-0 flex-col items-end gap-0.5">
            <span class="font-display text-base font-bold tabular-nums text-ink">
              {{ formatMoney(detail.totals.grossTotalCents) }} MXN
            </span>
            <span
              v-if="detail.totals.discountCents > 0"
              class="text-[11px] font-semibold tabular-nums text-status-ok"
            >
              Desc. -{{ formatMoney(detail.totals.discountCents) }}
            </span>
          </div>
        </div>

        <div class="flex flex-wrap items-center gap-2 border-t border-border-subtle/35 pt-2.5">
          <TouchButton variant="secondary" @click="emit('view-detail', detail)">
            Ver detalle
          </TouchButton>
          <TouchButton variant="primary" @click="emit('share-pdf', detail.ticket.id)">
            <FileDown class="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>PDF</span>
          </TouchButton>
          <TouchButton
            v-if="allowCancel && detail.ticket.status === 'confirmed'"
            variant="danger-subtle"
            class="ml-auto"
            @click="emit('request-cancel', detail)"
          >
            Cancelar
          </TouchButton>
        </div>
      </li>
    </ul>

    <PaginationBar
      :current-page="pager.currentPage.value"
      :total-pages="pager.totalPages.value"
      @update:current-page="pager.currentPage.value = $event"
    />
  </section>
</template>
