<script setup lang="ts">
import { AlertTriangle, Store } from '@lucide/vue';
import { computed } from 'vue';
import { RouterView } from 'vue-router';
import { readEnvConfig, type AppEnvConfig } from '@/shared/utils/envConfig';

interface Props {
  readonly envSource?: Readonly<Partial<Record<string, string | undefined>>>;
}

const { envSource = undefined } = defineProps<Props>();

const config = computed<AppEnvConfig>(() => readEnvConfig(envSource));
</script>

<template>
  <div class="pb-safe-viewport flex min-h-dvh flex-col bg-surface text-ink">
    <output
      v-if="config.forceDemoMode"
      aria-live="polite"
      class="px-safe-viewport pt-safe-banner flex w-full items-center justify-center gap-2 bg-demo-bg py-2 text-sm font-semibold text-demo-ink"
    >
      <AlertTriangle class="h-4 w-4 shrink-0" aria-hidden="true" />
      <span>MODO DEMO — Datos ficticios</span>
    </output>

    <header
      class="px-safe-viewport border-b border-border-subtle/30 bg-surface-elevated py-3"
      :class="{ 'pt-safe-header': !config.forceDemoMode }"
    >
      <div class="mx-auto flex max-w-5xl items-center justify-between gap-3">
        <div class="flex items-center gap-3">
          <span
            class="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-brand-primary text-brand-primary-ink"
            aria-hidden="true"
          >
            <Store class="h-5 w-5" />
          </span>
          <div>
            <h1 class="font-display text-lg font-bold leading-tight text-ink">LectorPobre POS</h1>
            <p class="text-xs text-ink-muted">
              Entorno: <span class="font-medium text-ink">{{ config.appEnv }}</span>
            </p>
          </div>
        </div>

        <p class="text-xs font-medium tabular-nums text-ink-muted">
          Stock mínimo: <span class="text-ink">{{ config.lowStockDefault }}</span>
        </p>
      </div>
    </header>

    <main class="px-safe-viewport mx-auto w-full max-w-5xl flex-1 py-6">
      <RouterView />
    </main>
  </div>
</template>
