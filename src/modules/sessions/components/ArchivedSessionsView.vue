<script setup lang="ts">
/**
 * @file ArchivedSessionsView.vue
 * @description Historial de sesiones cerradas (`>= 60 días`) con navegación MD3 **Maestro ↔ Detalle**
 * en móvil/tableta vertical (con soporte botón Atrás Android) y *Split View* en `>= 1024 px`.
 * Permite regenerar Ticket PDF (`RF-22`) y purgar sesiones con doble verificación si siguen dentro
 * del periodo de retención vigente (`RF-23`, `RC-03`).
 * @satisfies RF-21, RF-22, RF-23, RC-01, RC-02, RC-03
 */
import { ArrowLeft, CalendarClock } from '@lucide/vue';
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import type { TicketDetail, WorkSession } from '@/core/domain';
import ConfirmModal from '@/shared/components/ConfirmModal.vue';
import PaginationBar from '@/shared/components/PaginationBar.vue';
import TouchButton from '@/shared/components/TouchButton.vue';
import { registerOverlayCloser, unregisterOverlayCloser } from '@/shared/composables/useModalStack';
import { usePagination } from '@/shared/composables/usePagination';
import { useViewportLayout } from '@/shared/composables/useViewportLayout';
import { formatLocalDate, formatLocalDateTime } from '@/shared/utils/formatDate';
import { formatMoney } from '@/shared/utils/formatMoney';
import type { ArchivedSessionHydratedDetail } from '../store/sessionStore';
import {
  SESSION_PAYMENT_METHOD_LABELS,
  SESSION_TYPE_LABELS,
  getRemainingRetentionDays,
  isWithinRetentionPeriod,
} from '../utils/sessionFormatters';
import ActiveSessionTicketsList from './ActiveSessionTicketsList.vue';

const ARCHIVE_PAGE_SIZE = 6;

interface Props {
  readonly sessions: readonly WorkSession[];
  readonly selectedDetail: ArchivedSessionHydratedDetail | null;
  readonly nowIso: string;
  readonly saving?: boolean;
}

const { sessions, selectedDetail, nowIso, saving = false } = defineProps<Props>();

const emit = defineEmits<{
  'select-session': [sessionId: string];
  'view-ticket': [detail: TicketDetail];
  'share-pdf': [ticketId: string];
  purge: [sessionId: string];
}>();

const { usesSplitView } = useViewportLayout();
const pager = usePagination(() => sessions, ARCHIVE_PAGE_SIZE);
const mobileDetailOpen = ref(false);
const purgeTarget = ref<WorkSession | null>(null);
let detailOverlayId: number | null = null;

const showListPane = computed(() => usesSplitView.value || !mobileDetailOpen.value);
const showDetailPane = computed(() => usesSplitView.value || mobileDetailOpen.value);

const isPurgeTargetProtected = computed(() =>
  purgeTarget.value ? isWithinRetentionPeriod(purgeTarget.value.retentionExpiresAt, nowIso) : false,
);

const purgeModalTitle = computed(() =>
  purgeTarget.value ? `¿Eliminar la sesión "${purgeTarget.value.name}"?` : 'Eliminar sesión',
);

function releaseDetailOverlay(): void {
  if (detailOverlayId !== null) {
    unregisterOverlayCloser(detailOverlayId);
    detailOverlayId = null;
  }
}

function closeMobileDetail(): void {
  mobileDetailOpen.value = false;
  releaseDetailOverlay();
}

watch([mobileDetailOpen, usesSplitView], ([isOpen, isSplit]) => {
  if (isSplit && isOpen) {
    closeMobileDetail();
    return;
  }
  if (isOpen && !isSplit && detailOverlayId === null) {
    detailOverlayId = registerOverlayCloser(closeMobileDetail);
    return;
  }
  if (!isOpen) {
    releaseDetailOverlay();
  }
});

onBeforeUnmount(releaseDetailOverlay);

function handleSelect(sessionId: string): void {
  emit('select-session', sessionId);
  if (!usesSplitView.value) {
    mobileDetailOpen.value = true;
  }
}

