<script setup lang="ts">
/**
 * @file StockBadge.vue
 * @description Indicador compacto y legible de existencias en español interno (`N disponibles`,
 * `1 disponible`, `Agotado`) con color contrastado y `tabular-nums`, sin iconos redundantes.
 * @satisfies RF-05, RC-02
 */
import { computed } from 'vue';
import type { StockStatus } from '@/core/domain';

interface Props {
  readonly status: StockStatus;
  readonly quantity?: number;
  readonly compact?: boolean;
}

const { status, quantity = undefined, compact = false } = defineProps<Props>();

const STATUS_META = {
  available: {
    label: 'Disponible',
    classes: 'border-status-ok/45 bg-status-ok/10 text-status-ok',
  },
  low_stock: {
    label: 'Pocas piezas',
    classes: 'border-status-warn/45 bg-status-warn/10 text-status-warn',
  },
  out_of_stock: {
    label: 'Agotado',
    classes: 'border-status-danger/45 bg-status-danger/10 text-status-danger',
  },
} as const;

const meta = computed(() => STATUS_META[status]);
const displayText = computed(() => {
  if (compact && quantity !== undefined) {
    return `${quantity}`;
  }
  if (status === 'out_of_stock') {
    return meta.value.label;
  }
  if (quantity !== undefined) {
    return `${quantity} ${quantity === 1 ? 'disponible' : 'disponibles'}`;
  }
  return meta.value.label;
});
</script>

<template>
  <span
    class="inline-flex items-center rounded-lg border px-2.5 py-1 text-sm font-bold tabular-nums leading-none"
    :class="meta.classes"
  >
    {{ displayText }}
  </span>
</template>
