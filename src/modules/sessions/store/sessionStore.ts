/**
 * @file sessionStore.ts
 * @description Setup Store de Pinia para Sesiones de Trabajo, Cortes de Caja con fondo inicial y
 * arqueo (`RF-37`), cancelación con/sin devolución de stock (`RF-14`), Ticket PDF (`RF-16`),
 * historial archivado de 60 días (`RF-21`, `RF-22`) y purga compactada (`RF-23`).
 * @satisfies RF-14, RF-16, RF-17, RF-18, RF-19, RF-20, RF-21, RF-22, RF-23, RF-37, RNF-06
 */
import { defineStore } from 'pinia';
import { computed, ref, shallowRef } from 'vue';
import {
  isAppError,
  type SessionCut,
  type SessionCutBreakdown,
  type TicketDetail,
  type WorkSession,
} from '@/core/domain';
import {
  type CutTicketInput,
  type SessionCutSummary,
  calculateSessionCutSummary,
} from '@/core/services/cutCalculator';
import { buildTicketPdf } from '@/core/services/ticketPdfBuilder';
import type {
  CloseSessionResult,
  UpdateSessionMetadataInput,
} from '@/database/repositories/sessionRepository';
import { getAppServices } from '@/platform/appServices';
import { showToast } from '@/shared/composables/useToast';
import { getUserErrorMessage } from '@/shared/utils/errorMessages';
import { TOAST_DURATION_SHORT_MS, TOAST_MESSAGES } from '@/shared/utils/toastMessages';
import { buildTicketPdfFilename } from '../utils/sessionFormatters';

const PDF_MIME_TYPE = 'application/pdf';

/** Proyección hidratada de una sesión archivada con sus tickets detallados (incluye pagos). */
export interface ArchivedSessionHydratedDetail {
  readonly session: WorkSession;
  readonly cut: SessionCut | null;
  readonly breakdowns: readonly SessionCutBreakdown[];
  readonly tickets: readonly TicketDetail[];
}

/** Datos para ejecutar el corte y abrir la siguiente jornada limpia. */
export interface ExecuteSessionCutParams {
  readonly countedPhysicalCashCents: number | null;
  readonly nextSessionName: string;
  readonly nextSessionType: WorkSession['sessionType'];
  readonly nextSessionLocation: string | null;
  readonly nextOpeningCashFloatCents: number;
}

async function hydrateSessionTicketDetails(sessionId: string): Promise<{
  readonly tickets: readonly TicketDetail[];
  readonly draftCount: number;
  readonly draftReservedPiecesCount: number;
}> {
  const { repos } = getAppServices();
  const baseTickets = await repos.tickets.listTicketsBySession(sessionId);
  const draftIds: string[] = [];
  const nonDraftIds: string[] = [];

  for (const ticket of baseTickets) {
    if (ticket.status === 'draft') {
      draftIds.push(ticket.id);
    } else {
      nonDraftIds.push(ticket.id);
    }
  }

  const [hydratedDrafts, hydratedNonDrafts] = await Promise.all([
    Promise.all(draftIds.map((id) => repos.tickets.getTicketDetail(id))),
    Promise.all(nonDraftIds.map((id) => repos.tickets.getTicketDetail(id))),
  ]);

  let draftCount = 0;
  let draftReservedPiecesCount = 0;
  for (const draft of hydratedDrafts) {
    if (draft && draft.items.length > 0) {
      draftCount += 1;
      draftReservedPiecesCount += draft.items.reduce((sum, item) => sum + item.quantity, 0);
    }
  }

  const tickets = hydratedNonDrafts.filter((detail): detail is TicketDetail => detail !== null);
  return { tickets, draftCount, draftReservedPiecesCount };
}

function toCutTicketInputs(tickets: readonly TicketDetail[]): readonly CutTicketInput[] {
  return tickets.map((detail) => ({
    id: detail.ticket.id,
    status: detail.ticket.status,
    discountCents: detail.totals.discountCents,
    productionCostCents: detail.totals.productionCostCents,
    payments: detail.payments.map((leg) => ({
      paymentMethodCode: leg.paymentMethodCode,
      amountCents: leg.amountCents,
      commissionBps: leg.appliedCommissionBps,
      fixedFeeCents: leg.appliedFixedFeeCents,
      commissionTaxBps: leg.appliedCommissionTaxBps,
    })),
  }));
}

