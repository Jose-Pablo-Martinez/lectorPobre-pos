/**
 * @file settingsStore.ts
 * @description Setup Store Pinia para ajustes locales (`RF-24`..`RF-26`, `RF-35`, `RF-36`):
 * umbral de stock bajo, comisiones por método, datos/QR offline de transferencia, respaldo en
 * 1 toque, restauración validada, Modo Demo reactivo, diagnóstico local y limpieza de caché.
 * @satisfies RF-24, RF-25, RF-26, RF-35, RF-36, RNF-03, RNF-07, RC-07
 */
import { defineStore } from 'pinia';
import { ref, shallowRef } from 'vue';
import {
  type PaymentFeeConfig,
  type PaymentMethod,
  type PaymentMethodCode,
  type TransferPaymentInfo,
  isAppError,
} from '@/core/domain';
import type { PickedBinaryFile } from '@/core/ports';
import type { LocalDiagnosticsCounts } from '@/database/repositories/settingsRepository';
import {
  type DatabaseMode,
  getAppServices,
  resetDemoDatabase,
  switchPlatformDatabaseMode,
} from '@/platform';
import { showToast } from '@/shared/composables/useToast';
import { getUserErrorMessage } from '@/shared/utils/errorMessages';
import { TOAST_DURATION_SHORT_MS, TOAST_MESSAGES } from '@/shared/utils/toastMessages';
import { buildBackupFilename } from '../utils/settingsValidation';

const BACKUP_MIME_TYPE = 'application/octet-stream';
const TRANSFER_QR_CACHE_KEY = 'transfer_qr';

const EMPTY_TRANSFER: TransferPaymentInfo = {
  bankName: '',
  clabe: '',
  beneficiary: '',
  qrLocalPath: '',
};

async function fetchSettingsSnapshot() {
  const { repos, db, dbMode } = getAppServices();
  const [lowStock, methods, transfer, counts, schemaVersion] = await Promise.all([
    repos.settings.getLowStockThreshold(),
    repos.settings.listPaymentMethods(),
    repos.settings.getTransferPaymentInfo(),
    repos.settings.getLocalDiagnosticsCounts(),
    db.getUserVersion(),
  ]);
  return { lowStock, methods, transfer, counts, schemaVersion, dbMode };
}

