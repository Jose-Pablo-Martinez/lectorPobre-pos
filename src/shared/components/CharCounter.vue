<script setup lang="ts">
/**
 * @file CharCounter.vue
 * @description Contador tabular estandarizado de caracteres (`actual / máximo`) con progresión
 * semántica de color: gris (< 80 %), ámbar (>= 80 %) y rojo al alcanzar el límite (100 %).
 * @satisfies RC-01, RC-02
 */
import { computed } from 'vue';

const WARN_RATIO_THRESHOLD = 0.8;

interface Props {
  readonly current: number;
  readonly max: number;
}

const { current, max } = defineProps<Props>();

const toneClass = computed(() => {
  if (max > 0 && current >= max) {
    return 'font-bold text-status-danger';
  }
  if (max > 0 && current / max >= WARN_RATIO_THRESHOLD) {
    return 'font-semibold text-status-warn';
  }
  return 'text-ink-muted';
});
</script>

<template>
  <span class="shrink-0 text-xs tabular-nums" :class="toneClass">
    {{ current }} / {{ max }}
  </span>
</template>
