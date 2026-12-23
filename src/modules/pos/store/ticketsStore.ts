/**
 * @file ticketsStore.ts
 * @description Setup Store Pinia para gestión multi-ticket concurrente (`'draft'`): toda mutación
 * se persiste primero en SQLite 3FN antes de actualizar Pinia (`RNF-09`), delegando la
 * orquestación sin estado a `ticketStoreOps.ts`.
 * @satisfies RF-08, RF-09, RF-10, RF-11, RF-12, RF-13, RF-16, RF-33, RF-34, RF-38, RNF-09, RC-03
 */
import { defineStore } from 'pinia';
import { computed, ref, shallowRef } from 'vue';
import type { ConfirmTicketPaymentInput, TicketDetail } from '@/core/domain';
import { validateSplitPayments } from '@/core/services/money';
import { getAppServices } from '@/platform/appServices';
import { showToast } from '@/shared/composables/useToast';
import { getUserErrorMessage } from '@/shared/utils/errorMessages';
import { TOAST_DURATION_SHORT_MS, TOAST_MESSAGES } from '@/shared/utils/toastMessages';
import {
  buildCourtesyDiscountPayload,
  buildHouseDiscountPayload,
  buildManualPromotionPayload,
  buildPromoCartLines,
} from '../utils/ticketPromoHelpers';
import { useCatalogStore } from './catalogStore';
import { usePromotionsStore } from './promotionsStore';
import {
  emitTicketHaptic,
  fetchHydratedDrafts,
  resolveRemainingOrReplacementDraftId,
  shareTicketPdfOp,
  syncDraftAutoPromotionsOp,
} from './ticketStoreOps';

export interface ApplyHouseDiscountActionInput {
  readonly mode: 'fixed_cents' | 'percent_bps';
  readonly value: number;
  readonly ticketItemId?: string | null;
  readonly reason?: string | null;
}

