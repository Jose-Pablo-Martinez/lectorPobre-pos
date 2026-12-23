<script setup lang="ts">
/**
 * @file KardexHistoryDrawer.vue
 * @description Panel cronológico filtrable y paginado del historial de movimientos
 * (`inventory_movements`) de una variante: permite filtrar por categoría y periodo (`7/30 días`),
 * cargar más páginas de forma incremental (`30` en `30`) y visualizar `antes → después`.
 * @satisfies RF-02, RC-01, RC-02
 */
import { History } from '@lucide/vue';
import { computed, ref, watch } from 'vue';
import type {
  InventoryMovement,
  MovementType,
  ProductVariant,
  ProductWithVariants,
} from '@/core/domain';
import BottomSheet from '@/shared/components/BottomSheet.vue';
import TouchButton from '@/shared/components/TouchButton.vue';
import TouchSelect, { type TouchSelectOption } from '@/shared/components/TouchSelect.vue';
import { formatLocalDateTime } from '@/shared/utils/formatDate';
import type { KardexPageQuery, KardexPageResult } from '../store/inventoryStore';
import { MOVEMENT_TYPE_LABELS, formatSignedDelta } from '../utils/inventoryFormatters';

type KardexCategoryFilter = 'all' | 'sales' | 'entries' | 'adjusts' | 'partners_csv';
type KardexPeriodFilter = 'all' | '7d' | '30d';

const KARDEX_PAGE_SIZE = 30;
const MS_PER_DAY = 86_400_000;

const CATEGORY_OPTIONS: readonly TouchSelectOption[] = [
  { value: 'all', label: 'Todos los tipos' },
  { value: 'sales', label: 'Ventas y cancelaciones' },
  { value: 'entries', label: 'Entradas y reposiciones' },
  { value: 'adjusts', label: 'Ajustes manuales' },
  { value: 'partners_csv', label: 'Terceros y CSV' },
];

const PERIOD_OPTIONS: readonly { readonly value: KardexPeriodFilter; readonly label: string }[] = [
  { value: 'all', label: 'Todo' },
  { value: '7d', label: '7 días' },
  { value: '30d', label: '30 días' },
];

const CATEGORY_MOVEMENT_TYPES: Readonly<Record<KardexCategoryFilter, readonly MovementType[] | undefined>> = {
  all: undefined,
  sales: ['ticket_sale', 'ticket_cancel_restore', 'ticket_cancel_no_restore'],
  entries: ['initial_load', 'restock'],
  adjusts: ['manual_adjust'],
  partners_csv: [
    'csv_import',
    'partner_consignment_out',
    'partner_consignment_return',
    'partner_wholesale_out',
  ],
};

interface Props {
  readonly open: boolean;
  readonly product: ProductWithVariants | null;
  readonly variant: ProductVariant | null;
  readonly movements?: readonly InventoryMovement[];
  readonly loading?: boolean;
  readonly loadPage?: (query: KardexPageQuery) => Promise<KardexPageResult>;
}

const {
  open,
  product,
  variant,
  movements = [],
  loading = false,
  loadPage = undefined,
} = defineProps<Props>();

const emit = defineEmits<{ close: [] }>();

const categoryFilter = ref<KardexCategoryFilter>('all');
const periodFilter = ref<KardexPeriodFilter>('all');
const pagedItems = ref<readonly InventoryMovement[]>([]);
const hasMore = ref(false);
const hasLoadedOnce = ref(false);
const loadingInitial = ref(false);
const loadingMore = ref(false);
let activeRequestId = 0;

const hasActiveFilters = computed(
  () => categoryFilter.value !== 'all' || periodFilter.value !== 'all',
);

const displayedMovements = computed(() => (loadPage ? pagedItems.value : movements));
const isLoading = computed(() =>
  loadPage ? loadingInitial.value && !hasLoadedOnce.value : loading,
);

function buildFromIso(period: KardexPeriodFilter): string | undefined {
  if (period === 'all') {
    return undefined;
  }
  const days = period === '7d' ? 7 : 30;
  return new Date(Date.now() - days * MS_PER_DAY).toISOString();
}

async function fetchPage(reset: boolean): Promise<void> {
  if (!loadPage || !variant) {
    return;
  }
  const requestId = ++activeRequestId;
  const offset = reset ? 0 : pagedItems.value.length;
  if (reset && !hasLoadedOnce.value) {
    loadingInitial.value = true;
  } else if (!reset) {
    loadingMore.value = true;
  }
  try {
    const result = await loadPage({
      variantId: variant.id,
      limit: KARDEX_PAGE_SIZE,
      offset,
      movementTypes: CATEGORY_MOVEMENT_TYPES[categoryFilter.value],
      fromIso: buildFromIso(periodFilter.value),
    });
    if (requestId !== activeRequestId) {
      return;
    }
    pagedItems.value = reset ? result.items : [...pagedItems.value, ...result.items];
    hasMore.value = result.hasMore;
    hasLoadedOnce.value = true;
  } finally {
    if (requestId === activeRequestId) {
      loadingInitial.value = false;
      loadingMore.value = false;
    }
  }
}

