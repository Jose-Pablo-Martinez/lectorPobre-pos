<script setup lang="ts">
/**
 * @file ActiveTicketPane.vue
 * @description Panel del ticket borrador activo con folio, fecha/hora local, edición en línea
 * mediante `QuantityStepper`, total `tabular-nums` en `<output aria-live="polite">` y acciones
 * confirmadas explícitamente con verbos claros (`RC-03`). Sin buscador libre interno (`RF-07`).
 * @satisfies RF-07, RF-08, RF-11, RF-12, RC-01, RC-02, RC-03
 */
import { ReceiptText, Tag, Trash2 } from '@lucide/vue';
import { computed, ref } from 'vue';
import type { DiscountSourceType, TicketDetail, TicketItem } from '@/core/domain';
import ConfirmModal from '@/shared/components/ConfirmModal.vue';
import QuantityStepper from '@/shared/components/QuantityStepper.vue';
import TouchButton from '@/shared/components/TouchButton.vue';
import { formatLocalDateTime } from '@/shared/utils/formatDate';
import { formatMoney } from '@/shared/utils/formatMoney';
import {
  formatClearTicketTitle,
  formatDeleteTicketTitle,
  formatReleasedPiecesMessage,
  getTicketDisplayLabel,
  getTicketItemsCount,
} from '../utils/ticketDisplay';

const DISCOUNT_SOURCE_LABELS: Readonly<Record<DiscountSourceType, string>> = {
  auto_promo: 'Auto',
  manual_promo: 'Promo',
  house_discount: 'Casa',
  courtesy: 'Cortesía',
};

interface Props {
  readonly ticketDetail: TicketDetail;
  readonly availableStockByVariantId: Readonly<Record<string, number>>;
  readonly canDiscard?: boolean;
  readonly busy?: boolean;
  readonly embedded?: boolean;
  readonly showDiscountsAction?: boolean;
}

const {
  ticketDetail,
  availableStockByVariantId,
  canDiscard = false,
  busy = false,
  embedded = false,
  showDiscountsAction = true,
} = defineProps<Props>();

const emit = defineEmits<{
  'update-quantity': [variantId: string, quantity: number];
  'remove-item': [variantId: string];
  'open-discounts': [];
  'remove-discount': [discountId: string];
  clear: [];
  discard: [ticketId: string];
  checkout: [];
}>();

const clearModalOpen = ref(false);
const discardModalOpen = ref(false);

const totalUnits = computed(() => getTicketItemsCount(ticketDetail));
const isEmpty = computed(() => ticketDetail.items.length === 0);
const ticketLabel = computed(() => getTicketDisplayLabel(ticketDetail));
const formattedCreatedAt = computed(() => formatLocalDateTime(ticketDetail.ticket.createdAt));

