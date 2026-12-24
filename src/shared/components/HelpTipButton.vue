<script setup lang="ts">
/**
 * @file HelpTipButton.vue
 * @description Botón de ayuda (`?`) con estética *Taller Urbano Neo-Pop* (Claro/Oscuro WCAG AA).
 * En escritorio muestra un popover flotante teletransportado exclusivamente con puntero `mouse`
 * (`pointerType === 'mouse'`); en móvil, tableta o al hacer clic delega el diálogo modal accesible
 * a `BottomSheet.vue` (`<dialog>` nativo, backdrop `<button>`, `Escape` y `useModalStack`),
 * evitando desbordes en cualquier pantalla.
 * @satisfies RC-01, RC-02, RC-03
 */
import { computed, onBeforeUnmount, onMounted, ref, useId, useTemplateRef } from 'vue';
import BottomSheet from '@/shared/components/BottomSheet.vue';

const POPOVER_MAX_WIDTH_PX = 280;
const VIEWPORT_MARGIN_PX = 12;
const POPOVER_GAP_PX = 8;
const ESTIMATED_POPOVER_HEIGHT_PX = 150;
const INITIAL_HIGHLIGHT_DURATION_MS = 1000;

interface Props {
  readonly title: string;
  readonly description: string;
  readonly details?: readonly string[];
  readonly ariaLabel?: string;
}

const { title, description, details = [], ariaLabel } = defineProps<Props>();

const triggerRef = useTemplateRef<HTMLButtonElement>('triggerRef');
const popoverId = useId();

const hoverOpen = ref(false);
const dialogOpen = ref(false);
const initialHighlight = ref(true);
let highlightTimer: ReturnType<typeof setTimeout> | null = null;
const popoverCoords = ref<{ readonly left: number; readonly top: number; readonly placeAbove: boolean }>({
  left: VIEWPORT_MARGIN_PX,
  top: VIEWPORT_MARGIN_PX,
  placeAbove: false,
});

const computedAriaLabel = computed(() => ariaLabel ?? `Ayuda sobre ${title}`);

const popoverStyle = computed(() => ({
  left: `${popoverCoords.value.left}px`,
  top: `${popoverCoords.value.top}px`,
  maxWidth: `${POPOVER_MAX_WIDTH_PX}px`,
  transform: popoverCoords.value.placeAbove ? 'translateY(-100%)' : undefined,
}));

function computeClampedPopoverPosition(rect: DOMRect): {
  readonly left: number;
  readonly top: number;
  readonly placeAbove: boolean;
} {
  const maxLeft = Math.max(
    VIEWPORT_MARGIN_PX,
    window.innerWidth - POPOVER_MAX_WIDTH_PX - VIEWPORT_MARGIN_PX,
  );
  const idealLeft = rect.left + rect.width / 2 - POPOVER_MAX_WIDTH_PX / 2;
  const left = Math.min(Math.max(VIEWPORT_MARGIN_PX, idealLeft), maxLeft);
  const spaceBelow = window.innerHeight - rect.bottom - VIEWPORT_MARGIN_PX;
  const placeAbove = spaceBelow < ESTIMATED_POPOVER_HEIGHT_PX && rect.top > ESTIMATED_POPOVER_HEIGHT_PX;
  const top = placeAbove ? rect.top - POPOVER_GAP_PX : rect.bottom + POPOVER_GAP_PX;
  return { left, top, placeAbove };
}

function handlePointerEnter(event: PointerEvent): void {
  if (event.pointerType !== 'mouse' || dialogOpen.value) {
    return;
  }
  const el = triggerRef.value;
  if (el) {
    popoverCoords.value = computeClampedPopoverPosition(el.getBoundingClientRect());
  }
  hoverOpen.value = true;
}

function handlePointerLeave(event: PointerEvent): void {
  if (event.pointerType !== 'mouse') {
    return;
  }
  hoverOpen.value = false;
}

function openDialog(): void {
  hoverOpen.value = false;
  dialogOpen.value = true;
}

function closeDialog(): void {
  dialogOpen.value = false;
}

function clearHighlightTimer(): void {
  if (highlightTimer !== null) {
    clearTimeout(highlightTimer);
    highlightTimer = null;
  }
}

onMounted(() => {
  highlightTimer = setTimeout(() => {
    initialHighlight.value = false;
    highlightTimer = null;
  }, INITIAL_HIGHLIGHT_DURATION_MS);
});

onBeforeUnmount(() => {
  clearHighlightTimer();
  hoverOpen.value = false;
  dialogOpen.value = false;
});
</script>

<template>
  <button
    ref="triggerRef"
    type="button"
    :aria-label="computedAriaLabel"
    :aria-describedby="hoverOpen ? popoverId : undefined"
    :data-help-highlight="initialHighlight ? 'true' : undefined"
    class="relative inline-flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full border border-neopop-outline/25 bg-brand-cta text-brand-cta-ink transition-all duration-300 ease-pos before:absolute before:-inset-3 before:content-[''] hover:opacity-90 focus-visible:outline-none active:scale-95 dark:border-white/25"
    :class="
      initialHighlight
        ? 'scale-110 ring-2 ring-brand-cta/60 ring-offset-2 ring-offset-surface-elevated'
        : ''
    "
    @pointerenter="handlePointerEnter"
    @pointerleave="handlePointerLeave"
    @click.stop="openDialog"
  >
    <span aria-hidden="true" class="font-display text-[11px] font-extrabold leading-none">?</span>
  </button>

  <Teleport to="body">
    <div
      v-if="hoverOpen && !dialogOpen"
      :id="popoverId"
      role="tooltip"
      class="pointer-events-none fixed z-50 rounded-xl border border-neopop-outline/75 bg-surface-elevated p-3 text-left text-xs text-ink shadow-hard-sm"
      :style="popoverStyle"
    >
      <p class="font-display font-bold text-ink">{{ title }}</p>
      <p class="mt-1 leading-relaxed text-ink-muted">{{ description }}</p>
      <ul v-if="details.length > 0" class="mt-1.5 flex flex-col gap-1 text-[11px] text-ink-muted">
        <li v-for="detail in details" :key="detail" class="leading-snug">
          • {{ detail }}
        </li>
      </ul>
    </div>

    <BottomSheet
      :open="dialogOpen"
      :title="title"
      placement="center"
      max-width="sm"
      close-label="Cerrar ayuda"
      @close="closeDialog"
    >
      <p class="text-sm leading-relaxed text-ink-muted">{{ description }}</p>
      <ul
        v-if="details.length > 0"
        class="mt-3 flex flex-col gap-1.5 rounded-xl border border-border-subtle/45 bg-surface-input/60 p-3 text-xs text-ink"
      >
        <li v-for="detail in details" :key="detail" class="leading-snug">
          • {{ detail }}
        </li>
      </ul>
    </BottomSheet>
  </Teleport>
</template>
