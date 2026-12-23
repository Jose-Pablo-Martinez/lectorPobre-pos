<script setup lang="ts">
/**
 * @file SettingsView.vue
 * @description Vista principal del módulo Ajustes (`/settings`): reúne umbral de existencias,
 * tema visual (`Claro`/`Oscuro`/`Sistema`), comisiones (`RF-35`), datos/QR de transferencia
 * offline (`RF-36`), respaldo/restauración (`RF-24`, `RF-25`), Modo Demo (`RC-07`) y
 * diagnóstico local (`RNF-01`, `RNF-03`).
 * @satisfies RF-24, RF-25, RF-26, RF-35, RF-36, RC-01, RC-02, RC-03, RC-07
 */
import { computed, onMounted } from 'vue';
import { getAppServices, hasAppServices } from '@/platform';
import { useTheme } from '@/shared/composables/useTheme';
import { readEnvConfig } from '@/shared/utils/envConfig';
import BackupRestoreCard from '../components/BackupRestoreCard.vue';
import DemoDiagnosticsCard from '../components/DemoDiagnosticsCard.vue';
import GeneralAppearanceCard from '../components/GeneralAppearanceCard.vue';
import PaymentFeesCard from '../components/PaymentFeesCard.vue';
import TransferQrCard from '../components/TransferQrCard.vue';
import { useSettingsStore } from '../store/settingsStore';

const settingsStore = useSettingsStore();
const services = hasAppServices() ? getAppServices() : null;
const { themePreference, setTheme } = useTheme({
  preferences: services?.preferences,
  appLifecycle: services?.appLifecycle,
});

const forceDemoMode = computed(() => readEnvConfig().forceDemoMode);

onMounted(async () => {
  if (!hasAppServices()) {
    return;
  }
  await settingsStore.loadSettings();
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
      <GeneralAppearanceCard
        :low-stock-threshold="settingsStore.lowStockThreshold"
        :theme-preference="themePreference"
        :saving="settingsStore.saving"
        @save-threshold="settingsStore.saveLowStockThreshold"
        @change-theme="setTheme"
      />

      <PaymentFeesCard
        :payment-methods="settingsStore.paymentMethods"
        :saving="settingsStore.saving"
        @save-fees="settingsStore.savePaymentMethodFees"
      />

      <TransferQrCard
        :transfer-info="settingsStore.transferInfo"
        :saving="settingsStore.saving"
        @save="settingsStore.saveTransferInfo"
        @pick-qr="settingsStore.pickTransferQrImage"
        @remove-qr="settingsStore.removeTransferQrImage"
      />

      <div class="flex flex-col gap-4">
        <BackupRestoreCard
          :last-backup-at="settingsStore.diagnostics.lastBackupAt"
          :saving="settingsStore.saving"
          :pick-backup="settingsStore.pickBackupForRestore"
          @create-backup="settingsStore.createBackupNow"
          @confirm-restore="settingsStore.restoreBackupFile"
        />

        <DemoDiagnosticsCard
          :db-mode="settingsStore.dbMode"
          :force-demo-mode="forceDemoMode"
          :schema-version="settingsStore.schemaVersion"
          :diagnostics="settingsStore.diagnostics"
          :saving="settingsStore.saving"
          @toggle-demo="settingsStore.toggleDemoMode"
          @clear-temp="settingsStore.clearTempCache"
        />
      </div>
    </div>
  </div>
</template>
