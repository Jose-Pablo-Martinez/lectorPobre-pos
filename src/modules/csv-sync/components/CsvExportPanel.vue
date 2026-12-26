<script setup lang="ts">
/**
 * @file CsvExportPanel.vue
 * @description Panel de exportación CSV `P6.5-C` v2 exclusivo de variantes `web_sync`
 * (excluye `pos_only`) e historial paginado de `sync_logs`.
 * @satisfies RF-04, RNF-05, RNF-08, RC-01, RC-02
 */
import { FileDown } from '@lucide/vue';
import type { SyncLogRecord } from '@/database/repositories/syncRepository';
import HelpTipButton from '@/shared/components/HelpTipButton.vue';
import PaginationBar from '@/shared/components/PaginationBar.vue';
import TouchButton from '@/shared/components/TouchButton.vue';
import { usePagination } from '@/shared/composables/usePagination';
import { formatLocalDateTime } from '@/shared/utils/formatDate';
import {
  SYNC_DIRECTION_LABELS,
  SYNC_MODE_LABELS,
  formatSyncLogSummary,
} from '../utils/csvSyncFormatters';

const LOGS_PAGE_SIZE = 5;

interface Props {
  readonly exportableCount: number;
  readonly recentLogs: readonly SyncLogRecord[];
  readonly exporting?: boolean;
}

const { exportableCount, recentLogs, exporting = false } = defineProps<Props>();

const emit = defineEmits<{ export: [] }>();

const pager = usePagination(() => recentLogs, LOGS_PAGE_SIZE);
</script>

<template>
  <section
    aria-label="Exportar CSV P6.5-C"
    class="flex flex-col gap-3.5 rounded-2xl border border-border-subtle/50 bg-surface-elevated p-4 text-ink"
  >
    <div class="flex flex-col gap-1">
      <div class="flex items-center gap-2">
        <h3 class="font-display text-base font-bold text-ink">Exportar CSV P6.5-C</h3>
        <HelpTipButton
          title="Alcance de exportación P6.5-C"
          description="El archivo generado sigue el contrato de 9 columnas para actualizar la tienda web."
          :details="[
            'Incluye únicamente variantes web_sync vinculadas con Sanity ID.',
            'Excluye productos locales (pos_only), costos de producción e imágenes locales.',
          ]"
        />
      </div>
      <p class="text-xs text-ink-muted">
        Incluye exclusivamente variantes sincronizables con la tienda web (con Sanity ID). Los
        productos locales se omiten y las salidas a terceros ya están descontadas.
      </p>
    </div>

    <div class="flex items-baseline justify-between rounded-xl border border-brand-primary/35 bg-brand-primary/10 px-3.5 py-3">
      <span class="text-xs font-semibold text-ink">Variantes listas para exportar</span>
      <span class="font-display text-xl font-bold tabular-nums text-brand-primary">
        {{ exportableCount }}
      </span>
    </div>

    <TouchButton
      variant="cta"
      full-width
      :disabled="exportableCount === 0"
      :loading="exporting"
      @click="emit('export')"
    >
      <FileDown class="h-4 w-4 shrink-0" aria-hidden="true" />
      <span>Exportar CSV P6.5-C</span>
    </TouchButton>

    <div class="flex flex-col gap-2 border-t border-border-subtle/35 pt-3">
      <h4 class="font-display text-sm font-bold text-ink">Historial reciente</h4>
      <p
        v-if="recentLogs.length === 0"
        class="rounded-xl border border-dashed border-border-subtle/60 p-5 text-center text-xs text-ink-muted"
      >
        Sin movimientos CSV registrados
      </p>

      <template v-else>
        <ul aria-label="Bitácora de sincronización CSV" class="flex flex-col gap-2">
          <li
            v-for="log in pager.paginatedItems.value"
            :key="log.id"
            class="flex flex-col gap-0.5 rounded-xl border border-border-subtle/45 bg-surface-base/60 px-3 py-2 text-xs"
          >
            <div class="flex items-center justify-between gap-2">
              <span class="truncate font-semibold text-ink">{{ log.fileName }}</span>
              <span class="shrink-0 rounded-md border border-border-subtle/60 bg-surface-input px-1.5 py-0.5 text-[11px] font-bold text-ink-muted">
                {{ SYNC_DIRECTION_LABELS[log.direction] }} · {{ SYNC_MODE_LABELS[log.mode] }}
              </span>
            </div>
            <p class="tabular-nums text-ink-muted">
              {{ formatLocalDateTime(log.createdAt) }} · {{ formatSyncLogSummary(log) }}
            </p>
          </li>
        </ul>

        <PaginationBar
          :current-page="pager.currentPage.value"
          :total-pages="pager.totalPages.value"
          @update:current-page="pager.currentPage.value = $event"
        />
      </template>
    </div>
  </section>
</template>
