<script setup lang="ts">
/**
 * @file PosView.vue
 * @description Vista principal del Punto de Venta adaptativa MD3 (4 clases reales ancho + alto):
 * - `phone-portrait` (`360×800`): selector compacto multi-ticket + barra inferior fija + `BottomSheet`.
 * - `phone-landscape` (`800×360`) y `tablet-portrait` (`768×1024`): catálogo amplio + *Side Sheet* derecho.
 * - `tablet-landscape` (`>= 1024`): pestañas rápidas + *Split View* permanente cómodo.
 * @satisfies RF-06, RF-07, RF-08, RF-09, RF-10, RF-11, RF-12, RNF-09, RC-01, RC-02, RC-03
 */
import { ReceiptText } from '@lucide/vue';
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import type { ProductVariant, ProductWithVariants, TicketDetail } from '@/core/domain';
import { hasAppServices } from '@/platform/appServices';
import BottomSheet from '@/shared/components/BottomSheet.vue';
import ConfirmModal from '@/shared/components/ConfirmModal.vue';
import TouchButton from '@/shared/components/TouchButton.vue';
import VisualCatalogPicker from '@/shared/components/VisualCatalogPicker.vue';
import { showToast } from '@/shared/composables/useToast';
import { useViewportLayout } from '@/shared/composables/useViewportLayout';
import { formatMoney } from '@/shared/utils/formatMoney';
import ActiveTicketPane from '../components/ActiveTicketPane.vue';
import CreateTicketModal from '../components/CreateTicketModal.vue';
import MultiTicketTabs from '../components/MultiTicketTabs.vue';
import TicketsListSheet from '../components/TicketsListSheet.vue';
import { useCatalogStore } from '../store/catalogStore';
import { useTicketsStore } from '../store/ticketsStore';
import { getTicketDisplayLabel } from '../utils/ticketDisplay';

const BADGE_PULSE_MS = 160;

const catalogStore = useCatalogStore();
const ticketsStore = useTicketsStore();
const { isPhonePortrait, usesSplitView } = useViewportLayout();

const ticketSheetOpen = ref(false);
const listSheetOpen = ref(false);
const createModalOpen = ref(false);
const pendingDeleteTicket = ref<TicketDetail | null>(null);
const badgePulsing = ref(false);
let pulseTimer: ReturnType<typeof setTimeout> | null = null;

const containerPaddingClass = computed(() => {
  if (usesSplitView.value) {
    return '';
  }
  return isPhonePortrait.value ? 'pb-24' : 'pb-20';
});

const ticketPaneProps = computed(() => ({
  availableStockByVariantId: catalogStore.availabilityMap,
  canDiscard: ticketsStore.draftTickets.length > 1,
  busy: ticketsStore.mutating,
}));

const pendingDeleteLabel = computed(() =>
  pendingDeleteTicket.value ? getTicketDisplayLabel(pendingDeleteTicket.value) : '',
);

const pendingDeleteIsEmpty = computed(
  () => (pendingDeleteTicket.value?.items.length ?? 0) === 0,
);

function clearPulseTimer(): void {
  if (pulseTimer !== null) {
    clearTimeout(pulseTimer);
    pulseTimer = null;
  }
}

watch(
  () => ticketsStore.activeItemCount,
  (nextCount, prevCount) => {
    if (nextCount > prevCount) {
      badgePulsing.value = true;
      clearPulseTimer();
      pulseTimer = setTimeout(() => {
        badgePulsing.value = false;
        pulseTimer = null;
      }, BADGE_PULSE_MS);
    }
  },
);

watch(usesSplitView, (split) => {
  if (split) {
    ticketSheetOpen.value = false;
  }
});

onMounted(async () => {
  if (!hasAppServices()) {
    return;
  }
  await Promise.all([catalogStore.loadCatalog(), ticketsStore.initializeSessionDrafts()]);
});

onBeforeUnmount(() => {
  clearPulseTimer();
});

async function handleSelectVariant(
  _product: ProductWithVariants,
  variant: ProductVariant,
): Promise<void> {
  await ticketsStore.addVariantToActiveTicket(variant.id, 1);
}

async function handleCreateConfirm(customerLabel: string): Promise<void> {
  const createdId = await ticketsStore.createDraftTicket(customerLabel);
  if (createdId) {
    createModalOpen.value = false;
    listSheetOpen.value = false;
  }
}

function handleSelectFromList(ticketId: string): void {
  ticketsStore.selectDraftTicket(ticketId);
  listSheetOpen.value = false;
}

async function handleDiscardTicket(ticketId: string): Promise<void> {
  const discarded = await ticketsStore.discardDraftTicket(ticketId);
  if (discarded && !usesSplitView.value) {
    ticketSheetOpen.value = false;
  }
}

async function confirmDeleteFromList(): Promise<void> {
  const target = pendingDeleteTicket.value;
  pendingDeleteTicket.value = null;
  if (!target) {
    return;
  }
  await ticketsStore.discardDraftTicket(target.ticket.id);
}

function openCreateFromList(): void {
  listSheetOpen.value = false;
  createModalOpen.value = true;
}

function handleCheckoutPlaceholder(): void {
  showToast('El cobro y Pago Mixto se conectan en la siguiente subfase', 'info');
}
</script>

