<script setup lang="ts">
/**
 * @file HoldConfirmButton.vue
 * @description Botón táctil de confirmación por pulsación sostenida (`2 s` por defecto) con barra
 * de progreso interna que transiciona de amarillo a verde para evitar cobros por dedazo accidental.
 * Soporta puntero táctil, mouse y teclado (`Enter`/`Space`), limpiando timers en `onBeforeUnmount`.
 * @satisfies RF-13, RC-01, RC-02, RC-03
 */
import { computed, onBeforeUnmount, ref, watch } from 'vue';

const TICK_INTERVAL_MS = 20;
const HALF_PROGRESS_PERCENT = 50;

interface Props {
  readonly durationMs?: number;
  readonly disabled?: boolean;
  readonly loading?: boolean;
  readonly fullWidth?: boolean;
  readonly hintText?: string;
  readonly variant?: 'cta' | 'danger';
  readonly confirmingText?: string;
}

const {
  durationMs = 2000,
  disabled = false,
  loading = false,
  fullWidth = false,
  hintText = 'Mantener 2s',
  variant = 'cta',
  confirmingText = 'Confirmando...',
} = defineProps<Props>();

const emit = defineEmits<{ confirm: [] }>();

const isHolding = ref(false);
const progress = ref(0);
const completed = ref(false);

let holdTimer: ReturnType<typeof setInterval> | null = null;
let startedAt = 0;

function clearHoldTimer(): void {
  if (holdTimer !== null) {
    clearInterval(holdTimer);
    holdTimer = null;
  }
}

function resetHold(): void {
  clearHoldTimer();
  isHolding.value = false;
  progress.value = 0;
}

function completeHold(): void {
  clearHoldTimer();
  isHolding.value = false;
  progress.value = 100;
  completed.value = true;
  emit('confirm');
}

function startHold(): void {
  if (disabled || loading || isHolding.value || completed.value) {
    return;
  }
  isHolding.value = true;
  progress.value = 0;
  startedAt = Date.now();
  holdTimer = setInterval(() => {
    const pct = Math.min(100, ((Date.now() - startedAt) / durationMs) * 100);
    progress.value = pct;
    if (pct >= 100) {
      completeHold();
    }
  }, TICK_INTERVAL_MS);
}

function handlePointerDown(event: PointerEvent): void {
  if (event.pointerType === 'mouse' && event.button !== 0) {
    return;
  }
  startHold();
}

function handleKeyDown(event: KeyboardEvent): void {
  if (event.repeat || (event.key !== 'Enter' && event.key !== ' ')) {
    return;
  }
  event.preventDefault();
  startHold();
}

function handleKeyUp(event: KeyboardEvent): void {
  if (event.key === 'Enter' || event.key === ' ') {
    resetHold();
  }
}

watch(
  () => disabled || loading,
  (isBlocked) => {
    if (isBlocked) {
      resetHold();
    }
  },
);

watch(
  () => loading,
  (isLoading, wasLoading) => {
    if (wasLoading && !isLoading) {
      completed.value = false;
      resetHold();
    }
  },
);

onBeforeUnmount(() => {
  clearHoldTimer();
});

const statusHint = computed(() => {
  if (completed.value || loading) {
    return confirmingText;
  }
  if (isHolding.value) {
    return `${Math.round(progress.value)}%`;
  }
  return hintText;
});

const buttonSurfaceClass = computed(() => {
  if (variant === 'danger') {
    if (completed.value || loading) {
      return 'bg-status-danger text-white';
    }
    if (isHolding.value) {
      return 'bg-[#fee2e2] text-[#7f1d1d] dark:bg-[#450a0a] dark:text-[#fecaca]';
    }
    return 'bg-status-danger text-white hover:brightness-95';
  }
  if (completed.value || loading) {
    return 'bg-status-ok text-white';
  }
  if (isHolding.value) {
    return 'bg-[#fef9c3] text-demo-ink';
  }
  return 'bg-brand-cta text-brand-cta-ink hover:brightness-95';
});

const progressBarClass = computed(() => {
  if (variant === 'danger') {
    if (completed.value || loading) {
      return 'bg-status-danger';
    }
    return progress.value < HALF_PROGRESS_PERCENT ? 'bg-demo-bg' : 'bg-status-danger';
  }
  if (completed.value || loading) {
    return 'bg-status-ok';
  }
  return progress.value < HALF_PROGRESS_PERCENT ? 'bg-demo-bg' : 'bg-[#22c55e]';
});
</script>

<template>
  <button
    type="button"
    :disabled="disabled || loading"
    :aria-busy="loading ? 'true' : undefined"
    class="relative inline-flex min-h-cta min-w-touch select-none touch-none flex-col items-center justify-center overflow-hidden rounded-lg border-2 border-neopop-outline px-4 py-2 font-display shadow-hard-sm transition-[background-color,color,transform,box-shadow] duration-100 ease-pos active:translate-x-[1px] active:translate-y-[1px] active:shadow-none disabled:cursor-not-allowed disabled:opacity-55 disabled:shadow-none"
    :class="[buttonSurfaceClass, fullWidth ? 'w-full' : '']"
    @pointerdown="handlePointerDown"
    @pointerup="resetHold"
    @pointercancel="resetHold"
    @pointerleave="resetHold"
    @keydown="handleKeyDown"
    @keyup="handleKeyUp"
    @blur="resetHold"
    @contextmenu.prevent
  >
    <span
      data-testid="hold-progress-bar"
      aria-hidden="true"
      class="pointer-events-none absolute inset-y-0 left-0 transition-[width,background-color] duration-75 ease-linear"
      :class="progressBarClass"
      :style="{ width: `${progress}%` }"
    />
    <span class="relative z-10 text-base font-bold leading-tight">
      <slot />
    </span>
    <span
      aria-live="polite"
      class="relative z-10 mt-0.5 text-[11px] font-semibold leading-none opacity-95 tabular-nums"
    >
      {{ statusHint }}
    </span>
  </button>
</template>
