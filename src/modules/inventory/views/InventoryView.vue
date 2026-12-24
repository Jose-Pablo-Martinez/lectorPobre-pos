<script setup lang="ts">
/**
 * @file InventoryView.vue
 * @description Vista principal del módulo de Inventario: sub-tabs táctiles (`Catálogo | Entradas`),
 * alta/edición de productos (`pos_only` / `web_sync`) y variantes, ajustes con Kardex, notas de
 * entrada (`ENT-`) con PDF y reporte PDF de inventario completo (`RF-39`).
 * @satisfies RF-01, RF-02, RF-05, RF-06, RF-28, RF-31, RF-39, RNF-02, RC-01, RC-02
 */
import { FileDown, PackagePlus, Plus } from '@lucide/vue';
import { onMounted, ref } from 'vue';
import type {
  ProductVariant,
  ProductWithVariants,
  StockAdjustInput,
} from '@/core/domain';
import { hasAppServices } from '@/platform/appServices';
import type { DateRangeValue } from '@/shared/components/DateRangePicker.vue';
import TouchButton from '@/shared/components/TouchButton.vue';
import { showToast } from '@/shared/composables/useToast';
import { TOAST_DURATION_SHORT_MS, TOAST_MESSAGES } from '@/shared/utils/toastMessages';
import DeleteProductModal from '../components/DeleteProductModal.vue';
import InventoryEntrySheet from '../components/InventoryEntrySheet.vue';
import InventoryFiltersBar from '../components/InventoryFiltersBar.vue';
import InventoryNotesReportView from '../components/InventoryNotesReportView.vue';
import InventoryProductCard from '../components/InventoryProductCard.vue';
import KardexHistoryDrawer from '../components/KardexHistoryDrawer.vue';
import ProductFormSheet from '../components/ProductFormSheet.vue';
import StockAdjustModal from '../components/StockAdjustModal.vue';
import StockPdfExportModal, {
  type StockPdfScopeMode,
} from '../components/StockPdfExportModal.vue';
import {
  INVENTORY_PAGE_SIZE,
  useInventoryCatalogFilters,
} from '../composables/useInventoryCatalogFilters';
import { useInventoryStore } from '../store/inventoryStore';
import { buildUtcDayRangeFromLocalDates } from '../utils/inventoryFormatters';
import type { SaveProductRequest } from '../utils/productFormPayload';

type InventoryTab = 'catalog' | 'entries';

const inventoryStore = useInventoryStore();
const filters = useInventoryCatalogFilters({
  getProducts: () => inventoryStore.products,
  getCategories: () => inventoryStore.categories,
  getSubcategories: () => inventoryStore.subcategories,
  getIncludeInactive: () => inventoryStore.includeInactive,
  getDefaultThreshold: () => inventoryStore.defaultLowStockThreshold,
});

const activeTab = ref<InventoryTab>('catalog');
const entryStartDate = ref('');
const entryEndDate = ref('');

const productFormOpen = ref(false);
const editingProduct = ref<ProductWithVariants | null>(null);
const deleteTarget = ref<ProductWithVariants | null>(null);
const adjustTarget = ref<{ product: ProductWithVariants; variant: ProductVariant } | null>(null);
const kardexTarget = ref<{ product: ProductWithVariants; variant: ProductVariant } | null>(null);
const entrySheetOpen = ref(false);
const pdfModalOpen = ref(false);
const exportingPdf = ref(false);

onMounted(async () => {
  if (!hasAppServices()) {
    return;
  }
  await Promise.all([inventoryStore.loadInventory(true), inventoryStore.loadEntryNotes()]);
});

async function handleShowInactiveChange(showInactive: boolean): Promise<void> {
  await inventoryStore.loadInventory(showInactive);
  filters.resetPagination();
}

function handleClearCatalogFilters(): void {
  filters.clearFilters();
  showToast(TOAST_MESSAGES.filtersCleared, 'info', TOAST_DURATION_SHORT_MS);
}

function openCreateProduct(): void {
  editingProduct.value = null;
  productFormOpen.value = true;
}

function openEditProduct(product: ProductWithVariants): void {
  editingProduct.value = product;
  productFormOpen.value = true;
}

function closeProductForm(): void {
  productFormOpen.value = false;
  editingProduct.value = null;
}

function handleRequestDeleteFromForm(product: ProductWithVariants): void {
  closeProductForm();
  deleteTarget.value = product;
}

