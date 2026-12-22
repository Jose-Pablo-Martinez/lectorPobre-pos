<script setup lang="ts">
/**
 * @file KardexHistoryDrawer.vue
 * @description Panel cronológico del historial de movimientos (`inventory_movements`) de una
 * variante específica: muestra delta con signo tabular, tipo de movimiento, `antes → después`,
 * motivo y fecha local.
 * @satisfies RF-02, RC-01, RC-02
 */
import { History } from '@lucide/vue';
import type { InventoryMovement, ProductVariant, ProductWithVariants } from '@/core/domain';
import BottomSheet from '@/shared/components/BottomSheet.vue';
import { formatLocalDateTime } from '@/shared/utils/formatDate';
import { MOVEMENT_TYPE_LABELS, formatSignedDelta } from '../utils/inventoryFormatters';

interface Props {
  readonly open: boolean;
  readonly product: ProductWithVariants | null;
  readonly variant: ProductVariant | null;
  readonly movements: readonly InventoryMovement[];
  readonly loading?: boolean;
}

const { open, product, variant, movements, loading = false } = defineProps<Props>();

const emit = defineEmits<{ close: [] }>();

function deltaBadgeClass(delta: number): string {
  if (delta > 0) {
    return 'border-status-ok/45 bg-status-ok/10 text-status-ok';
  }
  if (delta < 0) {
    return 'border-status-danger/45 bg-status-danger/10 text-status-danger';
  }
  return 'border-border-subtle/50 bg-surface-input text-ink-muted';
}
</script>

<template>
  <BottomSheet
    :open="open"
    title="Historial de movimientos"
    :description="product && variant ? `${product.name} · ${variant.label}` : undefined"
    placement="auto"
    max-width="lg"
    @close="emit('close')"
  >
    <p v-if="loading" class="py-6 text-center text-sm text-ink-muted">
      Cargando movimientos...
    </p>

    <div
      v-else-if="movements.length === 0"
      class="flex flex-col items-center gap-2 rounded-2xl border border-border-subtle/50 bg-surface-input/50 p-6 text-center"
    >
      <History class="h-7 w-7 text-ink-muted" aria-hidden="true" />
      <p class="text-sm font-semibold text-ink">Sin movimientos registrados</p>
    </div>

    <ul v-else class="flex flex-col gap-2.5" aria-label="Movimientos Kardex">
      <li
        v-for="item in movements"
        :key="item.id"
        class="flex flex-col gap-1.5 rounded-xl border border-border-subtle/50 bg-surface-input/50 p-3"
      >
        <div class="flex items-start justify-between gap-2">
          <span class="text-sm font-bold text-ink">
            {{ MOVEMENT_TYPE_LABELS[item.movementType] }}
          </span>
          <span
            class="shrink-0 rounded-md border px-2 py-0.5 text-xs font-bold tabular-nums"
            :class="deltaBadgeClass(item.quantityDelta)"
          >
            {{ formatSignedDelta(item.quantityDelta) }}
          </span>
        </div>

        <div class="flex flex-wrap items-center justify-between gap-2 text-xs text-ink-muted">
          <span class="font-semibold tabular-nums text-ink">
            {{ item.stockBefore }} → {{ item.stockAfter }}
          </span>
          <span class="tabular-nums">{{ formatLocalDateTime(item.createdAt) }}</span>
        </div>

        <p v-if="item.reason" class="text-xs leading-snug text-ink-muted">
          {{ item.reason }}
        </p>
      </li>
    </ul>
  </BottomSheet>
</template>