async function shareTicketDetailPdf(detail: TicketDetail): Promise<boolean> {
  const { fileTransfer } = getAppServices();
  const bytes = buildTicketPdf(detail);
  const filename = buildTicketPdfFilename(detail.ticket.folio);
  await fileTransfer.saveAndShareBinary(
    filename,
    bytes,
    PDF_MIME_TYPE,
    `Comprobante ${detail.ticket.folio}`,
  );
  showToast(TOAST_MESSAGES.pdfShared, 'success', TOAST_DURATION_SHORT_MS);
  return true;
}

function getCurrentNowIso(): string {
  return getAppServices().clock.nowIso();
}

export const useSessionStore = defineStore('sessions', () => {
  const activeSession = ref<WorkSession | null>(null);
  const activeTickets = shallowRef<readonly TicketDetail[]>([]);
  const draftTicketsCount = ref(0);
  const draftReservedPiecesCount = ref(0);
  const archivedSessions = shallowRef<readonly WorkSession[]>([]);
  const selectedArchiveDetail = shallowRef<ArchivedSessionHydratedDetail | null>(null);
  const loading = ref(false);
  const saving = ref(false);
  const errorMessage = ref<string | null>(null);

  const hasActiveSession = computed(() => activeSession.value !== null);

  function getLiveCutSummary(countedPhysicalCashCents: number | null): SessionCutSummary | null {
    if (!activeSession.value) {
      return null;
    }
    return calculateSessionCutSummary({
      openingCashFloatCents: activeSession.value.openingCashFloatCents,
      countedPhysicalCashCents,
      tickets: toCutTicketInputs(activeTickets.value),
    });
  }

  async function loadActiveSession(): Promise<void> {
    loading.value = true;
    errorMessage.value = null;
    try {
      const { repos } = getAppServices();
      const session = await repos.sessions.getOrCreateActiveSession();
      const { tickets, draftCount, draftReservedPiecesCount: reservedCount } =
        await hydrateSessionTicketDetails(session.id);
      activeSession.value = session;
      activeTickets.value = tickets;
      draftTicketsCount.value = draftCount;
      draftReservedPiecesCount.value = reservedCount;
    } catch (error) {
      const message = getUserErrorMessage(error);
      errorMessage.value = message;
      showToast(message, 'error');
    } finally {
      loading.value = false;
    }
  }

  async function loadArchivedSessions(): Promise<void> {
    loading.value = true;
    errorMessage.value = null;
    try {
      const { repos } = getAppServices();
      archivedSessions.value = await repos.sessions.listArchivedSessions();
    } catch (error) {
      const message = getUserErrorMessage(error);
      errorMessage.value = message;
      showToast(message, 'error');
    } finally {
      loading.value = false;
    }
  }

  async function loadArchivedSessionDetail(
    sessionId: string,
  ): Promise<ArchivedSessionHydratedDetail | null> {
    errorMessage.value = null;
    try {
      const { repos } = getAppServices();
      const detail = await repos.sessions.getArchivedSessionDetail(sessionId);
      if (!detail) {
        selectedArchiveDetail.value = null;
        return null;
      }
      const hydratedTickets = await Promise.all(
        detail.tickets
          .filter((ticket) => ticket.status !== 'draft')
          .map((ticket) => repos.tickets.getTicketDetail(ticket.id)),
      );
      const result: ArchivedSessionHydratedDetail = {
        session: detail.session,
        cut: detail.cut,
        breakdowns: detail.breakdowns,
        tickets: hydratedTickets.filter((t): t is TicketDetail => t !== null),
      };
      selectedArchiveDetail.value = result;
      return result;
    } catch (error) {
      const message = getUserErrorMessage(error);
      errorMessage.value = message;
      showToast(message, 'error');
      return null;
    }
  }

  async function updateSessionMetadata(
    patch: UpdateSessionMetadataInput,
  ): Promise<WorkSession | null> {
    if (!activeSession.value) {
      return null;
    }
    saving.value = true;
    errorMessage.value = null;
    try {
      const { repos } = getAppServices();
      const updated = await repos.sessions.updateActiveSessionMetadata(
        activeSession.value.id,
        patch,
      );
      activeSession.value = updated;
      showToast(TOAST_MESSAGES.sessionUpdated, 'success', TOAST_DURATION_SHORT_MS);
      return updated;
    } catch (error) {
      const message = getUserErrorMessage(error);
      errorMessage.value = message;
      showToast(message, 'error');
      return null;
    } finally {
      saving.value = false;
    }
  }

  async function cancelConfirmedTicket(
    ticketId: string,
    restoreStock: boolean,
    reason?: string,
  ): Promise<TicketDetail | null> {
    saving.value = true;
    errorMessage.value = null;
    try {
      const { repos } = getAppServices();
      const cancelled = await repos.tickets.cancelConfirmedTicket({
        ticketId,
        restoreStock,
        reason: reason?.trim() || undefined,
      });
      await loadActiveSession();
      showToast(
        restoreStock
          ? TOAST_MESSAGES.ticketCancelledRestore
          : TOAST_MESSAGES.ticketCancelledNoRestore,
        'info',
        TOAST_DURATION_SHORT_MS,
      );
      return cancelled;
    } catch (error) {
      const message = getUserErrorMessage(error);
      errorMessage.value = message;
      showToast(message, 'error');
      return null;
    } finally {
      saving.value = false;
    }
  }

  async function exportTicketPdf(ticketId: string): Promise<boolean> {
    errorMessage.value = null;
    try {
      const { repos } = getAppServices();
      const detail = await repos.tickets.getTicketDetail(ticketId);
      if (!detail) {
        return false;
      }
      return await shareTicketDetailPdf(detail);
    } catch (error) {
      if (isAppError(error) && error.code === 'FILE_TRANSFER_CANCELLED') {
        return false;
      }
      const message = getUserErrorMessage(error);
      errorMessage.value = message;
      showToast(message, 'error');
      return false;
    }
  }

  async function executeSessionCut(
    params: ExecuteSessionCutParams,
  ): Promise<CloseSessionResult | null> {
    if (!activeSession.value) {
      return null;
    }
    saving.value = true;
    errorMessage.value = null;
    try {
      const { repos } = getAppServices();
      const result = await repos.sessions.closeSessionWithCut({
        sessionId: activeSession.value.id,
        countedPhysicalCashCents: params.countedPhysicalCashCents,
        nextSessionName: params.nextSessionName,
        nextSessionType: params.nextSessionType,
        nextSessionLocation: params.nextSessionLocation,
        nextOpeningCashFloatCents: params.nextOpeningCashFloatCents,
      });
      await Promise.all([loadActiveSession(), loadArchivedSessions()]);
      showToast(TOAST_MESSAGES.sessionCutExecuted, 'success', TOAST_DURATION_SHORT_MS);
      return result;
    } catch (error) {
      const message = getUserErrorMessage(error);
      errorMessage.value = message;
      showToast(message, 'error');
      return null;
    } finally {
      saving.value = false;
    }
  }

  async function purgeArchivedSession(sessionId: string): Promise<boolean> {
    saving.value = true;
    errorMessage.value = null;
    try {
      const { repos } = getAppServices();
      await repos.sessions.purgeArchivedSession(sessionId);
      if (selectedArchiveDetail.value?.session.id === sessionId) {
        selectedArchiveDetail.value = null;
      }
      archivedSessions.value = await repos.sessions.listArchivedSessions();
      showToast(TOAST_MESSAGES.sessionPurged, 'success', TOAST_DURATION_SHORT_MS);
      return true;
    } catch (error) {
      const message = getUserErrorMessage(error);
      errorMessage.value = message;
      showToast(message, 'error');
      return false;
    } finally {
      saving.value = false;
    }
  }

  return {
    activeSession,
    activeTickets,
    draftTicketsCount,
    draftReservedPiecesCount,
    archivedSessions,
    selectedArchiveDetail,
    loading,
    saving,
    errorMessage,
    hasActiveSession,
    getCurrentNowIso,
    getLiveCutSummary,
    loadActiveSession,
    loadArchivedSessions,
    loadArchivedSessionDetail,
    updateSessionMetadata,
    cancelConfirmedTicket,
    exportTicketPdf,
    executeSessionCut,
    purgeArchivedSession,
  };
});
