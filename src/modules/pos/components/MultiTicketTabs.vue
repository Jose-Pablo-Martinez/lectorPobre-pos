<script setup lang="ts">
/**
 * @file MultiTicketTabs.vue
 * @description Barra táctil de pestañas para alternar entre tickets borrador concurrentes
 * (`role="tablist"` / `role="tab"`, soporte de flechas `ArrowLeft`/`ArrowRight`) y crear nuevos
 * tickets en 1 toque (`>= 48×48 px`, `tabular-nums`, sin emojis).
 * @satisfies RF-08, RF-09, RF-10, RC-01, RC-02
 */
import { Plus } from '@lucide/vue';
import type { TicketDetail } from '@/core/domain';
import { formatMoney } from '@/shared/utils/formatMoney';

interface Props {
  readonly tickets: readonly TicketDetail[];
  readonly activeTicketId: string | null;
  readonly disabled?: boolean;
}

const { tickets, activeTicketId, disabled = false } = defineProps<Props>();

const emit = defineEmits<{
  select: [ticketId: string];
  create: [];
}>();

function getTabLabel(detail: TicketDetail, index: number): string {
  const custom = detail.ticket.customerLabel?.trim() ?? '';
  if (custom.length > 0) {
    return custom;
  }
  const folioSuffix = detail.ticket.folio.split('-').at(-1);
  return folioSuffix ? `Ticket #${Number(folioSuffix)}` : `Ticket ${index + 1}`;
}

function getItemsCount(detail: TicketDetail): number {
  return detail.items.reduce((sum, item) => sum + item.quantity, 0);
}

function handleTabKeydown(event: KeyboardEvent, currentIndex: number): void {
  if (tickets.length < 2) {
    return;
  }
  if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') {
    return;
  }
  event.preventDefault();
  const offset = event.key === 'ArrowRight' ? 1 : -1;
  const nextIndex = (currentIndex + offset + tickets.length) % tickets.length;
  const nextTicket = tickets[nextIndex];
  if (nextTicket) {
    emit('select', nextTicket.ticket.id);
  }
}
</script>

<template>
  <div class="flex items-center gap-2 overflow-x-auto pb-1">
    <div role="tablist" aria-label="Tickets activos" class="flex shrink-0 items-center gap-2">
      <button
        v-for="(detail, index) in tickets"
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
        <span class="whitespace-nowrap">{{ getTabLabel(detail, index) }}</span>
        <span
          v-if="getItemsCount(detail) > 0"
          class="rounded-md px-1.5 py-0.5 text-xs font-bold tabular-nums"
          :class="
            detail.ticket.id === activeTicketId
              ? 'bg-brand-primary-ink/20 text-brand-primary-ink'
              : 'bg-surface-input text-ink'
          "
        >
          {{ getItemsCount(detail) }}
        </span>
        <span class="tabular-nums opacity-90">
          {{ formatMoney(detail.totals.grossTotalCents) }}
        </span>
      </button>
    </div>

    <button
      type="button"
      :disabled="disabled"
      aria-label="Nuevo ticket"
      class="inline-flex min-h-touch min-w-touch shrink-0 items-center justify-center gap-1.5 rounded-xl border border-dashed border-border-subtle bg-surface-elevated px-3 text-xs font-semibold text-ink transition-colors duration-150 ease-pos hover:border-brand-primary hover:bg-surface-input active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
      @click="emit('create')"
    >
      <Plus class="h-4 w-4 shrink-0" aria-hidden="true" />
      <span class="whitespace-nowrap">Nuevo ticket</span>
    </button>
  </div>
</template>
