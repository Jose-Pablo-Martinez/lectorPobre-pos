<script setup lang="ts">
/**
 * @file InventoryNotesReportView.vue
 * @description Reporte cronológico independiente de Notas de Entrada (`ENT-`), aislado de
 * `work_sessions` y `session_cuts`, con filtro de fechas (`DateRangePicker`), origen
 * (`manual` / `csv_delta`), vista de detalle y descarga/compartición PDF (`RF-28`, `RF-31`).
 * @satisfies RF-28, RF-31, RC-01, RC-02
 */
import { FileDown, FileText } from '@lucide/vue';
import { computed, ref } from 'vue';
import type { InventoryNote } from '@/core/domain';
import type { InventoryNotePdfDetail } from '@/core/services/inventoryNotePdfBuilder';
import BottomSheet from '@/shared/components/BottomSheet.vue';
import DateRangePicker, { type DateRangeValue } from '@/shared/components/DateRangePicker.vue';
import TouchButton from '@/shared/components/TouchButton.vue';
import TouchSelect from '@/shared/components/TouchSelect.vue';
import { showToast } from '@/shared/composables/useToast';
import { formatLocalDateTime } from '@/shared/utils/formatDate';
import { TOAST_DURATION_SHORT_MS, TOAST_MESSAGES } from '@/shared/utils/toastMessages';
import { NOTE_SOURCE_FILTER_OPTIONS } from '../utils/inventoryFormatters';

type SourceFilterValue = 'all' | 'manual' | 'csv_delta';

interface Props {
  readonly notes: readonly InventoryNote[];
  readonly startDate: string;
  readonly endDate: string;
  readonly loadDetail: (noteId: string) => Promise<InventoryNotePdfDetail | null>;
  readonly sharePdf: (detail: InventoryNotePdfDetail) => Promise<boolean>;
}

const { notes, startDate, endDate, loadDetail, sharePdf } = defineProps<Props>();

const emit = defineEmits<{
  'update:dateRange': [range: DateRangeValue];
}>();

const sourceFilter = ref<SourceFilterValue>('all');
const activeDetail = ref<InventoryNotePdfDetail | null>(null);
const loadingDetail = ref(false);

const hasActiveFilters = computed(
  () => startDate.length > 0 || endDate.length > 0 || sourceFilter.value !== 'all',
);

const filteredNotes = computed(() => {
  if (sourceFilter.value === 'all') {
    return notes;
  }
  return notes.filter((note) => note.source === sourceFilter.value);
});

const sourceLabel = (source: InventoryNote['source']): string =>
  source === 'csv_delta' ? 'Importado desde CSV' : 'Captura manual';

function clearEntryFilters(): void {
  sourceFilter.value = 'all';
  emit('update:dateRange', { startDate: '', endDate: '' });
  showToast(TOAST_MESSAGES.filtersCleared, 'info', TOAST_DURATION_SHORT_MS);
}

async function openDetail(noteId: string): Promise<void> {
  loadingDetail.value = true;
  try {
    activeDetail.value = await loadDetail(noteId);
  } finally {
    loadingDetail.value = false;
  }
}

async function handleShareById(noteId: string): Promise<void> {
  const detail = await loadDetail(noteId);
  if (detail) {
    await sharePdf(detail);
  }
}
</script>