watch(
  () => [open, variant?.id] as const,
  ([isOpen]) => {
    if (!isOpen) {
      activeRequestId += 1;
      pagedItems.value = [];
      hasMore.value = false;
      hasLoadedOnce.value = false;
      loadingInitial.value = false;
      loadingMore.value = false;
      return;
    }
    hasLoadedOnce.value = false;
    categoryFilter.value = 'all';
    periodFilter.value = 'all';
    if (loadPage && variant) {
      void fetchPage(true);
    }
  },
  { immediate: true },
);

function handleCategoryChange(nextValue: string): void {
  categoryFilter.value = nextValue as KardexCategoryFilter;
  void fetchPage(true);
}

function handlePeriodChange(nextPeriod: KardexPeriodFilter): void {
  periodFilter.value = nextPeriod;
  void fetchPage(true);
}

function clearFilters(): void {
  categoryFilter.value = 'all';
  periodFilter.value = 'all';
  void fetchPage(true);
}

function deltaBadgeClass(delta: number): string {
  if (delta > 0) {
    return 'border-status-ok/45 bg-status-ok/10 text-status-ok';
  }
  if (delta < 0) {
    return 'border-status-danger/45 bg-status-danger/10 text-status-danger';
  }
  return 'border-border-subtle/50 bg-surface-input text-ink-muted';
}
</script>

<template>
  <BottomSheet
    :open="open"
    title="Historial de movimientos"
    :description="product && variant ? `${product.name} · ${variant.label}` : undefined"
    placement="auto"
    max-width="lg"
    @close="emit('close')"
  >
    <div class="flex flex-col gap-3">
      <div
        v-if="loadPage"
        class="flex flex-col gap-2.5 rounded-xl border border-border-subtle/50 bg-surface-base/60 p-3"
      >
        <TouchSelect
          :model-value="categoryFilter"
          :options="CATEGORY_OPTIONS"
          label="Tipo de movimiento"
          @update:model-value="handleCategoryChange"
        />

        <fieldset aria-label="Filtrar por periodo" class="grid grid-cols-3 gap-2 border-0 p-0">
          <button
            v-for="opt in PERIOD_OPTIONS"
            :key="opt.value"
            type="button"
            :aria-pressed="periodFilter === opt.value"
            class="min-h-touch rounded-lg border px-2 text-xs font-bold transition-colors duration-150 ease-pos"
            :class="
              periodFilter === opt.value
                ? 'border-brand-primary bg-brand-primary text-brand-primary-ink'
                : 'border-border-subtle/70 bg-surface-input text-ink hover:bg-surface-elevated'
            "
            @click="handlePeriodChange(opt.value)"
          >
            {{ opt.label }}
          </button>
        </fieldset>

        <div class="flex items-center justify-between gap-2 text-xs text-ink-muted">
          <span class="font-semibold tabular-nums">
            Mostrando {{ displayedMovements.length }}
            {{ displayedMovements.length === 1 ? 'movimiento' : 'movimientos' }}
          </span>
          <button
            v-if="hasActiveFilters"
            type="button"
            class="font-bold text-brand-primary underline-offset-2 hover:underline"
            @click="clearFilters"
          >
            Limpiar filtros
          </button>
        </div>
      </div>

      <div class="flex min-h-44 flex-col gap-2.5">
        <p v-if="isLoading" class="py-6 text-center text-sm text-ink-muted">
          Cargando movimientos...
        </p>

        <div
          v-else-if="displayedMovements.length === 0"
          class="flex flex-col items-center gap-2 rounded-2xl border border-border-subtle/50 bg-surface-input/50 p-6 text-center"
        >
          <History class="h-7 w-7 text-ink-muted" aria-hidden="true" />
          <p class="text-sm font-semibold text-ink">
            {{
              hasActiveFilters
                ? 'Sin movimientos con los filtros actuales'
                : 'Sin movimientos registrados'
            }}
          </p>
        </div>

        <template v-else>
          <ul class="flex flex-col gap-2.5" aria-label="Movimientos Kardex">
            <li
              v-for="item in displayedMovements"
              :key="item.id"
              class="flex flex-col gap-1.5 rounded-xl border border-border-subtle/50 bg-surface-input/50 p-3"
            >
              <div class="flex items-start justify-between gap-2">
                <span class="text-sm font-bold text-ink">
                  {{ MOVEMENT_TYPE_LABELS[item.movementType] }}
                </span>
                <span
                  class="shrink-0 rounded-md border px-2 py-0.5 text-xs font-bold tabular-nums"
                  :class="deltaBadgeClass(item.quantityDelta)"
                >
                  {{ formatSignedDelta(item.quantityDelta) }}
                </span>
              </div>

              <div class="flex flex-wrap items-center justify-between gap-2 text-xs text-ink-muted">
                <span class="font-semibold tabular-nums text-ink">
                  {{ item.stockBefore }} → {{ item.stockAfter }}
                </span>
                <span class="tabular-nums">{{ formatLocalDateTime(item.createdAt) }}</span>
              </div>

              <p v-if="item.reason" class="text-xs leading-snug text-ink-muted">
                {{ item.reason }}
              </p>
            </li>
          </ul>

          <TouchButton
            v-if="loadPage && hasMore"
            variant="secondary"
            full-width
            :loading="loadingMore"
            @click="fetchPage(false)"
          >
            Cargar más movimientos
          </TouchButton>
        </template>
      </div>
    </div>
  </BottomSheet>
</template>
