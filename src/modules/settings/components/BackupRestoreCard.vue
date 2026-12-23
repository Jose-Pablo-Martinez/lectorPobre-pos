<script setup lang="ts">
/**
 * @file BackupRestoreCard.vue
 * @description Respaldo SQLite en 1 toque (`RF-24`) y restauración validada (`RF-25`) protegida
 * por `ConfirmModal` con doble verificación obligatoria antes de sobrescribir la base activa.
 * @satisfies RF-24, RF-25, RNF-07, RC-01, RC-03
 */
import { DatabaseBackup, Upload } from '@lucide/vue';
import { computed, ref } from 'vue';
import type { PickedBinaryFile } from '@/core/ports';
import ConfirmModal from '@/shared/components/ConfirmModal.vue';
import TouchButton from '@/shared/components/TouchButton.vue';
import { formatLocalDateTime } from '@/shared/utils/formatDate';

interface Props {
  readonly lastBackupAt: string | null;
  readonly saving?: boolean;
  readonly pickBackup: () => Promise<PickedBinaryFile | null>;
}

const { lastBackupAt, saving = false, pickBackup } = defineProps<Props>();

const emit = defineEmits<{
  'create-backup': [];
  'confirm-restore': [file: PickedBinaryFile];
}>();

const pendingRestore = ref<PickedBinaryFile | null>(null);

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
  <section
    aria-label="Respaldo y restauración local"
    class="flex flex-col gap-3.5 rounded-2xl border border-border-subtle/50 bg-surface-elevated p-4 text-ink"
  >
    <div class="flex flex-col gap-1">
      <h3 class="font-display text-base font-bold text-ink">Respaldo y restauración</h3>
      <p class="text-xs text-ink-muted">
        Exporta la base SQLite completa tras sincronizar la bitácora o restaura un archivo .db
        validado con verificación de integridad.
      </p>
    </div>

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
  </section>
</template>