<template>
  <div class="flex flex-col gap-3" :class="containerPaddingClass">
    <p
      v-if="catalogStore.errorMessage"
      role="alert"
      class="rounded-xl border border-status-danger/40 bg-status-danger/10 px-4 py-3 text-sm font-medium text-ink"
    >
      {{ catalogStore.errorMessage }}
    </p>

    <MultiTicketTabs
      :tickets="ticketsStore.draftTickets"
      :active-ticket-id="ticketsStore.activeTicketId"
      :compact-mode="!usesSplitView"
      :disabled="ticketsStore.mutating"
      @select="ticketsStore.selectDraftTicket"
      @request-create="createModalOpen = true"
      @open-list="listSheetOpen = true"
    />

    <div :class="usesSplitView ? 'grid grid-cols-12 items-start gap-4' : 'flex flex-col'">
      <div :class="usesSplitView ? 'col-span-7 min-w-0 xl:col-span-8' : 'min-w-0'">
        <VisualCatalogPicker
          :products="catalogStore.products"
          :categories="catalogStore.categories"
          :subcategories="catalogStore.subcategories"
          :available-stock-by-variant-id="catalogStore.availabilityMap"
          :default-low-stock-threshold="catalogStore.lowStockThreshold"
          @select-variant="handleSelectVariant"
        />
      </div>

      <aside
        v-if="usesSplitView"
        aria-label="Panel de ticket activo"
        class="sticky top-3 col-span-5 min-w-0 xl:col-span-4"
      >
        <ActiveTicketPane
          v-if="ticketsStore.activeTicket"
          :ticket-detail="ticketsStore.activeTicket"
          v-bind="ticketPaneProps"
          @update-quantity="ticketsStore.updateItemQuantity"
          @remove-item="ticketsStore.removeItem"
          @clear="ticketsStore.clearActiveTicket"
          @discard="handleDiscardTicket"
          @checkout="handleCheckoutPlaceholder"
        />
      </aside>
    </div>

    <template v-if="!usesSplitView">
      <div
        v-if="ticketsStore.activeTicket"
        class="px-safe-viewport fixed inset-x-0 z-20 flex items-center gap-3 border-t border-border-subtle/40 bg-surface-elevated py-2"
        :class="
          isPhonePortrait ? 'bottom-[calc(4rem+var(--app-safe-bottom))]' : 'pb-safe-bar bottom-0'
        "
      >
        <button
          type="button"
          class="flex min-h-cta min-w-0 flex-1 items-center justify-between gap-2 rounded-xl border border-border-subtle bg-surface-input px-3 text-left text-sm font-semibold text-ink transition-colors duration-150 ease-pos active:scale-[0.98]"
          @click="ticketSheetOpen = true"
        >
          <span class="flex min-w-0 items-center gap-2">
            <ReceiptText class="h-5 w-5 shrink-0 text-brand-primary" aria-hidden="true" />
            <span class="truncate">Ver ticket</span>
            <span
              class="inline-flex min-w-6 items-center justify-center rounded-lg bg-brand-primary px-1.5 py-0.5 text-xs font-bold tabular-nums text-brand-primary-ink"
              :class="{ 'pos-badge-pulse': badgePulsing }"
            >
              {{ ticketsStore.activeItemCount }}
            </span>
          </span>
          <span class="shrink-0 font-display text-base font-bold tabular-nums text-ink">
            {{ formatMoney(ticketsStore.activeTicket.totals.grossTotalCents) }}
          </span>
        </button>

        <TouchButton
          variant="cta"
          :disabled="ticketsStore.activeItemCount === 0 || ticketsStore.mutating"
          @click="handleCheckoutPlaceholder"
        >
          Cobrar
        </TouchButton>
      </div>

      <BottomSheet
        :open="ticketSheetOpen && ticketsStore.activeTicket !== null"
        title="Ticket activo"
        description="Revisa o ajusta cantidades antes de cobrar"
        @close="ticketSheetOpen = false"
      >
        <ActiveTicketPane
          v-if="ticketsStore.activeTicket"
          :ticket-detail="ticketsStore.activeTicket"
          :embedded="true"
          v-bind="ticketPaneProps"
          @update-quantity="ticketsStore.updateItemQuantity"
          @remove-item="ticketsStore.removeItem"
          @clear="ticketsStore.clearActiveTicket"
          @discard="handleDiscardTicket"
          @checkout="handleCheckoutPlaceholder"
        />
      </BottomSheet>
    </template>

    <CreateTicketModal
      :open="createModalOpen"
      :busy="ticketsStore.mutating"
      @confirm="handleCreateConfirm"
      @cancel="createModalOpen = false"
    />

    <TicketsListSheet
      :open="listSheetOpen"
      :tickets="ticketsStore.draftTickets"
      :active-ticket-id="ticketsStore.activeTicketId"
      :busy="ticketsStore.mutating"
      @select="handleSelectFromList"
      @request-create="openCreateFromList"
      @request-delete="pendingDeleteTicket = $event"
      @close="listSheetOpen = false"
    />

    <ConfirmModal
      :open="pendingDeleteTicket !== null"
      :title="`¿Deseas eliminar ${pendingDeleteLabel}?`"
      :message="
        pendingDeleteIsEmpty
          ? 'Se eliminará este borrador vacío de la sesión actual.'
          : 'Se eliminará este borrador junto con sus artículos y se liberará el stock reservado.'
      "
      confirm-label="Eliminar"
      cancel-label="Cancelar"
      @confirm="confirmDeleteFromList"
      @cancel="pendingDeleteTicket = null"
    />
  </div>
</template>
