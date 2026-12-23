<script setup lang="ts">
/**
 * @file CachedThumbnail.vue
 * @description Miniatura cuadrada offline-first (`aspect-square`, `loading="lazy"`, `decoding="async"`)
 * con respaldo gráfico Lucide cuando no hay imagen cacheada o falla la lectura, y liberación
 * segura de `blob:` en `onBeforeUnmount`.
 * @satisfies RF-07, RNF-03, RC-02
 */
import { Package } from '@lucide/vue';
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import { resolveLocalMediaUrl } from '@/shared/utils/mediaUrl';

interface Props {
  readonly src?: string | null;
  readonly alt: string;
  readonly size?: 'sm' | 'md' | 'lg';
  readonly revokeOnUnmount?: boolean;
}

const { src = null, alt, size = 'md', revokeOnUnmount = false } = defineProps<Props>();

const loadFailed = ref(false);

const SIZE_CLASSES = {
  sm: 'h-12 w-12 rounded-lg',
  md: 'h-20 w-20 rounded-xl',
  lg: 'h-28 w-28 rounded-xl',
} as const;

const ICON_CLASSES = {
  sm: 'h-5 w-5',
  md: 'h-8 w-8',
  lg: 'h-10 w-10',
} as const;

const normalizedSrc = computed(() => resolveLocalMediaUrl(src));

watch(
  [() => src, normalizedSrc],
  ([, nextSrc], [, prevSrc]) => {
    loadFailed.value = false;
    if (revokeOnUnmount && prevSrc && prevSrc !== nextSrc && prevSrc.startsWith('blob:')) {
      URL.revokeObjectURL(prevSrc);
    }
  },
);

onBeforeUnmount(() => {
  if (revokeOnUnmount && normalizedSrc.value?.startsWith('blob:')) {
    URL.revokeObjectURL(normalizedSrc.value);
  }
});
</script>

<template>
  <div
    class="flex aspect-square shrink-0 items-center justify-center overflow-hidden border border-border-subtle/40 bg-surface-input text-ink-muted"
    :class="SIZE_CLASSES[size]"
  >
    <img
      v-if="normalizedSrc && !loadFailed"
      :key="normalizedSrc"
      :src="normalizedSrc"
      :alt="alt"
      decoding="async"
      class="h-full w-full object-cover"
      @error="loadFailed = true"
    />
    <Package v-else :class="ICON_CLASSES[size]" aria-hidden="true" />
  </div>
</template>
