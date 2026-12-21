<script setup lang="ts">
/**
 * @file TicketsListSheet.vue
 * @description Selector vertical completo de tickets borrador abiertos (patrón Square/Shopify POS)
 * que reemplaza el scroll horizontal en móvil y desborda cómodamente en tableta. Incluye botón de
 * solo icono `Trash2` por fila para eliminar borradores con limpieza visual (`RC-01`, `RC-03`).
 * @satisfies RF-08, RF-09, RF-10, RC-01, RC-02, RC-03
 */
import { Trash2 } from '@lucide/vue';
import type { TicketDetail } from '@/core/domain';
import BottomSheet from '@/shared/components/BottomSheet.vue';
import TouchButton from '@/shared/components/TouchButton.vue';
import { formatLocalDateTime } from '@/shared/utils/formatDate';
import { formatMoney } from '@/shared/utils/formatMoney';
import { getTicketDisplayLabel, getTicketItemsCount } from '../utils/ticketDisplay';

interface Props {
  readonly open: boolean;
  readonly tickets: readonly TicketDetail[];
  readonly activeTicketId: string | null;
  readonly busy?: boolean;
}

const { open, tickets, activeTicketId, busy = false } = defineProps<Props>();

const emit = defineEmits<{
  select: [ticketId: string];
  'request-create': [];
  'request-delete': [ticket: TicketDetail];
  close: [];
}>();
</script>

<template>
  <BottomSheet
    :open="open"
    title="Tickets abiertos"
    description="Borradores activos de la sesión"
    @close="emit('close')"
  >
    <ul class="flex flex-col gap-2" aria-label="Lista de tickets abiertos">
      <li v-for="(detail, index) in tickets" :key="detail.ticket.id" class="flex items-center gap-2">
        <button
          type="button"
          :aria-current="detail.ticket.id === activeTicketId ? 'true' : undefined"
          class="flex min-h-touch min-w-0 flex-1 items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left transition-colors duration-150 ease-pos active:scale-[0.98]"
          :class="
            detail.ticket.id === activeTicketId
              ? 'border-brand-primary bg-brand-primary text-brand-primary-ink'
              : 'border-border-subtle/60 bg-surface-input text-ink hover:border-brand-primary'
          "
          @click="emit('select', detail.ticket.id)"
        >
          <div class="min-w-0">
            <p class="truncate font-display text-sm font-bold">
              {{ getTicketDisplayLabel(detail, index) }}
            </p>
            <p
              class="truncate text-xs tabular-nums"
              :class="
                detail.ticket.id === activeTicketId ? 'text-brand-primary-ink/85' : 'text-ink-muted'
              "
            >
              {{ detail.ticket.folio }} · {{ formatLocalDateTime(detail.ticket.createdAt) }}
            </p>
          </div>

          <div class="shrink-0 text-right">
            <p class="text-sm font-bold tabular-nums">
              {{ formatMoney(detail.totals.grossTotalCents) }}
            </p>
            <p
              class="text-xs tabular-nums"
              :class="
                detail.ticket.id === activeTicketId ? 'text-brand-primary-ink/85' : 'text-ink-muted'
              "
            >
              {{ getTicketItemsCount(detail) }}
              {{ getTicketItemsCount(detail) === 1 ? 'pieza' : 'piezas' }}
            </p>
          </div>
        </button>

        <button
          v-if="tickets.length > 1"
          type="button"
          :disabled="busy"
          :aria-label="`Eliminar ${getTicketDisplayLabel(detail, index)}`"
          class="inline-flex min-h-touch min-w-touch shrink-0 items-center justify-center rounded-lg border-[1.5px] border-status-danger bg-status-danger/10 text-status-danger shadow-hard-danger transition-[background-color,transform,box-shadow] duration-100 ease-pos hover:bg-status-danger/15 active:translate-x-[1px] active:translate-y-[1px] active:shadow-none disabled:cursor-not-allowed disabled:opacity-55 disabled:shadow-none dark:bg-status-danger/12 dark:hover:bg-status-danger/18"
          @click="emit('request-delete', detail)"
        >
          <Trash2 class="h-5 w-5" aria-hidden="true" />
        </button>
      </li>
    </ul>

    <template #footer>
      <TouchButton variant="primary" full-width :disabled="busy" @click="emit('request-create')">
        Crear ticket
      </TouchButton>
    </template>
  </BottomSheet>
</template>
