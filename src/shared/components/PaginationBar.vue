<script setup lang="ts">
/**
 * @file PaginationBar.vue
 * @description Barra táctil de paginación reutilizable (`>= 48×48 px`) con cifras tabulares.
 * Se oculta automáticamente cuando `totalPages <= 1` para evitar ruido visual.
 * @satisfies RC-01, RC-02
 */
import { ChevronLeft, ChevronRight } from '@lucide/vue';

interface Props {
  readonly currentPage: number;
  readonly totalPages: number;
  readonly totalItems?: number;
  readonly pageSize?: number;
}

const { currentPage, totalPages } = defineProps<Props>();

const emit = defineEmits<{
  'update:currentPage': [page: number];
}>();

function goToPage(page: number): void {
  if (page < 1 || page > totalPages || page === currentPage) {
    return;
  }
  emit('update:currentPage', page);
}
</script>

<template>
  <nav
    v-if="totalPages > 1"
    aria-label="Paginación"
    class="flex items-center justify-between gap-2 pt-1"
  >
    <button
      type="button"
      :disabled="currentPage <= 1"
      class="inline-flex min-h-touch min-w-touch shrink-0 items-center justify-center gap-1 rounded-lg border border-border-subtle bg-surface-elevated px-3 text-xs font-semibold text-ink transition-colors duration-150 ease-pos hover:bg-surface-input disabled:cursor-not-allowed disabled:opacity-45"
      @click="goToPage(currentPage - 1)"
    >
      <ChevronLeft class="h-4 w-4 shrink-0" aria-hidden="true" />
      <span>Anterior</span>
    </button>

    <span class="text-center text-xs font-semibold tabular-nums text-ink-muted">
      Página {{ currentPage }} de {{ totalPages }}
    </span>

    <button
      type="button"
      :disabled="currentPage >= totalPages"
      class="inline-flex min-h-touch min-w-touch shrink-0 items-center justify-center gap-1 rounded-lg border border-border-subtle bg-surface-elevated px-3 text-xs font-semibold text-ink transition-colors duration-150 ease-pos hover:bg-surface-input disabled:cursor-not-allowed disabled:opacity-45"
      @click="goToPage(currentPage + 1)"
    >
      <span>Siguiente</span>
      <ChevronRight class="h-4 w-4 shrink-0" aria-hidden="true" />
    </button>
  </nav>
</template>
