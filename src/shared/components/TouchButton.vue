<script setup lang="ts">
/**
 * @file TouchButton.vue
 * @description Botón táctil semántico con tamaño mínimo 48×48 px (56 px en variante `cta`),
 * micro-sombra firma dosificada y transiciones de color/transformación sin `transition-all`.
 * @satisfies RC-01, RC-02, RC-03, RC-06
 */
import { computed } from 'vue';

export type TouchButtonVariant =
  | 'primary'
  | 'cta'
  | 'secondary'
  | 'danger'
  | 'danger-subtle'
  | 'ghost';

interface Props {
  readonly variant?: TouchButtonVariant;
  readonly type?: 'button' | 'submit' | 'reset';
  readonly disabled?: boolean;
  readonly loading?: boolean;
  readonly fullWidth?: boolean;
  readonly iconOnly?: boolean;
}

const {
  variant = 'primary',
  type = 'button',
  disabled = false,
  loading = false,
  fullWidth = false,
  iconOnly = false,
} = defineProps<Props>();

const VARIANT_CLASSES: Record<TouchButtonVariant, string> = {
  primary:
    'min-h-touch border-[1.5px] border-neopop-outline bg-brand-primary font-display font-bold text-brand-primary-ink shadow-hard-sm hover:brightness-95 active:translate-x-[1px] active:translate-y-[1px] active:shadow-none',
  cta: 'min-h-cta border-2 border-neopop-outline bg-brand-cta font-display text-base font-bold text-brand-cta-ink shadow-hard-sm hover:brightness-95 active:translate-x-[1px] active:translate-y-[1px] active:shadow-none',
  secondary:
    'min-h-touch border border-border-subtle bg-surface-elevated text-ink hover:bg-surface-input active:scale-[0.98]',
  danger:
    'min-h-touch border-[1.5px] border-neopop-outline bg-status-danger-bg font-display font-bold text-white shadow-hard-sm hover:brightness-95 active:translate-x-[1px] active:translate-y-[1px] active:shadow-none',
  'danger-subtle':
    'min-h-touch border-[1.5px] border-status-danger bg-status-danger/10 font-display font-bold text-status-danger shadow-hard-danger hover:bg-status-danger/15 active:translate-x-[1px] active:translate-y-[1px] active:shadow-none dark:bg-status-danger/12 dark:hover:bg-status-danger/18',
  ghost:
    'min-h-touch border border-transparent bg-transparent text-ink hover:bg-surface-input active:scale-[0.98]',
};

const buttonClasses = computed(() => [
  'inline-flex min-w-touch items-center justify-center gap-2 rounded-lg text-sm font-semibold transition-[background-color,border-color,color,transform,box-shadow] duration-100 ease-pos disabled:cursor-not-allowed disabled:opacity-55 disabled:shadow-none',
  iconOnly ? 'px-0 py-0' : 'px-4 py-2',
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
