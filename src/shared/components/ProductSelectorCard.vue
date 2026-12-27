<script setup lang="ts">
/**
 * @file ProductSelectorCard.vue
 * @description Tarjeta táctil del selector visual (`RF-07`): 1 tarjeta por producto padre con
 * miniatura cacheada, categoría, precio único o rango (`Desde $XX.XX`) en `tabular-nums` y
 * semáforo multimodal agregado. Emite `select-simple` (1 toque) o `open-variants` (<= 3 toques).
 * @satisfies RF-05, RF-07, RC-01, RC-02
 */
import { computed } from 'vue';
import type { ProductVariant, ProductWithVariants } from '@/core/domain';
import {
  DEFAULT_LOW_STOCK_THRESHOLD,
  evaluateParentProductStockStatus,
} from '@/core/services/stockRules';
import { formatPriceRange } from '@/shared/utils/formatMoney';
import CachedThumbnail from './CachedThumbnail.vue';
import StockBadge from './StockBadge.vue';

interface Props {
  readonly product: ProductWithVariants;
  readonly categoryName?: string;
  readonly availableStockByVariantId?: Readonly<Record<string, number>>;
  readonly defaultLowStockThreshold?: number;
  readonly allowOutOfStockSelection?: boolean;
  readonly recentlyAdded?: boolean;
  readonly selectedCount?: number;
}

const {
  product,
  categoryName = '',
  availableStockByVariantId = undefined,
  defaultLowStockThreshold = DEFAULT_LOW_STOCK_THRESHOLD,
  allowOutOfStockSelection = false,
  recentlyAdded = false,
  selectedCount = 0,
} = defineProps<Props>();

const emit = defineEmits<{
  'select-simple': [variant: ProductVariant];
  'open-variants': [product: ProductWithVariants];
}>();

const activeVariants = computed(() => product.variants.filter((variant) => variant.isActive));

const projectedVariants = computed(() =>
  activeVariants.value.map((variant) => ({
    ...variant,
    stock: availableStockByVariantId?.[variant.id] ?? variant.stock,
  })),
);

const stockStatus = computed(() =>
  evaluateParentProductStockStatus(projectedVariants.value, defaultLowStockThreshold),
);

const totalAvailable = computed(() =>
  projectedVariants.value.reduce((sum, variant) => sum + Math.max(0, variant.stock), 0),
);

const priceLabel = computed(() =>
  formatPriceRange(activeVariants.value.map((variant) => variant.priceCents)),
);

const isDisabled = computed(
  () =>
    activeVariants.value.length === 0 ||
    (!allowOutOfStockSelection && stockStatus.value === 'out_of_stock'),
);

const localThumbnailSrc = computed(
  () =>
    product.localImagePath ??
    activeVariants.value.find((variant) => variant.localImagePath)?.localImagePath ??
    null,
);

const remoteThumbnailSrc = computed(
  () =>
    product.remoteImageUrl ??
    activeVariants.value.find((variant) => variant.remoteImageUrl)?.remoteImageUrl ??
    null,
);

const thumbnailSrc = computed(() => localThumbnailSrc.value ?? remoteThumbnailSrc.value);
const thumbnailFallbackSrc = computed(() =>
  localThumbnailSrc.value ? remoteThumbnailSrc.value : null,
);

const cardStateClass = computed(() => {
  if (recentlyAdded) {
    return 'border-2 border-status-ok bg-status-ok/15 ring-2 ring-status-ok/35 dark:bg-status-ok/20';
  }
  if (selectedCount > 0) {
    return 'border-2 border-brand-primary/70 bg-surface-elevated hover:border-brand-primary';
  }
  return 'border border-border-subtle/60 bg-surface-elevated hover:border-brand-primary';
});

function handlePress(): void {
  if (isDisabled.value) {
    return;
  }
  if (activeVariants.value.length === 1) {
    const singleVariant = activeVariants.value[0];
    if (singleVariant) {
      emit('select-simple', singleVariant);
    }
    return;
  }
  emit('open-variants', product);
}
</script>

<template>
  <button
    type="button"
    :disabled="isDisabled"
    class="flex min-h-touch w-full flex-col gap-2 overflow-hidden rounded-2xl p-3 text-left text-ink transition-[background-color,border-color,box-shadow,transform] duration-150 ease-pos active:translate-y-px disabled:cursor-not-allowed disabled:opacity-60"
    :class="cardStateClass"
    @click="handlePress"
  >
    <div class="flex w-full items-start gap-3">
      <CachedThumbnail
        :src="thumbnailSrc"
        :fallback-src="thumbnailFallbackSrc"
        :alt="product.name"
        size="sm"
      />
      <div class="min-w-0 flex-1">
        <div class="flex items-start justify-between gap-1.5">
          <p v-if="categoryName" class="truncate text-xs font-medium text-ink-muted">
            {{ categoryName }}
          </p>
          <span v-else class="flex-1" />
          <span
            v-if="selectedCount > 0"
            :aria-label="`Cantidad agregada: ${selectedCount}`"
            class="shrink-0 rounded-md bg-brand-primary px-1.5 py-0.5 text-xs font-bold leading-none tabular-nums text-brand-primary-ink"
          >
            {{ selectedCount }}
          </span>
        </div>
        <h3 class="line-clamp-2 font-display text-sm font-semibold leading-snug text-ink">
          {{ product.name }}
        </h3>
      </div>
    </div>

    <div class="mt-auto flex w-full flex-wrap items-center justify-between gap-2 pt-1">
      <span class="text-base font-bold tabular-nums text-ink">{{ priceLabel }}</span>
      <StockBadge :status="stockStatus" :quantity="totalAvailable" />
    </div>

    <p v-if="activeVariants.length > 1" class="text-xs font-medium text-brand-accent">
      {{ activeVariants.length }} variantes disponibles
    </p>
  </button>
</template>