function confirmPurge(): void {
  if (!purgeTarget.value) {
    return;
  }
  const targetId = purgeTarget.value.id;
  purgeTarget.value = null;
  closeMobileDetail();
  emit('purge', targetId);
}
</script>

<template>
  <div :class="usesSplitView ? 'grid grid-cols-12 items-start gap-4' : 'flex flex-col gap-3'">
    <aside
      v-if="showListPane"
      aria-label="Sesiones archivadas"
      class="flex flex-col gap-3"
      :class="usesSplitView ? 'col-span-5' : ''"
    >
      <div
        v-if="sessions.length === 0"
        class="flex flex-col items-center gap-2 rounded-2xl border border-border-subtle/50 bg-surface-elevated p-8 text-center"
      >
        <CalendarClock class="h-8 w-8 text-ink-muted" aria-hidden="true" />
        <p class="text-sm font-semibold text-ink">Sin sesiones archivadas</p>
      </div>

      <template v-else>
        <ul aria-label="Listado de sesiones archivadas" class="flex flex-col gap-2.5">
          <li v-for="session in pager.paginatedItems.value" :key="session.id">
            <button
              type="button"
              :aria-pressed="selectedDetail?.session.id === session.id"
              class="flex min-h-touch w-full flex-col gap-1.5 rounded-2xl border p-3.5 text-left transition-colors duration-150 ease-pos"
              :class="
                selectedDetail?.session.id === session.id
                  ? 'border-2 border-brand-primary bg-brand-primary/10'
                  : 'border-border-subtle/50 bg-surface-elevated hover:border-brand-primary/60'
              "
              @click="handleSelect(session.id)"
            >
              <div class="flex items-start justify-between gap-2">
                <p class="truncate font-display text-base font-bold text-ink">
                  {{ session.name }}
                </p>
                <span
                  class="shrink-0 rounded-md border px-2 py-0.5 text-[11px] font-bold"
                  :class="
                    isWithinRetentionPeriod(session.retentionExpiresAt, nowIso)
                      ? 'border-brand-primary/40 bg-brand-primary/10 text-brand-primary'
                      : 'border-status-warn/40 bg-status-warn/15 text-status-warn'
                  "
                >
                  {{
                    isWithinRetentionPeriod(session.retentionExpiresAt, nowIso)
                      ? `${getRemainingRetentionDays(session.retentionExpiresAt, nowIso)} d`
                      : 'Expirada'
                  }}
                </span>
              </div>
              <p class="text-xs tabular-nums text-ink-muted">
                {{ SESSION_TYPE_LABELS[session.sessionType] }} · Cierre:
                {{ formatLocalDateTime(session.closedAt) }}
              </p>
            </button>
          </li>
        </ul>

        <PaginationBar
          :current-page="pager.currentPage.value"
          :total-pages="pager.totalPages.value"
          @update:current-page="pager.currentPage.value = $event"
        />
      </template>
    </aside>

    <div
      v-if="showDetailPane"
      class="flex flex-col gap-3"
      :class="usesSplitView ? 'col-span-7' : ''"
    >
      <TouchButton
        v-if="!usesSplitView"
        variant="ghost"
        class="self-start"
        @click="closeMobileDetail"
      >
        <ArrowLeft class="h-4 w-4 shrink-0" aria-hidden="true" />
        <span>Volver al historial</span>
      </TouchButton>

      <section
        v-if="selectedDetail"
        class="flex flex-col gap-4 rounded-2xl border border-border-subtle/50 bg-surface-elevated p-4"
      >
        <header class="flex flex-col gap-2 border-b border-border-subtle/35 pb-3 sm:flex-row sm:items-start sm:justify-between">
          <div class="min-w-0">
            <h3 class="truncate font-display text-lg font-bold text-ink">
              {{ selectedDetail.session.name }}
            </h3>
            <p class="text-xs tabular-nums text-ink-muted">
              {{ SESSION_TYPE_LABELS[selectedDetail.session.sessionType] }} · Cierre:
              {{ formatLocalDateTime(selectedDetail.session.closedAt) }}
            </p>
            <p class="text-xs tabular-nums text-ink-muted">
              Retención hasta: {{ formatLocalDate(selectedDetail.session.retentionExpiresAt) }}
            </p>
          </div>
          <TouchButton
            variant="danger-subtle"
            :disabled="saving"
            class="shrink-0"
            @click="purgeTarget = selectedDetail.session"
          >
            Eliminar sesión
          </TouchButton>
        </header>

        <dl
          v-if="selectedDetail.cut"
          class="grid grid-cols-2 gap-2.5 rounded-xl border border-border-subtle/50 bg-surface-input/55 p-3 text-xs sm:grid-cols-3"
        >
          <div class="flex flex-col gap-0.5">
            <dt class="text-ink-muted">Efectivo físico</dt>
            <dd class="font-bold tabular-nums text-ink">
              {{ formatMoney(selectedDetail.cut.physicalCashGrossCents) }} MXN
            </dd>
          </div>
          <div class="flex flex-col gap-0.5">
            <dt class="text-ink-muted">Ingreso bruto</dt>
            <dd class="font-bold tabular-nums text-ink">
              {{ formatMoney(selectedDetail.cut.totalAllMethodsGrossCents) }} MXN
            </dd>
          </div>
          <div class="flex flex-col gap-0.5">
            <dt class="text-ink-muted">Ganancia neta</dt>
            <dd class="font-bold tabular-nums text-status-ok">
              {{ formatMoney(selectedDetail.cut.netProfitCents) }} MXN
            </dd>
          </div>
          <div class="flex flex-col gap-0.5">
            <dt class="text-ink-muted">Fondo inicial</dt>
            <dd class="tabular-nums text-ink">
              {{ formatMoney(selectedDetail.cut.openingCashFloatCents) }} MXN
            </dd>
          </div>
          <div class="flex flex-col gap-0.5">
            <dt class="text-ink-muted">Comisiones</dt>
            <dd class="tabular-nums text-status-danger">
              -{{ formatMoney(selectedDetail.cut.totalCommissionCents) }} MXN
            </dd>
          </div>
          <div class="flex flex-col gap-0.5">
            <dt class="text-ink-muted">Tickets</dt>
            <dd class="tabular-nums text-ink">
              {{ selectedDetail.cut.confirmedTicketsCount }} ok /
              {{ selectedDetail.cut.cancelledTicketsCount }} canc.
            </dd>
          </div>
        </dl>

        <ul
          v-if="selectedDetail.breakdowns.length > 0"
          aria-label="Desglose histórico por método"
          class="grid grid-cols-1 gap-2 sm:grid-cols-3"
        >
          <li
            v-for="row in selectedDetail.breakdowns"
            :key="row.paymentMethodCode"
            class="rounded-xl border border-border-subtle/40 bg-surface-base/60 px-3 py-2 text-xs"
          >
            <p class="font-bold text-ink">
              {{ SESSION_PAYMENT_METHOD_LABELS[row.paymentMethodCode] }}
            </p>
            <p class="tabular-nums text-ink-muted">{{ formatMoney(row.grossCents) }} MXN</p>
          </li>
        </ul>

        <ActiveSessionTicketsList
          :tickets="selectedDetail.tickets"
          :allow-cancel="false"
          empty-message="Sin tickets históricos en esta sesión"
          @view-detail="emit('view-ticket', $event)"
          @share-pdf="emit('share-pdf', $event)"
        />
      </section>

      <div
        v-else
        class="rounded-2xl border border-dashed border-border-subtle/60 bg-surface-elevated p-8 text-center text-sm text-ink-muted"
      >
        Sin sesión seleccionada
      </div>
    </div>

    <ConfirmModal
      :open="purgeTarget !== null"
      :title="purgeModalTitle"
      :message="
        isPurgeTargetProtected
          ? 'Esta sesión aún está dentro del periodo de retención de 60 días. Se borrarán sus tickets y corte, conservando inventario, aliados y promociones.'
          : 'Se borrarán los tickets y el corte de esta sesión archivada, conservando inventario, aliados y promociones.'
      "
      confirm-label="Eliminar sesión"
      cancel-label="Cancelar"
      variant="danger"
      :require-double-confirm="isPurgeTargetProtected"
      double-confirm-label="Confirmar borrado anticipado irreversible"
      @cancel="purgeTarget = null"
      @confirm="confirmPurge"
    />
  </div>
</template>
