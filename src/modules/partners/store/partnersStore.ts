/**
 * @file partnersStore.ts
 * @description Setup Store Pinia para Puntos de Venta de Terceros (aliados, consignación,
 * compra en firme, devoluciones, liquidaciones `LIQ-`, reporte cronológico independiente y PDFs),
 * totalmente aislado de `work_sessions`, `session_cuts`, `src/modules/pos/` e `inventory/`.
 * @satisfies RF-28, RF-29, RF-30, RF-31, RNF-06
 */
import { defineStore } from 'pinia';
import { computed, ref, shallowRef } from 'vue';
import {
  isAppError,
  type Category,
  type InventoryNote,
  type PartnerConsignmentBalance,
  type PartnerLocation,
  type PartnerSettlement,
  type PaymentMethodCode,
  type ProductWithVariants,
  type Subcategory,
} from '@/core/domain';
import {
  type InventoryNotePdfDetail,
  type PartnerSettlementPdfDetail,
  buildInventoryNotePdf,
  buildPartnerSettlementPdf,
} from '@/core/services/inventoryNotePdfBuilder';
import { DEFAULT_LOW_STOCK_THRESHOLD, resolveVariantImagePath } from '@/core/services/stockRules';
import type {
  CreatePartnerDispatchNoteInput,
  CreatePartnerReturnNoteInput,
} from '@/database/repositories/inventoryNoteRepository';
import type { SettleConsignmentInput } from '@/database/repositories/partnerRepository';
import { getAppServices } from '@/platform/appServices';
import { showToast } from '@/shared/composables/useToast';
import { getUserErrorMessage } from '@/shared/utils/errorMessages';
import { TOAST_DURATION_SHORT_MS, TOAST_MESSAGES } from '@/shared/utils/toastMessages';
import {
  buildRemissionPdfFilename,
  buildSettlementPdfFilename,
} from '../utils/partnerFormatters';
import type { SavePartnerRequest } from '../utils/partnerFormValidation';

const PDF_MIME_TYPE = 'application/pdf';

/** Datos de presentación de una variante indexados por `variantId` para tarjetas de saldo. */
export interface PartnerVariantDisplayInfo {
  readonly variantId: string;
  readonly productName: string;
  readonly variantLabel: string;
  readonly sku: string | null;
  readonly priceCents: number;
  readonly costCents: number;
  readonly localStock: number;
  readonly imagePath: string | null;
}

function buildVariantLookup(
  products: readonly ProductWithVariants[],
): Readonly<Record<string, PartnerVariantDisplayInfo>> {
  const map: Record<string, PartnerVariantDisplayInfo> = {};
  for (const product of products) {
    for (const variant of product.variants) {
      map[variant.id] = {
        variantId: variant.id,
        productName: product.name,
        variantLabel: variant.label,
        sku: variant.sku,
        priceCents: variant.priceCents,
        costCents: variant.costCents,
        localStock: variant.stock,
        imagePath: resolveVariantImagePath(product, variant),
      };
    }
  }
  return map;
}

async function loadPartnerNoteDetail(noteId: string): Promise<InventoryNotePdfDetail | null> {
  try {
    return await getAppServices().repos.inventoryNotes.getInventoryNoteDetail(noteId);
  } catch (error) {
    showToast(getUserErrorMessage(error), 'error');
    return null;
  }
}

async function loadPartnerSettlementDetail(
  settlementId: string,
): Promise<PartnerSettlementPdfDetail | null> {
  try {
    return await getAppServices().repos.partners.getPartnerSettlementDetail(settlementId);
  } catch (error) {
    showToast(getUserErrorMessage(error), 'error');
    return null;
  }
}

async function sharePartnerNotePdf(detail: InventoryNotePdfDetail): Promise<boolean> {
  try {
    const bytes = buildInventoryNotePdf(detail);
    const filename = buildRemissionPdfFilename(detail.note.folio);
    await getAppServices().fileTransfer.saveAndShareBinary(
      filename,
      bytes,
      PDF_MIME_TYPE,
      `Nota ${detail.note.folio}`,
    );
    showToast(TOAST_MESSAGES.remissionPdfShared, 'success', TOAST_DURATION_SHORT_MS);
    return true;
  } catch (error) {
    if (isAppError(error) && error.code === 'FILE_TRANSFER_CANCELLED') {
      return false;
    }
    showToast(getUserErrorMessage(error), 'error');
    return false;
  }
}

