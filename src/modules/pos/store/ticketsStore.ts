/**
 * @file ticketsStore.ts
 * @description Setup Store Pinia para gestión multi-ticket concurrente (`'draft'`): toda mutación
 * se persiste primero en SQLite 3FN antes de actualizar Pinia (`RNF-09`), refresca disponibilidad
 * en vivo (`v_variant_available_stock`) y emite retroalimentación háptica diferenciada (`RC-03`).
 * @satisfies RF-08, RF-09, RF-10, RF-11, RF-12, RNF-09, RC-03
 */
import { defineStore } from 'pinia';
import { computed, ref, shallowRef } from 'vue';
import type { TicketDetail } from '@/core/domain';
import type { HapticImpact } from '@/core/ports';
import { getAppServices } from '@/platform/appServices';
import { showToast } from '@/shared/composables/useToast';
import { getUserErrorMessage } from '@/shared/utils/errorMessages';
import { useCatalogStore } from './catalogStore';

async function emitHaptic(style: HapticImpact): Promise<void> {
  try {
    await getAppServices().feedback.impact(style);
  } catch {
    // La vibración nunca debe bloquear operaciones de venta en caja.
  }
}

async function fetchHydratedDrafts(sessionId: string): Promise<readonly TicketDetail[]> {
  const { repos } = getAppServices();
  // Ordenar por folio monotónico garantiza secuencia estable incluso si dos tickets nacen en el mismo ms.
  const orderedHeaders = (await repos.tickets.listTicketsBySession(sessionId, 'draft')).toSorted(
    (a, b) => a.folio.localeCompare(b.folio),
  );
  const details = await Promise.all(
    orderedHeaders.map((ticket) => repos.tickets.getTicketDetail(ticket.id)),
  );
  return details.filter((detail): detail is TicketDetail => detail !== null);
}

export const useTicketsStore = defineStore('tickets', () => {
  const activeSessionId = ref<string | null>(null);
  const draftTickets = shallowRef<readonly TicketDetail[]>([]);
  const activeTicketId = ref<string | null>(null);
  const loading = ref(false);
  const mutating = ref(false);
  const catalogStore = useCatalogStore();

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
    await emitHaptic('heavy');
    showToast(getUserErrorMessage(error), 'error');
    await catalogStore.refreshAvailability();
    return false;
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
      await emitHaptic('light');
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
    mutating.value = true;
    try {
      await getAppServices().repos.tickets.upsertTicketItem({
        ticketId: current.ticket.id,
        variantId,
        quantity,
      });
      await reloadDrafts(current.ticket.id);
      await emitHaptic('light');
      return true;
    } catch (error) {
      return reportMutationFailure(error);
    } finally {
      mutating.value = false;
    }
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
    mutating.value = true;
    try {
      await getAppServices().repos.tickets.removeTicketItem(current.ticket.id, variantId);
      await reloadDrafts(current.ticket.id);
      await emitHaptic('light');
      return true;
    } catch (error) {
      return reportMutationFailure(error);
    } finally {
      mutating.value = false;
    }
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
      await emitHaptic('light');
      return true;
    } catch (error) {
      return reportMutationFailure(error);
    } finally {
      mutating.value = false;
    }
  }

  async function discardDraftTicket(ticketId: string): Promise<boolean> {
    mutating.value = true;
    try {
      const { repos } = getAppServices();
      await repos.tickets.discardDraftTicket(ticketId);
      const remaining = activeSessionId.value
        ? await fetchHydratedDrafts(activeSessionId.value)
        : [];
      if (remaining.length === 0 && activeSessionId.value) {
        const replacement = await repos.tickets.createDraftTicket({
          sessionId: activeSessionId.value,
        });
        await reloadDrafts(replacement.id);
      } else {
        const nextPreferred =
          activeTicketId.value === ticketId ? undefined : (activeTicketId.value ?? undefined);
        await reloadDrafts(nextPreferred);
      }
      await emitHaptic('light');
      return true;
    } catch (error) {
      return reportMutationFailure(error);
    } finally {
      mutating.value = false;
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
    discardDraftTicket,
    reset,
  };
});
