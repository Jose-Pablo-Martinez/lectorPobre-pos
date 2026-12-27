<script setup lang="ts">
/**
 * @file ThumbnailFailureList.vue
 * @description Lista paginada (`5` por página) con diagnóstico individual de miniaturas fallidas:
 * distingue errores temporales de red (reintento individual y global) de URLs o archivos corruptos
 * del CSV (solo revisión), permitiendo copiar el detalle completo.
 * @satisfies RF-03, RNF-03, RC-01, RC-02
 */
import { AlertCircle, Copy, RotateCw, WifiOff } from '@lucide/vue';
import PaginationBar from '@/shared/components/PaginationBar.vue';
import TouchButton from '@/shared/components/TouchButton.vue';
import { usePagination } from '@/shared/composables/usePagination';
import type { ThumbnailDownloadFailure } from '../utils/thumbnailCacheRunner';

interface Props {
  readonly failures: readonly ThumbnailDownloadFailure[];
  readonly busy?: boolean;
  readonly retryingId?: string | null;
}

const { failures, busy = false, retryingId = null } = defineProps<Props>();

const emit = defineEmits<{
  retry: [failure: ThumbnailDownloadFailure];
  'copy-report': [];
}>();

const { currentPage, totalPages, paginatedItems } = usePagination(() => failures, 5);

function failureKey(failure: ThumbnailDownloadFailure): string {
  return `${failure.scope}:${failure.entityId}`;
}

function isRetryingItem(failure: ThumbnailDownloadFailure): boolean {
  return retryingId === failureKey(failure);
}
</script>

<template>
  <div
    v-if="failures.length > 0"
    class="flex flex-col gap-2.5 border-t border-border-subtle/40 pt-3"
  >
    <div class="flex flex-wrap items-center justify-between gap-2">
      <p class="text-xs font-bold tabular-nums text-ink">
        Detalle de fallos ({{ failures.length }})
      </p>
      <TouchButton variant="ghost" @click="emit('copy-report')">
        <Copy class="h-4 w-4 shrink-0" aria-hidden="true" />
        <span>Copiar detalle</span>
      </TouchButton>
    </div>

    <ul aria-label="Miniaturas con fallo de descarga" class="flex flex-col gap-2">
      <li
        v-for="failure in paginatedItems"
        :key="failureKey(failure)"
        class="flex flex-col gap-2 rounded-xl border border-border-subtle/50 bg-surface-input/50 p-3"
      >
        <div class="flex flex-wrap items-center gap-1.5">
          <span
            class="inline-flex items-center rounded-md border border-border-subtle/60 bg-surface-elevated px-2 py-0.5 text-[11px] font-semibold leading-none text-ink-muted"
          >
            {{ failure.scope === 'parent' ? 'Principal' : 'Variante' }}
          </span>
          <span
            class="inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-bold leading-none"
            :class="
              failure.retryable
                ? 'border-status-warning/50 bg-status-warning/15 text-status-warning'
                : 'border-status-danger/50 bg-status-danger/15 text-status-danger'
            "
          >
            <WifiOff v-if="failure.retryable" class="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <AlertCircle v-else class="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{{ failure.retryable ? 'Error de red' : 'Revisar CSV / imagen' }}</span>
          </span>
        </div>

        <div class="min-w-0">
          <p class="break-words text-sm font-semibold text-ink">
            {{ failure.displayName }}
          </p>
          <p v-if="failure.sku" class="text-xs font-medium tabular-nums text-ink-muted">
            SKU: {{ failure.sku }}
          </p>
          <p class="mt-1 break-words text-xs text-ink-muted">
            {{ failure.detail }}
          </p>
        </div>

        <div v-if="failure.retryable" class="flex justify-end">
          <TouchButton
            variant="secondary"
            :disabled="busy && !isRetryingItem(failure)"
            :loading="isRetryingItem(failure)"
            :aria-label="`Reintentar ${failure.displayName}`"
            @click="emit('retry', failure)"
          >
            <RotateCw class="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Reintentar</span>
          </TouchButton>
        </div>
      </li>
    </ul>

    <PaginationBar
      v-model:current-page="currentPage"
      :total-pages="totalPages"
      :total-items="failures.length"
      :page-size="5"
    />
  </div>
</template>
