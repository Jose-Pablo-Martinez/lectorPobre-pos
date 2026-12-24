/**
 * @file syncStore.ts
 * @description Setup Store Pinia para importación CSV v2 Dry-Run (`set` / `delta` con Nota de
 * Entrada `ENT-` opcional), exportación `P6.5-C` exclusiva de `web_sync` y bitácora `sync_logs`.
 * @satisfies RF-03, RF-04, RF-28, RNF-03, RNF-05, RNF-08
 */
import { defineStore } from 'pinia';
import { computed, ref, shallowRef } from 'vue';
import {
  type CsvImportMode,
  type CsvImportPlan,
  isAppError,
} from '@/core/domain';
import type { PickedTextFile } from '@/core/ports';
import {
  buildCsvDeltaImportPlan,
  buildCsvSetImportPlan,
  parseIncomingCsv,
  serializeP65cExportCsv,
} from '@/core/services/csvCodec';
import type { SyncLogRecord } from '@/database/repositories/syncRepository';
import { getAppServices } from '@/platform/appServices';
import { showToast } from '@/shared/composables/useToast';
import { getUserErrorMessage } from '@/shared/utils/errorMessages';
import { TOAST_DURATION_SHORT_MS, TOAST_MESSAGES } from '@/shared/utils/toastMessages';
import { UI_VALIDATION_MESSAGES } from '@/shared/utils/validationMessages';
import { buildP65cExportFilename, detectCsvModeFromHeaders } from '../utils/csvSyncFormatters';

async function computeImportDryRun(
  file: PickedTextFile,
  options: { readonly modeOverride?: CsvImportMode; readonly adoptCsvStock: boolean },
): Promise<{ readonly mode: CsvImportMode; readonly plan: CsvImportPlan }> {
  const { repos } = getAppServices();
  const parsed = parseIncomingCsv(file.content, file.sizeBytes);
  const mode = options.modeOverride ?? detectCsvModeFromHeaders(parsed.headers);
  const existing = await repos.sync.listExistingCatalogForCsv();
  const plan =
    mode === 'delta'
      ? buildCsvDeltaImportPlan(parsed, existing)
      : buildCsvSetImportPlan(parsed, existing, { adoptCsvStock: options.adoptCsvStock });
  return { mode, plan };
}

function hasApplicableChanges(plan: CsvImportPlan | null): boolean {
  return plan !== null && (plan.createCount > 0 || plan.updateCount > 0);
}

