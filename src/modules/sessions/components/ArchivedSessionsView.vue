<script setup lang="ts">
/**
 * @file ArchivedSessionsView.vue
 * @description Historial paginado de sesiones cerradas (`>= 60 días`) con buscador por
 * nombre/ubicación, filtro por tipo de evento, navegación MD3 **Maestro ↔ Detalle** en móvil y
 * *Split View* con autoselección del corte más reciente en `>= 1024 px`.
 * @satisfies RF-21, RF-22, RF-23, RC-01, RC-02, RC-03
 */
import { ArrowLeft, CalendarClock, Search } from '@lucide/vue';
import { computed, onBeforeUnmount, ref, useId, watch } from 'vue';
import type { TicketDetail, WorkSession } from '@/core/domain';
import { normalizeText } from '@/core/services/textNormalizer';
import CloseButton from '@/shared/components/CloseButton.vue';
import ConfirmModal from '@/shared/components/ConfirmModal.vue';
import PaginationBar from '@/shared/components/PaginationBar.vue';
import TouchButton from '@/shared/components/TouchButton.vue';
import TouchSelect from '@/shared/components/TouchSelect.vue';
import { registerOverlayCloser, unregisterOverlayCloser } from '@/shared/composables/useModalStack';
import { usePagination } from '@/shared/composables/usePagination';
import { useViewportLayout } from '@/shared/composables/useViewportLayout';
import { formatLocalDateTime } from '@/shared/utils/formatDate';
import type { ArchivedSessionHydratedDetail } from '../store/sessionStore';
import {
  SESSION_TYPE_FILTER_OPTIONS,
  SESSION_TYPE_LABELS,
  getRemainingRetentionDays,
  isWithinRetentionPeriod,
} from '../utils/sessionFormatters';
import ArchivedSessionDetailPane from './ArchivedSessionDetailPane.vue';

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

const searchInputId = useId();
const { usesSplitView } = useViewportLayout();
const searchQuery = ref('');
const typeFilter = ref('all');
const mobileDetailOpen = ref(false);
const purgeTarget = ref<WorkSession | null>(null);
let detailOverlayId: number | null = null;

const filteredSessions = computed(() => {
  const needle = normalizeText(searchQuery.value);
  return sessions.filter((session) => {
    if (typeFilter.value !== 'all' && session.sessionType !== typeFilter.value) {
      return false;
    }
    if (!needle) {
      return true;
    }
    const haystack = normalizeText(`${session.name} ${session.location ?? ''}`);
    return haystack.includes(needle);
  });
});

const pager = usePagination(() => filteredSessions.value, ARCHIVE_PAGE_SIZE);

const showListPane = computed(() => usesSplitView.value || !mobileDetailOpen.value);
const showDetailPane = computed(() => usesSplitView.value || mobileDetailOpen.value);

const isPurgeTargetProtected = computed(() =>
  purgeTarget.value ? isWithinRetentionPeriod(purgeTarget.value.retentionExpiresAt, nowIso) : false,
);

const purgeModalTitle = computed(() =>
  purgeTarget.value ? `¿Eliminar la sesión "${purgeTarget.value.name}"?` : 'Eliminar sesión',
);

const hasActiveFilters = computed(
  () => searchQuery.value.trim().length > 0 || typeFilter.value !== 'all',
);

watch([searchQuery, typeFilter], () => {
  pager.resetPage();
});

watch(
  [filteredSessions, usesSplitView, () => selectedDetail?.session.id ?? null],
  ([list, isSplit, selectedId]) => {
    if (!isSplit || list.length === 0) {
      return;
    }
    const stillVisible = selectedId !== null && list.some((item) => item.id === selectedId);
    if (!stillVisible) {
      emit('select-session', list[0]!.id);
    }
  },
  { immediate: true },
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
      <div v-if="sessions.length > 0" class="flex flex-col gap-2">
        <div class="relative flex items-center">
          <Search
            class="pointer-events-none absolute left-3 h-4 w-4 text-ink-muted"
            aria-hidden="true"
          />
          <label :for="searchInputId" class="sr-only">Buscar corte por nombre o ubicación</label>
          <input
            :id="searchInputId"
            v-model="searchQuery"
            type="text"
            placeholder="Buscar por nombre o ubicación"
            class="min-h-touch w-full rounded-xl border border-border-subtle/70 bg-surface-elevated pl-9 pr-12 text-sm text-ink placeholder:text-ink-muted focus:border-brand-primary focus:outline-none"
          />
          <CloseButton
            v-if="searchQuery.length > 0"
            label="Limpiar búsqueda de historial"
            icon-size="sm"
            class="absolute right-0.5"
            @click="searchQuery = ''"
          />
        </div>

        <TouchSelect
          :model-value="typeFilter"
          :options="SESSION_TYPE_FILTER_OPTIONS"
          label="Filtrar por evento"
          :searchable="false"
          @update:model-value="typeFilter = $event"
        />
      </div>

      <div
        v-if="filteredSessions.length === 0"
        class="flex flex-col items-center gap-2 rounded-2xl border border-border-subtle/50 bg-surface-elevated p-8 text-center"
      >
        <CalendarClock class="h-8 w-8 text-ink-muted" aria-hidden="true" />
        <p class="text-sm font-semibold text-ink">
          {{
            hasActiveFilters
              ? 'Sin cortes que coincidan con los filtros'
              : 'Sin sesiones archivadas'
          }}
        </p>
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

      <ArchivedSessionDetailPane
        v-if="selectedDetail"
        :detail="selectedDetail"
        :uses-split-view="usesSplitView"
        :saving="saving"
        @view-ticket="emit('view-ticket', $event)"
        @share-pdf="emit('share-pdf', $event)"
        @request-purge="purgeTarget = $event"
      />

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
