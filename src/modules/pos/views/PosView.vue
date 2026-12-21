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
import { useRouter } from 'vue-router';
import type {
  ConfirmTicketPaymentInput,
  PaymentMethod,
  ProductVariant,
  ProductWithVariants,
  TicketDetail,
  TransferPaymentInfo,
} from '@/core/domain';
import { getAppServices, hasAppServices } from '@/platform/appServices';
import BottomSheet from '@/shared/components/BottomSheet.vue';
import ConfirmModal from '@/shared/components/ConfirmModal.vue';
import TouchButton from '@/shared/components/TouchButton.vue';
import VisualCatalogPicker from '@/shared/components/VisualCatalogPicker.vue';
import { showToast } from '@/shared/composables/useToast';
import { useViewportLayout } from '@/shared/composables/useViewportLayout';
import { formatMoney } from '@/shared/utils/formatMoney';
import ActiveTicketPane from '../components/ActiveTicketPane.vue';
import CheckoutSheet from '../components/CheckoutSheet.vue';
import CreateTicketModal from '../components/CreateTicketModal.vue';
import DiscountQuickSheet from '../components/DiscountQuickSheet.vue';
import MultiTicketTabs from '../components/MultiTicketTabs.vue';
import TicketsListSheet from '../components/TicketsListSheet.vue';
import { useCatalogStore } from '../store/catalogStore';
import { usePromotionsStore } from '../store/promotionsStore';
import { useTicketsStore } from '../store/ticketsStore';
import {
  formatDeleteTicketTitle,
  formatReleasedPiecesMessage,
  formatTicketCreatedToast,
  formatTicketDeletedToast,
  getTicketItemsCount,
} from '../utils/ticketDisplay';

const BADGE_PULSE_MS = 160;
const TICKET_TOAST_DURATION_MS = 2200;

const EMPTY_TRANSFER_INFO: TransferPaymentInfo = {
  bankName: '',
  clabe: '',
  beneficiary: '',
  qrLocalPath: '',
};

const router = useRouter();
const catalogStore = useCatalogStore();
const promotionsStore = usePromotionsStore();
const ticketsStore = useTicketsStore();
const { isPhonePortrait, usesSplitView } = useViewportLayout();

const ticketSheetOpen = ref(false);
const listSheetOpen = ref(false);
const createModalOpen = ref(false);
const discountSheetOpen = ref(false);
const checkoutOpen = ref(false);
const confirmedSale = ref<TicketDetail | null>(null);
const sharingPdf = ref(false);
const paymentMethods = ref<readonly PaymentMethod[]>([]);
const transferInfo = ref<TransferPaymentInfo>(EMPTY_TRANSFER_INFO);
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

const pendingDeleteTitle = computed(() =>
  pendingDeleteTicket.value ? formatDeleteTicketTitle(pendingDeleteTicket.value) : '',
);

const pendingDeleteMessage = computed(() => {
  if (!pendingDeleteTicket.value) {
    return undefined;
  }
  const units = getTicketItemsCount(pendingDeleteTicket.value);
  return units === 0 ? undefined : formatReleasedPiecesMessage(units);
});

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
  const { repos } = getAppServices();
  const [, , , methods, transfer] = await Promise.all([
    catalogStore.loadCatalog(),
    promotionsStore.loadPromotions(),
    ticketsStore.initializeSessionDrafts(),
    repos.settings.listPaymentMethods(),
    repos.settings.getTransferPaymentInfo(),
  ]);
  paymentMethods.value = methods;
  transferInfo.value = transfer;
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
  if (!createdId) {
    return;
  }
  createModalOpen.value = false;
  listSheetOpen.value = false;
  const created = ticketsStore.draftTickets.find((detail) => detail.ticket.id === createdId);
  if (created) {
    showToast(formatTicketCreatedToast(created), 'success', TICKET_TOAST_DURATION_MS);
  }
}

function handleSelectFromList(ticketId: string): void {
  ticketsStore.selectDraftTicket(ticketId);
  listSheetOpen.value = false;
}

async function handleDiscardTicket(ticketId: string): Promise<void> {
  const target = ticketsStore.draftTickets.find((detail) => detail.ticket.id === ticketId) ?? null;
  const discarded = await ticketsStore.discardDraftTicket(ticketId);
  if (!discarded) {
    return;
  }
  if (!usesSplitView.value) {
    ticketSheetOpen.value = false;
  }
  if (target) {
    showToast(formatTicketDeletedToast(target), 'success', TICKET_TOAST_DURATION_MS);
  }
}

async function confirmDeleteFromList(): Promise<void> {
  const target = pendingDeleteTicket.value;
  pendingDeleteTicket.value = null;
  if (!target) {
    return;
  }
  const discarded = await ticketsStore.discardDraftTicket(target.ticket.id);
  if (discarded) {
    showToast(formatTicketDeletedToast(target), 'success', TICKET_TOAST_DURATION_MS);
  }
}

