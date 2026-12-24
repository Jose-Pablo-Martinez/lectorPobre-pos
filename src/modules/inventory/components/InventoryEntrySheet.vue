<script setup lang="ts">
/**
 * @file InventoryEntrySheet.vue
 * @description Captura de Notas de Entrada de mercancía nueva (`ENT-`): aclara que las piezas
 * se suman al stock actual (`Actual → Nuevo (+K)`), notifica con toast cada artículo agregado,
 * incluye acceso rápido al resumen en móvil y vista 2 columnas en tableta horizontal/escritorio.
 * @satisfies RF-07, RF-28, RNF-10, RC-01, RC-02
 */
import { ArrowDown, CheckCircle2, FileDown, Trash2 } from '@lucide/vue';
import { computed, onBeforeUnmount, ref, useId, useTemplateRef, watch } from 'vue';
import type { Category, ProductVariant, ProductWithVariants, Subcategory } from '@/core/domain';
import type { InventoryNotePdfDetail } from '@/core/services/inventoryNotePdfBuilder';
import { MAX_VARIANT_STOCK } from '@/core/services/stockRules';
import type { InventoryNoteLineInput } from '@/database/repositories/inventoryNoteRepository';
import BottomSheet from '@/shared/components/BottomSheet.vue';
import CharCounter from '@/shared/components/CharCounter.vue';
import PaginationBar from '@/shared/components/PaginationBar.vue';
import QuantityStepper from '@/shared/components/QuantityStepper.vue';
import TouchButton from '@/shared/components/TouchButton.vue';
import VisualCatalogPicker from '@/shared/components/VisualCatalogPicker.vue';
import { usePagination } from '@/shared/composables/usePagination';
import { showToast } from '@/shared/composables/useToast';
import { UI_VALIDATION_MESSAGES } from '@/shared/utils/validationMessages';
import { ENTRY_NOTE_NOTES_MAX_LENGTH } from '../utils/productFormHelpers';

const VALIDATION_AUTODISMISS_MS = 4500;
const SUMMARY_LINES_PAGE_SIZE = 5;

interface EntryDraftLine {
  readonly variantId: string;
  readonly productName: string;
  readonly variantLabel: string;
  readonly sku: string | null;
  readonly currentStock: number;
  quantity: number;
}

interface Props {
  readonly open: boolean;
  readonly products: readonly ProductWithVariants[];
  readonly categories: readonly Category[];
  readonly subcategories: readonly Subcategory[];
  readonly defaultLowStockThreshold: number;
  readonly saving?: boolean;
  readonly onCreateNote: (
    items: readonly InventoryNoteLineInput[],
    notes?: string,
  ) => Promise<InventoryNotePdfDetail | null>;
  readonly onSharePdf: (detail: InventoryNotePdfDetail) => Promise<boolean>;
}

const {
  open,
  products,
  categories,
  subcategories,
  defaultLowStockThreshold,
  saving = false,
  onCreateNote,
  onSharePdf,
} = defineProps<Props>();

const emit = defineEmits<{ close: [] }>();

const notesId = useId();
const summarySectionRef = useTemplateRef<HTMLElement>('summarySectionRef');
const lines = ref<EntryDraftLine[]>([]);
const notes = ref('');
const errorText = ref<string | null>(null);
const createdDetail = ref<InventoryNotePdfDetail | null>(null);
let errorTimer: ReturnType<typeof setTimeout> | null = null;

const linesPager = usePagination(() => lines.value, SUMMARY_LINES_PAGE_SIZE);

const activeProducts = computed(() => products.filter((product) => product.isActive));
const totalUnits = computed(() => lines.value.reduce((acc, item) => acc + item.quantity, 0));
const selectedQtyByVariantId = computed<Readonly<Record<string, number>>>(() => {
  const map: Record<string, number> = {};
  for (const line of lines.value) {
    map[line.variantId] = line.quantity;
  }
  return map;
});

function clearErrorTimer(): void {
  if (errorTimer !== null) {
    clearTimeout(errorTimer);
    errorTimer = null;
  }
}

function clearError(): void {
  clearErrorTimer();
  errorText.value = null;
}

function showTransientError(message: string): void {
  clearErrorTimer();
  errorText.value = message;
  showToast(message, 'error');
  errorTimer = setTimeout(clearError, VALIDATION_AUTODISMISS_MS);
}

