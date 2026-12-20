<script setup lang="ts">
/**
 * @file ActiveTicketPane.vue
 * @description Panel del ticket borrador activo con folio, fecha/hora local, edición en línea
 * mediante `QuantityStepper`, total `tabular-nums` en `<output aria-live="polite">` y acciones
 * separadas por riesgo (`RC-03`). Estrictamente SIN buscador libre interno (`RF-07`).
 * @satisfies RF-07, RF-08, RF-11, RF-12, RC-01, RC-02, RC-03
 */
import { ReceiptText, Trash2, X } from '@lucide/vue';
import { computed, ref } from 'vue';
import type { TicketDetail, TicketItem } from '@/core/domain';
import ConfirmModal from '@/shared/components/ConfirmModal.vue';
import QuantityStepper from '@/shared/components/QuantityStepper.vue';
import TouchButton from '@/shared/components/TouchButton.vue';
import { formatLocalDateTime } from '@/shared/utils/formatDate';
import { formatMoney } from '@/shared/utils/formatMoney';

interface Props {
  readonly ticketDetail: TicketDetail;
  readonly availableStockByVariantId: Readonly<Record<string, number>>;
  readonly canDiscard?: boolean;
  readonly busy?: boolean;
}

const {
  ticketDetail,
  availableStockByVariantId,
  canDiscard = false,
  busy = false,
} = defineProps<Props>();

const emit = defineEmits<{
  'update-quantity': [variantId: string, quantity: number];
  'remove-item': [variantId: string];
  clear: [];
  discard: [ticketId: string];
  checkout: [];
}>();

const clearModalOpen = ref(false);
const discardModalOpen = ref(false);

const totalUnits = computed(() =>
  ticketDetail.items.reduce((sum, item) => sum + item.quantity, 0),
);
const isEmpty = computed(() => ticketDetail.items.length === 0);
const formattedCreatedAt = computed(() => formatLocalDateTime(ticketDetail.ticket.createdAt));

function getMaxQuantityForItem(item: TicketItem): number {
  const remainingAvailable = availableStockByVariantId[item.variantId] ?? 0;
  return item.quantity + Math.max(0, remainingAvailable);
}

function handleDiscardClick(): void {
  if (isEmpty.value) {
    emit('discard', ticketDetail.ticket.id);
    return;
  }
  discardModalOpen.value = true;
}

function confirmClear(): void {
  clearModalOpen.value = false;
  emit('clear');
}

function confirmDiscard(): void {
  discardModalOpen.value = false;
  emit('discard', ticketDetail.ticket.id);
}
</script>

