/**
 * @file syncStore.ts
 * @description Setup Store Pinia para importación CSV v2 Dry-Run (`set` / `delta` con Nota de
 * Entrada `ENT-` opcional), exportación `P6.5-C` exclusiva de `web_sync`, cola post-commit no
 * bloqueante de miniaturas offline (`RNF-03`) y bitácora `sync_logs`.
 * @satisfies RF-03, RF-04, RF-28, RNF-03, RNF-05, RNF-08
 */
import { defineStore } from 'pinia';
import { computed, ref, shallowRef } from 'vue';
import { type CsvImportMode, type CsvImportPlan, isAppError } from '@/core/domain';
import type { PickedTextFile } from '@/core/ports';
import {
  buildCsvDeltaImportPlan,
  buildCsvSetImportPlan,
  parseIncomingCsv,
  serializeP65cExportCsv,
} from '@/core/services/csvCodec';
import type {
  PendingThumbnailTarget,
  SyncLogRecord,
} from '@/database/repositories/syncRepository';
import { getAppServices, hasAppServices } from '@/platform/appServices';
import { showToast } from '@/shared/composables/useToast';
import { getUserErrorMessage } from '@/shared/utils/errorMessages';
import { TOAST_DURATION_SHORT_MS, TOAST_MESSAGES } from '@/shared/utils/toastMessages';
import { UI_VALIDATION_MESSAGES } from '@/shared/utils/validationMessages';
import { buildP65cExportFilename, detectCsvModeFromHeaders } from '../utils/csvSyncFormatters';
import { DEMO_SAMPLE_CSV_FILENAME, buildDemoSampleCsv } from '../utils/demoSampleCsv';
import {
  type ThumbnailDownloadFailure,
  type ThumbnailSyncProgress,
  cleanupObsoleteThumbnails,
  formatThumbnailFailuresReport,
  runThumbnailCacheQueue,
} from '../utils/thumbnailCacheRunner';

export interface SyncThumbnailsOptions {
  readonly silent?: boolean;
  readonly obsoletePaths?: readonly string[];
  readonly onlyRetryable?: boolean;
}

const EMPTY_THUMBNAIL_PROGRESS: ThumbnailSyncProgress = {
  total: 0,
  completed: 0,
  downloaded: 0,
  failed: 0,
  failures: [],
};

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

function isSameActiveDb(expectedDbName: string): boolean {
  return hasAppServices() && getAppServices().dbName === expectedDbName;
}

function resolveThumbnailToastTone(
  downloaded: number,
  failed: number,
): 'success' | 'warning' | 'info' {
  if (downloaded === 0) {
    return failed > 0 ? 'warning' : 'info';
  }
  return failed > 0 ? 'warning' : 'success';
}

function makeFailureKey(scope: string, entityId: string): string {
  return `${scope}:${entityId}`;
}

async function repairMissingCachedThumbnails(expectedDbName: string): Promise<void> {
  const services = getAppServices();
  if (!services.fileTransfer.localFileExists || !services.repos.sync.listCachedThumbnailEntries) {
    return;
  }
  const cachedEntries = await services.repos.sync.listCachedThumbnailEntries();
  for (const entry of cachedEntries) {
    if (!isSameActiveDb(expectedDbName)) {
      return;
    }
    const exists = await services.fileTransfer.localFileExists(entry.localPath);
    if (!exists) {
      await services.repos.sync.clearOrphanThumbnailPath({
        scope: entry.scope,
        entityId: entry.entityId,
      });
    }
  }
}

