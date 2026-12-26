<script setup lang="ts">
/**
 * @file OnboardingGuideStepNav.vue
 * @description Índice táctil no lineal de pasos para la guía rápida (`>= 48×48 px`),
 * mostrado como grilla 4×2 en celular vertical y columna lateral desde `md`.
 * @satisfies RC-01, RC-02
 */
import type { OnboardingGuideStep } from '@/shared/utils/onboardingGuideSteps';

interface Props {
  readonly steps: readonly OnboardingGuideStep[];
  readonly activeIndex: number;
}

const { steps, activeIndex } = defineProps<Props>();

const emit = defineEmits<{
  select: [index: number];
}>();

function getStepButtonClass(index: number): string {
  return index === activeIndex
    ? 'border-2 border-brand-primary bg-brand-primary/15 font-bold text-ink'
    : 'border border-border-subtle/70 bg-surface-input font-medium text-ink-muted hover:text-ink';
}
</script>

<template>
  <nav aria-label="Pasos de la guía rápida" class="min-w-0">
    <ol class="m-0 grid list-none grid-cols-4 gap-2 p-0 md:flex md:flex-col">
      <li v-for="(step, index) in steps" :key="step.id" class="min-w-0">
        <button
          type="button"
          :aria-current="index === activeIndex ? 'step' : undefined"
          :aria-label="`Paso ${index + 1} de ${steps.length}: ${step.title}`"
          class="flex min-h-touch min-w-touch w-full flex-col items-center justify-center gap-1 rounded-lg px-1.5 py-2 transition-[background-color,border-color,color,transform] duration-100 ease-pos active:scale-[0.98] md:flex-row md:justify-start md:gap-2.5 md:px-3"
          :class="getStepButtonClass(index)"
          @click="emit('select', index)"
        >
          <span
            class="flex items-center justify-center gap-1 md:gap-2"
            aria-hidden="true"
          >
            <span class="text-[11px] font-bold tabular-nums leading-none md:text-xs">
              {{ index + 1 }}
            </span>
            <component :is="step.icon" class="h-4 w-4 shrink-0" />
          </span>
          <span
            class="max-w-full truncate text-[11px] leading-tight md:text-xs md:font-semibold"
          >
            {{ step.shortTitle }}
          </span>
        </button>
      </li>
    </ol>
  </nav>
</template>
