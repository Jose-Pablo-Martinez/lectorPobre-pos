<script setup lang="ts">
/**
 * @file CsvImportDryRunPanel.vue
 * @description Panel de importación CSV v2 con vista previa **Dry-Run** obligatoria antes de
 * escribir en SQLite (`set` / `delta`), filtros de filas, paginación y renderizado 100 % escapado
 * sin `v-html` (`SEC-04`, `RF-03`, `RNF-08`).
 * @satisfies RF-03, RF-28, RNF-05, RNF-08, RC-01, RC-02
 */
import { FileDown, FileUp } from '@lucide/vue';
import { computed, ref, useId, watch } from 'vue';
import type { CsvImportMode, CsvImportPlan } from '@/core/domain';
import type { PickedTextFile } from '@/core/ports';
import CharCounter from '@/shared/components/CharCounter.vue';
import HelpTipButton from '@/shared/components/HelpTipButton.vue';
import PaginationBar from '@/shared/components/PaginationBar.vue';
import TouchButton from '@/shared/components/TouchButton.vue';
import TouchSelect from '@/shared/components/TouchSelect.vue';
import TouchSwitch from '@/shared/components/TouchSwitch.vue';
import { usePagination } from '@/shared/composables/usePagination';
import { OPERATIONAL_NOTE_MAX_LENGTH } from '@/shared/utils/inputLimits';
import {
  CSV_ACTION_BADGE_CLASSES,
  CSV_ACTION_LABELS,
  CSV_MODE_OPTIONS,
  formatFileSizeKb,
} from '../utils/csvSyncFormatters';

type PreviewFilter = 'all' | 'changes' | 'errors';

const PREVIEW_PAGE_SIZE = 8;

interface Props {
  readonly selectedFile: PickedTextFile | null;
  readonly importMode: CsvImportMode;
  readonly adoptCsvStock: boolean;
  readonly createEntryNote: boolean;
  readonly entryNoteNotes: string;
  readonly plan: CsvImportPlan | null;
  readonly loading?: boolean;
  readonly applying?: boolean;
  readonly canApply?: boolean;
  readonly errorMessage?: string | null;
  readonly isDemoMode?: boolean;
}

const {
  selectedFile,
  importMode,
  adoptCsvStock,
  createEntryNote,
  entryNoteNotes,
  plan,
  loading = false,
  applying = false,
  canApply = false,
  errorMessage = null,
  isDemoMode = false,
} = defineProps<Props>();

const emit = defineEmits<{
  'pick-file': [];
  'download-demo-csv': [];
  'change-mode': [mode: CsvImportMode];
  'update:adoptCsvStock': [value: boolean];
  'update:createEntryNote': [value: boolean];
  'update:entryNoteNotes': [value: string];
  discard: [];
  apply: [];
}>();

const adoptId = useId();
const entrySwitchId = useId();
const entryNoteId = useId();
const rowFilter = ref<PreviewFilter>('all');

const filteredRows = computed(() => {
  const rows = plan?.previewRows ?? [];
  if (rowFilter.value === 'changes') {
    return rows.filter((row) => row.action === 'create_web_sync' || row.action === 'update');
  }
  if (rowFilter.value === 'errors') {
    return rows.filter((row) => row.action === 'error');
  }
  return rows;
});

const pager = usePagination(() => filteredRows.value, PREVIEW_PAGE_SIZE);

watch([rowFilter, () => plan], () => {
  pager.resetPage();
});

const filterTabs: readonly { readonly value: PreviewFilter; readonly label: string }[] = [
  { value: 'all', label: 'Todas' },
  { value: 'changes', label: 'Cambios' },
  { value: 'errors', label: 'Errores' },
];
</script>

