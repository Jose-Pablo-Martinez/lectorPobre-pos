<script setup lang="ts">
/**
 * @file ToastRegion.vue
 * @description Región accesible `<output>` / `aria-live="polite"` para confirmaciones rápidas
 * discretas con fondo semántico opaco (verde éxito, rojo error, ámbar aviso, azul info).
 * @satisfies RF-36, RC-02
 */
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from '@lucide/vue';
import { type ToastVariant, useToast } from '@/shared/composables/useToast';

const { toasts, dismissToast } = useToast();

const VARIANT_META: Record<
  ToastVariant,
  { icon: typeof Info; boxClasses: string; iconClasses: string }
> = {
  info: {
    icon: Info,
    boxClasses: 'border-brand-primary bg-toast-info text-ink',
    iconClasses: 'text-brand-primary',
  },
  success: {
    icon: CheckCircle2,
    boxClasses: 'border-status-ok bg-toast-ok text-ink',
    iconClasses: 'text-status-ok',
  },
  warning: {
    icon: AlertTriangle,
    boxClasses: 'border-status-warn bg-toast-warn text-ink',
    iconClasses: 'text-status-warn',
  },
  error: {
    icon: XCircle,
    boxClasses: 'border-status-danger bg-toast-danger text-ink',
    iconClasses: 'text-status-danger',
  },
};
</script>

<template>
  <output
    v-if="toasts.length > 0"
    aria-live="polite"
    aria-label="Notificaciones"
    class="px-safe-viewport pointer-events-none fixed inset-x-0 top-[calc(0.625rem+var(--app-safe-top))] z-[60] md:left-auto md:right-4"
  >
    <TransitionGroup
      name="pos-toast"
      tag="div"
      class="flex w-full flex-col items-center gap-1.5 md:items-end"
    >
      <div
        v-for="item in toasts"
        :key="item.id"
        class="pointer-events-auto flex w-auto max-w-[min(21rem,calc(100vw-2rem))] items-center justify-between gap-2 rounded-xl border-[1.5px] py-1.5 pl-3 pr-1.5 text-xs font-semibold shadow-hard-sm sm:text-sm"
        :class="VARIANT_META[item.variant].boxClasses"
      >
        <div class="flex min-w-0 flex-1 items-center gap-2">
          <component
            :is="VARIANT_META[item.variant].icon"
            class="h-4 w-4 shrink-0"
            :class="VARIANT_META[item.variant].iconClasses"
            aria-hidden="true"
          />
          <span class="min-w-0 flex-1 break-words leading-snug">{{ item.message }}</span>
        </div>
        <button
          type="button"
          aria-label="Cerrar notificación"
          class="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-ink-muted transition-colors duration-150 ease-pos hover:bg-ink/10 hover:text-ink"
          @click="dismissToast(item.id)"
        >
          <X class="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </TransitionGroup>
  </output>
</template>