async function sharePartnerSettlementPdf(detail: PartnerSettlementPdfDetail): Promise<boolean> {
  try {
    const bytes = buildPartnerSettlementPdf(detail);
    const filename = buildSettlementPdfFilename(detail.settlement.folio);
    await getAppServices().fileTransfer.saveAndShareBinary(
      filename,
      bytes,
      PDF_MIME_TYPE,
      `Liquidación ${detail.settlement.folio}`,
    );
    showToast(TOAST_MESSAGES.settlementPdfShared, 'success', TOAST_DURATION_SHORT_MS);
    return true;
  } catch (error) {
    if (isAppError(error) && error.code === 'FILE_TRANSFER_CANCELLED') {
      return false;
    }
    showToast(getUserErrorMessage(error), 'error');
    return false;
  }
}

async function loadBalancesMap(
  partners: readonly PartnerLocation[],
): Promise<Readonly<Record<string, readonly PartnerConsignmentBalance[]>>> {
  const { repos } = getAppServices();
  const next: Record<string, readonly PartnerConsignmentBalance[]> = {};
  for (const partner of partners) {
    next[partner.id] = await repos.partners.getPartnerConsignmentBalances(partner.id, false);
  }
  return next;
}

export const usePartnersStore = defineStore('partners', () => {
  const partners = shallowRef<readonly PartnerLocation[]>([]);
  const selectedPartnerId = ref<string | null>(null);
  const balancesByPartnerId = shallowRef<
    Readonly<Record<string, readonly PartnerConsignmentBalance[]>>
  >({});
  const allNotes = shallowRef<readonly InventoryNote[]>([]);
  const allSettlements = shallowRef<readonly PartnerSettlement[]>([]);
  const catalogProducts = shallowRef<readonly ProductWithVariants[]>([]);
  const categories = shallowRef<readonly Category[]>([]);
  const subcategories = shallowRef<readonly Subcategory[]>([]);
  const defaultLowStockThreshold = ref(DEFAULT_LOW_STOCK_THRESHOLD);
  const includeInactive = ref(false);
  const loading = ref(false);
  const saving = ref(false);
  const errorMessage = ref<string | null>(null);

  const selectedPartner = computed<PartnerLocation | null>(
    () => partners.value.find((item) => item.id === selectedPartnerId.value) ?? null,
  );

  const selectedBalances = computed<readonly PartnerConsignmentBalance[]>(() =>
    selectedPartnerId.value ? (balancesByPartnerId.value[selectedPartnerId.value] ?? []) : [],
  );

  const consignmentTotalsByPartnerId = computed<Readonly<Record<string, number>>>(() => {
    const totals: Record<string, number> = {};
    for (const [partnerId, rows] of Object.entries(balancesByPartnerId.value)) {
      totals[partnerId] = rows.reduce((sum, row) => sum + row.currentConsignmentStock, 0);
    }
    return totals;
  });

  const pendingWholesaleNotesByPartnerId = computed<
    Readonly<Record<string, readonly InventoryNote[]>>
  >(() => {
    const grouped: Record<string, InventoryNote[]> = {};
    for (const note of allNotes.value) {
      if (
        note.noteType === 'partner_wholesale_out' &&
        note.paymentStatus === 'pending' &&
        note.partnerId
      ) {
        const list = grouped[note.partnerId] ?? [];
        list.push(note);
        grouped[note.partnerId] = list;
      }
    }
    return grouped;
  });

  const variantInfoById = computed<Readonly<Record<string, PartnerVariantDisplayInfo>>>(() =>
    buildVariantLookup(catalogProducts.value),
  );

  function selectPartner(partnerId: string | null): void {
    selectedPartnerId.value = partnerId;
  }

  async function loadWorkspace(includeInactiveOverride?: boolean): Promise<void> {
    if (includeInactiveOverride !== undefined) {
      includeInactive.value = includeInactiveOverride;
    }
    loading.value = true;
    errorMessage.value = null;
    try {
      const { repos } = getAppServices();
      const [
        loadedPartners,
        loadedProducts,
        loadedCategories,
        loadedSubcategories,
        loadedNotes,
        loadedSettlements,
        threshold,
      ] = await Promise.all([
        repos.partners.listPartners(includeInactive.value),
        repos.products.listProductsWithVariants(true),
        repos.products.listCategories(),
        repos.products.listSubcategories(),
        repos.inventoryNotes.listInventoryNotes(),
        repos.partners.listPartnerSettlements(),
        repos.settings.getLowStockThreshold(),
      ]);
      const nextBalances = await loadBalancesMap(loadedPartners);
      partners.value = loadedPartners;
      catalogProducts.value = loadedProducts;
      categories.value = loadedCategories;
      subcategories.value = loadedSubcategories;
      allNotes.value = loadedNotes;
      allSettlements.value = loadedSettlements;
      defaultLowStockThreshold.value = threshold;
      balancesByPartnerId.value = nextBalances;

      const keepSelected =
        selectedPartnerId.value !== null &&
        loadedPartners.some((item) => item.id === selectedPartnerId.value);
      selectedPartnerId.value = keepSelected
        ? selectedPartnerId.value
        : (loadedPartners[0]?.id ?? null);
    } catch (error) {
      const message = getUserErrorMessage(error);
      errorMessage.value = message;
      showToast(message, 'error');
    } finally {
      loading.value = false;
    }
  }

  async function runSaveAction<T>(
    work: () => Promise<T>,
    successToast: string,
    afterSave?: (result: T) => void,
  ): Promise<T | null> {
    if (saving.value) {
      return null;
    }
    saving.value = true;
    errorMessage.value = null;
    try {
      const result = await work();
      afterSave?.(result);
      showToast(successToast, 'success', TOAST_DURATION_SHORT_MS);
      await loadWorkspace();
      return result;
    } catch (error) {
      const message = getUserErrorMessage(error);
      errorMessage.value = message;
      showToast(message, 'error');
      return null;
    } finally {
      saving.value = false;
    }
  }

  function savePartner(request: SavePartnerRequest): Promise<PartnerLocation | null> {
    const { repos } = getAppServices();
    if (request.mode === 'create') {
      return runSaveAction(
        () => repos.partners.createPartner(request.input),
        TOAST_MESSAGES.partnerCreated,
        (created) => {
          selectedPartnerId.value = created.id;
        },
      );
    }
    return runSaveAction(
      () => repos.partners.updatePartner(request.partnerId, request.patch),
      TOAST_MESSAGES.partnerUpdated,
    );
  }

  function createDispatchNote(
    input: CreatePartnerDispatchNoteInput,
  ): Promise<InventoryNotePdfDetail | null> {
    return runSaveAction(
      () => getAppServices().repos.inventoryNotes.createPartnerDispatchNote(input),
      TOAST_MESSAGES.dispatchNoteCreated,
    );
  }

  function createReturnNote(
    input: CreatePartnerReturnNoteInput,
  ): Promise<InventoryNotePdfDetail | null> {
    return runSaveAction(
      () => getAppServices().repos.inventoryNotes.createPartnerReturnNote(input),
      TOAST_MESSAGES.returnNoteCreated,
    );
  }

  function markWholesalePaid(
    noteId: string,
    paymentMethodCode: PaymentMethodCode,
  ): Promise<InventoryNotePdfDetail | null> {
    return runSaveAction(
      () => getAppServices().repos.inventoryNotes.markWholesaleNotePaid(noteId, paymentMethodCode),
      TOAST_MESSAGES.wholesaleMarkedPaid,
    );
  }

  function settleConsignment(
    input: SettleConsignmentInput,
  ): Promise<PartnerSettlementPdfDetail | null> {
    return runSaveAction(
      () => getAppServices().repos.partners.settleConsignment(input),
      TOAST_MESSAGES.settlementCreated,
    );
  }

  return {
    partners,
    selectedPartnerId,
    selectedPartner,
    selectedBalances,
    balancesByPartnerId,
    consignmentTotalsByPartnerId,
    pendingWholesaleNotesByPartnerId,
    allNotes,
    allSettlements,
    catalogProducts,
    categories,
    subcategories,
    variantInfoById,
    defaultLowStockThreshold,
    includeInactive,
    loading,
    saving,
    errorMessage,
    selectPartner,
    loadWorkspace,
    savePartner,
    createDispatchNote,
    createReturnNote,
    markWholesalePaid,
    settleConsignment,
    loadPartnerNoteDetail,
    loadPartnerSettlementDetail,
    sharePartnerNotePdf,
    sharePartnerSettlementPdf,
  };
});
