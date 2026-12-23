/**
 * @file usePosCheckoutFlow.ts
 * @description Composable de `PosView.vue` que encapsula el estado y las acciones de descuentos
 * rápidos (`RF-33`, `RF-34`), cobro único/mixto (`RF-38`), asistentes offline (`RF-36`) y PDF (`RF-16`).
 * @satisfies RF-13, RF-16, RF-33, RF-34, RF-35, RF-36, RF-38
 */
import { ref, type Ref } from 'vue';
import type { Router } from 'vue-router';
import type {
  ConfirmTicketPaymentInput,
  PaymentMethod,
  TicketDetail,
  TransferPaymentInfo,
} from '@/core/domain';
import { getAppServices, hasAppServices } from '@/platform/appServices';
import type { useTicketsStore } from '../store/ticketsStore';

const EMPTY_TRANSFER_INFO: TransferPaymentInfo = {
  bankName: '',
  clabe: '',
  beneficiary: '',
  qrLocalPath: '',
};

export interface UsePosCheckoutFlowOptions {
  readonly router: Router;
  readonly ticketsStore: ReturnType<typeof useTicketsStore>;
  readonly ticketSheetOpen: Ref<boolean>;
}

/** Orquesta hojas de descuento, cobro, confirmación y navegación auxiliar desde `PosView.vue`. */
export function usePosCheckoutFlow({
  router,
  ticketsStore,
  ticketSheetOpen,
}: UsePosCheckoutFlowOptions) {
  const discountSheetOpen = ref(false);
  const checkoutOpen = ref(false);
  const confirmedSale = ref<TicketDetail | null>(null);
  const sharingPdf = ref(false);
  const paymentMethods = ref<readonly PaymentMethod[]>([]);
  const transferInfo = ref<TransferPaymentInfo>(EMPTY_TRANSFER_INFO);

  async function loadCheckoutConfig(): Promise<void> {
    if (!hasAppServices()) {
      return;
    }
    const { repos } = getAppServices();
    const [methods, transfer] = await Promise.all([
      repos.settings.listPaymentMethods(),
      repos.settings.getTransferPaymentInfo(),
    ]);
    paymentMethods.value = methods;
    transferInfo.value = transfer;
  }

  function openCheckout(): void {
    if (ticketsStore.mutating || !ticketsStore.activeTicket || ticketsStore.activeItemCount === 0) {
      return;
    }
    confirmedSale.value = null;
    ticketSheetOpen.value = false;
    checkoutOpen.value = true;
  }

  async function handleConfirmSale(
    payments: readonly ConfirmTicketPaymentInput[],
  ): Promise<void> {
    const confirmed = await ticketsStore.confirmActiveTicket(payments);
    if (confirmed) {
      confirmedSale.value = confirmed;
    }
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
    if (await ticketsStore.applyHouseDiscount(payload)) {
      discountSheetOpen.value = false;
    }
  }

  async function handleApplyManualPromo(promotionId: string): Promise<void> {
    if (await ticketsStore.applyManualPromotion(promotionId)) {
      discountSheetOpen.value = false;
    }
  }

  async function handleApplyCourtesy(reason: string | null): Promise<void> {
    if (await ticketsStore.applyCourtesy(reason)) {
      discountSheetOpen.value = false;
    }
  }

  async function navigateToPromosAdmin(): Promise<void> {
    discountSheetOpen.value = false;
    await router.push('/promotions');
  }

  async function navigateToSettings(): Promise<void> {
    checkoutOpen.value = false;
    await router.push('/settings');
  }

  return {
    discountSheetOpen,
    checkoutOpen,
    confirmedSale,
    sharingPdf,
    paymentMethods,
    transferInfo,
    loadCheckoutConfig,
    openCheckout,
    handleConfirmSale,
    handleCloseCheckout,
    handleShareTicketPdf,
    handleApplyHouseDiscount,
    handleApplyManualPromo,
    handleApplyCourtesy,
    navigateToPromosAdmin,
    navigateToSettings,
  };
}
