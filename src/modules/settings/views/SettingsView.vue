<script setup lang="ts">
/**
 * @file SettingsView.vue
 * @description Vista principal del módulo Ajustes (`/settings`) con acordeones plegables en todas
 * las resoluciones (**General y apariencia** abierta por defecto; las demás plegadas) y guarda de
 * navegación (`onBeforeRouteLeave`) que evita salir con cambios sin guardar (`RF-24`..`RF-26`, `RF-35`, `RF-36`).
 * @satisfies RF-24, RF-25, RF-26, RF-35, RF-36, RC-01, RC-02, RC-03, RC-07
 */
import { computed, nextTick, onMounted, reactive, ref } from 'vue';
import { onBeforeRouteLeave, useRouter } from 'vue-router';
import { getAppServices, hasAppServices } from '@/platform';
import ConfirmModal from '@/shared/components/ConfirmModal.vue';
import { useOnboardingGuide } from '@/shared/composables/useOnboardingGuide';
import { useTheme } from '@/shared/composables/useTheme';
import { showToast } from '@/shared/composables/useToast';
import { readEnvConfig } from '@/shared/utils/envConfig';
import { TOAST_DURATION_SHORT_MS, TOAST_MESSAGES } from '@/shared/utils/toastMessages';
import BackupRestoreCard from '../components/BackupRestoreCard.vue';
import DemoDiagnosticsCard from '../components/DemoDiagnosticsCard.vue';
import GeneralAppearanceCard from '../components/GeneralAppearanceCard.vue';
import PaymentFeesCard from '../components/PaymentFeesCard.vue';
import TransferQrCard from '../components/TransferQrCard.vue';
import { useSettingsStore } from '../store/settingsStore';

type EditableSectionKey = 'general' | 'fees' | 'transfer';

const SECTION_LABELS: Readonly<Record<EditableSectionKey, string>> = {
  general: 'General y apariencia',
  fees: 'Comisiones de terminal',
  transfer: 'Transferencia y QR offline',
};

const settingsStore = useSettingsStore();
const router = useRouter();
const services = hasAppServices() ? getAppServices() : null;
const { themePreference, setTheme } = useTheme({
  preferences: services?.preferences,
  appLifecycle: services?.appLifecycle,
});

const { isAutoShowEnabled, loadGuidePreferences, openGuide, setGuideDisabled } =
  useOnboardingGuide({
    preferences: services?.preferences,
  });

const forceDemoMode = computed(() => readEnvConfig().forceDemoMode);

const expandedSections = reactive({
  general: true,
  fees: false,
  transfer: false,
  backup: false,
  demo: false,
});

const dirtyBySection = reactive<Record<EditableSectionKey, readonly string[]>>({
  general: [],
  fees: [],
  transfer: [],
});

const highlightUnsaved = ref(false);
const pendingLeavePath = ref<string | null>(null);
const allowLeaveWithoutSaving = ref(false);

const dirtySectionKeys = computed<readonly EditableSectionKey[]>(() =>
  (['general', 'fees', 'transfer'] as const).filter((key) => dirtyBySection[key].length > 0),
);

const hasUnsavedChanges = computed(() => dirtySectionKeys.value.length > 0);

const unsavedLeaveMessage = computed(() => {
  const names = dirtySectionKeys.value.map((key) => SECTION_LABELS[key]).join(', ');
  return `Hay modificaciones pendientes por guardar en: ${names}. ¿Deseas descartarlas y salir?`;
});

function setDirtyFields(section: EditableSectionKey, fields: readonly string[]): void {
  dirtyBySection[section] = fields;
  if (!hasUnsavedChanges.value) {
    highlightUnsaved.value = false;
  }
}

onBeforeRouteLeave((to) => {
  if (!hasUnsavedChanges.value || allowLeaveWithoutSaving.value) {
    allowLeaveWithoutSaving.value = false;
    return true;
  }
  pendingLeavePath.value = to.fullPath;
  return false;
});

