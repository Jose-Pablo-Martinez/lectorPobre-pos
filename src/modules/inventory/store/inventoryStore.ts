/**
 * @file inventoryStore.ts
 * @description Setup Store de Pinia para el módulo de Inventario (catálogo local, alta/edición
 * de productos y variantes, limpieza de imágenes huérfanas, ajustes Kardex, notas de entrada
 * `ENT-` y exportación PDF `RF-39`), totalmente desacoplado de `src/modules/pos/`.
 * @satisfies RF-01, RF-02, RF-05, RF-28, RF-31, RF-39, RNF-02, RNF-03
 */
import { defineStore } from 'pinia';
import { ref, shallowRef } from 'vue';
import {
  isAppError,
  type Category,
  type InventoryMovement,
  type InventoryNote,
  type MovementType,
  type ProductWithVariants,
  type StockAdjustInput,
  type Subcategory,
} from '@/core/domain';
import {
  type InventoryNotePdfDetail,
  buildInventoryNotePdf,
} from '@/core/services/inventoryNotePdfBuilder';
import {
  type InventoryStockPdfFiltersSummary,
  buildInventoryStockPdf,
  buildInventoryStockPdfFilename,
} from '@/core/services/inventoryStockPdfBuilder';
import { DEFAULT_LOW_STOCK_THRESHOLD } from '@/core/services/stockRules';
import type { InventoryNoteLineInput } from '@/database/repositories/inventoryNoteRepository';
import { getAppServices } from '@/platform/appServices';
import { showToast } from '@/shared/composables/useToast';
import { getUserErrorMessage } from '@/shared/utils/errorMessages';
import { TOAST_DURATION_SHORT_MS, TOAST_MESSAGES } from '@/shared/utils/toastMessages';
import { buildEntryNotePdfFilename } from '../utils/inventoryFormatters';
import type { SaveProductRequest } from '../utils/productFormPayload';

const PDF_MIME_TYPE = 'application/pdf';

/** Opciones de exportación del reporte PDF de inventario completo (`RF-39`). */
export interface ExportStockPdfOptions {
  readonly products: readonly ProductWithVariants[];
  readonly includeCosts: boolean;
  readonly includeInactive?: boolean;
  readonly filtersSummary?: InventoryStockPdfFiltersSummary;
}

function collectReferencedImagePaths(products: readonly ProductWithVariants[]): ReadonlySet<string> {
  const paths = new Set<string>();
  for (const product of products) {
    if (product.localImagePath) {
      paths.add(product.localImagePath);
    }
    for (const variant of product.variants) {
      if (variant.localImagePath) {
        paths.add(variant.localImagePath);
      }
    }
  }
  return paths;
}

async function cleanupOrphanImages(previousPaths: readonly string[]): Promise<void> {
  if (previousPaths.length === 0) {
    return;
  }
  const { repos, fileTransfer } = getAppServices();
  const allProducts = await repos.products.listProductsWithVariants(true);
  const referenced = collectReferencedImagePaths(allProducts);
  for (const oldPath of previousPaths) {
    if (!referenced.has(oldPath)) {
      await fileTransfer.deleteLocalFile(oldPath);
    }
  }
}

/** Consulta paginada y filtrable del historial de movimientos (`inventory_movements`). */
export interface KardexPageQuery {
  readonly variantId: string;
  readonly limit?: number;
  readonly offset?: number;
  readonly movementTypes?: readonly MovementType[];
  readonly fromIso?: string;
}

/** Resultado paginado del historial Kardex para habilitar carga incremental. */
export interface KardexPageResult {
  readonly items: readonly InventoryMovement[];
  readonly hasMore: boolean;
}

const DEFAULT_KARDEX_PAGE_SIZE = 30;
const DEACTIVATED_TOAST_DURATION_MS = 4000;

async function loadVariantKardexPage(query: KardexPageQuery): Promise<KardexPageResult> {
  const pageSize = query.limit ?? DEFAULT_KARDEX_PAGE_SIZE;
  try {
    const { repos } = getAppServices();
    const rows = await repos.inventory.listMovementsByVariant(query.variantId, {
      limit: pageSize + 1,
      offset: query.offset ?? 0,
      movementTypes: query.movementTypes,
      fromIso: query.fromIso,
    });
    return {
      items: rows.slice(0, pageSize),
      hasMore: rows.length > pageSize,
    };
  } catch (error) {
    showToast(getUserErrorMessage(error), 'error');
    return { items: [], hasMore: false };
  }
}

async function loadVariantKardex(variantId: string): Promise<readonly InventoryMovement[]> {
  const page = await loadVariantKardexPage({ variantId, limit: 100, offset: 0 });
  return page.items;
}

async function loadEntryNoteDetail(noteId: string): Promise<InventoryNotePdfDetail | null> {
  try {
    const { repos } = getAppServices();
    return await repos.inventoryNotes.getInventoryNoteDetail(noteId);
  } catch (error) {
    showToast(getUserErrorMessage(error), 'error');
    return null;
  }
}

