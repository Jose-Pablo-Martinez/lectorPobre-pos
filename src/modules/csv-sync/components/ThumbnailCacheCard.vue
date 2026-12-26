<script setup lang="ts">
/**
 * @file ThumbnailCacheCard.vue
 * @description Tarjeta compacta para sincronizar miniaturas offline (`<= 240×240 px`) tras
 * importar un CSV sin conexión o restaurar un respaldo `.db`, con progreso accesible (`<output>`
 * y `role="progressbar"`) y botón táctil `>= 48 px`.
 * @satisfies RF-03, RF-07, RNF-03, RC-01, RC-02
 */
import { Download, ImageDown } from '@lucide/vue';
import { computed } from 'vue';
import HelpTipButton from '@/shared/components/HelpTipButton.vue';
import TouchButton from '@/shared/components/TouchButton.vue';
import type { ThumbnailSyncProgress } from '../utils/thumbnailCacheRunner';

interface Props {
  readonly pendingCount: number;
  readonly syncing?: boolean;
  readonly progress?: ThumbnailSyncProgress | null;
  readonly lastSummary?: string | null;
}

const { pendingCount, syncing = false, progress = null, lastSummary = null } = defineProps<Props>();

const emit = defineEmits<{ sync: [] }>();

const statusLabel = computed(() => {
  if (pendingCount === 0) {
    return 'Miniaturas listas para uso sin conexión';
  }
  if (pendingCount === 1) {
    return '1 miniatura pendiente de descarga';
  }
  return `${pendingCount} miniaturas pendientes de descarga`;
});

const progressPercent = computed(() => {
  if (!progress || progress.total === 0) {
    return 0;
  }
  return Math.min(100, Math.round((progress.completed / progress.total) * 100));
});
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
            'Si se restaura un respaldo .db en otro equipo o se importó sin red, usar este botón descarga las imágenes faltantes.',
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
      <div
        role="progressbar"
        aria-label="Progreso de descarga de miniaturas"
        aria-valuemin="0"
        :aria-valuemax="Math.max(1, progress.total)"
        :aria-valuenow="progress.completed"
        class="h-2 w-full overflow-hidden rounded-full bg-surface-input"
      >
        <div
          class="h-full rounded-full bg-brand-primary transition-[width] duration-150 ease-pos"
          :style="{ width: `${progressPercent}%` }"
        />
      </div>
    </div>

    <output
      v-else-if="lastSummary"
      class="rounded-xl border border-border-subtle/45 bg-surface-input/60 px-3 py-2 text-xs font-medium tabular-nums text-ink"
    >
      {{ lastSummary }}
    </output>

    <TouchButton
      variant="secondary"
      full-width
      :disabled="pendingCount === 0"
      :loading="syncing"
      @click="emit('sync')"
    >
      <Download class="h-4 w-4 shrink-0" aria-hidden="true" />
      <span>Descargar miniaturas</span>
    </TouchButton>
  </section>
</template>