function getMaxQuantityForItem(item: TicketItem): number {
  const remainingAvailable = availableStockByVariantId[item.variantId] ?? 0;
  return item.quantity + Math.max(0, remainingAvailable);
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
    class="flex flex-col gap-4 text-ink"
    :class="embedded ? '' : 'rounded-2xl border border-border-subtle/50 bg-surface-elevated p-4'"
  >
    <header class="flex items-start justify-between gap-2 border-b border-border-subtle/30 pb-3">
      <div class="min-w-0">
        <h2 class="truncate font-display text-base font-bold text-ink">
          {{ ticketLabel }}
        </h2>
        <p class="mt-0.5 text-xs tabular-nums text-ink-muted">
          {{ ticketDetail.ticket.folio }} · {{ formattedCreatedAt }}
        </p>
      </div>

      <TouchButton
        v-if="canDiscard"
        variant="danger-subtle"
        :disabled="busy"
        :aria-label="`Eliminar ${ticketLabel}`"
        @click="discardModalOpen = true"
      >
        Eliminar
      </TouchButton>
    </header>

    <div
      v-if="isEmpty"
      class="flex flex-col items-center gap-2 rounded-xl border border-dashed border-border-subtle/60 bg-surface-input px-4 py-8 text-center"
    >
      <ReceiptText class="h-8 w-8 text-ink-muted" aria-hidden="true" />
      <p class="text-sm font-semibold text-ink">Ticket vacío</p>
      <p class="text-xs text-ink-muted">Sin artículos agregados</p>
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
            <p v-if="item.variantLabelSnapshot" class="truncate text-xs text-ink-muted">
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
              class="inline-flex min-h-touch min-w-touch shrink-0 items-center justify-center rounded-lg border-[1.5px] border-status-danger bg-status-danger/10 text-status-danger shadow-hard-danger transition-[background-color,transform,box-shadow] duration-100 ease-pos hover:bg-status-danger/15 active:translate-x-[1px] active:translate-y-[1px] active:shadow-none disabled:cursor-not-allowed disabled:opacity-55 disabled:shadow-none dark:bg-status-danger/12 dark:hover:bg-status-danger/18"
              @click="emit('remove-item', item.variantId)"
            >
              <Trash2 class="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
        </div>
      </li>
    </ul>

    <footer class="flex flex-col gap-3 border-t border-border-subtle/30 pt-3">
      <div
        v-if="ticketDetail.discounts.length > 0"
        class="flex flex-col gap-1.5 rounded-xl border border-status-ok/35 bg-status-ok/10 p-2.5 text-xs"
      >
        <div class="flex items-center justify-between text-ink-muted">
          <span>Subtotal</span>
          <span class="tabular-nums">{{ formatMoney(ticketDetail.totals.subtotalCents) }}</span>
        </div>
        <div
          v-for="discount in ticketDetail.discounts"
          :key="discount.id"
          class="flex items-center justify-between gap-2 text-ink"
        >
          <span class="flex min-w-0 items-center gap-1.5">
            <span class="rounded bg-surface-elevated px-1.5 py-0.5 text-[11px] font-semibold text-ink-muted">
              {{ DISCOUNT_SOURCE_LABELS[discount.sourceType] }}
            </span>
            <span class="truncate font-medium">{{ discount.labelSnapshot }}</span>
          </span>
          <span class="flex shrink-0 items-center gap-1">
            <span class="font-bold tabular-nums text-status-ok">
              -{{ formatMoney(discount.appliedAmountCents) }}
            </span>
            <button
              v-if="discount.sourceType !== 'auto_promo'"
              type="button"
              :disabled="busy"
              :aria-label="`Quitar ${discount.labelSnapshot}`"
              class="inline-flex min-h-touch min-w-touch shrink-0 items-center justify-center rounded-lg text-status-danger transition-colors duration-150 ease-pos hover:bg-status-danger/10 disabled:cursor-not-allowed disabled:opacity-50"
              @click="emit('remove-discount', discount.id)"
            >
              <Trash2 class="h-4 w-4" aria-hidden="true" />
            </button>
          </span>
        </div>
      </div>

      <div class="flex items-baseline justify-between gap-2">
        <span class="text-sm font-medium text-ink-muted">
          Total ({{ totalUnits }} {{ totalUnits === 1 ? 'pieza' : 'piezas' }})
        </span>
        <output
          aria-live="polite"
          class="font-display text-2xl font-bold tabular-nums text-ink"
        >
          {{ formatMoney(ticketDetail.totals.grossTotalCents) }}
          <span class="ml-1 text-xs font-semibold text-ink-muted">MXN</span>
        </output>
      </div>

      <div class="flex flex-col gap-3">
        <TouchButton
          v-if="!isEmpty && showDiscountsAction"
          variant="secondary"
          full-width
          :disabled="busy"
          @click="emit('open-discounts')"
        >
          <Tag class="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Descuento o promoción</span>
        </TouchButton>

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
          variant="danger-subtle"
          full-width
          :disabled="busy"
          @click="clearModalOpen = true"
        >
          Vaciar ticket
        </TouchButton>
      </div>
    </footer>

    <ConfirmModal
      :open="clearModalOpen"
      :title="formatClearTicketTitle(ticketDetail)"
      :message="formatReleasedPiecesMessage(totalUnits)"
      confirm-label="Vaciar"
      cancel-label="Cancelar"
      @confirm="confirmClear"
      @cancel="clearModalOpen = false"
    />

    <ConfirmModal
      :open="discardModalOpen"
      :title="formatDeleteTicketTitle(ticketDetail)"
      :message="isEmpty ? undefined : formatReleasedPiecesMessage(totalUnits)"
      confirm-label="Eliminar"
      cancel-label="Cancelar"
      @confirm="confirmDiscard"
      @cancel="discardModalOpen = false"
    />
  </section>
</template>