export const useInventoryStore = defineStore('inventory', () => {
  const products = shallowRef<readonly ProductWithVariants[]>([]);
  const categories = shallowRef<readonly Category[]>([]);
  const subcategories = shallowRef<readonly Subcategory[]>([]);
  const entryNotes = shallowRef<readonly InventoryNote[]>([]);
  const availabilityByVariantId = shallowRef<Readonly<Record<string, number>>>({});
  const defaultLowStockThreshold = ref(DEFAULT_LOW_STOCK_THRESHOLD);
  const includeInactive = ref(true);
  const loading = ref(false);
  const saving = ref(false);
  const errorMessage = ref<string | null>(null);

  function buildCategoryNamesMap(): Readonly<Record<string, string>> {
    const map: Record<string, string> = {};
    for (const category of categories.value) {
      map[category.id] = category.name;
    }
    return map;
  }

  async function loadInventory(includeInactiveOverride?: boolean): Promise<void> {
    if (includeInactiveOverride !== undefined) {
      includeInactive.value = includeInactiveOverride;
    }
    loading.value = true;
    errorMessage.value = null;
    try {
      const { repos } = getAppServices();
      const [loadedProducts, loadedCategories, loadedSubcategories, availability, thresholdRaw] =
        await Promise.all([
          repos.products.listProductsWithVariants(includeInactive.value),
          repos.products.listCategories(),
          repos.products.listSubcategories(),
          repos.products.listVariantStockAvailability(),
          repos.settings.getSetting('default_low_stock_threshold'),
        ]);
      const nextAvailability: Record<string, number> = {};
      for (const row of availability) {
        nextAvailability[row.variantId] = row.availableStock;
      }
      const parsedThreshold = thresholdRaw ? Number.parseInt(thresholdRaw, 10) : Number.NaN;
      defaultLowStockThreshold.value =
        Number.isSafeInteger(parsedThreshold) && parsedThreshold >= 0
          ? parsedThreshold
          : DEFAULT_LOW_STOCK_THRESHOLD;
      products.value = loadedProducts;
      categories.value = loadedCategories;
      subcategories.value = loadedSubcategories;
      availabilityByVariantId.value = nextAvailability;
    } catch (error) {
      const message = getUserErrorMessage(error);
      errorMessage.value = message;
      showToast(message, 'error');
    } finally {
      loading.value = false;
    }
  }

  async function loadEntryNotes(filters?: {
    readonly fromIso?: string;
    readonly toIso?: string;
  }): Promise<void> {
    try {
      const { repos } = getAppServices();
      entryNotes.value = await repos.inventoryNotes.listInventoryNotes({
        noteType: 'entry',
        fromIso: filters?.fromIso,
        toIso: filters?.toIso,
      });
    } catch (error) {
      const message = getUserErrorMessage(error);
      errorMessage.value = message;
      showToast(message, 'error');
    }
  }

  async function saveProduct(request: SaveProductRequest): Promise<ProductWithVariants | null> {
    saving.value = true;
    errorMessage.value = null;
    try {
      const { repos } = getAppServices();
      let saved: ProductWithVariants;
      if (request.mode === 'create') {
        saved = await repos.products.createProduct(request.input);
        showToast(TOAST_MESSAGES.productCreated, 'success', TOAST_DURATION_SHORT_MS);
      } else {
        let anyDeactivated = false;
        for (const variantId of request.deletedVariantIds) {
          const result = await repos.products.deleteVariant(variantId);
          if (result.outcome === 'deactivated') {
            anyDeactivated = true;
          }
        }
        await repos.products.updateProduct(request.productId, request.patch);
        for (const entry of request.variantUpdates) {
          await repos.products.updateVariant(entry.variantId, entry.patch);
        }
        for (const newVariant of request.newVariants) {
          await repos.products.addVariant(request.productId, newVariant);
        }
        await cleanupOrphanImages(request.previousImagePaths);
        saved = (await repos.products.getProductById(request.productId))!;
        if (anyDeactivated) {
          showToast(
            TOAST_MESSAGES.variantDeactivatedWithHistory,
            'info',
            DEACTIVATED_TOAST_DURATION_MS,
          );
        } else {
          showToast(TOAST_MESSAGES.productUpdated, 'success', TOAST_DURATION_SHORT_MS);
        }
      }
      await loadInventory();
      return saved;
    } catch (error) {
      const message = getUserErrorMessage(error);
      errorMessage.value = message;
      showToast(message, 'error');
      return null;
    } finally {
      saving.value = false;
    }
  }

  async function deleteProduct(productId: string): Promise<'deleted' | 'deactivated' | null> {
    saving.value = true;
    errorMessage.value = null;
    try {
      const { repos } = getAppServices();
      const result = await repos.products.deleteProduct(productId);
      if (result.outcome === 'deleted') {
        await cleanupOrphanImages(result.orphanedImagePaths);
        showToast(TOAST_MESSAGES.productDeleted, 'success', TOAST_DURATION_SHORT_MS);
      } else {
        showToast(
          TOAST_MESSAGES.productDeactivatedWithHistory,
          'info',
          DEACTIVATED_TOAST_DURATION_MS,
        );
      }
      await loadInventory();
      return result.outcome;
    } catch (error) {
      const message = getUserErrorMessage(error);
      errorMessage.value = message;
      showToast(message, 'error');
      return null;
    } finally {
      saving.value = false;
    }
  }

  async function pickImageForDraft(cacheKey: string): Promise<string | null> {
    try {
      const { fileTransfer } = getAppServices();
      const picked = await fileTransfer.pickImageFile(cacheKey);
      if (picked) {
        showToast(TOAST_MESSAGES.photoUpdated, 'success', TOAST_DURATION_SHORT_MS);
      }
      return picked;
    } catch (error) {
      const message = getUserErrorMessage(error);
      errorMessage.value = message;
      showToast(message, 'error');
      return null;
    }
  }

  async function adjustStock(input: StockAdjustInput): Promise<InventoryMovement | null> {
    saving.value = true;
    errorMessage.value = null;
    try {
      const { repos } = getAppServices();
      const movement = await repos.inventory.adjustVariantStock(input);
      showToast(TOAST_MESSAGES.stockAdjusted, 'success', TOAST_DURATION_SHORT_MS);
      await loadInventory();
      return movement;
    } catch (error) {
      const message = getUserErrorMessage(error);
      errorMessage.value = message;
      showToast(message, 'error');
      return null;
    } finally {
      saving.value = false;
    }
  }

  async function createEntryNote(
    items: readonly InventoryNoteLineInput[],
    notes?: string,
  ): Promise<InventoryNotePdfDetail | null> {
    saving.value = true;
    errorMessage.value = null;
    try {
      const { repos } = getAppServices();
      const detail = await repos.inventoryNotes.createEntryNote({ items, notes });
      showToast(TOAST_MESSAGES.entryNoteCreated, 'success', TOAST_DURATION_SHORT_MS);
      await Promise.all([loadInventory(), loadEntryNotes()]);
      return detail;
    } catch (error) {
      const message = getUserErrorMessage(error);
      errorMessage.value = message;
      showToast(message, 'error');
      return null;
    } finally {
      saving.value = false;
    }
  }

  async function shareEntryNotePdf(detail: InventoryNotePdfDetail): Promise<boolean> {
    errorMessage.value = null;
    try {
      const { fileTransfer } = getAppServices();
      const bytes = buildInventoryNotePdf(detail);
      const filename = buildEntryNotePdfFilename(detail.note.folio);
      await fileTransfer.saveAndShareBinary(filename, bytes, PDF_MIME_TYPE, `Nota ${detail.note.folio}`);
      showToast(TOAST_MESSAGES.entryPdfShared, 'success', TOAST_DURATION_SHORT_MS);
      return true;
    } catch (error) {
      if (isAppError(error) && error.code === 'FILE_TRANSFER_CANCELLED') {
        return false;
      }
      const message = getUserErrorMessage(error);
      errorMessage.value = message;
      showToast(message, 'error');
      return false;
    }
  }

  async function exportStockPdf(options: ExportStockPdfOptions): Promise<boolean> {
    errorMessage.value = null;
    try {
      const { fileTransfer, clock } = getAppServices();
      const generatedAtIso = clock.nowIso();
      const bytes = buildInventoryStockPdf({
        generatedAtIso,
        products: options.products,
        categoryNamesById: buildCategoryNamesMap(),
        defaultLowStockThreshold: defaultLowStockThreshold.value,
        includeCosts: options.includeCosts,
        includeInactive: options.includeInactive ?? false,
        filtersSummary: options.filtersSummary,
      });
      const filename = buildInventoryStockPdfFilename(generatedAtIso);
      await fileTransfer.saveAndShareBinary(
        filename,
        bytes,
        PDF_MIME_TYPE,
        'Reporte de Inventario Completo',
      );
      showToast(TOAST_MESSAGES.stockPdfShared, 'success', TOAST_DURATION_SHORT_MS);
      return true;
    } catch (error) {
      if (isAppError(error) && error.code === 'FILE_TRANSFER_CANCELLED') {
        return false;
      }
      const message = getUserErrorMessage(error);
      errorMessage.value = message;
      showToast(message, 'error');
      return false;
    }
  }

  return {
    products,
    categories,
    subcategories,
    entryNotes,
    availabilityByVariantId,
    defaultLowStockThreshold,
    includeInactive,
    loading,
    saving,
    errorMessage,
    loadInventory,
    loadEntryNotes,
    saveProduct,
    deleteProduct,
    pickImageForDraft,
    adjustStock,
    loadVariantKardex,
    loadVariantKardexPage,
    createEntryNote,
    loadEntryNoteDetail,
    shareEntryNotePdf,
    exportStockPdf,
  };
});
