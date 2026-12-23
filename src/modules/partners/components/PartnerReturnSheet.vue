<script setup lang="ts">
/**
 * @file PartnerReturnSheet.vue
 * @description Hoja dedicada a registrar devoluciones desde consignación
 * (`partner_consignment_return`): valida contra `v_partner_consignment_stock`, incluye atajo
 * `"Todos"`, vista previa `En aliado → Local (+K)` y compartición del PDF `REM-`.
 * @satisfies RF-29, RNF-06, RC-01, RC-02
 */
import { CheckCircle2, FileDown } from '@lucide/vue';
import { computed, onBeforeUnmount, ref, useId, watch } from 'vue';
import type { PartnerConsignmentBalance, PartnerLocation } from '@/core/domain';
import type { InventoryNotePdfDetail } from '@/core/services/inventoryNotePdfBuilder';
import type { CreatePartnerReturnNoteInput } from '@/database/repositories/inventoryNoteRepository';
import BottomSheet from '@/shared/components/BottomSheet.vue';
import CharCounter from '@/shared/components/CharCounter.vue';
import PaginationBar from '@/shared/components/PaginationBar.vue';
import QuantityStepper from '@/shared/components/QuantityStepper.vue';
import TouchButton from '@/shared/components/TouchButton.vue';
import { usePagination } from '@/shared/composables/usePagination';
import { showToast } from '@/shared/composables/useToast';
import { UI_VALIDATION_MESSAGES } from '@/shared/utils/validationMessages';
import type { PartnerVariantDisplayInfo } from '../store/partnersStore';
import { DISPATCH_NOTES_MAX_LENGTH } from '../utils/partnerFormValidation';

const VALIDATION_AUTODISMISS_MS = 4500;
const RETURN_PAGE_SIZE = 6;

interface Props {
  readonly open: boolean;
  readonly partner: PartnerLocation | null;
  readonly balances: readonly PartnerConsignmentBalance[];
  readonly variantInfoById: Readonly<Record<string, PartnerVariantDisplayInfo>>;
  readonly saving?: boolean;
  readonly onReturn: (input: CreatePartnerReturnNoteInput) => Promise<InventoryNotePdfDetail | null>;
  readonly onSharePdf: (detail: InventoryNotePdfDetail) => Promise<boolean>;
}

const {
  open,
  partner,
  balances,
  variantInfoById,
  saving = false,
  onReturn,
  onSharePdf,
} = defineProps<Props>();

const emit = defineEmits<{ close: [] }>();

const notesId = useId();
const returnQtyByVariant = ref<Record<string, number>>({});
const notes = ref('');
const errorText = ref<string | null>(null);
const createdDetail = ref<InventoryNotePdfDetail | null>(null);
let errorTimer: ReturnType<typeof setTimeout> | null = null;

const balancesPager = usePagination(() => balances, RETURN_PAGE_SIZE);
const totalReturnUnits = computed(() =>
  balances.reduce((sum, row) => sum + (returnQtyByVariant.value[row.variantId] ?? 0), 0),
);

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
  () => [open, partner?.id] as const,
  ([isOpen]) => {
    clearError();
    if (!isOpen) {
      return;
    }
    const nextQty: Record<string, number> = {};
    for (const row of balances) {
      nextQty[row.variantId] = 0;
    }
    returnQtyByVariant.value = nextQty;
    notes.value = '';
    createdDetail.value = null;
    balancesPager.resetPage();
  },
  { immediate: true },
);

onBeforeUnmount(clearErrorTimer);

async function handleSubmit(): Promise<void> {
  clearError();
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

async function handleShare(): Promise<void> {
  if (createdDetail.value) {
    await onSharePdf(createdDetail.value);
  }
}
</script>

<template>
  <BottomSheet
    :open="open"
    :title="createdDetail ? 'Devolución registrada' : 'Registrar devolución'"
    :description="partner ? `Aliado: ${partner.name}` : undefined"
    placement="form"
    max-width="lg"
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

    <div v-else class="flex flex-col gap-4">
      <p v-if="balances.length === 0" class="py-6 text-center text-sm text-ink-muted">
        Sin piezas disponibles para devolución
      </p>

      <div v-else class="flex flex-col gap-2.5">
        <div class="flex items-center justify-between gap-2">
          <h3 class="font-display text-sm font-bold text-ink">Piezas en consignación</h3>
          <span
            v-if="totalReturnUnits > 0"
            class="text-xs font-bold tabular-nums text-brand-primary"
          >
            {{ totalReturnUnits }} a devolver
          </span>
        </div>

        <ul class="flex flex-col gap-2.5">
          <li
            v-for="row in balancesPager.paginatedItems.value"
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
              @click="
                returnQtyByVariant[row.variantId] = row.currentConsignmentStock;
                clearError();
              "
            >
              Todo
            </TouchButton>
            <QuantityStepper
              :model-value="returnQtyByVariant[row.variantId] ?? 0"
              :min="0"
              :max="row.currentConsignmentStock"
              :label="`Devolver ${variantInfoById[row.variantId]?.productName ?? 'variante'}`"
              @update:model-value="
                returnQtyByVariant[row.variantId] = $event;
                clearError();
              "
            />
          </div>
        </li>
        </ul>

        <PaginationBar
          :current-page="balancesPager.currentPage.value"
          :total-pages="balancesPager.totalPages.value"
          @update:current-page="balancesPager.currentPage.value = $event"
        />
      </div>

      <div class="flex flex-col gap-1">
        <div class="flex items-center justify-between text-xs">
          <label :for="notesId" class="font-semibold text-ink">Notas opcionales</label>
          <CharCounter :current="notes.length" :max="DISPATCH_NOTES_MAX_LENGTH" />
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
  </BottomSheet>
</template>