async function handleConfirmDeleteProduct(): Promise<void> {
  const target = deleteTarget.value;
  if (!target) {
    return;
  }
  const outcome = await inventoryStore.deleteProduct(target.id);
  if (outcome !== null) {
    deleteTarget.value = null;
  }
}

async function handleSaveProduct(request: SaveProductRequest): Promise<void> {
  const saved = await inventoryStore.saveProduct(request);
  if (saved) {
    closeProductForm();
  }
}

async function handleAdjustSubmit(input: StockAdjustInput): Promise<void> {
  const movement = await inventoryStore.adjustStock(input);
  if (movement) {
    adjustTarget.value = null;
  }
}

function openKardex(product: ProductWithVariants, variant: ProductVariant): void {
  kardexTarget.value = { product, variant };
}

async function handleEntryDateRange(range: DateRangeValue): Promise<void> {
  entryStartDate.value = range.startDate;
  entryEndDate.value = range.endDate;
  await inventoryStore.loadEntryNotes(
    buildUtcDayRangeFromLocalDates(range.startDate, range.endDate),
  );
}

async function handleExportStockPdf(options: {
  readonly scopeMode: StockPdfScopeMode;
  readonly includeCosts: boolean;
}): Promise<void> {
  exportingPdf.value = true;
  try {
    const targetProducts =
      options.scopeMode === 'all_active'
        ? filters.activeCatalogProducts.value
        : filters.filteredProducts.value;
    const exported = await inventoryStore.exportStockPdf({
      products: targetProducts,
      includeCosts: options.includeCosts,
      includeInactive: options.scopeMode === 'filtered' && inventoryStore.includeInactive,
      filtersSummary: filters.buildPdfFiltersSummary(options.scopeMode),
    });
    if (exported) {
      pdfModalOpen.value = false;
    }
  } finally {
    exportingPdf.value = false;
  }
}
</script>

