<script setup lang="ts">
/**
 * @file BottomSheet.vue
 * @description Panel deslizable inferior en smartphone y modal centrado compacto en tableta XPPen,
 * usando `<dialog>` nativo (`Web:S6819`), `useFocusTrap`, registro en `useModalStack` para botón
 * Atrás Android y botón explícito de cierre (`WCAG 2.2 2.5.7`).
 * @satisfies RC-01, RC-02, RNF-09
 */
import { X } from '@lucide/vue';
import { onBeforeUnmount, toRef, useId, useTemplateRef, watch } from 'vue';
import { useFocusTrap } from '@/shared/composables/useFocusTrap';
import { registerOverlayCloser, unregisterOverlayCloser } from '@/shared/composables/useModalStack';

interface Props {
  readonly open: boolean;
  readonly title: string;
  readonly description?: string;
  readonly closeLabel?: string;
}

const { open, title, description = undefined, closeLabel = 'Cerrar' } = defineProps<Props>();
const emit = defineEmits<{ close: [] }>();

const titleId = useId();
const descriptionId = useId();
const panelRef = useTemplateRef<HTMLElement>('panelRef');
const isOpenRef = toRef(() => open);
let overlayId: number | null = null;

function handleClose(): void {
  emit('close');
}

useFocusTrap(panelRef, isOpenRef, handleClose);

watch(
  isOpenRef,
  (isOpen) => {
    if (isOpen && overlayId === null) {
      overlayId = registerOverlayCloser(handleClose);
      return;
    }
    if (!isOpen && overlayId !== null) {
      unregisterOverlayCloser(overlayId);
      overlayId = null;
    }
  },
  { immediate: true },
);

onBeforeUnmount(() => {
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
      class="fixed inset-0 z-40 flex items-end justify-center overscroll-contain md:items-center md:p-6"
    >
      <button
        type="button"
        tabindex="-1"
        :aria-label="`${closeLabel} al tocar fuera`"
        class="fixed inset-0 border-0 bg-scrim/55 p-0 dark:bg-scrim/75"
        @click="handleClose"
      />
      <Transition name="pos-sheet" appear>
        <dialog
          ref="panelRef"
          open
          aria-modal="true"
          :aria-labelledby="titleId"
          :aria-describedby="description ? descriptionId : undefined"
          tabindex="-1"
          class="pb-safe-viewport relative z-10 m-0 flex max-h-[90dvh] w-full flex-col overflow-hidden rounded-t-2xl border border-border-subtle bg-surface-elevated p-0 text-ink md:max-w-lg md:rounded-2xl md:pb-4"
        >
          <header
            class="flex items-start justify-between gap-3 border-b border-border-subtle/30 px-4 py-3"
          >
            <div class="min-w-0">
              <h2 :id="titleId" class="font-display text-lg font-bold leading-tight text-ink">
                {{ title }}
              </h2>
              <p v-if="description" :id="descriptionId" class="mt-0.5 text-xs text-ink-muted">
                {{ description }}
              </p>
            </div>
            <button
              type="button"
              :aria-label="closeLabel"
              class="inline-flex min-h-touch min-w-touch shrink-0 items-center justify-center rounded-xl text-ink-muted transition-colors duration-150 ease-pos hover:bg-surface-input hover:text-ink active:scale-[0.96]"
              @click="handleClose"
            >
              <X class="h-5 w-5" aria-hidden="true" />
            </button>
          </header>

          <div class="flex-1 overflow-y-auto px-4 py-4">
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