export const useSyncStore = defineStore('csv-sync', () => {
  const exportableCount = ref(0);
  const recentLogs = shallowRef<readonly SyncLogRecord[]>([]);
  const selectedFile = shallowRef<PickedTextFile | null>(null);
  const importMode = ref<CsvImportMode>('set');
  const adoptCsvStock = ref(true);
  const createEntryNote = ref(true);
  const entryNoteNotes = ref('');
  const dryRunPlan = shallowRef<CsvImportPlan | null>(null);
  const loading = ref(false);
  const applying = ref(false);
  const exporting = ref(false);
  const errorMessage = ref<string | null>(null);

  const canApplyDryRun = computed(() => hasApplicableChanges(dryRunPlan.value));

  async function loadSyncOverview(): Promise<void> {
    loading.value = true;
    errorMessage.value = null;
    try {
      const { repos } = getAppServices();
      const [exportable, logs] = await Promise.all([
        repos.sync.findWebExportableVariants(),
        repos.sync.listSyncLogs(50),
      ]);
      exportableCount.value = exportable.length;
      recentLogs.value = logs;
    } catch (error) {
      const message = getUserErrorMessage(error);
      errorMessage.value = message;
      showToast(message, 'error');
    } finally {
      loading.value = false;
    }
  }

  async function analyzeSelectedFile(overrideMode?: CsvImportMode): Promise<boolean> {
    if (!selectedFile.value) {
      return false;
    }
    loading.value = true;
    errorMessage.value = null;
    try {
      const result = await computeImportDryRun(selectedFile.value, {
        modeOverride: overrideMode,
        adoptCsvStock: adoptCsvStock.value,
      });
      importMode.value = result.mode;
      dryRunPlan.value = result.plan;
      return true;
    } catch (error) {
      dryRunPlan.value = null;
      const message = getUserErrorMessage(error);
      errorMessage.value = message;
      showToast(message, 'error');
      return false;
    } finally {
      loading.value = false;
    }
  }

  async function pickAndAnalyzeCsv(): Promise<boolean> {
    errorMessage.value = null;
    try {
      const file = await getAppServices().fileTransfer.pickCsvFile();
      if (!file) {
        return false;
      }
      selectedFile.value = file;
      return await analyzeSelectedFile();
    } catch (error) {
      const message = getUserErrorMessage(error);
      errorMessage.value = message;
      showToast(message, 'error');
      return false;
    }
  }

  async function setImportMode(mode: CsvImportMode): Promise<void> {
    importMode.value = mode;
    if (selectedFile.value) {
      await analyzeSelectedFile(mode);
    }
  }

  async function setAdoptCsvStock(adopt: boolean): Promise<void> {
    adoptCsvStock.value = adopt;
    if (selectedFile.value && importMode.value === 'set') {
      await analyzeSelectedFile('set');
    }
  }

  function clearSelectedImport(): void {
    selectedFile.value = null;
    dryRunPlan.value = null;
    entryNoteNotes.value = '';
    errorMessage.value = null;
  }

  async function applyDryRunPlan(): Promise<SyncLogRecord | null> {
    const plan = dryRunPlan.value;
    const file = selectedFile.value;
    if (!plan || !file || !hasApplicableChanges(plan)) {
      errorMessage.value = UI_VALIDATION_MESSAGES.noCsvChangesToApply;
      showToast(UI_VALIDATION_MESSAGES.noCsvChangesToApply, 'warning');
      return null;
    }
    applying.value = true;
    errorMessage.value = null;
    try {
      const { repos } = getAppServices();
      const log =
        plan.mode === 'delta'
          ? (
              await repos.sync.applyCsvDeltaPlan(plan, {
                fileName: file.name,
                createEntryNote: createEntryNote.value && plan.hasPositiveEntries,
                entryNoteNotes: entryNoteNotes.value.trim() || null,
              })
            ).syncLog
          : await repos.sync.applyCsvSetPlan(plan, {
              fileName: file.name,
              adoptCsvStock: adoptCsvStock.value,
            });
      clearSelectedImport();
      await loadSyncOverview();
      showToast(TOAST_MESSAGES.csvImportApplied, 'success', TOAST_DURATION_SHORT_MS);
      return log;
    } catch (error) {
      const message = getUserErrorMessage(error);
      errorMessage.value = message;
      showToast(message, 'error');
      return null;
    } finally {
      applying.value = false;
    }
  }

  async function exportWebCatalogCsv(): Promise<boolean> {
    exporting.value = true;
    errorMessage.value = null;
    try {
      const { repos, fileTransfer, clock } = getAppServices();
      const sources = await repos.sync.findWebExportableVariants();
      if (sources.length === 0) {
        showToast(UI_VALIDATION_MESSAGES.noExportableWebVariants, 'info');
        return false;
      }
      const csvContent = serializeP65cExportCsv(sources);
      const fileName = buildP65cExportFilename(clock.nowIso());
      await fileTransfer.saveAndShareCsv(fileName, csvContent);
      await repos.sync.recordExportSyncLog({
        fileName,
        exportedRowsCount: sources.length,
      });
      await loadSyncOverview();
      showToast(TOAST_MESSAGES.csvExportShared, 'success', TOAST_DURATION_SHORT_MS);
      return true;
    } catch (error) {
      if (isAppError(error) && error.code === 'FILE_TRANSFER_CANCELLED') {
        return false;
      }
      const message = getUserErrorMessage(error);
      errorMessage.value = message;
      showToast(message, 'error');
      return false;
    } finally {
      exporting.value = false;
    }
  }

  return {
    exportableCount,
    recentLogs,
    selectedFile,
    importMode,
    adoptCsvStock,
    createEntryNote,
    entryNoteNotes,
    dryRunPlan,
    loading,
    applying,
    exporting,
    errorMessage,
    canApplyDryRun,
    loadSyncOverview,
    pickAndAnalyzeCsv,
    analyzeSelectedFile,
    setImportMode,
    setAdoptCsvStock,
    clearSelectedImport,
    applyDryRunPlan,
    exportWebCatalogCsv,
  };
});