export const useTicketsStore = defineStore('tickets', () => {
  const activeSessionId = ref<string | null>(null);
  const draftTickets = shallowRef<readonly TicketDetail[]>([]);
  const activeTicketId = ref<string | null>(null);
  const loading = ref(false);
  const mutating = ref(false);
  const catalogStore = useCatalogStore();
  const promotionsStore = usePromotionsStore();

  const activeTicket = computed<TicketDetail | null>(
    () => draftTickets.value.find((detail) => detail.ticket.id === activeTicketId.value) ?? null,
  );
  const activeItemCount = computed(() =>
    (activeTicket.value?.items ?? []).reduce((sum, item) => sum + item.quantity, 0),
  );
  const hasDraftTickets = computed(() => draftTickets.value.length > 0);

  async function reloadDrafts(preferredTicketId?: string): Promise<void> {
    if (!activeSessionId.value) {
      return;
    }
    const hydrated = await fetchHydratedDrafts(activeSessionId.value);
    draftTickets.value = hydrated;
    const candidateId = preferredTicketId ?? activeTicketId.value;
    const exists = candidateId ? hydrated.some((item) => item.ticket.id === candidateId) : false;
    activeTicketId.value = exists ? candidateId : (hydrated[0]?.ticket.id ?? null);
    await catalogStore.refreshAvailability();
  }

  async function reportMutationFailure(error: unknown): Promise<false> {
    await emitTicketHaptic('heavy');
    showToast(getUserErrorMessage(error), 'error');
    await catalogStore.refreshAvailability();
    return false;
  }

  async function runDraftMutation(
    ticketId: string,
    operation: () => Promise<void>,
  ): Promise<boolean> {
    if (mutating.value) {
      return false;
    }
    mutating.value = true;
    try {
      await operation();
      await syncDraftAutoPromotionsOp({
        ticketId,
        cachedActivePromotions: promotionsStore.loaded ? promotionsStore.activePromotions : null,
        findVariantSnapshot: catalogStore.findVariantSnapshot,
      });
      await reloadDrafts(ticketId);
      await emitTicketHaptic('light');
      return true;
    } catch (error) {
      return reportMutationFailure(error);
    } finally {
      mutating.value = false;
    }
  }

  async function initializeSessionDrafts(): Promise<void> {
    loading.value = true;
    try {
      const { repos } = getAppServices();
      const session = await repos.sessions.getOrCreateActiveSession();
      activeSessionId.value = session.id;
      const existing = await fetchHydratedDrafts(session.id);
      if (existing.length === 0) {
        const created = await repos.tickets.createDraftTicket({ sessionId: session.id });
        await reloadDrafts(created.id);
        return;
      }
      draftTickets.value = existing;
      activeTicketId.value = existing[0]!.ticket.id;
      await catalogStore.refreshAvailability();
    } catch (error) {
      showToast(getUserErrorMessage(error), 'error');
    } finally {
      loading.value = false;
    }
  }

  async function createDraftTicket(customerLabel?: string): Promise<string | null> {
    if (!activeSessionId.value) {
      return null;
    }
    mutating.value = true;
    try {
      const { repos } = getAppServices();
      const label = customerLabel?.trim();
      const created = await repos.tickets.createDraftTicket({
        sessionId: activeSessionId.value,
        customerLabel: label && label.length > 0 ? label : null,
      });
      await reloadDrafts(created.id);
      await emitTicketHaptic('light');
      return created.id;
    } catch (error) {
      await reportMutationFailure(error);
      return null;
    } finally {
      mutating.value = false;
    }
  }

  function selectDraftTicket(ticketId: string): void {
    if (draftTickets.value.some((detail) => detail.ticket.id === ticketId)) {
      activeTicketId.value = ticketId;
    }
  }

  async function updateItemQuantity(variantId: string, quantity: number): Promise<boolean> {
    const current = activeTicket.value;
    if (!current) {
      return false;
    }
    if (quantity <= 0) {
      return removeItem(variantId);
    }
    return runDraftMutation(current.ticket.id, async () => {
      await getAppServices().repos.tickets.upsertTicketItem({
        ticketId: current.ticket.id,
        variantId,
        quantity,
      });
    });
  }

  async function addVariantToActiveTicket(variantId: string, quantity = 1): Promise<boolean> {
    if (!activeTicket.value && activeSessionId.value) {
      await createDraftTicket();
    }
    const current = activeTicket.value;
    if (!current) {
      return false;
    }
    const existingQty =
      current.items.find((item) => item.variantId === variantId)?.quantity ?? 0;
    return updateItemQuantity(variantId, existingQty + quantity);
  }

  async function removeItem(variantId: string): Promise<boolean> {
    const current = activeTicket.value;
    if (!current) {
      return false;
    }
    const removed = await runDraftMutation(current.ticket.id, async () => {
      await getAppServices().repos.tickets.removeTicketItem(current.ticket.id, variantId);
    });
    if (removed) {
      showToast(TOAST_MESSAGES.itemRemoved, 'info', TOAST_DURATION_SHORT_MS);
    }
    return removed;
  }

  async function clearActiveTicket(): Promise<boolean> {
    const current = activeTicket.value;
    if (!current) {
      return false;
    }
    mutating.value = true;
    try {
      await getAppServices().repos.tickets.clearDraftTicket(current.ticket.id);
      await reloadDrafts(current.ticket.id);
      await emitTicketHaptic('light');
      showToast(TOAST_MESSAGES.ticketCleared, 'success', TOAST_DURATION_SHORT_MS);
      return true;
    } catch (error) {
      return reportMutationFailure(error);
    } finally {
      mutating.value = false;
    }
  }

  async function applyHouseDiscount(input: ApplyHouseDiscountActionInput): Promise<boolean> {
    const current = activeTicket.value;
    if (!current) {
      return false;
    }
    const applied = await runDraftMutation(current.ticket.id, async () => {
      const targetItem = input.ticketItemId
        ? current.items.find((item) => item.id === input.ticketItemId)
        : undefined;
      const baseAmountCents = targetItem
        ? targetItem.unitPriceCentsSnapshot * targetItem.quantity
        : current.totals.grossTotalCents;
      const payload = buildHouseDiscountPayload({
        ticketId: current.ticket.id,
        mode: input.mode,
        value: input.value,
        baseAmountCents,
        ticketItemId: targetItem?.id ?? null,
        reason: input.reason,
      });
      await getAppServices().repos.tickets.addManualDiscount(payload);
    });
    if (applied) {
      showToast(TOAST_MESSAGES.discountApplied, 'success', TOAST_DURATION_SHORT_MS);
    }
    return applied;
  }

  async function applyManualPromotion(promotionId: string): Promise<boolean> {
    const current = activeTicket.value;
    if (!current) {
      return false;
    }
    const applied = await runDraftMutation(current.ticket.id, async () => {
      const { repos } = getAppServices();
      const promo =
        promotionsStore.promotions.find((item) => item.id === promotionId) ??
        (await repos.promotions.getPromotionById(promotionId));
      if (!promo) {
        return;
      }
      const lines = buildPromoCartLines(current.items, catalogStore.findVariantSnapshot);
      const payload = buildManualPromotionPayload(
        current.ticket.id,
        promo,
        lines,
        current.totals.grossTotalCents,
      );
      await repos.tickets.addManualDiscount(payload);
    });
    if (applied) {
      showToast(TOAST_MESSAGES.promoApplied, 'success', TOAST_DURATION_SHORT_MS);
    }
    return applied;
  }

  async function applyCourtesy(reason?: string | null): Promise<boolean> {
    const current = activeTicket.value;
    if (!current) {
      return false;
    }
    mutating.value = true;
    try {
      const payload = buildCourtesyDiscountPayload(
        current.ticket.id,
        current.totals.grossTotalCents,
        reason,
      );
      await getAppServices().repos.tickets.addManualDiscount(payload);
      await reloadDrafts(current.ticket.id);
      await emitTicketHaptic('light');
      showToast(TOAST_MESSAGES.courtesyApplied, 'success', TOAST_DURATION_SHORT_MS);
      return true;
    } catch (error) {
      return reportMutationFailure(error);
    } finally {
      mutating.value = false;
    }
  }

  async function removeDiscount(discountId: string): Promise<boolean> {
    const current = activeTicket.value;
    if (!current) {
      return false;
    }
    const removed = await runDraftMutation(current.ticket.id, async () => {
      await getAppServices().repos.tickets.removeTicketDiscount(current.ticket.id, discountId);
    });
    if (removed) {
      showToast(TOAST_MESSAGES.discountRemoved, 'success', TOAST_DURATION_SHORT_MS);
    }
    return removed;
  }

  async function discardDraftTicket(ticketId: string): Promise<boolean> {
    mutating.value = true;
    try {
      await getAppServices().repos.tickets.discardDraftTicket(ticketId);
      const preferred =
        activeTicketId.value === ticketId ? undefined : (activeTicketId.value ?? undefined);
      await reloadDrafts(await resolveRemainingOrReplacementDraftId(activeSessionId.value, preferred));
      await emitTicketHaptic('light');
      return true;
    } catch (error) {
      return reportMutationFailure(error);
    } finally {
      mutating.value = false;
    }
  }

  async function confirmActiveTicket(
    payments: readonly ConfirmTicketPaymentInput[],
    notes?: string | null,
  ): Promise<TicketDetail | null> {
    const current = activeTicket.value;
    if (!current) {
      return null;
    }
    mutating.value = true;
    try {
      validateSplitPayments(current.totals.grossTotalCents, payments);
      const confirmed = await getAppServices().repos.tickets.confirmTicket({
        ticketId: current.ticket.id,
        payments,
        notes: notes ?? null,
      });
      await emitTicketHaptic('medium');
      showToast(TOAST_MESSAGES.saleConfirmed, 'success', TOAST_DURATION_SHORT_MS);
      await reloadDrafts(await resolveRemainingOrReplacementDraftId(activeSessionId.value));
      return confirmed;
    } catch (error) {
      await reportMutationFailure(error);
      return null;
    } finally {
      mutating.value = false;
    }
  }

  async function shareTicketPdf(detail: TicketDetail): Promise<boolean> {
    try {
      await shareTicketPdfOp(detail);
      showToast(TOAST_MESSAGES.pdfShared, 'success', TOAST_DURATION_SHORT_MS);
      return true;
    } catch (error) {
      showToast(getUserErrorMessage(error), 'error');
      return false;
    }
  }

  function reset(): void {
    activeSessionId.value = null;
    draftTickets.value = [];
    activeTicketId.value = null;
    loading.value = false;
    mutating.value = false;
  }

  return {
    activeSessionId,
    draftTickets,
    activeTicketId,
    loading,
    mutating,
    activeTicket,
    activeItemCount,
    hasDraftTickets,
    initializeSessionDrafts,
    createDraftTicket,
    selectDraftTicket,
    addVariantToActiveTicket,
    updateItemQuantity,
    removeItem,
    clearActiveTicket,
    applyHouseDiscount,
    applyManualPromotion,
    applyCourtesy,
    removeDiscount,
    discardDraftTicket,
    confirmActiveTicket,
    shareTicketPdf,
    reset,
  };
});
