<script setup lang="ts">
/**
 * @file PartnersChronologicalReport.vue
 * @description Reporte cronológico unificado e independiente (`RF-31`): combina entradas `ENT-`,
 * remisiones/devoluciones/compras en firme `REM-` y liquidaciones `LIQ-` filtrables por fechas,
 * tipo documental y aliado, con carga puntual por tarjeta y detalle PDF.
 * @satisfies RF-28, RF-29, RF-30, RF-31, RNF-06, RC-01, RC-02
 */
import { FileDown, FileText } from '@lucide/vue';
import { computed, ref } from 'vue';
import type { InventoryNote, PartnerLocation, PartnerSettlement } from '@/core/domain';
import type {
  InventoryNotePdfDetail,
  PartnerSettlementPdfDetail,
} from '@/core/services/inventoryNotePdfBuilder';
import BottomSheet from '@/shared/components/BottomSheet.vue';
import DateRangePicker, { type DateRangeValue } from '@/shared/components/DateRangePicker.vue';
import TouchButton from '@/shared/components/TouchButton.vue';
import TouchSelect, { type TouchSelectOption } from '@/shared/components/TouchSelect.vue';
import { showToast } from '@/shared/composables/useToast';
import { buildUtcDayRangeFromLocalDates, formatLocalDateTime } from '@/shared/utils/formatDate';
import { formatBpsPercent, formatMoney } from '@/shared/utils/formatMoney';
import { TOAST_DURATION_SHORT_MS, TOAST_MESSAGES } from '@/shared/utils/toastMessages';
import {
  CHRONOLOGICAL_TYPE_FILTER_OPTIONS,
  type ChronologicalDocTypeFilter,
  PARTNER_NOTE_TYPE_LABELS,
  PARTNER_PAYMENT_METHOD_LABELS,
  WHOLESALE_PAYMENT_STATUS_LABELS,
} from '../utils/partnerFormatters';

interface ReportEntry {
  readonly id: string;
  readonly kind: 'note' | 'settlement';
  readonly folio: string;
  readonly typeKey: Exclude<ChronologicalDocTypeFilter, 'all'>;
  readonly typeLabel: string;
  readonly partnerId: string | null;
  readonly partnerLabel: string;
  readonly timestampIso: string;
  readonly notes: string | null;
  readonly statusLabel: string | null;
  readonly amountCents: number | null;
}

interface Props {
  readonly notes: readonly InventoryNote[];
  readonly settlements: readonly PartnerSettlement[];
  readonly partners: readonly PartnerLocation[];
  readonly loadNoteDetail: (noteId: string) => Promise<InventoryNotePdfDetail | null>;
  readonly loadSettlementDetail: (settlementId: string) => Promise<PartnerSettlementPdfDetail | null>;
  readonly shareNotePdf: (detail: InventoryNotePdfDetail) => Promise<boolean>;
  readonly shareSettlementPdf: (detail: PartnerSettlementPdfDetail) => Promise<boolean>;
}

const {
  notes,
  settlements,
  partners,
  loadNoteDetail,
  loadSettlementDetail,
  shareNotePdf,
  shareSettlementPdf,
} = defineProps<Props>();

const startDate = ref('');
const endDate = ref('');
const typeFilter = ref<ChronologicalDocTypeFilter>('all');
const partnerFilter = ref('all');
const loadingDetailId = ref<string | null>(null);
const activeNoteDetail = ref<InventoryNotePdfDetail | null>(null);
const activeSettlementDetail = ref<PartnerSettlementPdfDetail | null>(null);

const partnerNameMap = computed(() => {
  const map: Record<string, string> = {};
  for (const partner of partners) {
    map[partner.id] = partner.name;
  }
  return map;
});

const partnerFilterOptions = computed<readonly TouchSelectOption[]>(() => [
  { value: 'all', label: 'Todos los aliados' },
  ...partners.map((partner) => ({ value: partner.id, label: partner.name })),
]);

const hasActiveFilters = computed(
  () =>
    startDate.value.length > 0 ||
    endDate.value.length > 0 ||
    typeFilter.value !== 'all' ||
    partnerFilter.value !== 'all',
);

