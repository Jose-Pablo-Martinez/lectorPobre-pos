<script setup lang="ts">
/**
 * @file PartnerDispatchSheet.vue
 * @description Hoja adaptativa para emitir remisiones en consignación (`partner_consignment_out`),
 * compras en firme (`partner_wholesale_out`) y devoluciones desde consignación
 * (`partner_consignment_return`). Reutiliza `VisualCatalogPicker` sin acoplar módulos (`RF-29`).
 * @satisfies RF-07, RF-29, RNF-06, RC-01, RC-02
 */
import { ArrowDown, CheckCircle2, FileDown, Trash2 } from '@lucide/vue';
import { computed, onBeforeUnmount, ref, useId, useTemplateRef, watch } from 'vue';
import type {
  Category,
  PartnerConsignmentBalance,
  PartnerLocation,
  PaymentMethodCode,
  ProductVariant,
  ProductWithVariants,
  Subcategory,
} from '@/core/domain';
import type { InventoryNotePdfDetail } from '@/core/services/inventoryNotePdfBuilder';
import { calculateWholesaleNoteTotals } from '@/core/services/partnerCalculator';
import type {
  CreatePartnerDispatchNoteInput,
  CreatePartnerReturnNoteInput,
} from '@/database/repositories/inventoryNoteRepository';
import BottomSheet from '@/shared/components/BottomSheet.vue';
import QuantityStepper from '@/shared/components/QuantityStepper.vue';
import TouchButton from '@/shared/components/TouchButton.vue';
import TouchSelect from '@/shared/components/TouchSelect.vue';
import VisualCatalogPicker from '@/shared/components/VisualCatalogPicker.vue';
import { showToast } from '@/shared/composables/useToast';
import { formatMoney } from '@/shared/utils/formatMoney';
import { TOAST_DURATION_SHORT_MS, TOAST_MESSAGES } from '@/shared/utils/toastMessages';
import { UI_VALIDATION_MESSAGES } from '@/shared/utils/validationMessages';
import type { PartnerVariantDisplayInfo } from '../store/partnersStore';
import {
  PARTNER_PAYMENT_METHOD_OPTIONS,
  parseOptionalWholesalePriceCents,
} from '../utils/partnerFormatters';
import { DISPATCH_NOTES_MAX_LENGTH } from '../utils/partnerFormValidation';

export type PartnerDispatchMode = 'consignment_out' | 'wholesale_out' | 'consignment_return';

const VALIDATION_AUTODISMISS_MS = 4500;

interface DispatchDraftLine {
  readonly variantId: string;
  readonly productName: string;
  readonly variantLabel: string;
  readonly sku: string | null;
  readonly maxStock: number;
  readonly unitPriceCents: number;
  readonly unitCostCents: number;
  quantity: number;
  priceOverrideRaw: string;
}

interface Props {
  readonly open: boolean;
  readonly mode: PartnerDispatchMode;
  readonly partner: PartnerLocation | null;
  readonly products: readonly ProductWithVariants[];
  readonly categories: readonly Category[];
  readonly subcategories: readonly Subcategory[];
  readonly balances: readonly PartnerConsignmentBalance[];
  readonly variantInfoById: Readonly<Record<string, PartnerVariantDisplayInfo>>;
  readonly defaultLowStockThreshold: number;
  readonly saving?: boolean;
  readonly onDispatch: (input: CreatePartnerDispatchNoteInput) => Promise<InventoryNotePdfDetail | null>;
  readonly onReturn: (input: CreatePartnerReturnNoteInput) => Promise<InventoryNotePdfDetail | null>;
  readonly onSharePdf: (detail: InventoryNotePdfDetail) => Promise<boolean>;
}

const {
  open,
  mode,
  partner,
  products,
  categories,
  subcategories,
  balances,
  variantInfoById,
  defaultLowStockThreshold,
  saving = false,
  onDispatch,
  onReturn,
  onSharePdf,
} = defineProps<Props>();

const emit = defineEmits<{ close: [] }>();

const notesId = useId();
const summaryRef = useTemplateRef<HTMLElement>('summaryRef');
const lines = ref<DispatchDraftLine[]>([]);
const returnQtyByVariant = ref<Record<string, number>>({});
const notes = ref('');
const paymentStatus = ref<'pending' | 'paid'>('pending');
const paymentMethodCode = ref<PaymentMethodCode>('transfer');
const errorText = ref<string | null>(null);
const createdDetail = ref<InventoryNotePdfDetail | null>(null);
let errorTimer: ReturnType<typeof setTimeout> | null = null;

const isReturnMode = computed(() => mode === 'consignment_return');
const isWholesaleMode = computed(() => mode === 'wholesale_out');
const activeProducts = computed(() => products.filter((product) => product.isActive));