async function handleReturnToEdit(): Promise<void> {
  pendingLeavePath.value = null;
  highlightUnsaved.value = true;
  for (const key of dirtySectionKeys.value) {
    expandedSections[key] = true;
  }
  showToast(TOAST_MESSAGES.unsavedSettingsWarning, 'warning', TOAST_DURATION_SHORT_MS);
  await nextTick();
  const firstUnsaved = document.querySelector<HTMLElement>('[data-unsaved-field="true"]');
  if (firstUnsaved && typeof firstUnsaved.scrollIntoView === 'function') {
    firstUnsaved.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }
}

async function handleDiscardAndLeave(): Promise<void> {
  const target = pendingLeavePath.value;
  pendingLeavePath.value = null;
  if (!target) {
    return;
  }
  allowLeaveWithoutSaving.value = true;
  await router.push(target);
}

async function handleToggleAutoShowGuide(enabled: boolean): Promise<void> {
  await setGuideDisabled(!enabled);
}

onMounted(async () => {
  if (!hasAppServices()) {
    return;
  }
  await Promise.all([
    settingsStore.loadSettings(),
    loadGuidePreferences(services?.preferences),
  ]);
});
</script>

<template>
  <div class="flex flex-col gap-4 pb-6">
    <header class="min-w-0">
      <h2 class="truncate font-display text-lg font-bold text-ink">Ajustes</h2>
      <p class="truncate text-xs text-ink-muted">
        Apariencia, comisiones, QR offline, respaldos locales y Modo Demo
      </p>
    </header>

    <div class="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
      <div class="flex flex-col gap-4">
        <GeneralAppearanceCard
          v-model:expanded="expandedSections.general"
          :low-stock-threshold="settingsStore.lowStockThreshold"
          :theme-preference="themePreference"
          :auto-show-guide="isAutoShowEnabled"
          :saving="settingsStore.saving"
          :highlight-unsaved="highlightUnsaved"
          @save-threshold="settingsStore.saveLowStockThreshold"
          @change-theme="setTheme"
          @open-guide="openGuide(0)"
          @toggle-auto-show-guide="handleToggleAutoShowGuide"
          @dirty-change="setDirtyFields('general', $event)"
        />

        <PaymentFeesCard
          v-model:expanded="expandedSections.fees"
          :payment-methods="settingsStore.paymentMethods"
          :saving="settingsStore.saving"
          :highlight-unsaved="highlightUnsaved"
          @save-fees="settingsStore.savePaymentMethodFees"
          @dirty-change="setDirtyFields('fees', $event)"
        />
      </div>

      <div class="flex flex-col gap-4">
        <TransferQrCard
          v-model:expanded="expandedSections.transfer"
          :transfer-info="settingsStore.transferInfo"
          :saving="settingsStore.saving"
          :highlight-unsaved="highlightUnsaved"
          @save="settingsStore.saveTransferInfo"
          @pick-qr="settingsStore.pickTransferQrImage"
          @remove-qr="settingsStore.removeTransferQrImage"
          @dirty-change="setDirtyFields('transfer', $event)"
        />

        <BackupRestoreCard
          v-model:expanded="expandedSections.backup"
          :last-backup-at="settingsStore.diagnostics.lastBackupAt"
          :saving="settingsStore.saving"
          :pick-backup="settingsStore.pickBackupForRestore"
          @create-backup="settingsStore.createBackupNow"
          @confirm-restore="settingsStore.restoreBackupFile"
        />

        <DemoDiagnosticsCard
          v-model:expanded="expandedSections.demo"
          :db-mode="settingsStore.dbMode"
          :force-demo-mode="forceDemoMode"
          :schema-version="settingsStore.schemaVersion"
          :diagnostics="settingsStore.diagnostics"
          :saving="settingsStore.saving"
          @toggle-demo="settingsStore.toggleDemoMode"
          @reset-demo="settingsStore.resetDemoData"
          @clear-temp="settingsStore.clearTempCache"
        />
      </div>
    </div>

    <ConfirmModal
      :open="pendingLeavePath !== null"
      title="¿Descartar cambios sin guardar?"
      :message="unsavedLeaveMessage"
      confirm-label="Descartar y salir"
      cancel-label="Volver a editar"
      variant="danger"
      @cancel="handleReturnToEdit"
      @confirm="handleDiscardAndLeave"
    />
  </div>
</template>
