<script setup lang="ts">
/**
 * @file SettingsAccordionCard.vue
 * @description Tarjeta plegable y accesible para secciones del módulo Ajustes (`/settings`).
 * Mantiene el contenido con `v-show` para preservar formularios con cambios sin guardar y
 * permite colocar botones de ayuda (`#header-extra`) fuera del `<button>` principal (HTML5 válido).
 * @satisfies RC-01, RC-02
 */
import { ChevronDown } from '@lucide/vue';
import { onBeforeUnmount, ref, useId, watch } from 'vue';

const HELP_HIGHLIGHT_DURATION_MS = 1000;

interface Props {
  readonly title: string;
  readonly subtitle: string;
  readonly summary?: string;
  readonly dirty?: boolean;
}

const { title, subtitle, summary = '', dirty = false } = defineProps<Props>();
const expanded = defineModel<boolean>({ default: false });

const panelId = useId();
const highlightExtra = ref(false);
let highlightTimer: ReturnType<typeof setTimeout> | null = null;

function clearHighlightTimer(): void {
  if (highlightTimer !== null) {
    clearTimeout(highlightTimer);
    highlightTimer = null;
  }
}

watch(expanded, (isOpen) => {
  clearHighlightTimer();
  if (!isOpen) {
    highlightExtra.value = false;
    return;
  }
  highlightExtra.value = true;
  highlightTimer = setTimeout(() => {
    highlightExtra.value = false;
    highlightTimer = null;
  }, HELP_HIGHLIGHT_DURATION_MS);
});

onBeforeUnmount(clearHighlightTimer);
</script>

<template>
  <section
    class="flex flex-col rounded-2xl border border-border-subtle/50 bg-surface-elevated p-4 text-ink"
  >
    <div class="flex items-start justify-between gap-2">
      <button
        type="button"
        :aria-expanded="expanded"
        :aria-controls="panelId"
        class="flex min-h-touch min-w-0 flex-1 items-start justify-between gap-2 rounded-lg text-left transition-colors duration-150 ease-pos hover:text-brand-primary focus-visible:outline-none"
        @click="expanded = !expanded"
      >
        <div class="min-w-0 flex-1">
          <div class="flex flex-wrap items-center gap-2">
            <h3 class="font-display text-base font-bold text-ink">{{ title }}</h3>
            <span
              v-if="dirty"
              class="rounded-md border border-status-warn/60 bg-toast-warn px-1.5 py-0.5 text-[11px] font-bold text-status-warn"
            >
              Sin guardar
            </span>
          </div>
          <p v-if="!expanded && summary" class="mt-0.5 truncate text-xs font-medium tabular-nums text-ink-muted">
            {{ summary }}
          </p>
          <p v-else class="mt-0.5 text-xs text-ink-muted">{{ subtitle }}</p>
        </div>

        <ChevronDown
          class="mt-1 h-5 w-5 shrink-0 text-ink-muted transition-transform duration-150 ease-pos"
          :class="expanded ? 'rotate-180' : ''"
          aria-hidden="true"
        />
      </button>

      <div
        v-if="expanded && $slots['header-extra']"
        :data-help-highlight="highlightExtra ? 'true' : undefined"
        class="mt-1 flex shrink-0 items-center rounded-full transition-all duration-300 ease-pos"
        :class="
          highlightExtra
            ? 'scale-110 ring-2 ring-brand-cta/60 ring-offset-2 ring-offset-surface-elevated'
            : ''
        "
      >
        <slot name="header-extra" />
      </div>
    </div>

    <div
      v-show="expanded"
      :id="panelId"
      class="mt-3 flex flex-col gap-3.5 border-t border-border-subtle/35 pt-3.5"
    >
      <slot />
    </div>
  </section>
</template>
