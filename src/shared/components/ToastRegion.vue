<script setup lang="ts">
/**
 * @file ToastRegion.vue
 * @description Región accesible `<output>` / `aria-live="polite"` para confirmaciones rápidas
 * del punto de venta (ej. monto copiado o venta confirmada).
 * @satisfies RF-36, RC-02
 */
import { AlertTriangle, CheckCircle2, Info, XCircle } from '@lucide/vue';
import { type ToastVariant, useToast } from '@/shared/composables/useToast';
import CloseButton from './CloseButton.vue';

const { toasts, dismissToast } = useToast();

const VARIANT_META: Record<ToastVariant, { icon: typeof Info; classes: string }> = {
  info: {
    icon: Info,
    classes: 'border-brand-primary/50 bg-surface-elevated text-ink',
  },
  success: {
    icon: CheckCircle2,
    classes: 'border-status-ok/50 bg-surface-elevated text-ink',
  },
  warning: {
    icon: AlertTriangle,
    classes: 'border-status-warn/60 bg-surface-elevated text-ink',
  },
  error: {
    icon: XCircle,
    classes: 'border-status-danger/60 bg-surface-elevated text-ink',
  },
};
</script>

<template>
  <output
    v-if="toasts.length > 0"
    aria-live="polite"
    aria-label="Notificaciones"
    class="px-safe-viewport pointer-events-none fixed inset-x-0 top-[calc(0.75rem+var(--app-safe-top))] z-[60] md:left-auto md:right-4"
  >
    <TransitionGroup
      name="pos-toast"
      tag="div"
      class="flex w-full flex-col items-center gap-2 md:items-end"
    >
      <div
        v-for="item in toasts"
        :key="item.id"
        class="pointer-events-auto flex w-full max-w-md items-start justify-between gap-2 rounded-xl border px-3 py-2.5 text-sm font-medium shadow-hard-sm"
        :class="VARIANT_META[item.variant].classes"
      >
        <div class="flex min-w-0 flex-1 items-start gap-2">
          <component
            :is="VARIANT_META[item.variant].icon"
            class="mt-0.5 h-4 w-4 shrink-0"
            aria-hidden="true"
          />
          <span class="min-w-0 flex-1 break-words leading-snug">{{ item.message }}</span>
        </div>
        <CloseButton
          label="Cerrar notificación"
          icon-size="sm"
          @click="dismissToast(item.id)"
        />
      </div>
    </TransitionGroup>
  </output>
</template>
