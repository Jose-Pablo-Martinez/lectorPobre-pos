<script setup lang="ts">
/**
 * @file SessionsView.vue
 * @description Vista principal del módulo Sesiones y Cortes (`/sessions`): alterna entre
 * **Sesión activa** (edición de jornada y fondo inicial, resumen de corte con arqueo en vivo
 * e historial de tickets con cancelación/PDF) e **Historial archivado (`>= 60 días`)**.
 * @satisfies RF-14, RF-16, RF-17..RF-23, RF-37, RC-01, RC-02, RC-03
 */
import { Edit3 } from '@lucide/vue';
import { computed, onMounted, ref } from 'vue';
import type { TicketDetail } from '@/core/domain';
import type { UpdateSessionMetadataInput } from '@/database/repositories/sessionRepository';
import { hasAppServices } from '@/platform/appServices';
import TouchButton from '@/shared/components/TouchButton.vue';
import { formatLocalDateTime } from '@/shared/utils/formatDate';
import { formatMoney } from '@/shared/utils/formatMoney';
import ActiveSessionTicketsList from '../components/ActiveSessionTicketsList.vue';
import ArchivedSessionsView from '../components/ArchivedSessionsView.vue';
import CancelTicketModal from '../components/CancelTicketModal.vue';
import CloseSessionCutModal from '../components/CloseSessionCutModal.vue';
import SessionCutSummaryCard from '../components/SessionCutSummaryCard.vue';
import SessionMetadataSheet from '../components/SessionMetadataSheet.vue';
import TicketDetailModal from '../components/TicketDetailModal.vue';
import { type ExecuteSessionCutParams, useSessionStore } from '../store/sessionStore';
import { SESSION_TYPE_LABELS, parseOptionalMxnCents } from '../utils/sessionFormatters';

type SessionsTab = 'active' | 'archived';

const sessionStore = useSessionStore();

const activeTab = ref<SessionsTab>('active');
const countedCashRaw = ref('');
const metadataOpen = ref(false);
const closeCutOpen = ref(false);
const detailTicket = ref<TicketDetail | null>(null);
const cancelTarget = ref<TicketDetail | null>(null);

const countedCents = computed(() => {
  const parsed = parseOptionalMxnCents(countedCashRaw.value);
  return parsed.ok ? parsed.value : null;
});

const liveCutSummary = computed(() => sessionStore.getLiveCutSummary(countedCents.value));

const nowIso = computed(() => (hasAppServices() ? sessionStore.getCurrentNowIso() : ''));

onMounted(async () => {
  if (!hasAppServices()) {
    return;
  }
  await Promise.all([sessionStore.loadActiveSession(), sessionStore.loadArchivedSessions()]);
});

async function handleSaveMetadata(patch: UpdateSessionMetadataInput): Promise<void> {
  const updated = await sessionStore.updateSessionMetadata(patch);
  if (updated) {
    metadataOpen.value = false;
  }
}

function handleRequestCancelFromDetail(detail: TicketDetail): void {
  detailTicket.value = null;
  cancelTarget.value = detail;
}

async function handleConfirmCancel(payload: {
  readonly ticketId: string;
  readonly restoreStock: boolean;
  readonly reason: string;
}): Promise<void> {
  cancelTarget.value = null;
  await sessionStore.cancelConfirmedTicket(payload.ticketId, payload.restoreStock, payload.reason);
}

async function handleConfirmCut(params: ExecuteSessionCutParams): Promise<void> {
  const result = await sessionStore.executeSessionCut(params);
  if (result) {
    closeCutOpen.value = false;
    countedCashRaw.value = '';
  }
}

async function handleSwitchTab(tab: SessionsTab): Promise<void> {
  activeTab.value = tab;
  if (tab === 'archived' && hasAppServices()) {
    await sessionStore.loadArchivedSessions();
  }
}

async function handleSelectArchive(sessionId: string): Promise<void> {
  await sessionStore.loadArchivedSessionDetail(sessionId);
}

async function handlePurgeArchive(sessionId: string): Promise<void> {
  await sessionStore.purgeArchivedSession(sessionId);
}
</script>