<template>
  <div class="flex flex-col gap-4 pb-6">
    <header class="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
      <div class="min-w-0">
        <h2 class="truncate font-display text-lg font-bold text-ink">Inventario</h2>
        <p class="truncate text-xs text-ink-muted">Catálogo local, variantes y entradas</p>
      </div>

      <div class="flex flex-wrap items-center gap-2">
        <template v-if="activeTab === 'catalog'">
          <TouchButton variant="primary" @click="openCreateProduct">
            <Plus class="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Nuevo producto</span>
          </TouchButton>
          <TouchButton variant="secondary" @click="pdfModalOpen = true">
            <FileDown class="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Exportar PDF</span>
          </TouchButton>
        </template>
        <TouchButton v-else variant="primary" @click="entrySheetOpen = true">
          <PackagePlus class="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Nueva entrada</span>
        </TouchButton>
      </div>
    </header>

    <div
      role="tablist"
      aria-label="Secciones de inventario"
      class="grid grid-cols-2 gap-2 rounded-xl border border-border-subtle/50 bg-surface-elevated p-1.5"
    >
      <button
        type="button"
        role="tab"
        :aria-selected="activeTab === 'catalog'"
        class="min-h-touch rounded-lg px-3 text-sm font-bold transition-colors duration-150 ease-pos"
        :class="
          activeTab === 'catalog'
            ? 'bg-brand-primary text-brand-primary-ink'
            : 'text-ink-muted hover:bg-surface-input hover:text-ink'
        "
        @click="activeTab = 'catalog'"
      >
        Catálogo
      </button>
      <button
        type="button"
        role="tab"
        :aria-selected="activeTab === 'entries'"
        class="min-h-touch rounded-lg px-3 text-sm font-bold transition-colors duration-150 ease-pos"
        :class="
          activeTab === 'entries'
            ? 'bg-brand-primary text-brand-primary-ink'
            : 'text-ink-muted hover:bg-surface-input hover:text-ink'
        "
        @click="activeTab = 'entries'"
      >
        Entradas
      </button>
    </div>

    <template v-if="activeTab === 'catalog'">
      <InventoryFiltersBar
        :search-query="filters.searchQuery.value"
        :selected-category-id="filters.selectedCategoryId.value"
        :selected-subcategory-ids="filters.selectedSubcategoryIds.value"
        :stock-filter="filters.stockFilter.value"
        :scope-filter="filters.scopeFilter.value"
        :show-inactive="inventoryStore.includeInactive"
        :categories="inventoryStore.categories"
        :subcategories="inventoryStore.subcategories"
        @update:search-query="filters.searchQuery.value = $event; filters.resetPagination()"
        @update:selected-category-id="filters.handleCategoryChange"
        @toggle-subcategory="filters.toggleSubcategory"
        @update:stock-filter="filters.stockFilter.value = $event; filters.resetPagination()"
        @update:scope-filter="filters.scopeFilter.value = $event; filters.resetPagination()"
        @update:show-inactive="handleShowInactiveChange"
        @clear-filters="handleClearCatalogFilters"
      />

      <p class="text-xs font-semibold tabular-nums text-ink-muted">
        {{ filters.filteredProducts.value.length }}
        {{
          filters.filteredProducts.value.length === 1
            ? 'producto encontrado'
            : 'productos encontrados'
        }}
      </p>

      <p v-if="inventoryStore.loading" class="py-8 text-center text-sm text-ink-muted">
        Cargando inventario...
      </p>

      <div
        v-else-if="filters.filteredProducts.value.length === 0"
        class="flex flex-col items-center gap-2 rounded-2xl border border-border-subtle/50 bg-surface-elevated p-8 text-center"
      >
        <p class="max-w-sm text-sm font-semibold text-ink">
          {{
            inventoryStore.products.length === 0
              ? 'Sin productos registrados'
              : 'Lo sentimos, el Periquito no encontró productos con los filtros actuales'
          }}
        </p>
      </div>

      <template v-else>
        <div class="grid grid-cols-1 gap-3 lg:grid-cols-2">
          <InventoryProductCard
            v-for="product in filters.paginatedProducts.value"
            :key="product.id"
            :product="product"
            :category-name="filters.categoryNameMap.value[product.categoryId] ?? 'Sin categoría'"
            :default-low-stock-threshold="inventoryStore.defaultLowStockThreshold"
            @edit-product="openEditProduct"
            @delete-product="deleteTarget = $event"
            @adjust-stock="(prod, variant) => (adjustTarget = { product: prod, variant })"
            @view-kardex="openKardex"
          />
        </div>

        <TouchButton
          v-if="filters.hasMoreProducts.value"
          variant="secondary"
          full-width
          @click="filters.visibleLimit.value += INVENTORY_PAGE_SIZE"
        >
          Cargar más productos
        </TouchButton>
      </template>
    </template>

    <InventoryNotesReportView
      v-else
      :notes="inventoryStore.entryNotes"
      :start-date="entryStartDate"
      :end-date="entryEndDate"
      :load-detail="inventoryStore.loadEntryNoteDetail"
      :share-pdf="inventoryStore.shareEntryNotePdf"
      @update:date-range="handleEntryDateRange"
    />

    <ProductFormSheet
      :open="productFormOpen"
      :product="editingProduct"
      :categories="inventoryStore.categories"
      :subcategories="inventoryStore.subcategories"
      :global-low-stock-threshold="inventoryStore.defaultLowStockThreshold"
      :saving="inventoryStore.saving"
      :pick-image="inventoryStore.pickImageForDraft"
      @close="closeProductForm"
      @save="handleSaveProduct"
      @request-delete="handleRequestDeleteFromForm"
    />

    <DeleteProductModal
      :open="deleteTarget !== null"
      :product="deleteTarget"
      :deleting="inventoryStore.saving"
      @close="deleteTarget = null"
      @confirm="handleConfirmDeleteProduct"
    />

    <StockAdjustModal
      :open="adjustTarget !== null"
      :product="adjustTarget?.product ?? null"
      :variant="adjustTarget?.variant ?? null"
      :saving="inventoryStore.saving"
      @close="adjustTarget = null"
      @submit="handleAdjustSubmit"
    />

    <KardexHistoryDrawer
      :open="kardexTarget !== null"
      :product="kardexTarget?.product ?? null"
      :variant="kardexTarget?.variant ?? null"
      :load-page="inventoryStore.loadVariantKardexPage"
      @close="kardexTarget = null"
    />

    <InventoryEntrySheet
      :open="entrySheetOpen"
      :products="inventoryStore.products"
      :categories="inventoryStore.categories"
      :subcategories="inventoryStore.subcategories"
      :default-low-stock-threshold="inventoryStore.defaultLowStockThreshold"
      :saving="inventoryStore.saving"
      :on-create-note="inventoryStore.createEntryNote"
      :on-share-pdf="inventoryStore.shareEntryNotePdf"
      @close="entrySheetOpen = false"
    />

    <StockPdfExportModal
      :open="pdfModalOpen"
      :active-count="filters.activeCatalogProducts.value.length"
      :filtered-count="filters.filteredProducts.value.length"
      :exporting="exportingPdf"
      @close="pdfModalOpen = false"
      @export="handleExportStockPdf"
    />
  </div>
</template>
