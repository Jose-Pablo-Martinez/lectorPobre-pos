<script setup lang="ts">
/**
 * @file TouchSwitch.vue
 * @description Interruptor táctil Neo-Pop accesible basado en `<input type="checkbox">` nativo
 * (`Web:S6819`) con objetivo táctil completo `>= 48 px`, contraste WCAG AA Claro/Oscuro y soporte
 * opcional para estado semántico de peligro en confirmaciones irreversibles.
 * @satisfies RC-01, RC-02
 */
import { computed, useId } from 'vue';

interface Props {
  readonly modelValue: boolean;
  readonly label: string;
  readonly description?: string;
  readonly disabled?: boolean;
  readonly id?: string;
  readonly tone?: 'primary' | 'danger';
}

const {
  modelValue,
  label,
  description = undefined,
  disabled = false,
  id = undefined,
  tone = 'primary',
} = defineProps<Props>();

const emit = defineEmits<{
  'update:modelValue': [value: boolean];
}>();

const fallbackId = useId();
const inputId = computed(() => id ?? fallbackId);

const containerClass = computed(() => {
  if (tone === 'danger') {
    return 'border-status-danger/45 bg-status-danger/10';
  }
  return modelValue
    ? 'border-brand-primary/55 bg-brand-primary/10'
    : 'border-border-subtle/50 bg-surface-input';
});

const trackActiveClass = computed(() =>
  tone === 'danger'
    ? 'peer-checked:border-status-danger-bg peer-checked:bg-status-danger-bg'
    : 'peer-checked:border-neopop-outline peer-checked:bg-brand-primary',
);

function handleChange(event: Event): void {
  emit('update:modelValue', (event.target as HTMLInputElement).checked);
}
</script>

<template>
  <label
    :for="inputId"
    class="flex min-h-touch items-center justify-between gap-3 rounded-lg border px-3 py-2 text-sm text-ink transition-[background-color,border-color] duration-150 ease-pos"
    :class="[containerClass, disabled ? 'cursor-not-allowed opacity-55' : 'cursor-pointer']"
  >
    <span class="min-w-0 flex-1">
      <span class="block font-medium leading-snug text-ink">{{ label }}</span>
      <span v-if="description" class="mt-0.5 block text-xs leading-snug text-ink-muted">
        {{ description }}
      </span>
    </span>

    <span class="relative inline-flex h-7 w-12 shrink-0 items-center">
      <input
        :id="inputId"
        type="checkbox"
        :checked="modelValue"
        :disabled="disabled"
        class="peer sr-only"
        @change="handleChange"
      />
      <span
        aria-hidden="true"
        class="h-7 w-12 rounded-full border-[1.5px] border-border-subtle bg-surface-elevated transition-[background-color,border-color] duration-150 ease-pos peer-focus-visible:outline peer-focus-visible:outline-[3px] peer-focus-visible:outline-offset-2 peer-focus-visible:outline-brand-primary"
        :class="trackActiveClass"
      />
      <span
        aria-hidden="true"
        class="pointer-events-none absolute left-1 h-5 w-5 rounded-full border border-neopop-outline/40 bg-ink-muted/85 transition-[transform,background-color] duration-150 ease-pos peer-checked:translate-x-5 peer-checked:border-transparent peer-checked:bg-brand-primary-ink"
        :class="tone === 'danger' ? 'peer-checked:bg-white' : ''"
      />
    </span>
  </label>
</template>