function mergeFailureLists(
  previous: readonly ThumbnailDownloadFailure[],
  next: readonly ThumbnailDownloadFailure[],
  onlyRetryable: boolean,
): readonly ThumbnailDownloadFailure[] {
  if (!onlyRetryable) {
    return next;
  }
  const preservedNonRetryable = previous.filter((item) => !item.retryable);
  return [...preservedNonRetryable, ...next];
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

  const pendingThumbnailsCount = ref(0);
  const pendingParentThumbnailsCount = ref(0);
  const pendingVariantThumbnailsCount = ref(0);
  const syncingThumbnails = ref(false);
  const retryingThumbnailId = ref<string | null>(null);
  const thumbnailProgress = shallowRef<ThumbnailSyncProgress | null>(null);
  const thumbnailFailures = shallowRef<readonly ThumbnailDownloadFailure[]>([]);
  const lastThumbnailSummary = ref<string | null>(null);
  let activeThumbnailAbortController: AbortController | null = null;

  const canApplyDryRun = computed(() => hasApplicableChanges(dryRunPlan.value));

  function updatePendingCountsFromTargets(targets: readonly PendingThumbnailTarget[]): void {
    let parents = 0;
    let variants = 0;
    for (const target of targets) {
      if (target.scope === 'parent') {
        parents += 1;
      } else {
        variants += 1;
      }
    }
    pendingParentThumbnailsCount.value = parents;
    pendingVariantThumbnailsCount.value = variants;
    pendingThumbnailsCount.value = parents + variants;
  }

  async function refreshPendingThumbnailCounts(): Promise<readonly PendingThumbnailTarget[]> {
    const { repos } = getAppServices();
    const targets = await repos.sync.listPendingThumbnailTargets();
    updatePendingCountsFromTargets(targets);
    return targets;
  }

  async function loadSyncOverview(): Promise<void> {
    loading.value = true;
    errorMessage.value = null;
    try {
      const { repos } = getAppServices();
      const [exportable, logs, targets] = await Promise.all([
        repos.sync.findWebExportableVariants(),
        repos.sync.listSyncLogs(50),
        repos.sync.listPendingThumbnailTargets(),
      ]);
      exportableCount.value = exportable.length;
      recentLogs.value = logs;
      updatePendingCountsFromTargets(targets);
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

  function cancelThumbnailSync(): void {
    activeThumbnailAbortController?.abort();
    activeThumbnailAbortController = null;
  }

  function selectTargetsForRun(
    allTargets: readonly PendingThumbnailTarget[],
    onlyRetryable: boolean,
  ): readonly PendingThumbnailTarget[] {
    if (!onlyRetryable || thumbnailFailures.value.length === 0) {
      return allTargets;
    }
    const nonRetryableKeys = new Set(
      thumbnailFailures.value
        .filter((item) => !item.retryable)
        .map((item) => makeFailureKey(item.scope, item.entityId)),
    );
    return allTargets.filter(
      (target) => !nonRetryableKeys.has(makeFailureKey(target.scope, target.entityId)),
    );
  }

  async function syncPendingThumbnails(
    options: SyncThumbnailsOptions = {},
  ): Promise<ThumbnailSyncProgress> {
    if (syncingThumbnails.value) {
      return thumbnailProgress.value ?? EMPTY_THUMBNAIL_PROGRESS;
    }
    const services = getAppServices();
    const startedDbName = services.dbName;
    const controller = new AbortController();
    activeThumbnailAbortController = controller;
    syncingThumbnails.value = true;
    lastThumbnailSummary.value = null;

    try {
      if (options.obsoletePaths && options.obsoletePaths.length > 0) {
        await cleanupObsoleteThumbnails(options.obsoletePaths, services.fileTransfer);
      }
      if (!options.silent) {
        await repairMissingCachedThumbnails(startedDbName);
      }
      const allTargets = await services.repos.sync.listPendingThumbnailTargets();
      const onlyRetryable = options.onlyRetryable ?? false;
      const targets = selectTargetsForRun(allTargets, onlyRetryable);

      if (targets.length === 0) {
        updatePendingCountsFromTargets(allTargets);
        if (!onlyRetryable) {
          thumbnailFailures.value = [];
        }
        thumbnailProgress.value = EMPTY_THUMBNAIL_PROGRESS;
        if (!options.silent) {
          showToast(TOAST_MESSAGES.thumbnailsUpToDate, 'info', TOAST_DURATION_SHORT_MS);
        }
        return EMPTY_THUMBNAIL_PROGRESS;
      }

      const result = await runThumbnailCacheQueue({
        targets,
        fileTransfer: services.fileTransfer,
        signal: controller.signal,
        onProgress: (progress) => {
          thumbnailProgress.value = progress;
        },
        persistLocalPath: async (target: PendingThumbnailTarget, localPath: string) => {
          // Protege aislamiento prod/demo si el operador cambió de base durante la descarga.
          if (!isSameActiveDb(startedDbName)) {
            return;
          }
          await services.repos.sync.updateEntityLocalImagePath({
            scope: target.scope,
            entityId: target.entityId,
            localPath,
          });
        },
      });

      if (isSameActiveDb(startedDbName)) {
        await refreshPendingThumbnailCounts();
      }
      thumbnailFailures.value = mergeFailureLists(
        thumbnailFailures.value,
        result.failures,
        onlyRetryable,
      );
      const allOffline =
        result.failures.length > 0 && result.failures.every((item) => item.reason === 'offline');
      const summary = TOAST_MESSAGES.thumbnailsSyncResult(result.downloaded, result.failed, {
        allOffline,
      });
      lastThumbnailSummary.value = summary;
      if (!options.silent) {
        showToast(summary, resolveThumbnailToastTone(result.downloaded, result.failed));
      }
      return result;
    } finally {
      if (activeThumbnailAbortController === controller) {
        activeThumbnailAbortController = null;
      }
      syncingThumbnails.value = false;
    }
  }

  async function retrySingleThumbnail(failure: ThumbnailDownloadFailure): Promise<boolean> {
    if (syncingThumbnails.value || retryingThumbnailId.value !== null) {
      return false;
    }
    const services = getAppServices();
    const startedDbName = services.dbName;
    retryingThumbnailId.value = makeFailureKey(failure.scope, failure.entityId);
    try {
      const target: PendingThumbnailTarget = {
        scope: failure.scope,
        entityId: failure.entityId,
        remoteUrl: failure.remoteUrl,
        previousLocalPath: null,
        displayName: failure.displayName,
        sku: failure.sku,
      };
      const result = await runThumbnailCacheQueue({
        targets: [target],
        fileTransfer: services.fileTransfer,
        concurrency: 1,
        persistLocalPath: async (item, localPath) => {
          if (!isSameActiveDb(startedDbName)) {
            return;
          }
          await services.repos.sync.updateEntityLocalImagePath({
            scope: item.scope,
            entityId: item.entityId,
            localPath,
          });
        },
      });
      const targetKey = makeFailureKey(failure.scope, failure.entityId);
      if (result.downloaded === 1) {
        thumbnailFailures.value = thumbnailFailures.value.filter(
          (item) => makeFailureKey(item.scope, item.entityId) !== targetKey,
        );
        if (isSameActiveDb(startedDbName)) {
          await refreshPendingThumbnailCounts();
        }
        showToast(TOAST_MESSAGES.thumbnailsSyncResult(1, 0), 'success', TOAST_DURATION_SHORT_MS);
        return true;
      }
      const nextFailure = result.failures[0];
      if (nextFailure) {
        thumbnailFailures.value = thumbnailFailures.value.map((item) =>
          makeFailureKey(item.scope, item.entityId) === targetKey ? nextFailure : item,
        );
        showToast(nextFailure.detail, 'warning');
      }
      return false;
    } finally {
      retryingThumbnailId.value = null;
    }
  }

  async function copyThumbnailFailuresReport(): Promise<boolean> {
    if (thumbnailFailures.value.length === 0) {
      return false;
    }
    const report = formatThumbnailFailuresReport(thumbnailFailures.value);
    const copied = await getAppServices().feedback.copyText(report);
    if (copied) {
      showToast(TOAST_MESSAGES.thumbnailFailuresCopied, 'success', TOAST_DURATION_SHORT_MS);
      return true;
    }
    showToast(TOAST_MESSAGES.copyFailed, 'warning');
    return false;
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
    let obsoletePaths: readonly string[] = [];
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
              onObsoleteThumbnails: (paths) => {
                obsoletePaths = paths;
              },
            });
      clearSelectedImport();
      await loadSyncOverview();
      showToast(TOAST_MESSAGES.csvImportApplied, 'success', TOAST_DURATION_SHORT_MS);
      if (plan.mode === 'set' && (pendingThumbnailsCount.value > 0 || obsoletePaths.length > 0)) {
        // Post-commit no bloqueante: nunca retrasa la transacción ACID ni el rendimiento PT-01.
        void syncPendingThumbnails({ silent: true, obsoletePaths });
      }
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

  async function downloadDemoSampleCsv(): Promise<boolean> {
    errorMessage.value = null;
    try {
      await getAppServices().fileTransfer.saveAndShareCsv(
        DEMO_SAMPLE_CSV_FILENAME,
        buildDemoSampleCsv(),
      );
      showToast(TOAST_MESSAGES.demoSampleCsvDownloaded, 'success', TOAST_DURATION_SHORT_MS);
      return true;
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
    pendingThumbnailsCount,
    pendingParentThumbnailsCount,
    pendingVariantThumbnailsCount,
    syncingThumbnails,
    retryingThumbnailId,
    thumbnailProgress,
    thumbnailFailures,
    lastThumbnailSummary,
    loadSyncOverview,
    pickAndAnalyzeCsv,
    analyzeSelectedFile,
    setImportMode,
    setAdoptCsvStock,
    clearSelectedImport,
    applyDryRunPlan,
    exportWebCatalogCsv,
    downloadDemoSampleCsv,
    syncPendingThumbnails,
    retrySingleThumbnail,
    copyThumbnailFailuresReport,
    cancelThumbnailSync,
  };
});