<template>
  <div class="flex flex-col gap-4 pb-6">
    <header class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div class="min-w-0">
        <h2 class="truncate font-display text-lg font-bold text-ink">Cortes de caja</h2>
        <p class="truncate text-xs text-ink-muted">
          Fondo inicial, arqueo de caja, comprobantes PDF e historial de 60 días
        </p>
      </div>

      <TouchButton
        v-if="activeTab === 'active' && sessionStore.activeSession"
        variant="secondary"
        class="w-full sm:w-auto"
        @click="metadataOpen = true"
      >
        <Edit3 class="h-4 w-4 shrink-0" aria-hidden="true" />
        <span>Editar sesión</span>
      </TouchButton>
    </header>

    <div
      role="tablist"
      aria-label="Secciones de cortes"
      class="grid grid-cols-2 gap-2 rounded-xl border border-border-subtle/50 bg-surface-elevated p-1.5"
    >
      <button
        type="button"
        role="tab"
        :aria-selected="activeTab === 'active'"
        class="min-h-touch rounded-lg px-3 text-sm font-bold transition-colors duration-150 ease-pos"
        :class="
          activeTab === 'active'
            ? 'bg-brand-primary text-brand-primary-ink'
            : 'text-ink-muted hover:bg-surface-input hover:text-ink'
        "
        @click="handleSwitchTab('active')"
      >
        Sesión activa
      </button>
      <button
        type="button"
        role="tab"
        :aria-selected="activeTab === 'archived'"
        class="min-h-touch rounded-lg px-3 text-sm font-bold transition-colors duration-150 ease-pos"
        :class="
          activeTab === 'archived'
            ? 'bg-brand-primary text-brand-primary-ink'
            : 'text-ink-muted hover:bg-surface-input hover:text-ink'
        "
        @click="handleSwitchTab('archived')"
      >
        Historial archivado
      </button>
    </div>

    <template v-if="activeTab === 'active'">
      <section
        v-if="sessionStore.activeSession"
        aria-label="Jornada activa"
        class="flex flex-col gap-2 rounded-2xl border border-border-subtle/50 bg-surface-elevated p-4 sm:flex-row sm:items-center sm:justify-between"
      >
        <div class="min-w-0">
          <p class="text-xs font-semibold text-brand-primary">
            {{ SESSION_TYPE_LABELS[sessionStore.activeSession.sessionType] }}
            <span v-if="sessionStore.activeSession.location">
              · {{ sessionStore.activeSession.location }}
            </span>
          </p>
          <h3 class="truncate font-display text-lg font-bold text-ink">
            {{ sessionStore.activeSession.name }}
          </h3>
          <p class="text-xs tabular-nums text-ink-muted">
            Inicio: {{ formatLocalDateTime(sessionStore.activeSession.startedAt) }}
          </p>
        </div>

        <div class="shrink-0 rounded-xl border border-border-subtle/50 bg-surface-input/60 px-3 py-2 text-left sm:text-right">
          <p class="text-[11px] font-semibold text-ink-muted">Fondo inicial</p>
          <p class="font-display text-base font-bold tabular-nums text-ink">
            {{ formatMoney(sessionStore.activeSession.openingCashFloatCents) }} MXN
          </p>
        </div>
      </section>

      <p v-if="sessionStore.loading" class="py-8 text-center text-sm text-ink-muted">
        Cargando sesión...
      </p>

      <div
        v-else-if="liveCutSummary"
        class="grid grid-cols-1 items-start gap-4 lg:grid-cols-12"
      >
        <div class="min-w-0 lg:col-span-5">
          <SessionCutSummaryCard
            :summary="liveCutSummary"
            :counted-cash-raw="countedCashRaw"
            :draft-tickets-count="sessionStore.draftTicketsCount"
            :disabled="sessionStore.saving"
            @update:counted-cash-raw="countedCashRaw = $event"
            @request-close="closeCutOpen = true"
          />
        </div>

        <div class="min-w-0 lg:col-span-7">
          <ActiveSessionTicketsList
            :tickets="sessionStore.activeTickets"
            :allow-cancel="true"
            @view-detail="detailTicket = $event"
            @share-pdf="sessionStore.exportTicketPdf"
            @request-cancel="cancelTarget = $event"
          />
        </div>
      </div>
    </template>

    <ArchivedSessionsView
      v-else
      :sessions="sessionStore.archivedSessions"
      :selected-detail="sessionStore.selectedArchiveDetail"
      :now-iso="nowIso"
      :saving="sessionStore.saving"
      @select-session="handleSelectArchive"
      @view-ticket="detailTicket = $event"
      @share-pdf="sessionStore.exportTicketPdf"
      @purge="handlePurgeArchive"
    />

    <SessionMetadataSheet
      :open="metadataOpen"
      :session="sessionStore.activeSession"
      :saving="sessionStore.saving"
      @close="metadataOpen = false"
      @save="handleSaveMetadata"
    />

    <CloseSessionCutModal
      :open="closeCutOpen"
      :summary="liveCutSummary"
      :counted-cash-raw="countedCashRaw"
      :draft-tickets-count="sessionStore.draftTicketsCount"
      :draft-reserved-pieces-count="sessionStore.draftReservedPiecesCount"
      :saving="sessionStore.saving"
      @close="closeCutOpen = false"
      @confirm="handleConfirmCut"
    />

    <TicketDetailModal
      :detail="detailTicket"
      :allow-cancel="activeTab === 'active'"
      @close="detailTicket = null"
      @share-pdf="sessionStore.exportTicketPdf"
      @request-cancel="handleRequestCancelFromDetail"
    />

    <CancelTicketModal
      :open="cancelTarget !== null"
      :detail="cancelTarget"
      @cancel="cancelTarget = null"
      @confirm="handleConfirmCancel"
    />
  </div>
</template>
