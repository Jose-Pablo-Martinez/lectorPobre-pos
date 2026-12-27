<script setup lang="ts">
/**
 * @file CsvSyncView.vue
 * @description Vista principal del módulo Archivos CSV (`/csv-sync`): alterna entre
 * **Importar CSV** (*Dry-Run* `set` / `delta`) y **Exportar P6.5-C** en móvil/tableta vertical,
 * y muestra ambas columnas en `>= 1024 px`. Incluye `ThumbnailCacheCard` para sincronización
 * manual y monitoreo de miniaturas offline (`RNF-03`).
 * @satisfies RF-03, RF-04, RNF-03, RNF-05, RNF-08, RC-01, RC-02
 */
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { getAppServices, hasAppServices, subscribeAppServices } from '@/platform/appServices';
import { useViewportLayout } from '@/shared/composables/useViewportLayout';
import CsvExportPanel from '../components/CsvExportPanel.vue';
import CsvImportDryRunPanel from '../components/CsvImportDryRunPanel.vue';
import ThumbnailCacheCard from '../components/ThumbnailCacheCard.vue';
import { useSyncStore } from '../store/syncStore';
import type { ThumbnailDownloadFailure } from '../utils/thumbnailCacheRunner';

type CsvTab = 'import' | 'export';

const syncStore = useSyncStore();
const { usesSplitView } = useViewportLayout();
const activeTab = ref<CsvTab>('import');
const isDemoMode = ref(hasAppServices() && getAppServices().dbMode === 'demo');

const unsubscribeServices = subscribeAppServices((next) => {
  isDemoMode.value = next?.dbMode === 'demo';
});

onBeforeUnmount(() => {
  unsubscribeServices();
});

function handleDownloadDemoCsv(): void {
  void syncStore.downloadDemoSampleCsv();
}

const thumbnailCardProps = computed(() => ({
  pendingCount: syncStore.pendingThumbnailsCount,
  pendingParentsCount: syncStore.pendingParentThumbnailsCount,
  pendingVariantsCount: syncStore.pendingVariantThumbnailsCount,
  syncing: syncStore.syncingThumbnails,
  retryingId: syncStore.retryingThumbnailId,
  progress: syncStore.thumbnailProgress,
  failures: syncStore.thumbnailFailures,
  lastSummary: syncStore.lastThumbnailSummary,
}));

function handleSyncThumbnails(onlyRetryable?: boolean): void {
  void syncStore.syncPendingThumbnails({ onlyRetryable });
}

function handleRetryThumbnail(failure: ThumbnailDownloadFailure): void {
  void syncStore.retrySingleThumbnail(failure);
}

function handleCopyThumbnailFailures(): void {
  void syncStore.copyThumbnailFailuresReport();
}

onMounted(async () => {
  if (!hasAppServices()) {
    return;
  }
  await syncStore.loadSyncOverview();
});
</script>

<template>
  <div class="flex flex-col gap-4 pb-6">
    <header class="min-w-0">
      <h2 class="truncate font-display text-lg font-bold text-ink">Archivos CSV</h2>
      <p class="truncate text-xs text-ink-muted">
        Sincronización desacoplada P6.5-C (set / delta) con vista previa Dry-Run
      </p>
    </header>

    <div
      v-if="!usesSplitView"
      role="tablist"
      aria-label="Secciones de archivos CSV"
      class="grid grid-cols-2 gap-2 rounded-xl border border-border-subtle/50 bg-surface-elevated p-1.5"
    >
      <button
        type="button"
        role="tab"
        :aria-selected="activeTab === 'import'"
        class="min-h-touch rounded-lg px-3 text-sm font-bold transition-colors duration-150 ease-pos"
        :class="
          activeTab === 'import'
            ? 'bg-brand-primary text-brand-primary-ink'
            : 'text-ink-muted hover:bg-surface-input hover:text-ink'
        "
        @click="activeTab = 'import'"
      >
        Importar CSV
      </button>
      <button
        type="button"
        role="tab"
        :aria-selected="activeTab === 'export'"
        class="min-h-touch rounded-lg px-3 text-sm font-bold transition-colors duration-150 ease-pos"
        :class="
          activeTab === 'export'
            ? 'bg-brand-primary text-brand-primary-ink'
            : 'text-ink-muted hover:bg-surface-input hover:text-ink'
        "
        @click="activeTab = 'export'"
      >
        Exportar P6.5-C
      </button>
    </div>

    <div :class="usesSplitView ? 'grid grid-cols-12 items-start gap-4' : 'flex flex-col gap-4'">
      <div
        v-if="usesSplitView || activeTab === 'import'"
        :class="usesSplitView ? 'col-span-7 flex min-w-0 flex-col gap-4' : 'flex min-w-0 flex-col gap-4'"
      >
        <CsvImportDryRunPanel
          :selected-file="syncStore.selectedFile"
          :import-mode="syncStore.importMode"
          :adopt-csv-stock="syncStore.adoptCsvStock"
          :create-entry-note="syncStore.createEntryNote"
          :entry-note-notes="syncStore.entryNoteNotes"
          :plan="syncStore.dryRunPlan"
          :loading="syncStore.loading"
          :applying="syncStore.applying"
          :can-apply="syncStore.canApplyDryRun"
          :error-message="syncStore.errorMessage"
          :is-demo-mode="isDemoMode"
          @pick-file="syncStore.pickAndAnalyzeCsv"
          @download-demo-csv="handleDownloadDemoCsv"
          @change-mode="syncStore.setImportMode"
          @update:adopt-csv-stock="syncStore.setAdoptCsvStock"
          @update:create-entry-note="syncStore.createEntryNote = $event"
          @update:entry-note-notes="syncStore.entryNoteNotes = $event"
          @discard="syncStore.clearSelectedImport"
          @apply="syncStore.applyDryRunPlan"
        />

        <ThumbnailCacheCard
          v-if="!usesSplitView"
          v-bind="thumbnailCardProps"
          @sync="handleSyncThumbnails"
          @retry-item="handleRetryThumbnail"
          @copy-failures="handleCopyThumbnailFailures"
        />
      </div>

      <div
        v-if="usesSplitView || activeTab === 'export'"
        :class="usesSplitView ? 'col-span-5 flex min-w-0 flex-col gap-4' : 'flex min-w-0 flex-col gap-4'"
      >
        <CsvExportPanel
          :exportable-count="syncStore.exportableCount"
          :recent-logs="syncStore.recentLogs"
          :exporting="syncStore.exporting"
          @export="syncStore.exportWebCatalogCsv"
        />

        <ThumbnailCacheCard
          v-if="usesSplitView"
          v-bind="thumbnailCardProps"
          @sync="handleSyncThumbnails"
          @retry-item="handleRetryThumbnail"
          @copy-failures="handleCopyThumbnailFailures"
        />
      </div>
    </div>
  </div>
</template>
