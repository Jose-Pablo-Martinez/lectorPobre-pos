<script setup lang="ts">
/**
 * @file BackupRestoreCard.vue
 * @description Tarjeta plegable de respaldo SQLite en 1 toque (`RF-24`) y restauración validada
 * (`RF-25`) protegida por `ConfirmModal` con doble verificación, más ayuda sobre el formato `.db`.
 * @satisfies RF-24, RF-25, RNF-07, RC-01, RC-03
 */
import { DatabaseBackup, Upload } from '@lucide/vue';
import { computed, ref } from 'vue';
import type { PickedBinaryFile } from '@/core/ports';
import ConfirmModal from '@/shared/components/ConfirmModal.vue';
import HelpTipButton from '@/shared/components/HelpTipButton.vue';
import TouchButton from '@/shared/components/TouchButton.vue';
import { formatLocalDateTime } from '@/shared/utils/formatDate';
import SettingsAccordionCard from './SettingsAccordionCard.vue';

interface Props {
  readonly lastBackupAt: string | null;
  readonly saving?: boolean;
  readonly pickBackup: () => Promise<PickedBinaryFile | null>;
}

const { lastBackupAt, saving = false, pickBackup } = defineProps<Props>();
const expanded = defineModel<boolean>('expanded', { default: false });

const emit = defineEmits<{
  'create-backup': [];
  'confirm-restore': [file: PickedBinaryFile];
}>();

const pendingRestore = ref<PickedBinaryFile | null>(null);

const cardSummary = computed(() =>
  lastBackupAt ? `Último: ${formatLocalDateTime(lastBackupAt)}` : 'Sin respaldos',
);

const restoreMessage = computed(() =>
  pendingRestore.value
    ? `Se reemplazará la base de datos activa con "${pendingRestore.value.name}" si supera la validación de integridad.`
    : '',
);

async function handlePickRestore(): Promise<void> {
  const picked = await pickBackup();
  if (picked) {
    pendingRestore.value = picked;
  }
}

function confirmRestore(): void {
  if (!pendingRestore.value) {
    return;
  }
  const target = pendingRestore.value;
  pendingRestore.value = null;
  emit('confirm-restore', target);
}
</script>

<template>
  <SettingsAccordionCard
    v-model="expanded"
    aria-label="Respaldo y restauración local"
    title="Respaldo y restauración"
    subtitle="Guarda una copia completa de tus datos o restaura un respaldo anterior de forma segura."
    :summary="cardSummary"
  >
    <template #header-extra>
      <HelpTipButton
        title="¿Qué es un respaldo .db?"
        description="Es un archivo SQLite 3 estándar con todo tu catálogo, ventas, cortes, aliados y ajustes."
        :details="[
          'Puedes restaurarlo aquí mismo en otro teléfono o tableta con LectorPobre POS.',
          'En computadora se abre con herramientas gratuitas como DB Browser for SQLite o DBeaver.',
        ]"
      />
    </template>

    <div class="flex items-center justify-between rounded-xl border border-border-subtle/45 bg-surface-input/60 px-3 py-2.5 text-xs">
      <span class="text-ink-muted">Último respaldo</span>
      <span class="font-semibold tabular-nums text-ink">
        {{ lastBackupAt ? formatLocalDateTime(lastBackupAt) : 'Sin respaldos' }}
      </span>
    </div>

    <TouchButton
      variant="cta"
      full-width
      :loading="saving"
      @click="emit('create-backup')"
    >
      <DatabaseBackup class="h-4 w-4 shrink-0" aria-hidden="true" />
      <span>Crear respaldo ahora</span>
    </TouchButton>

    <TouchButton
      variant="danger-subtle"
      full-width
      :disabled="saving"
      @click="handlePickRestore"
    >
      <Upload class="h-4 w-4 shrink-0" aria-hidden="true" />
      <span>Restaurar respaldo .db</span>
    </TouchButton>

    <ConfirmModal
      :open="pendingRestore !== null"
      title="¿Restaurar el respaldo seleccionado?"
      :message="restoreMessage"
      confirm-label="Restaurar respaldo"
      cancel-label="Cancelar"
      variant="danger"
      :require-double-confirm="true"
      double-confirm-label="Confirmar reemplazo de la base de datos activa"
      @cancel="pendingRestore = null"
      @confirm="confirmRestore"
    />
  </SettingsAccordionCard>
</template>