export const useSettingsStore = defineStore('settings', () => {
  const lowStockThreshold = ref(3);
  const paymentMethods = shallowRef<readonly PaymentMethod[]>([]);
  const transferInfo = ref<TransferPaymentInfo>({ ...EMPTY_TRANSFER });
  const diagnostics = ref<LocalDiagnosticsCounts>({
    productsCount: 0,
    variantsCount: 0,
    activeTicketsCount: 0,
    archivedSessionsCount: 0,
    lastBackupAt: null,
  });
  const schemaVersion = ref(2);
  const dbMode = ref<DatabaseMode>('prod');
  const loading = ref(false);
  const saving = ref(false);
  const errorMessage = ref<string | null>(null);

  async function loadSettings(): Promise<void> {
    loading.value = true;
    errorMessage.value = null;
    try {
      const snapshot = await fetchSettingsSnapshot();
      lowStockThreshold.value = snapshot.lowStock;
      paymentMethods.value = snapshot.methods;
      transferInfo.value = snapshot.transfer;
      diagnostics.value = snapshot.counts;
      schemaVersion.value = snapshot.schemaVersion;
      dbMode.value = snapshot.dbMode;
    } catch (error) {
      const message = getUserErrorMessage(error);
      errorMessage.value = message;
      showToast(message, 'error');
    } finally {
      loading.value = false;
    }
  }

  async function saveLowStockThreshold(threshold: number): Promise<boolean> {
    saving.value = true;
    errorMessage.value = null;
    try {
      await getAppServices().repos.settings.setLowStockThreshold(threshold);
      lowStockThreshold.value = threshold;
      showToast(TOAST_MESSAGES.lowStockSaved, 'success', TOAST_DURATION_SHORT_MS);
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

  async function savePaymentMethodFees(
    code: PaymentMethodCode,
    feeConfig: PaymentFeeConfig,
  ): Promise<boolean> {
    saving.value = true;
    errorMessage.value = null;
    try {
      const { repos } = getAppServices();
      await repos.settings.updatePaymentMethodFees(code, feeConfig);
      paymentMethods.value = await repos.settings.listPaymentMethods();
      showToast(TOAST_MESSAGES.paymentFeesSaved, 'success', TOAST_DURATION_SHORT_MS);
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

  async function saveTransferInfo(info: TransferPaymentInfo): Promise<boolean> {
    saving.value = true;
    errorMessage.value = null;
    try {
      const saved = await getAppServices().repos.settings.updateTransferPaymentInfo(info);
      transferInfo.value = saved;
      showToast(TOAST_MESSAGES.transferInfoSaved, 'success', TOAST_DURATION_SHORT_MS);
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

  async function pickTransferQrImage(): Promise<boolean> {
    saving.value = true;
    errorMessage.value = null;
    try {
      const { fileTransfer, repos } = getAppServices();
      const previousPath = transferInfo.value.qrLocalPath;
      const pickedPath = await fileTransfer.pickImageFile(TRANSFER_QR_CACHE_KEY);
      if (!pickedPath) {
        return false;
      }
      const saved = await repos.settings.updateTransferPaymentInfo({
        ...transferInfo.value,
        qrLocalPath: pickedPath,
      });
      if (previousPath && previousPath !== pickedPath && !previousPath.startsWith('data:')) {
        await fileTransfer.deleteLocalFile(previousPath);
      }
      transferInfo.value = saved;
      showToast(TOAST_MESSAGES.transferQrUpdated, 'success', TOAST_DURATION_SHORT_MS);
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

  async function removeTransferQrImage(): Promise<boolean> {
    saving.value = true;
    errorMessage.value = null;
    try {
      const { fileTransfer, repos } = getAppServices();
      const previousPath = transferInfo.value.qrLocalPath;
      const saved = await repos.settings.updateTransferPaymentInfo({
        ...transferInfo.value,
        qrLocalPath: '',
      });
      if (previousPath && !previousPath.startsWith('data:')) {
        await fileTransfer.deleteLocalFile(previousPath);
      }
      transferInfo.value = saved;
      showToast(TOAST_MESSAGES.transferQrRemoved, 'success', TOAST_DURATION_SHORT_MS);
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

  async function createBackupNow(): Promise<boolean> {
    saving.value = true;
    errorMessage.value = null;
    try {
      const { db, fileTransfer, repos, clock } = getAppServices();
      const fileName = buildBackupFilename(clock.nowIso());
      await db.checkpointWalTruncate();
      const exportedUri = await db.exportDatabaseFile(fileName);
      await fileTransfer.shareExistingFile(exportedUri, BACKUP_MIME_TYPE, fileName);
      const stamp = await repos.settings.recordLastBackupAt();
      diagnostics.value = { ...diagnostics.value, lastBackupAt: stamp };
      showToast(TOAST_MESSAGES.backupCreated, 'success', TOAST_DURATION_SHORT_MS);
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
      saving.value = false;
    }
  }

  async function pickBackupForRestore(): Promise<PickedBinaryFile | null> {
    errorMessage.value = null;
    try {
      return await getAppServices().fileTransfer.pickDatabaseBackupFile();
    } catch (error) {
      const message = getUserErrorMessage(error);
      errorMessage.value = message;
      showToast(message, 'error');
      return null;
    }
  }

  async function restoreBackupFile(picked: PickedBinaryFile): Promise<boolean> {
    saving.value = true;
    errorMessage.value = null;
    try {
      await getAppServices().db.validateAndRestoreDatabase(picked.localUri);
      await loadSettings();
      showToast(TOAST_MESSAGES.backupRestored, 'success', TOAST_DURATION_SHORT_MS);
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

  async function toggleDemoMode(enabled: boolean): Promise<boolean> {
    saving.value = true;
    errorMessage.value = null;
    try {
      const targetMode: DatabaseMode = enabled ? 'demo' : 'prod';
      await switchPlatformDatabaseMode(targetMode);
      await loadSettings();
      showToast(
        enabled ? TOAST_MESSAGES.demoModeEnabled : TOAST_MESSAGES.demoModeDisabled,
        'info',
        TOAST_DURATION_SHORT_MS,
      );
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

  async function resetDemoData(): Promise<boolean> {
    saving.value = true;
    errorMessage.value = null;
    try {
      await resetDemoDatabase();
      await loadSettings();
      showToast(TOAST_MESSAGES.demoResetSuccess, 'success', TOAST_DURATION_SHORT_MS);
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

  async function clearTempCache(): Promise<number> {
    saving.value = true;
    errorMessage.value = null;
    try {
      const cleaner = getAppServices().fileTransfer.clearTempFiles;
      const count = cleaner ? await cleaner() : 0;
      showToast(TOAST_MESSAGES.tempCacheCleared(count), 'info', TOAST_DURATION_SHORT_MS);
      return count;
    } catch (error) {
      const message = getUserErrorMessage(error);
      errorMessage.value = message;
      showToast(message, 'error');
      return 0;
    } finally {
      saving.value = false;
    }
  }

  return {
    lowStockThreshold,
    paymentMethods,
    transferInfo,
    diagnostics,
    schemaVersion,
    dbMode,
    loading,
    saving,
    errorMessage,
    loadSettings,
    saveLowStockThreshold,
    savePaymentMethodFees,
    saveTransferInfo,
    pickTransferQrImage,
    removeTransferQrImage,
    createBackupNow,
    pickBackupForRestore,
    restoreBackupFile,
    toggleDemoMode,
    resetDemoData,
    clearTempCache,
  };
});
