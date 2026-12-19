<script setup lang="ts">
/**
 * @file TouchButton.vue
 * @description Botón táctil semántico con tamaño mínimo 48×48 px (56 px en variante `cta`),
 * micro-sombra firma dosificada y transiciones de color/transformación sin `transition-all`.
 * @satisfies RC-01, RC-02, RC-03, RC-06
 */
import { computed } from 'vue';

export type TouchButtonVariant = 'primary' | 'cta' | 'secondary' | 'danger' | 'ghost';

interface Props {
  readonly variant?: TouchButtonVariant;
  readonly type?: 'button' | 'submit' | 'reset';
  readonly disabled?: boolean;
  readonly loading?: boolean;
  readonly fullWidth?: boolean;
}

const {
  variant = 'primary',
  type = 'button',
  disabled = false,
  loading = false,
  fullWidth = false,
} = defineProps<Props>();

const VARIANT_CLASSES: Record<TouchButtonVariant, string> = {
  primary: 'min-h-touch border border-brand-primary bg-brand-primary text-brand-primary-ink',
  cta: 'min-h-cta border-2 border-ink bg-brand-cta text-brand-cta-ink shadow-hard-sm',
  secondary: 'min-h-touch border border-border-subtle bg-surface-elevated text-ink',
  danger: 'min-h-touch border border-status-danger bg-status-danger text-white',
  ghost: 'min-h-touch border border-transparent bg-transparent text-ink hover:bg-surface-input',
};

const buttonClasses = computed(() => [
  'inline-flex min-w-touch items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition-colors duration-150 ease-pos active:translate-y-px disabled:cursor-not-allowed disabled:opacity-50',
  VARIANT_CLASSES[variant],
  fullWidth ? 'w-full' : '',
]);
</script>

<template>
  <button
    :type="type"
    :disabled="disabled || loading"
    :aria-busy="loading ? 'true' : undefined"
    :class="buttonClasses"
  >
    <slot />
  </button>
</template>
