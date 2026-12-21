<script setup lang="ts">
/**
 * @file MultiTicketTabs.vue
 * @description Selector táctil multi-ticket sin desbordamiento horizontal:
 * - Modo compacto (celular vertical/horizontal y tableta vertical): una sola fila con botón
 *   selector de ticket activo (`ChevronDown`, abre lista vertical) y botón `Nuevo`.
 * - Tableta horizontal / escritorio: hasta 4 pestañas rápidas (`role="tablist"`/`role="tab"` + flechas),
 *   enlace `"Ver todos (N)"` si existen más de 4 y botón `Nuevo ticket`.
 * @satisfies RF-08, RF-09, RF-10, RC-01, RC-02
 */
import { ChevronDown, Plus } from '@lucide/vue';
import { computed } from 'vue';
import type { TicketDetail } from '@/core/domain';
import { formatMoney } from '@/shared/utils/formatMoney';
import { getTicketDisplayLabel, getTicketItemsCount } from '../utils/ticketDisplay';

const MAX_INLINE_TABS = 4;

interface Props {
  readonly tickets: readonly TicketDetail[];
  readonly activeTicketId: string | null;
  readonly compactMode?: boolean;
  readonly disabled?: boolean;
}

const { tickets, activeTicketId, compactMode = false, disabled = false } = defineProps<Props>();

const emit = defineEmits<{
  select: [ticketId: string];
  'request-create': [];
  'open-list': [];
}>();

const activeIndex = computed(() =>
  Math.max(
    0,
    tickets.findIndex((detail) => detail.ticket.id === activeTicketId),
  ),
);

const activeTicket = computed<TicketDetail | null>(() => tickets[activeIndex.value] ?? null);

const inlineTickets = computed(() => {
  if (tickets.length <= MAX_INLINE_TABS) {
    return tickets;
  }
  const head = tickets.slice(0, MAX_INLINE_TABS);
  if (activeTicket.value && !head.some((item) => item.ticket.id === activeTicketId)) {
    return [...tickets.slice(0, MAX_INLINE_TABS - 1), activeTicket.value];
  }
  return head;
});

function handleTabKeydown(event: KeyboardEvent, currentIndex: number): void {
  const list = inlineTickets.value;
  if (list.length < 2) {
    return;
  }
  if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') {
    return;
  }
  event.preventDefault();
  const offset = event.key === 'ArrowRight' ? 1 : -1;
  const nextIndex = (currentIndex + offset + list.length) % list.length;
  const nextTicket = list[nextIndex];
  if (nextTicket) {
    emit('select', nextTicket.ticket.id);
  }
}
</script>

<template>
  <div v-if="compactMode" class="flex items-center gap-2">
    <button
      type="button"
      aria-label="Ver tickets abiertos"
      class="flex min-h-touch min-w-0 flex-1 items-center justify-between gap-2 rounded-xl border border-border-subtle bg-surface-elevated px-3 py-2 text-left text-sm font-semibold text-ink transition-colors duration-150 ease-pos hover:bg-surface-input active:scale-[0.98]"
      @click="emit('open-list')"
    >
      <span class="flex min-w-0 items-center gap-2">
        <span class="truncate">
          {{ activeTicket ? getTicketDisplayLabel(activeTicket, activeIndex) : 'Tickets' }}
        </span>
        <span
          class="inline-flex shrink-0 items-center rounded-md bg-brand-primary px-1.5 py-0.5 text-xs font-bold tabular-nums text-brand-primary-ink"
        >
          {{ tickets.length }}
        </span>
      </span>

      <span class="flex shrink-0 items-center gap-1.5">
        <span v-if="activeTicket" class="text-xs font-bold tabular-nums text-ink-muted">
          {{ formatMoney(activeTicket.totals.grossTotalCents) }}
        </span>
        <ChevronDown class="h-4 w-4 text-ink-muted" aria-hidden="true" />
      </span>
    </button>

    <button
      type="button"
      :disabled="disabled"
      aria-label="Nuevo ticket"
      class="inline-flex min-h-touch min-w-touch shrink-0 items-center justify-center gap-1.5 rounded-xl border border-dashed border-border-subtle bg-surface-elevated px-3 text-sm font-semibold text-ink transition-colors duration-150 ease-pos hover:border-brand-primary hover:bg-surface-input active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
      @click="emit('request-create')"
    >
      <Plus class="h-4 w-4 shrink-0" aria-hidden="true" />
      <span class="whitespace-nowrap">Nuevo</span>
    </button>
  </div>

  <div v-else class="flex flex-wrap items-center gap-2">
    <div role="tablist" aria-label="Tickets activos" class="flex flex-wrap items-center gap-2">
      <button
        v-for="(detail, index) in inlineTickets"
        :key="detail.ticket.id"
        type="button"
        role="tab"
        :aria-selected="detail.ticket.id === activeTicketId"
        :tabindex="detail.ticket.id === activeTicketId ? 0 : -1"
        class="flex min-h-touch shrink-0 items-center gap-2 rounded-xl border px-3 py-2 text-left text-xs font-semibold transition-colors duration-150 ease-pos active:scale-[0.98]"
        :class="
          detail.ticket.id === activeTicketId
            ? 'border-brand-primary bg-brand-primary text-brand-primary-ink'
            : 'border-border-subtle bg-surface-elevated text-ink hover:bg-surface-input'
        "
        @click="emit('select', detail.ticket.id)"
        @keydown="handleTabKeydown($event, index)"
      >
        <span class="whitespace-nowrap">{{ getTicketDisplayLabel(detail, index) }}</span>
        <span
          v-if="getTicketItemsCount(detail) > 0"
          class="rounded-md px-1.5 py-0.5 text-xs font-bold tabular-nums"
          :class="
            detail.ticket.id === activeTicketId
              ? 'bg-brand-primary-ink/20 text-brand-primary-ink'
              : 'bg-surface-input text-ink'
          "
        >
          {{ getTicketItemsCount(detail) }}
        </span>
        <span class="tabular-nums opacity-90">
          {{ formatMoney(detail.totals.grossTotalCents) }}
        </span>
      </button>
    </div>

    <button
      v-if="tickets.length > MAX_INLINE_TABS"
      type="button"
      class="inline-flex min-h-touch shrink-0 items-center gap-1 rounded-xl border border-border-subtle bg-surface-elevated px-3 text-xs font-semibold text-ink transition-colors duration-150 ease-pos hover:bg-surface-input"
      @click="emit('open-list')"
    >
      <span>Ver todos ({{ tickets.length }})</span>
      <ChevronDown class="h-4 w-4 text-ink-muted" aria-hidden="true" />
    </button>

    <button
      type="button"
      :disabled="disabled"
      aria-label="Nuevo ticket"
      class="inline-flex min-h-touch min-w-touch shrink-0 items-center justify-center gap-1.5 rounded-xl border border-dashed border-border-subtle bg-surface-elevated px-3 text-xs font-semibold text-ink transition-colors duration-150 ease-pos hover:border-brand-primary hover:bg-surface-input active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
      @click="emit('request-create')"
    >
      <Plus class="h-4 w-4 shrink-0" aria-hidden="true" />
      <span class="whitespace-nowrap">Nuevo ticket</span>
    </button>
  </div>
</template>
