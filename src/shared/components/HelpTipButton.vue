<script setup lang="ts">
/**
 * @file HelpTipButton.vue
 * @description Botón de ayuda (`?`) tonal Azul Maya *Taller Urbano Neo-Pop* (Claro/Oscuro WCAG AA).
 * Visual de `24×24 px` con área táctil efectiva de `48×48 px` (`before:-inset-3`). En escritorio
 * muestra popover flotante teletransportado exclusivamente con puntero `mouse` (cerrándose ante
 * `scroll`/`resize`); en móvil, tableta o al hacer clic delega el diálogo modal a `BottomSheet.vue`
 * (`<dialog>` nativo, `Escape` y `useModalStack`).
 * @satisfies RC-01, RC-02, RC-03
 */
import { CircleHelp } from '@lucide/vue';
import { computed, onBeforeUnmount, onMounted, ref, useId, useTemplateRef, watch } from 'vue';
import BottomSheet from '@/shared/components/BottomSheet.vue';

const POPOVER_MAX_WIDTH_PX = 280;
const VIEWPORT_MARGIN_PX = 12;
const POPOVER_GAP_PX = 8;
const ESTIMATED_POPOVER_HEIGHT_PX = 180;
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
const popoverCoords = ref<{
  readonly left: number;
  readonly top: number;
  readonly placeAbove: boolean;
}>({
  left: VIEWPORT_MARGIN_PX,
  top: VIEWPORT_MARGIN_PX,
  placeAbove: false,
});

const computedAriaLabel = computed(() => ariaLabel ?? `Ayuda sobre ${title}`);

const popoverStyle = computed(() => ({
  left: `${popoverCoords.value.left}px`,
  top: `${popoverCoords.value.top}px`,
  transform: popoverCoords.value.placeAbove ? 'translateY(-100%)' : undefined,
}));

function computeClampedPopoverPosition(rect: DOMRect): {
  readonly left: number;
  readonly top: number;
  readonly placeAbove: boolean;
} {
  const maxWidth = Math.min(POPOVER_MAX_WIDTH_PX, window.innerWidth - VIEWPORT_MARGIN_PX * 2);
  const maxLeft = Math.max(VIEWPORT_MARGIN_PX, window.innerWidth - maxWidth - VIEWPORT_MARGIN_PX);
  const idealLeft = rect.left + rect.width / 2 - maxWidth / 2;
  const left = Math.min(Math.max(VIEWPORT_MARGIN_PX, idealLeft), maxLeft);
  const spaceBelow = window.innerHeight - rect.bottom - VIEWPORT_MARGIN_PX;
  const placeAbove =
    spaceBelow < ESTIMATED_POPOVER_HEIGHT_PX && rect.top > ESTIMATED_POPOVER_HEIGHT_PX;
  const top = placeAbove ? rect.top - POPOVER_GAP_PX : rect.bottom + POPOVER_GAP_PX;
  return { left, top, placeAbove };
}

function dismissHoverPopover(): void {
  hoverOpen.value = false;
}

function removeDismissListeners(): void {
  if (globalThis.window === undefined) {
    return;
  }
  globalThis.window.removeEventListener('scroll', dismissHoverPopover, true);
  globalThis.window.removeEventListener('resize', dismissHoverPopover);
}

watch(hoverOpen, (isOpen) => {
  if (globalThis.window === undefined) {
    return;
  }
  if (isOpen) {
    globalThis.window.addEventListener('scroll', dismissHoverPopover, true);
    globalThis.window.addEventListener('resize', dismissHoverPopover);
    return;
  }
  removeDismissListeners();
});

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
  removeDismissListeners();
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
    class="relative inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-[1.5px] border-brand-primary/75 bg-surface-elevated text-brand-primary shadow-hard-sm transition-[background-color,border-color,color,transform,box-shadow] duration-150 ease-pos before:absolute before:-inset-3 before:content-[''] hover:border-brand-primary hover:bg-brand-primary hover:text-brand-primary-ink active:translate-x-[1px] active:translate-y-[1px] active:shadow-none"
    :class="
      initialHighlight
        ? 'scale-110 ring-2 ring-brand-primary/55 ring-offset-2 ring-offset-surface-elevated motion-reduce:scale-100'
        : ''
    "
    @pointerenter="handlePointerEnter"
    @pointerleave="handlePointerLeave"
    @click.stop="openDialog"
  >
    <span aria-hidden="true" class="font-display text-xs font-extrabold leading-none">?</span>
  </button>

  <Teleport to="body">
    <div
      v-if="hoverOpen && !dialogOpen"
      :id="popoverId"
      role="tooltip"
      class="pointer-events-none fixed z-50 w-full max-w-[min(280px,calc(100vw-24px))] rounded-xl border-[1.5px] border-neopop-outline/75 bg-surface-elevated p-3 text-left text-xs text-ink shadow-hard-sm"
      :style="popoverStyle"
    >
      <div class="flex items-start gap-2">
        <CircleHelp class="mt-0.5 h-4 w-4 shrink-0 text-brand-primary" aria-hidden="true" />
        <p class="font-display font-bold leading-snug text-ink">{{ title }}</p>
      </div>
      <p class="mt-1.5 leading-relaxed text-ink-muted">{{ description }}</p>
      <ul
        v-if="details.length > 0"
        class="mt-2 list-disc space-y-1 pl-4 text-[11px] text-ink-muted marker:text-brand-primary"
      >
        <li v-for="detail in details" :key="detail" class="leading-snug">
          {{ detail }}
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
        class="mt-3 list-disc space-y-1.5 rounded-xl border border-border-subtle/45 bg-surface-input/60 py-3 pl-7 pr-3 text-xs text-ink marker:text-brand-primary"
      >
        <li v-for="detail in details" :key="detail" class="leading-snug">
          {{ detail }}
        </li>
      </ul>
    </BottomSheet>
  </Teleport>
</template>
