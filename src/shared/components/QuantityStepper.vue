<script setup lang="ts">
/**
 * @file QuantityStepper.vue
 * @description Control táctil `-` / `+` de >= 48×48 px con separación anti fat-finger (`gap-2`)
 * y cifra tabular central usando `defineModel<number>()` nativo de Vue 3.5.
 * @satisfies RF-11, RC-01, RC-02
 */
import { Minus, Plus } from '@lucide/vue';

interface Props {
  readonly min?: number;
  readonly max?: number;
  readonly disabled?: boolean;
  readonly label?: string;
}

const model = defineModel<number>({ required: true });
const { min = 0, max = 99_999, disabled = false, label = 'Cantidad' } = defineProps<Props>();

function decrement(): void {
  if (disabled || model.value <= min) {
    return;
  }
  model.value = Math.max(min, model.value - 1);
}

function increment(): void {
  if (disabled || model.value >= max) {
    return;
  }
  model.value = Math.min(max, model.value + 1);
}
</script>

<template>
  <fieldset :aria-label="label" class="inline-flex items-center gap-2 border-0 p-0">
    <button
      type="button"
      :aria-label="`Disminuir ${label.toLowerCase()}`"
      :disabled="disabled || model <= min"
      class="inline-flex min-h-touch min-w-touch items-center justify-center rounded-lg border border-border-subtle bg-surface-elevated text-ink transition-colors duration-150 ease-pos hover:bg-surface-input disabled:cursor-not-allowed disabled:opacity-40"
      @click="decrement"
    >
      <Minus class="h-5 w-5" aria-hidden="true" />
    </button>

    <output
      :aria-label="`${label}: ${model}`"
      class="min-w-10 text-center text-base font-bold tabular-nums text-ink"
    >
      {{ model }}
    </output>

    <button
      type="button"
      :aria-label="`Aumentar ${label.toLowerCase()}`"
      :disabled="disabled || model >= max"
      class="inline-flex min-h-touch min-w-touch items-center justify-center rounded-lg border border-brand-primary bg-brand-primary text-brand-primary-ink transition-colors duration-150 ease-pos disabled:cursor-not-allowed disabled:opacity-40"
      @click="increment"
    >
      <Plus class="h-5 w-5" aria-hidden="true" />
    </button>
  </fieldset>
</template>
