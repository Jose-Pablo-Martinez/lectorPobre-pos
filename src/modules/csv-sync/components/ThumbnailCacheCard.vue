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
