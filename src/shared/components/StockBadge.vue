<script setup lang="ts">
/**
 * @file StockBadge.vue
 * @description Semáforo multimodal de existencias (texto explícito + icono Lucide + color contrastado).
 * @satisfies RF-05, RC-02
 */
import { AlertTriangle, CheckCircle2, XCircle } from '@lucide/vue';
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
    icon: CheckCircle2,
    classes: 'border-status-ok/40 bg-status-ok/10 text-status-ok',
  },
  low_stock: {
    label: 'Stock bajo',
    icon: AlertTriangle,
    classes: 'border-status-warn/40 bg-status-warn/10 text-status-warn',
  },
  out_of_stock: {
    label: 'Agotado',
    icon: XCircle,
    classes: 'border-status-danger/40 bg-status-danger/10 text-status-danger',
  },
} as const;

const meta = computed(() => STATUS_META[status]);
const displayText = computed(() => {
  if (compact && quantity !== undefined) {
    return `${quantity}`;
  }
  if (quantity !== undefined && status !== 'out_of_stock') {
    return `${meta.value.label} (${quantity})`;
  }
  return meta.value.label;
});
</script>

<template>
  <span
    class="inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-xs font-semibold tabular-nums leading-none"
    :class="meta.classes"
  >
    <component :is="meta.icon" class="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
    <span>{{ displayText }}</span>
  </span>
</template>
