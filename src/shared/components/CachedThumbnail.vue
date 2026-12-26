<script setup lang="ts">
/**
 * @file CachedThumbnail.vue
 * @description Miniatura cuadrada offline-first (`aspect-square`, `decoding="async"`) con
 * hidratación asíncrona (`lp-thumb:` en IndexedDB Web), respaldo remoto opcional `fallbackSrc`
 * (clave tras restaurar un respaldo `.db` sin carpeta `thumbnails/`), icono Lucide final y
 * liberación segura de `blob:` en `onBeforeUnmount`.
 * @satisfies RF-07, RNF-03, RC-02
 */
import { Package } from '@lucide/vue';
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import { resolveLocalMediaUrl, resolveLocalMediaUrlAsync } from '@/shared/utils/mediaUrl';

interface Props {
  readonly src?: string | null;
  readonly fallbackSrc?: string | null;
  readonly alt: string;
  readonly size?: 'sm' | 'md' | 'lg';
  readonly revokeOnUnmount?: boolean;
}

const {
  src = null,
  fallbackSrc = null,
  alt,
  size = 'md',
  revokeOnUnmount = false,
} = defineProps<Props>();

const asyncPrimaryUrl = ref<string | null>(null);
const primaryFailed = ref(false);
const fallbackFailed = ref(false);
let hydrationRequestId = 0;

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

const primarySyncUrl = computed(() => resolveLocalMediaUrl(src));
const effectivePrimaryUrl = computed(() => primarySyncUrl.value ?? asyncPrimaryUrl.value);
const resolvedFallbackUrl = computed(() => resolveLocalMediaUrl(fallbackSrc));

const activeImageUrl = computed(() => {
  if (effectivePrimaryUrl.value && !primaryFailed.value) {
    return effectivePrimaryUrl.value;
  }
  if (
    resolvedFallbackUrl.value &&
    !fallbackFailed.value &&
    resolvedFallbackUrl.value !== effectivePrimaryUrl.value
  ) {
    return resolvedFallbackUrl.value;
  }
  return null;
});

function handleImageError(): void {
  if (effectivePrimaryUrl.value && !primaryFailed.value) {
    primaryFailed.value = true;
    return;
  }
  fallbackFailed.value = true;
}

watch(
  [() => src, () => fallbackSrc, primarySyncUrl],
  ([rawSrc, , nextSync], [, , prevSync]) => {
    hydrationRequestId += 1;
    const currentRequestId = hydrationRequestId;
    primaryFailed.value = false;
    fallbackFailed.value = false;
    asyncPrimaryUrl.value = null;

    if (revokeOnUnmount && prevSync && prevSync !== nextSync && prevSync.startsWith('blob:')) {
      URL.revokeObjectURL(prevSync);
    }

    const trimmedSrc = rawSrc?.trim() ?? '';
    if (trimmedSrc.length === 0 || nextSync !== null) {
      return;
    }
    void resolveLocalMediaUrlAsync(trimmedSrc).then((hydrated) => {
      if (currentRequestId !== hydrationRequestId) {
        return;
      }
      if (hydrated) {
        asyncPrimaryUrl.value = hydrated;
      } else {
        primaryFailed.value = true;
      }
    });
  },
  { immediate: true },
);

onBeforeUnmount(() => {
  hydrationRequestId += 1;
  if (revokeOnUnmount && primarySyncUrl.value?.startsWith('blob:')) {
    URL.revokeObjectURL(primarySyncUrl.value);
  }
});
</script>

<template>
  <div
    class="flex aspect-square shrink-0 items-center justify-center overflow-hidden border border-border-subtle/40 bg-surface-input text-ink-muted"
    :class="SIZE_CLASSES[size]"
  >
    <img
      v-if="activeImageUrl"
      :key="activeImageUrl"
      :src="activeImageUrl"
      :alt="alt"
      decoding="async"
      class="h-full w-full object-cover"
      @error="handleImageError"
    />
    <Package v-else :class="ICON_CLASSES[size]" aria-hidden="true" />
  </div>
</template>
