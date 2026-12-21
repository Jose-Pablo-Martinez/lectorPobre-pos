<script setup lang="ts">
/**
 * @file BottomSheet.vue
 * @description Contenedor adaptativo MD3:
 * - Celular vertical (`phone-portrait`): *Bottom Sheet* deslizable con manija de arrastre (`>= 80 px` cierra).
 * - Celular horizontal (`phone-landscape`) y tableta vertical (`tablet-portrait`): *Side Sheet* derecho
 *   a altura completa aprovechando mejor el espacio real.
 * - Tableta horizontal / escritorio (`tablet-landscape`): modal compacto centrado.
 * Usa `<dialog>` nativo (`Web:S6819`), `useFocusTrap`, `useModalStack` y `CloseButton` (`WCAG 2.2 2.5.7`).
 * @satisfies RC-01, RC-02, RNF-09
 */
import { computed, onBeforeUnmount, ref, toRef, useId, useTemplateRef, watch } from 'vue';
import { useFocusTrap } from '@/shared/composables/useFocusTrap';
import { registerOverlayCloser, unregisterOverlayCloser } from '@/shared/composables/useModalStack';
import { useViewportLayout } from '@/shared/composables/useViewportLayout';
import CloseButton from './CloseButton.vue';

export type SheetPlacement = 'auto' | 'bottom' | 'side';

const DRAG_CLOSE_THRESHOLD_PX = 80;

interface Props {
  readonly open: boolean;
  readonly title: string;
  readonly description?: string;
  readonly closeLabel?: string;
  readonly placement?: SheetPlacement;
}

const {
  open,
  title,
  description = undefined,
  closeLabel = 'Cerrar',
  placement = 'auto',
} = defineProps<Props>();
const emit = defineEmits<{ close: [] }>();

const titleId = useId();
const descriptionId = useId();
const panelRef = useTemplateRef<HTMLElement>('panelRef');
const isOpenRef = toRef(() => open);
const { isPhonePortrait, isPhoneLandscape, isTabletPortrait } = useViewportLayout();

let overlayId: number | null = null;
let dragStartY: number | null = null;
const dragOffsetY = ref(0);
const isDragging = ref(false);

const sheetMode = computed<'bottom' | 'side' | 'center'>(() => {
  if (placement === 'side') {
    return 'side';
  }
  if (placement === 'bottom') {
    return 'bottom';
  }
  if (isPhoneLandscape.value || isTabletPortrait.value) {
    return 'side';
  }
  if (isPhonePortrait.value) {
    return 'bottom';
  }
  return 'center';
});

const containerLayoutClass = computed(() => {
  if (sheetMode.value === 'side') {
    return 'items-stretch justify-end';
  }
  if (sheetMode.value === 'bottom') {
    return 'items-end justify-center';
  }
  return 'items-center justify-center p-6';
});

const panelLayoutClass = computed(() => {
  if (sheetMode.value === 'side') {
    return 'pr-safe-viewport pb-safe-viewport h-dvh w-full max-w-[min(420px,88vw)] rounded-l-2xl border-0 border-l';
  }
  if (sheetMode.value === 'bottom') {
    return 'pb-safe-viewport max-h-[90dvh] w-full rounded-t-2xl border border-b-0';
  }
  return 'max-h-[90dvh] w-full max-w-lg rounded-2xl border pb-4';
});

const panelTransitionName = computed(() =>
  sheetMode.value === 'side' ? 'pos-side-sheet' : 'pos-sheet',
);

const dragPanelStyle = computed(() => {
  if (sheetMode.value !== 'bottom' || dragOffsetY.value === 0) {
    return undefined;
  }
  return {
    transform: `translateY(${dragOffsetY.value}px)`,
    transition: isDragging.value ? 'none' : 'transform 160ms var(--ease-pos)',
  };
});

function resetDragState(): void {
  dragStartY = null;
  isDragging.value = false;
  dragOffsetY.value = 0;
}

function handleClose(): void {
  resetDragState();
  emit('close');
}

function handleDragStart(event: PointerEvent): void {
  if (sheetMode.value !== 'bottom') {
    return;
  }
  dragStartY = event.clientY;
  isDragging.value = true;
}

function handleDragMove(event: PointerEvent): void {
  if (!isDragging.value || dragStartY === null) {
    return;
  }
  const deltaY = event.clientY - dragStartY;
  dragOffsetY.value = Math.max(0, deltaY);
}

function handleDragEnd(): void {
  if (!isDragging.value) {
    return;
  }
  if (dragOffsetY.value >= DRAG_CLOSE_THRESHOLD_PX) {
    handleClose();
    return;
  }
  resetDragState();
}

useFocusTrap(panelRef, isOpenRef, handleClose);

watch(
  isOpenRef,
  (isOpen) => {
    if (isOpen && overlayId === null) {
      overlayId = registerOverlayCloser(handleClose);
      return;
    }
    if (!isOpen) {
      resetDragState();
      if (overlayId !== null) {
        unregisterOverlayCloser(overlayId);
        overlayId = null;
      }
    }
  },
  { immediate: true },
);

onBeforeUnmount(() => {
  resetDragState();
  if (overlayId !== null) {
    unregisterOverlayCloser(overlayId);
    overlayId = null;
  }
});
</script>

<template>
  <Transition name="pos-backdrop">
    <div
      v-if="open"
      class="fixed inset-0 z-40 flex overscroll-contain"
      :class="containerLayoutClass"
    >
      <button
        type="button"
        tabindex="-1"
        :aria-label="`${closeLabel} al tocar fuera`"
        class="fixed inset-0 border-0 bg-scrim/55 p-0 dark:bg-scrim/75"
        @click="handleClose"
      />
      <Transition :name="panelTransitionName" appear>
        <dialog
          ref="panelRef"
          open
          aria-modal="true"
          :aria-labelledby="titleId"
          :aria-describedby="description ? descriptionId : undefined"
          tabindex="-1"
          :style="dragPanelStyle"
          class="relative z-10 m-0 flex flex-col overflow-hidden border-border-subtle bg-surface-elevated p-0 text-ink"
          :class="panelLayoutClass"
        >
          <div
            v-if="sheetMode === 'bottom'"
            data-testid="sheet-drag-handle"
            aria-hidden="true"
            class="flex shrink-0 touch-none justify-center pb-1 pt-2.5"
            @pointerdown="handleDragStart"
            @pointermove="handleDragMove"
            @pointerup="handleDragEnd"
            @pointercancel="resetDragState"
          >
            <span class="h-1.5 w-10 rounded-full bg-border-subtle/50" />
          </div>

          <header
            class="flex items-start justify-between gap-3 border-b border-border-subtle/30 px-4"
            :class="sheetMode === 'side' ? 'py-2' : 'py-3'"
          >
            <div class="min-w-0">
              <h2
                :id="titleId"
                class="font-display font-bold leading-tight text-ink"
                :class="sheetMode === 'side' ? 'text-base' : 'text-lg'"
              >
                {{ title }}
              </h2>
              <p v-if="description" :id="descriptionId" class="mt-0.5 text-xs text-ink-muted">
                {{ description }}
              </p>
            </div>
            <CloseButton :label="closeLabel" @click="handleClose" />
          </header>

          <div class="flex-1 overflow-y-auto px-4 py-3">
            <slot />
          </div>

          <footer v-if="$slots.footer" class="border-t border-border-subtle/30 px-4 pt-3">
            <slot name="footer" />
          </footer>
        </dialog>
      </Transition>
    </div>
  </Transition>
</template>
