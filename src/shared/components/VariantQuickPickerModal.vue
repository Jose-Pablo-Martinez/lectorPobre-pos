<script setup lang="ts">
/**
 * @file VariantQuickPickerModal.vue
 * @description Selector táctil rápido de variantes con `<fieldset>` e `<input type="radio">`
 * nativos (`Web:S6819`, navegación nativa por flechas). Mantiene variantes agotadas visibles
 * pero atenuadas e impide sobreventa salvo cuando `allowOutOfStockSelection` está activo.
 * @satisfies RF-05, RF-07, RC-01, RC-02
 */
import { computed, ref, useId, watch } from 'vue';
import type { ProductVariant, ProductWithVariants } from '@/core/domain';
import {
  DEFAULT_LOW_STOCK_THRESHOLD,
  evaluateVariantStockStatus,
  resolveVariantImagePath,
} from '@/core/services/stockRules';
import { formatMoney } from '@/shared/utils/formatMoney';
import BottomSheet from './BottomSheet.vue';
import CachedThumbnail from './CachedThumbnail.vue';
import StockBadge from './StockBadge.vue';

interface Props {
  readonly open: boolean;
  readonly product: ProductWithVariants | null;
  readonly availableStockByVariantId?: Readonly<Record<string, number>>;
  readonly defaultLowStockThreshold?: number;
  readonly allowOutOfStockSelection?: boolean;
}

const {
  open,
  product,
  availableStockByVariantId = undefined,
  defaultLowStockThreshold = DEFAULT_LOW_STOCK_THRESHOLD,
  allowOutOfStockSelection = false,
} = defineProps<Props>();

const emit = defineEmits<{
  select: [variant: ProductVariant];
  close: [];
}>();

const radioGroupName = useId();
const selectedVariantId = ref<string | null>(null);

const variantOptions = computed(() => {
  if (!product) {
    return [];
  }
  return product.variants
    .filter((variant) => variant.isActive)
    .map((variant) => {
      const available = availableStockByVariantId?.[variant.id] ?? variant.stock;
      const threshold = variant.lowStockThreshold ?? defaultLowStockThreshold;
      const status = evaluateVariantStockStatus(Math.max(0, available), threshold);
      const disabled = !allowOutOfStockSelection && available <= 0;
      const attrsSummary = (variant.attributes ?? [])
        .map((attr) => `${attr.attrName}: ${attr.attrValue}`)
        .join(' · ');
      const localSrc = resolveVariantImagePath(product, variant);
      const remoteSrc = variant.remoteImageUrl ?? product.remoteImageUrl;
      return {
        variant,
        available,
        status,
        disabled,
        attrsSummary,
        imageSrc: localSrc ?? remoteSrc,
        fallbackImageSrc: localSrc ? remoteSrc : null,
      };
    });
});

watch(
  () => [open, product?.id],
  () => {
    selectedVariantId.value = null;
  },
  { immediate: true },
);

function chooseOption(index: number): void {
  const option = variantOptions.value[index];
  if (!option || option.disabled) {
    return;
  }
  selectedVariantId.value = option.variant.id;
  emit('select', option.variant);
}
</script>

<template>
  <BottomSheet
    :open="open && product !== null"
    :title="product?.name ?? 'Seleccionar variante'"
    description="Variantes disponibles"
    @close="emit('close')"
  >
    <fieldset class="border-0 p-0">
      <legend class="sr-only">Variantes disponibles</legend>
      <div class="flex flex-col gap-2">
        <label
          v-for="(option, index) in variantOptions"
          :key="option.variant.id"
          class="flex min-h-touch w-full items-center gap-3 rounded-xl border p-3 text-left transition-colors duration-150 ease-pos focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-brand-primary"
          :class="[
            option.disabled ? 'cursor-not-allowed opacity-60' : 'cursor-pointer',
            selectedVariantId === option.variant.id
              ? 'border-brand-primary bg-brand-primary/10'
              : 'border-border-subtle/60 bg-surface-elevated hover:border-brand-primary',
          ]"
        >
          <input
            type="radio"
            :name="radioGroupName"
            :value="option.variant.id"
            :checked="selectedVariantId === option.variant.id"
            :disabled="option.disabled"
            class="sr-only"
            @change="chooseOption(index)"
          />
          <CachedThumbnail
            :src="option.imageSrc"
            :fallback-src="option.fallbackImageSrc"
            :alt="option.variant.label"
            size="sm"
          />
          <div class="min-w-0 flex-1">
            <p class="truncate font-display text-sm font-semibold text-ink">
              {{ option.variant.label }}
            </p>
            <p v-if="option.attrsSummary" class="truncate text-xs text-ink-muted">
              {{ option.attrsSummary }}
            </p>
            <div class="mt-1 flex flex-wrap items-center gap-2">
              <span class="text-sm font-bold tabular-nums text-ink">
                {{ formatMoney(option.variant.priceCents) }}
              </span>
              <StockBadge :status="option.status" :quantity="option.available" />
            </div>
          </div>
        </label>
      </div>
    </fieldset>
  </BottomSheet>
</template>
