<script setup lang="ts">
/**
 * @file InventoryProductCard.vue
 * @description Tarjeta de producto padre y sus variantes para el módulo de Inventario:
 * muestra miniatura cacheada, origen (`Web` / `Solo POS`), `StockBadge` tabular sin iconos,
 * precio `$ MXN` y acciones táctiles directas (`Editar`, `Ajustar`, `Kardex`).
 * @satisfies RF-02, RF-05, RC-01, RC-02
 */
import { computed } from 'vue';
import type { ProductVariant, ProductWithVariants, StockStatus } from '@/core/domain';
import {
  DEFAULT_LOW_STOCK_THRESHOLD,
  evaluateVariantStockStatus,
  resolveVariantThumbnailSources,
} from '@/core/services/stockRules';
import CachedThumbnail from '@/shared/components/CachedThumbnail.vue';
import StockBadge from '@/shared/components/StockBadge.vue';
import TouchButton from '@/shared/components/TouchButton.vue';
import { formatMoney } from '@/shared/utils/formatMoney';
import { PRODUCT_SCOPE_LABELS } from '../utils/inventoryFormatters';

interface Props {
  readonly product: ProductWithVariants;
  readonly categoryName: string;
  readonly defaultLowStockThreshold?: number;
}

const {
  product,
  categoryName,
  defaultLowStockThreshold = DEFAULT_LOW_STOCK_THRESHOLD,
} = defineProps<Props>();

const emit = defineEmits<{
  'edit-product': [product: ProductWithVariants];
  'delete-product': [product: ProductWithVariants];
  'adjust-stock': [product: ProductWithVariants, variant: ProductVariant];
  'view-kardex': [product: ProductWithVariants, variant: ProductVariant];
}>();

const primaryLocalImagePath = computed(() => {
  if (product.localImagePath) {
    return product.localImagePath;
  }
  return product.variants.find((variant) => variant.localImagePath)?.localImagePath ?? null;
});

const primaryRemoteImagePath = computed(() => {
  if (product.remoteImageUrl) {
    return product.remoteImageUrl;
  }
  return product.variants.find((variant) => variant.remoteImageUrl)?.remoteImageUrl ?? null;
});

const primaryImagePath = computed(
  () => primaryLocalImagePath.value ?? primaryRemoteImagePath.value,
);
const fallbackImagePath = computed(() =>
  primaryLocalImagePath.value ? primaryRemoteImagePath.value : null,
);

const scopeBadgeClass = computed(() =>
  product.productScope === 'web_sync'
    ? 'border-brand-primary/45 bg-brand-primary/10 text-brand-primary'
    : 'border-border-subtle/70 bg-surface-input text-ink-muted',
);

const isMultiVariant = computed(() => product.variants.length > 1);

function getVariantStatus(variant: ProductVariant): StockStatus {
  const threshold = variant.lowStockThreshold ?? defaultLowStockThreshold;
  return evaluateVariantStockStatus(variant.stock, threshold);
}

function getVariantDisplayLabel(variant: ProductVariant): string {
  if (!isMultiVariant.value && variant.isDefault) {
    return 'Única presentación';
  }
  return variant.label;
}

function getVariantThumbnailProps(variant: ProductVariant): {
  readonly src: string | null;
  readonly fallbackSrc: string | null;
} {
  const { localPath, fallbackSrc } = resolveVariantThumbnailSources(product, variant);
  return {
    src: localPath ?? fallbackSrc,
    fallbackSrc: localPath ? fallbackSrc : null,
  };
}
</script>

<template>
  <article
    class="flex flex-col gap-3 rounded-2xl border border-border-subtle/50 bg-surface-elevated p-4"
    :class="product.isActive ? '' : 'opacity-75'"
  >
    <div
      class="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between lg:flex-col xl:flex-row"
    >
      <div class="flex min-w-0 flex-1 items-start gap-3">
        <CachedThumbnail
          :src="primaryImagePath"
          :fallback-src="fallbackImagePath"
          :alt="product.name"
          size="sm"
        />

        <div class="min-w-0 flex-1">
          <div class="flex flex-wrap items-center gap-1.5">
            <span
              class="inline-flex items-center whitespace-nowrap rounded-md border px-2 py-0.5 text-[11px] font-bold leading-none"
              :class="scopeBadgeClass"
            >
              {{ PRODUCT_SCOPE_LABELS[product.productScope] }}
            </span>
            <span
              v-if="!product.isActive"
              class="inline-flex items-center whitespace-nowrap rounded-md border border-border-subtle/60 bg-surface-input px-2 py-0.5 text-[11px] font-semibold leading-none text-ink-muted"
            >
              Inactivo
            </span>
            <span class="min-w-0 truncate text-xs text-ink-muted">{{ categoryName }}</span>
          </div>

          <h3 class="mt-1 line-clamp-2 break-words font-display text-base font-bold leading-snug text-ink">
            {{ product.name }}
          </h3>
        </div>
      </div>

      <div class="grid grid-cols-2 gap-3 sm:flex sm:shrink-0 sm:items-center lg:grid lg:grid-cols-2 xl:flex">
        <TouchButton
          variant="secondary"
          :aria-label="`Editar ${product.name}`"
          @click="emit('edit-product', product)"
        >
          Editar
        </TouchButton>
        <TouchButton
          variant="danger-subtle"
          :aria-label="`Eliminar ${product.name}`"
          @click="emit('delete-product', product)"
        >
          Eliminar
        </TouchButton>
      </div>
    </div>

    <ul
      class="flex flex-col gap-2 border-t border-border-subtle/35 pt-3"
      :aria-label="`Variantes de ${product.name}`"
    >
      <li
        v-for="variant in product.variants"
        :key="variant.id"
        class="flex flex-col gap-2 rounded-xl border border-border-subtle/40 bg-surface-input/60 p-2.5 sm:flex-row sm:items-center sm:justify-between"
        :class="variant.isActive ? '' : 'opacity-70'"
      >
        <div class="flex min-w-0 flex-1 items-start gap-2.5">
          <CachedThumbnail
            v-if="isMultiVariant"
            :src="getVariantThumbnailProps(variant).src"
            :fallback-src="getVariantThumbnailProps(variant).fallbackSrc"
            :alt="`${product.name} · ${variant.label}`"
            size="sm"
          />

          <div class="min-w-0 flex-1">
            <div class="flex flex-wrap items-center gap-2">
              <span class="truncate text-sm font-semibold text-ink">
                {{ getVariantDisplayLabel(variant) }}
              </span>
              <span v-if="!variant.isActive" class="text-[11px] font-semibold text-ink-muted">
                (Inactiva)
              </span>
              <span v-if="variant.sku" class="text-xs font-medium tabular-nums text-ink-muted">
                {{ variant.sku }}
              </span>
            </div>

            <div class="mt-1.5 flex flex-wrap items-center gap-2">
              <span class="text-sm font-bold tabular-nums text-ink">
                {{ formatMoney(variant.priceCents) }} MXN
              </span>
              <StockBadge :status="getVariantStatus(variant)" :quantity="variant.stock" />
            </div>
          </div>
        </div>

        <div class="flex shrink-0 items-center gap-2">
          <TouchButton
            variant="secondary"
            :aria-label="`Modificar piezas de ${product.name} ${variant.label}`"
            @click="emit('adjust-stock', product, variant)"
          >
            Piezas
          </TouchButton>
          <TouchButton
            variant="ghost"
            :aria-label="`Ver historial de ${product.name} ${variant.label}`"
            @click="emit('view-kardex', product, variant)"
          >
            Historial
          </TouchButton>
        </div>
      </li>
    </ul>
  </article>
</template>
