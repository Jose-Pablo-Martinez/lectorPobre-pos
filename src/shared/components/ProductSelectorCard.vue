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
}

const {
  product,
  categoryName = '',
  availableStockByVariantId = undefined,
  defaultLowStockThreshold = DEFAULT_LOW_STOCK_THRESHOLD,
  allowOutOfStockSelection = false,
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

const thumbnailSrc = computed(
  () =>
    product.localImagePath ??
    product.remoteImageUrl ??
    activeVariants.value[0]?.localImagePath ??
    null,
);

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
    class="flex min-h-touch w-full flex-col gap-2 rounded-2xl border border-border-subtle/60 bg-surface-elevated p-3 text-left text-ink transition-colors duration-150 ease-pos hover:border-brand-primary active:translate-y-px disabled:cursor-not-allowed disabled:opacity-60"
    @click="handlePress"
  >
    <div class="flex w-full items-start gap-3">
      <CachedThumbnail :src="thumbnailSrc" :alt="product.name" size="sm" />
      <div class="min-w-0 flex-1">
        <p v-if="categoryName" class="truncate text-xs font-medium text-ink-muted">
          {{ categoryName }}
        </p>
        <h3 class="line-clamp-2 font-display text-sm font-semibold leading-snug text-ink">
          {{ product.name }}
        </h3>
      </div>
    </div>

    <div class="mt-auto flex w-full items-center justify-between gap-2 pt-1">
      <span class="text-base font-bold tabular-nums text-ink">{{ priceLabel }}</span>
      <StockBadge :status="stockStatus" :quantity="totalAvailable" />
    </div>

    <p v-if="activeVariants.length > 1" class="text-xs font-medium text-brand-accent">
      {{ activeVariants.length }} variantes disponibles
    </p>
  </button>
</template>