<template>
  <section
    aria-label="Ticket activo"
    class="flex flex-col gap-4 rounded-2xl border border-border-subtle/50 bg-surface-elevated p-4 text-ink"
  >
    <header class="flex items-start justify-between gap-2 border-b border-border-subtle/30 pb-3">
      <div class="min-w-0">
        <h2 class="truncate font-display text-base font-bold text-ink">
          {{ ticketDetail.ticket.customerLabel?.trim() || ticketDetail.ticket.folio }}
        </h2>
        <p class="mt-0.5 text-xs tabular-nums text-ink-muted">
          {{ ticketDetail.ticket.folio }} · {{ formattedCreatedAt }}
        </p>
      </div>

      <button
        v-if="canDiscard"
        type="button"
        :disabled="busy"
        aria-label="Descartar ticket"
        class="inline-flex min-h-touch min-w-touch shrink-0 items-center justify-center rounded-xl border border-border-subtle/60 bg-surface-elevated text-ink-muted transition-colors duration-150 ease-pos hover:bg-surface-input hover:text-ink disabled:cursor-not-allowed disabled:opacity-50"
        @click="handleDiscardClick"
      >
        <X class="h-5 w-5" aria-hidden="true" />
      </button>
    </header>

    <div
      v-if="isEmpty"
      class="flex flex-col items-center gap-2 rounded-xl border border-dashed border-border-subtle/60 bg-surface-input px-4 py-8 text-center"
    >
      <ReceiptText class="h-8 w-8 text-ink-muted" aria-hidden="true" />
      <p class="text-sm font-semibold text-ink">Ticket vacío</p>
      <p class="text-xs text-ink-muted">Toca un producto del catálogo para agregarlo aquí</p>
    </div>

    <ul v-else class="flex flex-col gap-3" aria-label="Artículos del ticket">
      <li
        v-for="item in ticketDetail.items"
        :key="item.variantId"
        class="flex flex-col gap-2 rounded-xl border border-border-subtle/40 bg-surface-input p-3"
      >
        <div class="flex items-start justify-between gap-2">
          <div class="min-w-0 flex-1">
            <p class="line-clamp-2 font-display text-sm font-semibold leading-snug text-ink">
              {{ item.productNameSnapshot }}
            </p>
            <p
              v-if="item.variantLabelSnapshot"
              class="truncate text-xs text-ink-muted"
            >
              {{ item.variantLabelSnapshot }}
            </p>
          </div>
          <span class="shrink-0 text-sm font-bold tabular-nums text-ink">
            {{ formatMoney(item.unitPriceCentsSnapshot * item.quantity) }}
          </span>
        </div>

        <div class="flex items-center justify-between gap-2">
          <span class="text-xs tabular-nums text-ink-muted">
            {{ formatMoney(item.unitPriceCentsSnapshot) }} c/u
          </span>

          <div class="flex items-center gap-3">
            <QuantityStepper
              :model-value="item.quantity"
              :min="1"
              :max="getMaxQuantityForItem(item)"
              :disabled="busy"
              :label="item.productNameSnapshot"
              @update:model-value="emit('update-quantity', item.variantId, $event)"
            />
            <button
              type="button"
              :disabled="busy"
              :aria-label="`Eliminar ${item.productNameSnapshot}`"
              class="inline-flex min-h-touch min-w-touch shrink-0 items-center justify-center rounded-xl border border-status-danger/40 bg-surface-elevated text-status-danger transition-colors duration-150 ease-pos hover:bg-status-danger/10 disabled:cursor-not-allowed disabled:opacity-50"
              @click="emit('remove-item', item.variantId)"
            >
              <Trash2 class="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
        </div>
      </li>
    </ul>

    <footer class="flex flex-col gap-4 border-t border-border-subtle/30 pt-3">
      <div class="flex items-baseline justify-between gap-2">
        <span class="text-sm font-medium text-ink-muted">
          Total ({{ totalUnits }} {{ totalUnits === 1 ? 'pieza' : 'piezas' }})
        </span>
        <output
          aria-live="polite"
          class="font-display text-2xl font-bold tabular-nums text-ink"
        >
          {{ formatMoney(ticketDetail.totals.grossTotalCents) }}
        </output>
      </div>

      <div class="flex flex-col gap-3">
        <TouchButton
          variant="cta"
          full-width
          :disabled="isEmpty || busy"
          @click="emit('checkout')"
        >
          Cobrar {{ formatMoney(ticketDetail.totals.grossTotalCents) }}
        </TouchButton>

        <TouchButton
          v-if="!isEmpty"
          variant="secondary"
          full-width
          :disabled="busy"
          @click="clearModalOpen = true"
        >
          <Trash2 class="h-4 w-4 text-status-danger" aria-hidden="true" />
          <span class="text-status-danger">Vaciar ticket</span>
        </TouchButton>
      </div>
    </footer>

    <ConfirmModal
      :open="clearModalOpen"
      title="Vaciar ticket activo"
      message="Se quitarán todos los artículos de este borrador y se liberará su stock reservado."
      confirm-label="Vaciar ticket"
      @confirm="confirmClear"
      @cancel="clearModalOpen = false"
    />

    <ConfirmModal
      :open="discardModalOpen"
      title="Descartar ticket"
      message="Se eliminará este borrador junto con sus artículos y se liberará el stock reservado."
      confirm-label="Descartar"
      @confirm="confirmDiscard"
      @cancel="discardModalOpen = false"
    />
  </section>
</template>