const sheetTitle = computed(() => {
  if (createdDetail.value) {
    return isReturnMode.value ? 'Devolución registrada' : 'Remisión registrada';
  }
  if (isReturnMode.value) {
    return 'Registrar devolución';
  }
  return isWholesaleMode.value ? 'Nueva compra en firme' : 'Enviar en consignación';
});

const totalUnits = computed(() => {
  if (isReturnMode.value) {
    return balances.reduce((sum, row) => sum + (returnQtyByVariant.value[row.variantId] ?? 0), 0);
  }
  return lines.value.reduce((sum, line) => sum + line.quantity, 0);
});

const wholesalePreview = computed(() => {
  if (!isWholesaleMode.value || lines.value.length === 0) {
    return null;
  }
  const parsedItems = [];
  for (const line of lines.value) {
    const override = parseOptionalWholesalePriceCents(line.priceOverrideRaw);
    if (!override.ok) {
      return null;
    }
    parsedItems.push({
      quantity: line.quantity,
      unitPriceCents: override.value ?? line.unitPriceCents,
      unitCostCents: line.unitCostCents,
    });
  }
  return calculateWholesaleNoteTotals(parsedItems);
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
  () => [open, mode, partner?.id] as const,
  ([isOpen]) => {
    clearError();
    if (!isOpen) {
      return;
    }
    lines.value = [];
    const nextReturn: Record<string, number> = {};
    for (const row of balances) {
      nextReturn[row.variantId] = 0;
    }
    returnQtyByVariant.value = nextReturn;
    notes.value = '';
    paymentStatus.value = 'pending';
    paymentMethodCode.value = 'transfer';
    createdDetail.value = null;
  },
  { immediate: true },
);

onBeforeUnmount(clearErrorTimer);

function scrollToSummary(): void {
  const el = summaryRef.value;
  if (el && typeof el.scrollIntoView === 'function') {
    el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
}

function handleSelectVariant(product: ProductWithVariants, variant: ProductVariant): void {
  clearError();
  if (variant.stock <= 0) {
    showTransientError(UI_VALIDATION_MESSAGES.exceedsLocalStock(0));
    return;
  }
  const existing = lines.value.find((line) => line.variantId === variant.id);
  if (existing) {
    if (existing.quantity >= variant.stock) {
      showTransientError(UI_VALIDATION_MESSAGES.exceedsLocalStock(variant.stock));
      return;
    }
    existing.quantity += 1;
    showToast(
      TOAST_MESSAGES.partnerItemAdded(product.name, existing.quantity),
      'success',
      TOAST_DURATION_SHORT_MS,
    );
    return;
  }
  lines.value = [
    ...lines.value,
    {
      variantId: variant.id,
      productName: product.name,
      variantLabel: variant.label,
      sku: variant.sku,
      maxStock: variant.stock,
      unitPriceCents: variant.priceCents,
      unitCostCents: variant.costCents,
      quantity: 1,
      priceOverrideRaw: '',
    },
  ];
  showToast(TOAST_MESSAGES.partnerItemAdded(product.name, 1), 'success', TOAST_DURATION_SHORT_MS);
}

function removeLine(variantId: string): void {
  lines.value = lines.value.filter((line) => line.variantId !== variantId);
}

async function submitReturn(): Promise<void> {
  if (!partner) {
    return;
  }
  const items = balances
    .map((row) => ({
      variantId: row.variantId,
      quantity: returnQtyByVariant.value[row.variantId] ?? 0,
      max: row.currentConsignmentStock,
    }))
    .filter((item) => item.quantity > 0);
  if (items.length === 0) {
    showTransientError(UI_VALIDATION_MESSAGES.emptyPartnerNoteItems);
    return;
  }
  const invalid = items.find((item) => item.quantity > item.max);
  if (invalid) {
    showTransientError(UI_VALIDATION_MESSAGES.exceedsConsignmentStock(invalid.max));
    return;
  }
  const detail = await onReturn({
    partnerId: partner.id,
    items: items.map(({ variantId, quantity }) => ({ variantId, quantity })),
    notes: notes.value.trim() || undefined,
  });
  if (detail) {
    createdDetail.value = detail;
  }
}

async function submitDispatch(): Promise<void> {
  if (!partner) {
    return;
  }
  if (lines.value.length === 0) {
    showTransientError(UI_VALIDATION_MESSAGES.emptyPartnerNoteItems);
    return;
  }
  const payloadItems = [];
  for (const line of lines.value) {
    if (line.quantity > line.maxStock) {
      showTransientError(UI_VALIDATION_MESSAGES.exceedsLocalStock(line.maxStock));
      return;
    }
    const override = isWholesaleMode.value
      ? parseOptionalWholesalePriceCents(line.priceOverrideRaw)
      : { ok: true as const, value: undefined };
    if (!override.ok) {
      showTransientError(UI_VALIDATION_MESSAGES.invalidAmount(`precio para ${line.productName}`));
      return;
    }
    payloadItems.push({
      variantId: line.variantId,
      quantity: line.quantity,
      unitPriceCentsOverride: override.value,
    });
  }
  const detail = await onDispatch({
    noteType: isWholesaleMode.value ? 'partner_wholesale_out' : 'partner_consignment_out',
    partnerId: partner.id,
    items: payloadItems,
    paymentStatus: isWholesaleMode.value ? paymentStatus.value : undefined,
    paymentMethodCode:
      isWholesaleMode.value && paymentStatus.value === 'paid' ? paymentMethodCode.value : null,
    notes: notes.value.trim() || undefined,
  });
  if (detail) {
    createdDetail.value = detail;
  }
}

async function handleSubmit(): Promise<void> {
  clearError();
  if (isReturnMode.value) {
    await submitReturn();
    return;
  }
  await submitDispatch();
}

async function handleShare(): Promise<void> {
  if (createdDetail.value) {
    await onSharePdf(createdDetail.value);
  }
}
</script>

<template>
  <BottomSheet
    :open="open"
    :title="sheetTitle"
    :description="partner ? `Aliado: ${partner.name}` : undefined"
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
        <TouchButton variant="primary" @click="handleShare">
          <FileDown class="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Compartir PDF</span>
        </TouchButton>
        <TouchButton variant="secondary" @click="emit('close')">Cerrar</TouchButton>
      </div>
    </div>

    <div v-else-if="isReturnMode" class="flex flex-col gap-4">
      <p v-if="balances.length === 0" class="py-6 text-center text-sm text-ink-muted">
        Sin piezas disponibles para devolución
      </p>

      <ul v-else class="flex flex-col gap-2.5">
        <li
          v-for="row in balances"
          :key="row.variantId"
          class="flex flex-col gap-2.5 rounded-xl border border-border-subtle/50 bg-surface-input/60 p-3 sm:flex-row sm:items-center sm:justify-between"
        >
          <div class="min-w-0">
            <p class="truncate text-sm font-bold text-ink">
              {{ variantInfoById[row.variantId]?.productName ?? 'Variante' }}
            </p>
            <p class="truncate text-xs text-ink-muted">
              {{ variantInfoById[row.variantId]?.variantLabel ?? row.variantId }}
            </p>
            <p class="mt-0.5 text-xs font-semibold tabular-nums text-ink-muted">
              En aliado: {{ row.currentConsignmentStock }} →
              {{ row.currentConsignmentStock - (returnQtyByVariant[row.variantId] ?? 0) }}
              <span v-if="(returnQtyByVariant[row.variantId] ?? 0) > 0" class="text-status-ok">
                (Local +{{ returnQtyByVariant[row.variantId] }})
              </span>
            </p>
          </div>

          <div class="flex shrink-0 items-center gap-2">
            <TouchButton
              variant="secondary"
              @click="returnQtyByVariant[row.variantId] = row.currentConsignmentStock"
            >
              Todo
            </TouchButton>
            <QuantityStepper
              :model-value="returnQtyByVariant[row.variantId] ?? 0"
              :min="0"
              :max="row.currentConsignmentStock"
              :label="`Devolver ${variantInfoById[row.variantId]?.productName ?? 'variante'}`"
              @update:model-value="returnQtyByVariant[row.variantId] = $event"
            />
          </div>
        </li>
      </ul>

      <div class="flex flex-col gap-1">
        <div class="flex items-center justify-between text-xs">
          <label :for="notesId" class="font-semibold text-ink">Notas opcionales</label>
          <span class="tabular-nums text-ink-muted">
            {{ notes.length }} / {{ DISPATCH_NOTES_MAX_LENGTH }}
          </span>
        </div>
        <textarea
          :id="notesId"
          v-model="notes"
          rows="2"
          :maxlength="DISPATCH_NOTES_MAX_LENGTH"
          placeholder="Motivo o detalle de la devolución"
          class="w-full rounded-lg border border-border-subtle/70 bg-surface-input p-3 text-sm text-ink placeholder:text-ink-muted focus:border-brand-primary focus:outline-none"
        />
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
        <TouchButton variant="primary" :loading="saving" @click="handleSubmit">
          Registrar devolución
        </TouchButton>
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
        <section aria-label="Seleccionar artículos a enviar" class="flex flex-col gap-2 lg:col-span-7">
          <h3 class="font-display text-sm font-bold text-ink">Agregar artículos</h3>
          <VisualCatalogPicker
            :products="activeProducts"
            :categories="categories"
            :subcategories="subcategories"
            :default-low-stock-threshold="defaultLowStockThreshold"
            :allow-out-of-stock-selection="false"
            :page-size="12"
            @select-variant="handleSelectVariant"
          />
        </section>

        <section
          ref="summaryRef"
          aria-label="Resumen de la remisión"
          class="flex flex-col gap-2.5 rounded-2xl border border-border-subtle/50 bg-surface-base/60 p-3.5 lg:col-span-5"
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
              class="flex flex-col gap-2 rounded-xl border border-border-subtle/40 bg-surface-elevated p-2.5"
            >
              <div class="min-w-0">
                <p class="truncate text-sm font-semibold text-ink">{{ line.productName }}</p>
                <p class="truncate text-xs text-ink-muted">
                  {{ line.variantLabel }}
                  <span v-if="line.sku" class="tabular-nums"> · {{ line.sku }}</span>
                </p>
                <p class="mt-0.5 text-xs font-semibold tabular-nums text-ink-muted">
                  Local: {{ line.maxStock }} → {{ line.maxStock - line.quantity }} (-{{ line.quantity }})
                </p>
              </div>

              <div v-if="isWholesaleMode" class="flex flex-col gap-1">
                <label :for="`ws-price-${line.variantId}`" class="text-[11px] font-semibold text-ink-muted">
                  Precio mayoreo ($ MXN, opcional)
                </label>
                <input
                  :id="`ws-price-${line.variantId}`"
                  v-model="line.priceOverrideRaw"
                  type="text"
                  inputmode="decimal"
                  :placeholder="(line.unitPriceCents / 100).toFixed(2)"
                  class="min-h-touch w-full rounded-lg border border-border-subtle/70 bg-surface-input px-3 text-sm tabular-nums text-ink placeholder:text-ink-muted focus:border-brand-primary focus:outline-none"
                />
              </div>

              <div class="flex items-center justify-between gap-2">
                <QuantityStepper
                  v-model="line.quantity"
                  :min="1"
                  :max="line.maxStock"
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

          <div
            v-if="isWholesaleMode && wholesalePreview"
            class="flex items-center justify-between rounded-xl border border-brand-primary/35 bg-brand-primary/10 px-3 py-2 text-xs font-bold"
          >
            <span class="text-ink">Total estimado</span>
            <span class="tabular-nums text-brand-primary">
              {{ formatMoney(wholesalePreview.grossTotalCents) }} MXN
            </span>
          </div>

          <fieldset
            v-if="isWholesaleMode"
            aria-label="Estado de cobro"
            class="grid grid-cols-2 gap-2 border-0 p-0"
          >
            <button
              type="button"
              :aria-pressed="paymentStatus === 'pending'"
              class="min-h-touch rounded-lg border px-2 text-xs font-bold transition-colors duration-150 ease-pos"
              :class="
                paymentStatus === 'pending'
                  ? 'border-2 border-brand-primary bg-brand-primary/15 text-ink'
                  : 'border-border-subtle/70 bg-surface-input text-ink-muted'
              "
              @click="paymentStatus = 'pending'"
            >
              Pendiente de cobro
            </button>
            <button
              type="button"
              :aria-pressed="paymentStatus === 'paid'"
              class="min-h-touch rounded-lg border px-2 text-xs font-bold transition-colors duration-150 ease-pos"
              :class="
                paymentStatus === 'paid'
                  ? 'border-2 border-brand-primary bg-brand-primary/15 text-ink'
                  : 'border-border-subtle/70 bg-surface-input text-ink-muted'
              "
              @click="paymentStatus = 'paid'"
            >
              Pagado al entregar
            </button>
          </fieldset>

          <TouchSelect
            v-if="isWholesaleMode && paymentStatus === 'paid'"
            :model-value="paymentMethodCode"
            :options="PARTNER_PAYMENT_METHOD_OPTIONS"
            label="Método de cobro"
            :searchable="false"
            @update:model-value="paymentMethodCode = $event as PaymentMethodCode"
          />

          <div class="flex flex-col gap-1 pt-1">
            <div class="flex items-center justify-between text-xs">
              <label :for="notesId" class="font-semibold text-ink">Notas opcionales</label>
              <span class="tabular-nums text-ink-muted">
                {{ notes.length }} / {{ DISPATCH_NOTES_MAX_LENGTH }}
              </span>
            </div>
            <textarea
              :id="notesId"
              v-model="notes"
              rows="2"
              :maxlength="DISPATCH_NOTES_MAX_LENGTH"
              placeholder="Ej. Entrega vitrina principal"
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
        <TouchButton variant="primary" :loading="saving" @click="handleSubmit">
          Registrar remisión
        </TouchButton>
      </div>
    </div>
  </BottomSheet>
</template>