<template>
  <div class="flex flex-col gap-4">
    <section
      aria-label="Filtros de notas de entrada"
      class="flex flex-col gap-3 rounded-2xl border border-border-subtle/50 bg-surface-elevated p-3.5"
    >
      <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <DateRangePicker
          :start-date="startDate"
          :end-date="endDate"
          label="Periodo"
          placeholder="Todas las fechas"
          :disable-past="false"
          @update:range="emit('update:dateRange', $event)"
        />

        <TouchSelect
          :model-value="sourceFilter"
          :options="NOTE_SOURCE_FILTER_OPTIONS"
          label="Origen"
          :searchable="false"
          @update:model-value="sourceFilter = $event as SourceFilterValue"
        />
      </div>

      <div v-if="hasActiveFilters" class="flex justify-end">
        <TouchButton variant="ghost" @click="clearEntryFilters">Limpiar filtros</TouchButton>
      </div>
    </section>

    <div
      v-if="filteredNotes.length === 0"
      class="flex flex-col items-center gap-2 rounded-2xl border border-border-subtle/50 bg-surface-elevated p-8 text-center"
    >
      <FileText class="h-8 w-8 text-ink-muted" aria-hidden="true" />
      <p class="text-sm font-semibold text-ink">Sin notas de entrada registradas</p>
    </div>

    <ul
      v-else
      class="grid grid-cols-1 gap-3 md:grid-cols-2"
      aria-label="Historial de notas de entrada"
    >
      <li
        v-for="note in filteredNotes"
        :key="note.id"
        class="flex flex-col gap-3 rounded-2xl border border-border-subtle/50 bg-surface-elevated p-4"
      >
        <div class="flex items-start justify-between gap-2">
          <div class="min-w-0">
            <h3 class="truncate font-display text-base font-bold tabular-nums text-ink">
              {{ note.folio }}
            </h3>
            <p class="text-xs tabular-nums text-ink-muted">
              {{ formatLocalDateTime(note.createdAt) }}
            </p>
          </div>
          <span
            class="shrink-0 rounded-md border border-border-subtle/60 bg-surface-input px-2 py-0.5 text-[11px] font-semibold text-ink-muted"
          >
            {{ sourceLabel(note.source) }}
          </span>
        </div>

        <p v-if="note.notes" class="text-xs leading-snug text-ink-muted">
          {{ note.notes }}
        </p>

        <div class="flex flex-wrap items-center gap-2 border-t border-border-subtle/35 pt-3">
          <TouchButton
            variant="secondary"
            :loading="loadingDetail"
            @click="openDetail(note.id)"
          >
            Ver detalle
          </TouchButton>
          <TouchButton variant="primary" @click="handleShareById(note.id)">
            <FileDown class="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Compartir PDF</span>
          </TouchButton>
        </div>
      </li>
    </ul>

    <BottomSheet
      :open="activeDetail !== null"
      :title="activeDetail ? `Nota ${activeDetail.note.folio}` : 'Detalle de nota'"
      :description="activeDetail ? formatLocalDateTime(activeDetail.note.createdAt) : undefined"
      placement="center"
      max-width="md"
      @close="activeDetail = null"
    >
      <div v-if="activeDetail" class="flex flex-col gap-3">
        <p v-if="activeDetail.note.notes" class="text-xs text-ink-muted">
          {{ activeDetail.note.notes }}
        </p>

        <ul class="flex flex-col gap-2">
          <li
            v-for="item in activeDetail.items"
            :key="item.id"
            class="flex items-center justify-between gap-2 rounded-xl border border-border-subtle/40 bg-surface-input/60 p-2.5 text-sm"
          >
            <div class="min-w-0 flex-1">
              <p class="truncate font-semibold text-ink">{{ item.productNameSnapshot }}</p>
              <p class="truncate text-xs text-ink-muted">
                {{ item.variantLabelSnapshot }}
                <span v-if="item.skuSnapshot" class="tabular-nums">
                  · {{ item.skuSnapshot }}
                </span>
              </p>
            </div>
            <span class="shrink-0 font-bold tabular-nums text-status-ok">
              +{{ item.quantity }}
            </span>
          </li>
        </ul>

        <div class="grid grid-cols-2 gap-2.5 pt-1">
          <TouchButton variant="secondary" @click="activeDetail = null">Cerrar</TouchButton>
          <TouchButton variant="primary" @click="sharePdf(activeDetail)">
            <FileDown class="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Compartir PDF</span>
          </TouchButton>
        </div>
      </div>
    </BottomSheet>
  </div>
</template>
