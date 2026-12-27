<script setup lang="ts">
/**
 * @file ThumbnailCacheCard.vue
 * @description Tarjeta compacta para sincronizar miniaturas offline (`<= 240×240 px`) tras
 * importar un CSV sin conexión o restaurar un respaldo `.db`, con desglose principales/variantes,
 * progreso accesible (`<output>` + `<progress>`) y reintento inteligente de fallos.
 * @satisfies RF-03, RF-07, RNF-03, RC-01, RC-02
 */
import { Download, ImageDown, RotateCw } from '@lucide/vue';
import { computed } from 'vue';
import HelpTipButton from '@/shared/components/HelpTipButton.vue';
import TouchButton from '@/shared/components/TouchButton.vue';
import type {
  ThumbnailDownloadFailure,
  ThumbnailSyncProgress,
} from '../utils/thumbnailCacheRunner';
import ThumbnailFailureList from './ThumbnailFailureList.vue';

interface Props {
  readonly pendingCount: number;
  readonly pendingParentsCount?: number;
  readonly pendingVariantsCount?: number;
  readonly syncing?: boolean;
  readonly retryingId?: string | null;
  readonly progress?: ThumbnailSyncProgress | null;
  readonly failures?: readonly ThumbnailDownloadFailure[];
  readonly lastSummary?: string | null;
}

const {
  pendingCount,
  pendingParentsCount = 0,
  pendingVariantsCount = 0,
  syncing = false,
  retryingId = null,
  progress = null,
  failures = [],
  lastSummary = null,
} = defineProps<Props>();

const emit = defineEmits<{
  sync: [onlyRetryable?: boolean];
  'retry-item': [failure: ThumbnailDownloadFailure];
  'copy-failures': [];
}>();

const retryableFailuresCount = computed(
  () => failures.filter((item) => item.retryable).length,
);

const hasOnlyNonRetryableFailures = computed(
  () => failures.length > 0 && retryableFailuresCount.value === 0 && pendingCount <= failures.length,
);

const statusLabel = computed(() => {
  if (pendingCount === 0) {
    return 'Miniaturas listas para uso sin conexión';
  }
  const base =
    pendingCount === 1
      ? '1 miniatura pendiente de descarga'
      : `${pendingCount} miniaturas pendientes de descarga`;
  if (pendingParentsCount > 0 || pendingVariantsCount > 0) {
    return `${base} (${pendingParentsCount} principales · ${pendingVariantsCount} variantes)`;
  }
  return base;
});

const actionLabel = computed(() => {
  if (retryableFailuresCount.value > 0) {
    return `Reintentar fallos de red (${retryableFailuresCount.value})`;
  }
  return 'Descargar miniaturas';
});

const isMainButtonDisabled = computed(
  () => pendingCount === 0 || hasOnlyNonRetryableFailures.value || retryingId !== null,
);

function handleMainAction(): void {
  emit('sync', retryableFailuresCount.value > 0);
}
</script>

<template>
  <section
    aria-label="Miniaturas offline"
    class="flex flex-col gap-3 rounded-2xl border border-border-subtle/50 bg-surface-elevated p-4 text-ink"
  >
    <div class="flex flex-col gap-1">
      <div class="flex items-center gap-2">
        <ImageDown class="h-4 w-4 shrink-0 text-brand-primary" aria-hidden="true" />
        <h3 class="font-display text-base font-bold text-ink">Miniaturas offline</h3>
        <HelpTipButton
          title="Descarga local de miniaturas"
          description="Optimiza y guarda las imágenes del catálogo web (hasta 240×240 px) para operar sin conexión en bazares."
          :details="[
            'Las descargas se ejecutan en segundo plano después de importar un CSV sin bloquear ventas.',
            'Si ocurre un error de red temporal, es posible reintentar únicamente los elementos afectados.',
            'Cuando un enlace del CSV está roto o no es una imagen válida, primero se corrige en el catálogo y se reimporta.',
          ]"
        />
      </div>
      <p class="text-xs font-medium tabular-nums text-ink-muted">
        {{ statusLabel }}
      </p>
    </div>

    <div v-if="syncing && progress" class="flex flex-col gap-1.5">
      <output class="text-xs font-medium tabular-nums text-ink">
        Descargando {{ progress.completed }} de {{ progress.total }}...
      </output>
      <progress
        aria-label="Progreso de descarga de miniaturas"
        :value="progress.completed"
        :max="Math.max(1, progress.total)"
        class="h-2 w-full appearance-none overflow-hidden rounded-full bg-surface-input accent-brand-primary [&::-moz-progress-bar]:rounded-full [&::-moz-progress-bar]:bg-brand-primary [&::-webkit-progress-bar]:rounded-full [&::-webkit-progress-bar]:bg-surface-input [&::-webkit-progress-value]:rounded-full [&::-webkit-progress-value]:bg-brand-primary"
      />
    </div>

    <output
      v-else-if="lastSummary"
      class="rounded-xl border border-border-subtle/45 bg-surface-input/60 px-3 py-2 text-xs font-medium tabular-nums text-ink"
    >
      {{ lastSummary }}
    </output>

    <p v-if="hasOnlyNonRetryableFailures" class="text-xs font-medium text-status-danger">
      Las miniaturas fallidas requieren corregir su URL o archivo en el CSV antes de volver a descargarlas.
    </p>

    <TouchButton
      variant="secondary"
      full-width
      :disabled="isMainButtonDisabled"
      :loading="syncing"
      @click="handleMainAction"
    >
      <RotateCw v-if="retryableFailuresCount > 0" class="h-4 w-4 shrink-0" aria-hidden="true" />
      <Download v-else class="h-4 w-4 shrink-0" aria-hidden="true" />
      <span>{{ actionLabel }}</span>
    </TouchButton>

    <ThumbnailFailureList
      :failures="failures"
      :busy="syncing || retryingId !== null"
      :retrying-id="retryingId"
      @retry="emit('retry-item', $event)"
      @copy-report="emit('copy-failures')"
    />
  </section>
</template>