const unifiedEntries = computed<readonly ReportEntry[]>(() => {
  const noteRows: ReportEntry[] = notes.map((note) => ({
    id: note.id,
    kind: 'note',
    folio: note.folio,
    typeKey: note.noteType,
    typeLabel: PARTNER_NOTE_TYPE_LABELS[note.noteType],
    partnerId: note.partnerId,
    partnerLabel: note.partnerId ? (partnerNameMap.value[note.partnerId] ?? 'Aliado') : 'Taller / Local',
    timestampIso: note.createdAt,
    notes: note.notes,
    statusLabel:
      note.noteType === 'partner_wholesale_out'
        ? WHOLESALE_PAYMENT_STATUS_LABELS[note.paymentStatus]
        : null,
    amountCents: null,
  }));

  const settlementRows: ReportEntry[] = settlements.map((settlement) => ({
    id: settlement.id,
    kind: 'settlement',
    folio: settlement.folio,
    typeKey: 'settlement',
    typeLabel: 'Liquidación de consignación',
    partnerId: settlement.partnerId,
    partnerLabel: partnerNameMap.value[settlement.partnerId] ?? 'Aliado',
    timestampIso: settlement.settledAt,
    notes: settlement.notes,
    statusLabel: PARTNER_PAYMENT_METHOD_LABELS[settlement.paymentMethodCode],
    amountCents: settlement.netPayoutCents,
  }));

  return [...noteRows, ...settlementRows].sort((a, b) =>
    b.timestampIso.localeCompare(a.timestampIso),
  );
});

const filteredEntries = computed(() => {
  const { fromIso, toIso } = buildUtcDayRangeFromLocalDates(startDate.value, endDate.value);
  return unifiedEntries.value.filter((entry) => {
    if (typeFilter.value !== 'all' && entry.typeKey !== typeFilter.value) {
      return false;
    }
    if (partnerFilter.value !== 'all' && entry.partnerId !== partnerFilter.value) {
      return false;
    }
    if (fromIso && entry.timestampIso < fromIso) {
      return false;
    }
    if (toIso && entry.timestampIso > toIso) {
      return false;
    }
    return true;
  });
});

function handleDateRange(range: DateRangeValue): void {
  startDate.value = range.startDate;
  endDate.value = range.endDate;
}

function clearFilters(): void {
  startDate.value = '';
  endDate.value = '';
  typeFilter.value = 'all';
  partnerFilter.value = 'all';
  showToast(TOAST_MESSAGES.filtersCleared, 'info', TOAST_DURATION_SHORT_MS);
}

async function openDetail(entry: ReportEntry): Promise<void> {
  loadingDetailId.value = entry.id;
  try {
    if (entry.kind === 'note') {
      activeNoteDetail.value = await loadNoteDetail(entry.id);
      return;
    }
    activeSettlementDetail.value = await loadSettlementDetail(entry.id);
  } finally {
    loadingDetailId.value = null;
  }
}

async function shareByEntry(entry: ReportEntry): Promise<void> {
  loadingDetailId.value = entry.id;
  try {
    if (entry.kind === 'note') {
      const detail = await loadNoteDetail(entry.id);
      if (detail) {
        await shareNotePdf(detail);
      }
      return;
    }
    const detail = await loadSettlementDetail(entry.id);
    if (detail) {
      await shareSettlementPdf(detail);
    }
  } finally {
    loadingDetailId.value = null;
  }
}
</script>