<template>
  <section
    aria-label="Importar CSV"
    class="flex flex-col gap-3.5 rounded-2xl border border-border-subtle/50 bg-surface-elevated p-4 text-ink"
  >
    <div class="flex flex-col gap-1">
      <div class="flex items-center gap-2">
        <h3 class="font-display text-base font-bold text-ink">Importar archivo CSV</h3>
        <HelpTipButton
          title="Requisitos del archivo CSV"
          description="El archivo se valida antes de guardar para evitar cambios accidentales."
          :details="[
            'Codificación UTF-8 sin BOM.',
            'Peso máximo: 1 MB.',
            'Hasta 2,000 filas y 15 columnas.',
          ]"
        />
      </div>
      <p class="text-xs text-ink-muted">
        Carga productos desde el catálogo web o ajusta existencias por archivo. Los cambios se
        muestran antes de guardar.
      </p>
    </div>

    <div class="flex flex-col gap-2.5 sm:flex-row sm:items-end">
      <div class="min-w-0 flex-1">
        <div class="mb-1.5 flex items-center gap-1.5">
          <span class="text-xs font-semibold text-ink">Modo de importación</span>
          <HelpTipButton
            title="Modo de importación"
            description="Define cómo interpretar las columnas del archivo CSV entrante."
            :details="[
              'Catálogo web completo: crea productos nuevos y actualiza nombres, precios, existencias, imágenes, categorías, subcategorías y palabras clave.',
              'Sumar o restar piezas (+N / -N): ajusta cantidades por SKU usando diferencias positivas o negativas.',
            ]"
          />
        </div>
        <TouchSelect
          :model-value="importMode"
          :options="CSV_MODE_OPTIONS"
          label="Modo de importación"
          :hide-label="true"
          :searchable="false"
          @update:model-value="emit('change-mode', $event as CsvImportMode)"
        />
      </div>
      <TouchButton
        variant="primary"
        :loading="loading"
        class="w-full shrink-0 sm:w-auto"
        @click="emit('pick-file')"
      >
        <FileUp class="h-4 w-4 shrink-0" aria-hidden="true" />
        <span>Seleccionar CSV</span>
      </TouchButton>
    </div>

    <div
      v-if="isDemoMode && !selectedFile"
      class="flex flex-col gap-2 rounded-xl border border-border-subtle/45 bg-surface-input/55 p-3 sm:flex-row sm:items-center sm:justify-between sm:gap-3"
    >
      <p class="text-xs text-ink-muted">
        Archivo de muestra con 2 actualizaciones y 1 producto nuevo para probar la vista previa.
      </p>
      <TouchButton
        variant="secondary"
        class="w-full shrink-0 whitespace-nowrap sm:w-auto"
        @click="emit('download-demo-csv')"
      >
        <FileDown class="h-4 w-4 shrink-0" aria-hidden="true" />
        <span>Descargar CSV de prueba</span>
      </TouchButton>
    </div>

    <p
      v-if="selectedFile"
      class="rounded-xl border border-border-subtle/45 bg-surface-input/60 px-3 py-2 text-xs text-ink"
    >
      Archivo: <strong class="font-semibold">{{ selectedFile.name }}</strong>
      <span class="ml-1 tabular-nums text-ink-muted">
        ({{ formatFileSizeKb(selectedFile.sizeBytes) }})
      </span>
    </p>

    <p
      v-if="errorMessage"
      role="alert"
      class="rounded-xl border border-status-danger/50 bg-status-danger/10 px-3 py-2 text-xs font-semibold text-status-danger"
    >
      {{ errorMessage }}
    </p>

    <div v-if="importMode === 'set'" class="flex items-center gap-2">
      <div class="min-w-0 flex-1">
        <TouchSwitch
          :id="adoptId"
          :model-value="adoptCsvStock"
          label="Adoptar existencias del CSV"
          @update:model-value="emit('update:adoptCsvStock', $event)"
        />
      </div>
      <HelpTipButton
        title="Adoptar existencias del CSV"
        description="Define si el archivo reemplaza las cantidades locales existentes en el POS."
        :details="[
          'Activado: sobrescribe las existencias locales con la columna stock del CSV.',
          'Desactivado: actualiza nombres, precios, imágenes y taxonomía y crea productos nuevos, conservando las existencias locales actuales.',
        ]"
      />
    </div>

    <div v-else-if="plan?.hasPositiveEntries" class="flex flex-col gap-2.5">
      <div class="flex items-center gap-2">
        <div class="min-w-0 flex-1">
          <TouchSwitch
            :id="entrySwitchId"
            :model-value="createEntryNote"
            label="Generar nota de entrada ENT-"
            @update:model-value="emit('update:createEntryNote', $event)"
          />
        </div>
        <HelpTipButton
          title="Generar nota de entrada ENT-"
          description="Crea automáticamente un comprobante en Inventario → Entradas para respaldar las piezas sumadas por este archivo."
        />
      </div>
      <div v-if="createEntryNote" class="flex flex-col gap-1">
        <div class="flex items-center justify-between text-xs">
          <label :for="entryNoteId" class="font-semibold text-ink">Nota opcional de entrada</label>
          <CharCounter :current="entryNoteNotes.length" :max="OPERATIONAL_NOTE_MAX_LENGTH" />
        </div>
        <input
          :id="entryNoteId"
          :value="entryNoteNotes"
          type="text"
          :maxlength="OPERATIONAL_NOTE_MAX_LENGTH"
          placeholder="Ej. Reposición quincenal desde CSV"
          class="min-h-touch w-full rounded-lg border border-border-subtle/70 bg-surface-input px-3 text-sm text-ink placeholder:text-ink-muted focus:border-brand-primary focus:outline-none"
          @input="emit('update:entryNoteNotes', ($event.target as HTMLInputElement).value)"
        />
      </div>
    </div>

    <template v-if="plan">
      <dl class="grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
        <div class="rounded-xl border border-brand-primary/35 bg-brand-primary/10 px-3 py-2">
          <dt class="text-ink-muted">Nuevos web</dt>
          <dd class="font-display text-base font-bold tabular-nums text-brand-primary">
            {{ plan.createCount }}
          </dd>
        </div>
        <div class="rounded-xl border border-status-ok/35 bg-status-ok/10 px-3 py-2">
          <dt class="text-ink-muted">Actualizar</dt>
          <dd class="font-display text-base font-bold tabular-nums text-status-ok">
            {{ plan.updateCount }}
          </dd>
        </div>
        <div class="rounded-xl border border-border-subtle/50 bg-surface-input/60 px-3 py-2">
          <dt class="text-ink-muted">Sin cambios</dt>
          <dd class="font-display text-base font-bold tabular-nums text-ink">
            {{ plan.unchangedCount }}
          </dd>
        </div>
        <div class="rounded-xl border border-status-danger/40 bg-status-danger/10 px-3 py-2">
          <dt class="text-ink-muted">Errores</dt>
          <dd class="font-display text-base font-bold tabular-nums text-status-danger">
            {{ plan.errorCount }}
          </dd>
        </div>
      </dl>

      <output
        v-if="plan.hasCategoryChanges"
        class="block rounded-xl border border-status-warn/45 bg-status-warn/10 px-3 py-2 text-xs font-medium text-ink"
      >
        Hay cambios de categoría en este archivo. Si se renombraron categorías en la web, conviene
        revisar las promociones por categoría.
      </output>

      <div
        role="tablist"
        aria-label="Filtrar filas del análisis CSV"
        class="grid grid-cols-3 gap-1.5 rounded-xl border border-border-subtle/50 bg-surface-input/55 p-1"
      >
        <button
          v-for="tab in filterTabs"
          :key="tab.value"
          type="button"
          role="tab"
          :aria-selected="rowFilter === tab.value"
          class="min-h-touch rounded-lg px-2 text-xs font-bold transition-colors duration-150 ease-pos"
          :class="
            rowFilter === tab.value
              ? 'bg-brand-primary text-brand-primary-ink'
              : 'text-ink-muted hover:bg-surface-elevated hover:text-ink'
          "
          @click="rowFilter = tab.value"
        >
          {{ tab.label }}
        </button>
      </div>

      <p
        v-if="filteredRows.length === 0"
        class="rounded-xl border border-dashed border-border-subtle/60 p-6 text-center text-xs text-ink-muted"
      >
        Sin filas en esta vista
      </p>

      <ul v-else aria-label="Vista previa de filas CSV" class="flex flex-col gap-2">
        <li
          v-for="row in pager.paginatedItems.value"
          :key="`${row.rowNumber}-${row.action}`"
          class="flex flex-col gap-1 rounded-xl border border-border-subtle/45 bg-surface-base/60 p-3 text-xs"
        >
          <div class="flex flex-wrap items-center justify-between gap-2">
            <span class="min-w-0 truncate font-semibold text-ink">
              #{{ row.rowNumber }} · {{ row.displayName }}
            </span>
            <span
              class="shrink-0 rounded-md border px-2 py-0.5 text-[11px] font-bold"
              :class="CSV_ACTION_BADGE_CLASSES[row.action]"
            >
              {{ CSV_ACTION_LABELS[row.action] }}
            </span>
          </div>
          <p class="break-words text-ink-muted">{{ row.message }}</p>
          <p
            v-if="row.currentStock !== null || row.nextStock !== null"
            class="tabular-nums text-ink-muted"
          >
            Existencias: {{ row.currentStock ?? 0 }} → {{ row.nextStock ?? 0 }}
            <span v-if="row.sku"> · SKU: {{ row.sku }}</span>
          </p>
        </li>
      </ul>

      <PaginationBar
        :current-page="pager.currentPage.value"
        :total-pages="pager.totalPages.value"
        @update:current-page="pager.currentPage.value = $event"
      />

      <div class="grid grid-cols-2 gap-2.5 pt-1">
        <TouchButton variant="secondary" :disabled="applying" @click="emit('discard')">
          Descartar
        </TouchButton>
        <TouchButton
          variant="cta"
          :disabled="!canApply"
          :loading="applying"
          @click="emit('apply')"
        >
          Aplicar cambios
        </TouchButton>
      </div>
    </template>
  </section>
</template>