watch(
  () => open,
  (isOpen) => {
    if (!isOpen) {
      clearError();
      return;
    }
    lines.value = [];
    notes.value = '';
    createdDetail.value = null;
    clearError();
    linesPager.resetPage();
  },
);

onBeforeUnmount(clearErrorTimer);

function scrollToSummary(): void {
  const target = summarySectionRef.value;
  if (target && typeof target.scrollIntoView === 'function') {
    target.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
}

function handleSelectVariant(_product: ProductWithVariants, variant: ProductVariant): void {
  clearError();
  const maxAddable = Math.max(0, MAX_VARIANT_STOCK - variant.stock);
  if (maxAddable === 0) {
    showTransientError(UI_VALIDATION_MESSAGES.stockExceedsMax);
    return;
  }
  const existing = lines.value.find((line) => line.variantId === variant.id);
  if (existing) {
    if (existing.quantity >= maxAddable) {
      showTransientError(UI_VALIDATION_MESSAGES.stockExceedsMax);
      return;
    }
    existing.quantity += 1;
    return;
  }
  lines.value = [
    ...lines.value,
    {
      variantId: variant.id,
      productName: _product.name,
      variantLabel: variant.label,
      sku: variant.sku,
      currentStock: variant.stock,
      quantity: 1,
    },
  ];
  linesPager.goToLastPage();
}

function removeLine(variantId: string): void {
  lines.value = lines.value.filter((line) => line.variantId !== variantId);
}

async function handleSubmit(): Promise<void> {
  if (lines.value.length === 0) {
    showTransientError(UI_VALIDATION_MESSAGES.emptyEntryItems);
    return;
  }
  if (lines.value.some((line) => line.currentStock + line.quantity > MAX_VARIANT_STOCK)) {
    showTransientError(UI_VALIDATION_MESSAGES.stockExceedsMax);
    return;
  }
  const payload: InventoryNoteLineInput[] = lines.value.map((line) => ({
    variantId: line.variantId,
    quantity: line.quantity,
  }));
  const detail = await onCreateNote(payload, notes.value.trim() || undefined);
  if (detail) {
    createdDetail.value = detail;
  }
}

async function handleShareCreated(): Promise<void> {
  if (!createdDetail.value) {
    return;
  }
  await onSharePdf(createdDetail.value);
}
</script>

<template>
  <BottomSheet
    :open="open"
    :title="createdDetail ? 'Entrada registrada' : 'Nueva nota de entrada'"
    :description="
      createdDetail
        ? undefined
        : 'Las cantidades capturadas se sumarán al inventario actual'
    "
    placement="form"
    max-width="2xl"
    @close="emit('close')"
  >
    <div v-if="createdDetail" class="flex flex-col items-center gap-4 py-4 text-center">
      <CheckCircle2 class="h-12 w-12 text-status-ok" aria-hidden="true" />
      <div class="flex flex-col gap-1">
        <p class="font-display text-lg font-bold tabular-nums text-ink">
          {{ createdDetail.note.folio }}
        </p>
        <p class="text-sm text-ink-muted">
          {{ createdDetail.items.length }}
          {{ createdDetail.items.length === 1 ? 'variante registrada' : 'variantes registradas' }}
        </p>
      </div>

      <div class="grid w-full grid-cols-1 gap-2.5 sm:grid-cols-2">
        <TouchButton variant="primary" @click="handleShareCreated">
          <FileDown class="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Compartir PDF</span>
        </TouchButton>
        <TouchButton variant="secondary" @click="emit('close')">Cerrar</TouchButton>
      </div>
    </div>

    <div v-else class="flex flex-col gap-4">
      <button
        v-if="lines.length > 0"
        type="button"
        class="sticky top-0 z-10 flex min-h-touch w-full items-center justify-between rounded-xl border border-brand-primary/50 bg-surface-elevated px-3 text-sm font-bold text-brand-primary shadow-sm lg:hidden"
        @click="scrollToSummary"
      >
        <span class="tabular-nums">
          {{ totalUnits }} {{ totalUnits === 1 ? 'pieza en la nota' : 'piezas en la nota' }}
        </span>
        <span class="inline-flex items-center gap-1 text-xs">
          Ver lista
          <ArrowDown class="h-4 w-4" aria-hidden="true" />
        </span>
      </button>

      <div class="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <section
          aria-label="Seleccionar productos entrantes"
          class="flex min-w-0 flex-col gap-2 lg:col-span-7"
        >
          <h3 class="font-display text-sm font-bold text-ink">Agregar artículos recibidos</h3>
          <VisualCatalogPicker
            :products="activeProducts"
            :categories="categories"
            :subcategories="subcategories"
            :selected-quantity-by-variant-id="selectedQtyByVariantId"
            :default-low-stock-threshold="defaultLowStockThreshold"
            :allow-out-of-stock-selection="true"
            :embedded="true"
            :page-size="6"
            @select-variant="handleSelectVariant"
          />
        </section>

        <section
          ref="summarySectionRef"
          aria-label="Resumen de piezas entrantes"
          class="flex min-w-0 flex-col gap-2.5 rounded-2xl border border-border-subtle/50 bg-surface-base/60 p-3.5 lg:col-span-5"
        >
          <div class="flex items-center justify-between gap-2">
            <h3 class="font-display text-sm font-bold text-ink">Artículos en la nota</h3>
            <span class="text-xs font-bold tabular-nums text-brand-primary">
              {{ totalUnits }} {{ totalUnits === 1 ? 'pieza' : 'piezas' }}
            </span>
          </div>

          <p v-if="lines.length === 0" class="py-3 text-center text-xs text-ink-muted">
            Sin artículos seleccionados
          </p>

          <ul v-else class="flex flex-col gap-2">
            <li
              v-for="line in linesPager.paginatedItems.value"
              :key="line.variantId"
              class="flex flex-col gap-2.5 rounded-xl border border-border-subtle/40 bg-surface-elevated p-3"
            >
              <div class="min-w-0">
                <p class="truncate text-sm font-semibold text-ink">{{ line.productName }}</p>
                <p class="truncate text-xs text-ink-muted">
                  {{ line.variantLabel }}
                  <span v-if="line.sku" class="tabular-nums"> · {{ line.sku }}</span>
                </p>
                <p class="mt-0.5 text-xs font-semibold tabular-nums text-ink-muted">
                  Actual: {{ line.currentStock }} → Nuevo:
                  <span class="text-status-ok">
                    {{ line.currentStock + line.quantity }} (+{{ line.quantity }})
                  </span>
                </p>
              </div>

              <div class="flex flex-wrap items-center justify-between gap-2.5">
                <QuantityStepper
                  v-model="line.quantity"
                  :min="1"
                  :max="Math.max(1, MAX_VARIANT_STOCK - line.currentStock)"
                  :label="`Cantidad de ${line.productName}`"
                />
                <TouchButton
                  variant="danger-subtle"
                  icon-only
                  :aria-label="`Quitar ${line.productName}`"
                  @click="removeLine(line.variantId)"
                >
                  <Trash2 class="h-4 w-4" aria-hidden="true" />
                </TouchButton>
              </div>
            </li>
          </ul>

          <PaginationBar
            :current-page="linesPager.currentPage.value"
            :total-pages="linesPager.totalPages.value"
            @update:current-page="linesPager.currentPage.value = $event"
          />

          <div class="flex flex-col gap-1 pt-1">
            <div class="flex items-center justify-between text-xs">
              <label :for="notesId" class="font-semibold text-ink">Notas opcionales</label>
              <CharCounter :current="notes.length" :max="ENTRY_NOTE_NOTES_MAX_LENGTH" />
            </div>
            <textarea
              :id="notesId"
              v-model="notes"
              rows="2"
              :maxlength="ENTRY_NOTE_NOTES_MAX_LENGTH"
              placeholder="Ej. Lote bazar de primavera"
              class="w-full rounded-lg border border-border-subtle/70 bg-surface-input p-3 text-sm text-ink placeholder:text-ink-muted focus:border-brand-primary focus:outline-none"
            />
          </div>
        </section>
      </div>

      <p
        v-if="errorText"
        role="alert"
        class="rounded-xl border border-status-danger/50 bg-status-danger/10 px-3 py-2 text-xs font-semibold text-status-danger"
      >
        {{ errorText }}
      </p>

      <div class="grid grid-cols-2 gap-2.5">
        <TouchButton variant="secondary" @click="emit('close')">Cancelar</TouchButton>
        <TouchButton type="submit" variant="primary" :loading="saving" @click="handleSubmit">
          Registrar entrada
        </TouchButton>
      </div>
    </div>
  </BottomSheet>
</template>