function openCreateFromList(): void {
  listSheetOpen.value = false;
  createModalOpen.value = true;
}

function openCheckout(): void {
  if (!ticketsStore.activeTicket || ticketsStore.activeItemCount === 0) {
    return;
  }
  confirmedSale.value = null;
  ticketSheetOpen.value = false;
  checkoutOpen.value = true;
}

async function handleConfirmSale(payments: readonly ConfirmTicketPaymentInput[]): Promise<void> {
  const confirmed = await ticketsStore.confirmActiveTicket(payments);
  if (confirmed) {
    confirmedSale.value = confirmed;
  }
}

function handleNextSale(): void {
  confirmedSale.value = null;
  checkoutOpen.value = false;
}

function handleCloseCheckout(): void {
  confirmedSale.value = null;
  checkoutOpen.value = false;
}

async function handleShareTicketPdf(detail: TicketDetail): Promise<void> {
  sharingPdf.value = true;
  try {
    await ticketsStore.shareTicketPdf(detail);
  } finally {
    sharingPdf.value = false;
  }
}

async function handleApplyHouseDiscount(payload: {
  readonly mode: 'fixed_cents' | 'percent_bps';
  readonly value: number;
  readonly ticketItemId: string | null;
  readonly reason: string | null;
}): Promise<void> {
  const applied = await ticketsStore.applyHouseDiscount(payload);
  if (applied) {
    discountSheetOpen.value = false;
  }
}

async function handleApplyManualPromo(promotionId: string): Promise<void> {
  const applied = await ticketsStore.applyManualPromotion(promotionId);
  if (applied) {
    discountSheetOpen.value = false;
  }
}

async function handleApplyCourtesy(reason: string | null): Promise<void> {
  const applied = await ticketsStore.applyCourtesy(reason);
  if (applied) {
    discountSheetOpen.value = false;
  }
}

function navigateToPromosAdmin(): void {
  discountSheetOpen.value = false;
  void router.push('/pos/promotions');
}

function navigateToSettings(): void {
  checkoutOpen.value = false;
  void router.push('/settings');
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
          @open-discounts="discountSheetOpen = true"
          @remove-discount="ticketsStore.removeDiscount"
          @clear="ticketsStore.clearActiveTicket"
          @discard="handleDiscardTicket"
          @checkout="openCheckout"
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
          class="flex min-h-cta min-w-0 flex-1 items-center justify-between gap-2 rounded-lg border border-border-subtle bg-surface-input px-3 text-left text-sm font-semibold text-ink transition-colors duration-150 ease-pos active:scale-[0.98]"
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
          @click="openCheckout"
        >
          Cobrar
        </TouchButton>
      </div>

      <BottomSheet
        :open="ticketSheetOpen && ticketsStore.activeTicket !== null"
        title="Ticket activo"
        @close="ticketSheetOpen = false"
      >
        <ActiveTicketPane
          v-if="ticketsStore.activeTicket"
          :ticket-detail="ticketsStore.activeTicket"
          :embedded="true"
          v-bind="ticketPaneProps"
          @update-quantity="ticketsStore.updateItemQuantity"
          @remove-item="ticketsStore.removeItem"
          @open-discounts="discountSheetOpen = true"
          @remove-discount="ticketsStore.removeDiscount"
          @clear="ticketsStore.clearActiveTicket"
          @discard="handleDiscardTicket"
          @checkout="openCheckout"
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

    <DiscountQuickSheet
      v-if="ticketsStore.activeTicket"
      :open="discountSheetOpen"
      :ticket-detail="ticketsStore.activeTicket"
      :manual-promotions="promotionsStore.manualPromotions"
      :busy="ticketsStore.mutating"
      @apply-house="handleApplyHouseDiscount"
      @apply-manual-promo="handleApplyManualPromo"
      @apply-courtesy="handleApplyCourtesy"
      @open-promos-admin="navigateToPromosAdmin"
      @close="discountSheetOpen = false"
    />

    <CheckoutSheet
      :open="checkoutOpen"
      :ticket-detail="ticketsStore.activeTicket"
      :confirmed-ticket="confirmedSale"
      :payment-methods="paymentMethods"
      :transfer-info="transferInfo"
      :busy="ticketsStore.mutating"
      :sharing-pdf="sharingPdf"
      @confirm="handleConfirmSale"
      @share-pdf="handleShareTicketPdf"
      @next-sale="handleNextSale"
      @go-settings="navigateToSettings"
      @close="handleCloseCheckout"
    />

    <ConfirmModal
      :open="pendingDeleteTicket !== null"
      :title="pendingDeleteTitle"
      :message="pendingDeleteMessage"
      confirm-label="Eliminar"
      cancel-label="Cancelar"
      @confirm="confirmDeleteFromList"
      @cancel="pendingDeleteTicket = null"
    />
  </div>
</template>
