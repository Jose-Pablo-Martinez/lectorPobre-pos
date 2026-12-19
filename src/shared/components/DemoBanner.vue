<script setup lang="ts">
/**
 * @file DemoBanner.vue
 * @description Banner persistente de alto contraste para distinguir sesiones en Modo Demo (`RC-07`).
 * @satisfies RC-02, RC-07
 */
import { AlertTriangle } from '@lucide/vue';
</script>

<template>
  <output
    aria-live="polite"
    class="px-safe-viewport pt-safe-banner flex w-full items-center justify-center gap-2 bg-demo-bg py-2 text-sm font-semibold text-demo-ink"
  >
    <AlertTriangle class="h-4 w-4 shrink-0" aria-hidden="true" />
    <span>MODO DEMO — Datos ficticios</span>
  </output>
</template>
