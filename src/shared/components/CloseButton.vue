<script setup lang="ts">
/**
 * @file CloseButton.vue
 * @description Botón de cierre estandarizado (`>= 48×48 px`, icono `X` de `@lucide/vue`)
 * para garantizar que el glifo `X` signifique únicamente *cerrar panel/diálogo/notificación*
 * en toda la aplicación (nunca eliminar datos).
 * @satisfies RC-01, RC-02
 */
import { X } from '@lucide/vue';

interface Props {
  readonly label?: string;
  readonly variant?: 'ghost' | 'bordered';
  readonly iconSize?: 'sm' | 'md';
}

const { label = 'Cerrar', variant = 'ghost', iconSize = 'md' } = defineProps<Props>();
const emit = defineEmits<{ click: [] }>();
</script>

<template>
  <button
    type="button"
    :aria-label="label"
    class="inline-flex min-h-touch min-w-touch shrink-0 items-center justify-center rounded-lg text-ink-muted transition-colors duration-150 ease-pos hover:bg-surface-input hover:text-ink active:scale-[0.96]"
    :class="variant === 'bordered' ? 'border border-border-subtle/60 bg-surface-elevated' : ''"
    @click="emit('click')"
  >
    <X :class="iconSize === 'sm' ? 'h-4 w-4' : 'h-5 w-5'" aria-hidden="true" />
  </button>
</template>