<template>
  <div class="flex flex-col gap-4">
    <section
      aria-label="Filtros del reporte cronológico"
      class="flex flex-col gap-3 rounded-2xl border border-border-subtle/50 bg-surface-elevated p-3.5"
    >
      <div class="grid grid-cols-1 gap-3 md:grid-cols-3">
        <DateRangePicker
          :start-date="startDate"
          :end-date="endDate"
          label="Periodo"
          placeholder="Todas las fechas"
          :disable-past="false"
          @update:range="handleDateRange"
        />
        <TouchSelect
          :model-value="typeFilter"
          :options="CHRONOLOGICAL_TYPE_FILTER_OPTIONS"
          label="Tipo de documento"
          :searchable="false"
          @update:model-value="typeFilter = $event as ChronologicalDocTypeFilter"
        />
        <TouchSelect
          :model-value="partnerFilter"
          :options="partnerFilterOptions"
          label="Aliado"
          :searchable="true"
          search-placeholder="Buscar aliado"
          @update:model-value="partnerFilter = $event"
        />
      </div>

      <div class="flex items-center justify-between gap-2 text-xs text-ink-muted">
        <span class="font-semibold tabular-nums">
          {{ filteredEntries.length }}
          {{ filteredEntries.length === 1 ? 'documento' : 'documentos' }}
        </span>
        <TouchButton v-if="hasActiveFilters" variant="ghost" @click="clearFilters">
          Limpiar filtros
        </TouchButton>
      </div>
    </section>

    <div class="min-h-44">
      <div
        v-if="filteredEntries.length === 0"
        class="flex flex-col items-center gap-2 rounded-2xl border border-border-subtle/50 bg-surface-elevated p-8 text-center"
      >
        <FileText class="h-8 w-8 text-ink-muted" aria-hidden="true" />
        <p class="text-sm font-semibold text-ink">
          {{
            hasActiveFilters
              ? 'Sin movimientos con los filtros actuales'
              : 'Sin movimientos registrados en el libro independiente'
          }}
        </p>
      </div>

      <ul
        v-else
        class="grid grid-cols-1 gap-3 md:grid-cols-2"
        aria-label="Documentos del reporte cronológico"
      >
        <li
          v-for="entry in filteredEntries"
          :key="`${entry.kind}-${entry.id}`"
          class="flex flex-col gap-2.5 rounded-2xl border border-border-subtle/50 bg-surface-elevated p-4"
        >
          <div class="flex items-start justify-between gap-2">
            <div class="min-w-0">
              <h3 class="truncate font-display text-base font-bold tabular-nums text-ink">
                {{ entry.folio }}
              </h3>
              <p class="truncate text-xs font-semibold text-brand-primary">{{ entry.typeLabel }}</p>
              <p class="truncate text-xs text-ink-muted">
                {{ entry.partnerLabel }} · {{ formatLocalDateTime(entry.timestampIso) }}
              </p>
            </div>

            <div class="flex shrink-0 flex-col items-end gap-1">
              <span
                v-if="entry.amountCents !== null"
                class="text-sm font-bold tabular-nums text-status-ok"
              >
                {{ formatMoney(entry.amountCents) }} MXN
              </span>
              <span
                v-if="entry.statusLabel"
                class="rounded-md border border-border-subtle/60 bg-surface-input px-2 py-0.5 text-[11px] font-semibold text-ink-muted"
              >
                {{ entry.statusLabel }}
              </span>
            </div>
          </div>

          <p v-if="entry.notes" class="text-xs leading-snug text-ink-muted">{{ entry.notes }}</p>

          <div class="flex flex-wrap items-center gap-2 border-t border-border-subtle/35 pt-3">
            <TouchButton
              variant="secondary"
              :loading="loadingDetailId === entry.id"
              @click="openDetail(entry)"
            >
              Ver detalle
            </TouchButton>
            <TouchButton
              variant="primary"
              :loading="loadingDetailId === entry.id"
              @click="shareByEntry(entry)"
            >
              <FileDown class="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Compartir PDF</span>
            </TouchButton>
          </div>
        </li>
      </ul>
    </div>

    <BottomSheet
      :open="activeNoteDetail !== null"
      :title="activeNoteDetail ? `Nota ${activeNoteDetail.note.folio}` : 'Detalle de nota'"
      :description="activeNoteDetail ? formatLocalDateTime(activeNoteDetail.note.createdAt) : undefined"
      placement="center"
      max-width="md"
      @close="activeNoteDetail = null"
    >
      <div v-if="activeNoteDetail" class="flex flex-col gap-3">
        <p v-if="activeNoteDetail.partner" class="text-xs font-semibold text-ink">
          Aliado: {{ activeNoteDetail.partner.name }}
        </p>
        <ul class="flex flex-col gap-2">
          <li
            v-for="item in activeNoteDetail.items"
            :key="item.id"
            class="flex items-center justify-between gap-2 rounded-xl border border-border-subtle/40 bg-surface-input/60 p-2.5 text-sm"
          >
            <div class="min-w-0 flex-1">
              <p class="truncate font-semibold text-ink">{{ item.productNameSnapshot }}</p>
              <p class="truncate text-xs text-ink-muted">{{ item.variantLabelSnapshot }}</p>
            </div>
            <span class="shrink-0 font-bold tabular-nums text-ink">
              {{ item.quantity }} pzas · {{ formatMoney(item.unitPriceCentsSnapshot) }} MXN
            </span>
          </li>
        </ul>
        <div class="grid grid-cols-2 gap-2.5 pt-1">
          <TouchButton variant="secondary" @click="activeNoteDetail = null">Cerrar</TouchButton>
          <TouchButton variant="primary" @click="shareNotePdf(activeNoteDetail)">
            <FileDown class="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Compartir PDF</span>
          </TouchButton>
        </div>
      </div>
    </BottomSheet>

    <BottomSheet
      :open="activeSettlementDetail !== null"
      :title="
        activeSettlementDetail
          ? `Liquidación ${activeSettlementDetail.settlement.folio}`
          : 'Detalle de liquidación'
      "
      :description="
        activeSettlementDetail
          ? formatLocalDateTime(activeSettlementDetail.settlement.settledAt)
          : undefined
      "
      placement="center"
      max-width="md"
      @close="activeSettlementDetail = null"
    >
      <div v-if="activeSettlementDetail" class="flex flex-col gap-3">
        <p class="text-xs font-semibold text-ink">
          Aliado: {{ activeSettlementDetail.partner.name }} · Comisión
          {{ formatBpsPercent(activeSettlementDetail.settlement.appliedPartnerCommissionBps) }}
        </p>
        <ul class="flex flex-col gap-2">
          <li
            v-for="item in activeSettlementDetail.items"
            :key="item.id"
            class="flex items-center justify-between gap-2 rounded-xl border border-border-subtle/40 bg-surface-input/60 p-2.5 text-sm"
          >
            <div class="min-w-0 flex-1">
              <p class="truncate font-semibold text-ink">{{ item.productNameSnapshot }}</p>
              <p class="truncate text-xs text-ink-muted">{{ item.variantLabelSnapshot }}</p>
            </div>
            <span class="shrink-0 font-bold tabular-nums text-ink">
              {{ item.quantitySold }} × {{ formatMoney(item.unitPriceCentsSnapshot) }} MXN
            </span>
          </li>
        </ul>
        <div class="flex flex-col gap-1 rounded-xl border border-border-subtle/50 bg-surface-base/60 p-3 text-xs">
          <div class="flex justify-between">
            <span class="text-ink-muted">Venta bruta</span>
            <span class="tabular-nums text-ink">
              {{ formatMoney(activeSettlementDetail.settlement.grossSalesCents) }} MXN
            </span>
          </div>
          <div class="flex justify-between">
            <span class="text-ink-muted">Comisión aliado</span>
            <span class="tabular-nums text-status-danger">
              -{{ formatMoney(activeSettlementDetail.settlement.partnerCommissionCents) }} MXN
            </span>
          </div>
          <div class="flex justify-between font-bold">
            <span class="text-ink">Pago neto recibido</span>
            <span class="tabular-nums text-brand-primary">
              {{ formatMoney(activeSettlementDetail.settlement.netPayoutCents) }} MXN
            </span>
          </div>
        </div>
        <div class="grid grid-cols-2 gap-2.5 pt-1">
          <TouchButton variant="secondary" @click="activeSettlementDetail = null">Cerrar</TouchButton>
          <TouchButton variant="primary" @click="shareSettlementPdf(activeSettlementDetail)">
            <FileDown class="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Compartir PDF</span>
          </TouchButton>
        </div>
      </div>
    </BottomSheet>
  </div>
</template>
