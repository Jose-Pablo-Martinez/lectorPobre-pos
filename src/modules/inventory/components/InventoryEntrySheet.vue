<script setup lang="ts">
/**
 * @file InventoryEntrySheet.vue
 * @description Captura de Notas de Entrada de mercancía (`ENT-`) reutilizando el selector visual
 * compartido (`VisualCatalogPicker` sin acoplar módulos), `QuantityStepper` y generación
 * inmediata del comprobante PDF tras confirmar la entrada (`RF-28`).
 * @satisfies RF-07, RF-28, RNF-10, RC-01, RC-02
 */
import { CheckCircle2, FileDown, Trash2 } from '@lucide/vue';
import { computed, onBeforeUnmount, ref, useId, watch } from 'vue';
import type { Category, ProductVariant, ProductWithVariants, Subcategory } from '@/core/domain';
import type { InventoryNotePdfDetail } from '@/core/services/inventoryNotePdfBuilder';
import type { InventoryNoteLineInput } from '@/database/repositories/inventoryNoteRepository';
import BottomSheet from '@/shared/components/BottomSheet.vue';
import QuantityStepper from '@/shared/components/QuantityStepper.vue';
import TouchButton from '@/shared/components/TouchButton.vue';
import VisualCatalogPicker from '@/shared/components/VisualCatalogPicker.vue';
import { UI_VALIDATION_MESSAGES } from '@/shared/utils/validationMessages';
import { ENTRY_NOTE_NOTES_MAX_LENGTH } from '../utils/productFormHelpers';

const VALIDATION_AUTODISMISS_MS = 4500;

interface EntryDraftLine {
  readonly variantId: string;
  readonly productName: string;
  readonly variantLabel: string;
  readonly sku: string | null;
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
const lines = ref<EntryDraftLine[]>([]);
const notes = ref('');
const errorText = ref<string | null>(null);
const createdDetail = ref<InventoryNotePdfDetail | null>(null);
let errorTimer: ReturnType<typeof setTimeout> | null = null;

const activeProducts = computed(() => products.filter((product) => product.isActive));
const totalUnits = computed(() => lines.value.reduce((acc, item) => acc + item.quantity, 0));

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
  },
);

onBeforeUnmount(clearErrorTimer);

function handleSelectVariant(product: ProductWithVariants, variant: ProductVariant): void {
  clearError();
  const existing = lines.value.find((line) => line.variantId === variant.id);
  if (existing) {
    existing.quantity = Math.min(9999, existing.quantity + 1);
    return;
  }
  lines.value = [
    ...lines.value,
    {
      variantId: variant.id,
      productName: product.name,
      variantLabel: variant.label,
      sku: variant.sku,
      quantity: 1,
    },
  ];
}

function removeLine(variantId: string): void {
  lines.value = lines.value.filter((line) => line.variantId !== variantId);
}

async function handleSubmit(): Promise<void> {
  if (lines.value.length === 0) {
    showTransientError(UI_VALIDATION_MESSAGES.emptyEntryItems);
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
    placement="form"
    max-width="xl"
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
      <div
        v-if="errorText"
        role="alert"
        class="rounded-xl border border-status-danger/50 bg-status-danger/10 px-3 py-2 text-xs font-semibold text-status-danger"
      >
        {{ errorText }}
      </div>

      <section aria-label="Seleccionar productos entrantes" class="flex flex-col gap-2">
        <h3 class="font-display text-sm font-bold text-ink">Agregar artículos</h3>
        <VisualCatalogPicker
          :products="activeProducts"
          :categories="categories"
          :subcategories="subcategories"
          :default-low-stock-threshold="defaultLowStockThreshold"
          :allow-out-of-stock-selection="true"
          :page-size="12"
          @select-variant="handleSelectVariant"
        />
      </section>

      <section
        aria-label="Resumen de piezas entrantes"
        class="flex flex-col gap-2.5 rounded-2xl border border-border-subtle/50 bg-surface-base/60 p-3.5"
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
            v-for="line in lines"
            :key="line.variantId"
            class="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border-subtle/40 bg-surface-elevated p-2.5"
          >
            <div class="min-w-0 flex-1">
              <p class="truncate text-sm font-semibold text-ink">{{ line.productName }}</p>
              <p class="truncate text-xs text-ink-muted">
                {{ line.variantLabel }}
                <span v-if="line.sku" class="tabular-nums"> · {{ line.sku }}</span>
              </p>
            </div>

            <div class="flex items-center gap-2">
              <QuantityStepper
                v-model="line.quantity"
                :min="1"
                :max="9999"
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

        <div class="flex flex-col gap-1 pt-1">
          <div class="flex items-center justify-between text-xs">
            <label :for="notesId" class="font-semibold text-ink">Notas opcionales</label>
            <span class="tabular-nums text-ink-muted">
              {{ notes.length }} / {{ ENTRY_NOTE_NOTES_MAX_LENGTH }}
            </span>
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

      <div class="grid grid-cols-2 gap-2.5">
        <TouchButton variant="secondary" @click="emit('close')">Cancelar</TouchButton>
        <TouchButton variant="primary" :loading="saving" @click="handleSubmit">
          Registrar entrada
        </TouchButton>
      </div>
    </div>
  </BottomSheet>
</template>
