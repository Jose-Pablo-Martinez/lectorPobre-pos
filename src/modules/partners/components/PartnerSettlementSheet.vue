<script setup lang="ts">
/**
 * @file PartnerSettlementSheet.vue
 * @description Hoja de liquidación de consignación (`LIQ-`): captura `quantitySold` por variante
 * contra el saldo vivo `v_partner_consignment_stock`, calcula vista previa real en centavos MXN
 * (`calculateConsignmentSettlement`) y emite comprobante PDF sin afectar `session_cuts` (`RF-30`).
 * @satisfies RF-30, RNF-06, RC-01, RC-02
 */
import { CheckCircle2, FileDown } from '@lucide/vue';
import { computed, ref, useId, watch } from 'vue';
import type {
  PartnerConsignmentBalance,
  PartnerLocation,
  PaymentMethodCode,
} from '@/core/domain';
import type { PartnerSettlementPdfDetail } from '@/core/services/inventoryNotePdfBuilder';
import {
  type ConsignmentCommissionMode,
  calculateConsignmentSettlement,
} from '@/core/services/partnerCalculator';
import type { SettleConsignmentInput } from '@/database/repositories/partnerRepository';
import BottomSheet from '@/shared/components/BottomSheet.vue';
import CharCounter from '@/shared/components/CharCounter.vue';
import DateRangePicker, { type DateRangeValue } from '@/shared/components/DateRangePicker.vue';
import HelpTipButton from '@/shared/components/HelpTipButton.vue';
import PaginationBar from '@/shared/components/PaginationBar.vue';
import QuantityStepper from '@/shared/components/QuantityStepper.vue';
import TouchButton from '@/shared/components/TouchButton.vue';
import TouchSelect from '@/shared/components/TouchSelect.vue';
import { usePagination } from '@/shared/composables/usePagination';
import { useTransientFormError } from '@/shared/composables/useTransientFormError';
import { buildUtcDayRangeFromLocalDates } from '@/shared/utils/formatDate';
import { formatMoney } from '@/shared/utils/formatMoney';
import { PERCENT_INPUT_MAX_LENGTH } from '@/shared/utils/inputLimits';
import type { PartnerVariantDisplayInfo } from '../store/partnersStore';
import {
  PARTNER_PAYMENT_METHOD_OPTIONS,
  formatBpsForPercentInput,
  parsePercentToBps,
} from '../utils/partnerFormatters';
import {
  SETTLEMENT_NOTES_MAX_LENGTH,
  validateSettlementDraft,
} from '../utils/partnerFormValidation';

const SETTLEMENT_PAGE_SIZE = 6;

interface Props {
  readonly open: boolean;
  readonly partner: PartnerLocation | null;
  readonly balances: readonly PartnerConsignmentBalance[];
  readonly variantInfoById: Readonly<Record<string, PartnerVariantDisplayInfo>>;
  readonly saving?: boolean;
  readonly onSettle: (input: SettleConsignmentInput) => Promise<PartnerSettlementPdfDetail | null>;
  readonly onSharePdf: (detail: PartnerSettlementPdfDetail) => Promise<boolean>;
}

const {
  open,
  partner,
  balances,
  variantInfoById,
  saving = false,
  onSettle,
  onSharePdf,
} = defineProps<Props>();

const emit = defineEmits<{ close: [] }>();

const commissionId = useId();
const notesId = useId();
const qtyByVariant = ref<Record<string, number>>({});
const commissionRaw = ref('0');
const commissionMode = ref<ConsignmentCommissionMode>('deduct_from_base');
const paymentMethodCode = ref<PaymentMethodCode>('transfer');
const periodStart = ref('');
const periodEnd = ref('');
const notes = ref('');
const createdDetail = ref<PartnerSettlementPdfDetail | null>(null);
const { errorText, invalidFields, clearError, showFormError } = useTransientFormError();

const balancesPager = usePagination(() => balances, SETTLEMENT_PAGE_SIZE);
const totalSelectedUnits = computed(() =>
  balances.reduce((sum, row) => sum + (qtyByVariant.value[row.variantId] ?? 0), 0),
);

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
    qtyByVariant.value = nextQty;
    commissionRaw.value = partner ? formatBpsForPercentInput(partner.defaultCommissionBps) : '0';
    commissionMode.value = 'deduct_from_base';
    paymentMethodCode.value = 'transfer';
    periodStart.value = '';
    periodEnd.value = '';
    notes.value = '';
    createdDetail.value = null;
    balancesPager.resetPage();
  },
  { immediate: true },
);

const previewSummary = computed(() => {
  const commissionBps = parsePercentToBps(commissionRaw.value);
  if (commissionBps === null) {
    return null;
  }
  const soldItems = balances
    .map((row) => {
      const qty = qtyByVariant.value[row.variantId] ?? 0;
      const info = variantInfoById[row.variantId];
      return {
        quantitySold: qty,
        unitPriceCents: info?.priceCents ?? 0,
        unitCostCents: info?.costCents ?? 0,
      };
    })
    .filter((item) => item.quantitySold > 0);
  if (soldItems.length === 0) {
    return null;
  }
  return calculateConsignmentSettlement(soldItems, commissionBps, commissionMode.value);
});

function handlePeriodChange(range: DateRangeValue): void {
  periodStart.value = range.startDate;
  periodEnd.value = range.endDate;
}

async function handleSubmit(): Promise<void> {
  if (!partner) {
    return;
  }
  const validation = validateSettlementDraft({
    items: balances.map((row) => ({
      variantId: row.variantId,
      quantitySold: qtyByVariant.value[row.variantId] ?? 0,
      maxAvailable: row.currentConsignmentStock,
    })),
    commissionRaw: commissionRaw.value,
    paymentMethodCode: paymentMethodCode.value,
  });
  if (!validation.valid) {
    showFormError(validation.message, validation.invalidFields);
    return;
  }
  const range = buildUtcDayRangeFromLocalDates(periodStart.value, periodEnd.value);
  const detail = await onSettle({
    partnerId: partner.id,
    paymentMethodCode: validation.paymentMethodCode,
    commissionBpsOverride: validation.commissionBps,
    commissionMode: commissionMode.value,
    periodStartAt: range.fromIso ?? null,
    periodEndAt: range.toIso ?? null,
    notes: notes.value.trim() || null,
    items: validation.selectedItems,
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
    :title="createdDetail ? 'Liquidación registrada' : 'Liquidar consignación'"
    :description="partner ? `Aliado: ${partner.name}` : undefined"
    placement="form"
    max-width="xl"
    @close="emit('close')"
  >
    <div v-if="createdDetail" class="flex flex-col items-center gap-4 py-4 text-center">
      <CheckCircle2 class="h-12 w-12 text-status-ok" aria-hidden="true" />
      <div class="flex flex-col gap-1">
        <p class="font-display text-lg font-bold tabular-nums text-ink">
          {{ createdDetail.settlement.folio }}
        </p>
        <p class="text-sm font-bold tabular-nums text-status-ok">
          Pago neto: {{ formatMoney(createdDetail.settlement.netPayoutCents) }} MXN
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

    <form v-else class="flex flex-col gap-4" @submit.prevent="handleSubmit">
      <p
        class="rounded-xl border border-brand-primary/35 bg-brand-primary/10 px-3 py-2.5 text-xs leading-relaxed text-ink"
      >
        Registra aquí las piezas vendidas del inventario en consignación del aliado. Se descontarán
        de su saldo y se calculará el pago a recibir sin alterar el corte de caja ni tus
        existencias locales.
      </p>

      <p
        v-if="errorText"
        role="alert"
        class="rounded-xl border border-status-danger/50 bg-status-danger/10 px-3 py-2 text-xs font-semibold text-status-danger"
      >
        {{ errorText }}
      </p>

      <div class="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <section aria-label="Piezas vendidas reportadas" class="flex min-w-0 flex-col gap-2.5 lg:col-span-7">
          <div class="flex items-center justify-between gap-2">
            <h3 class="font-display text-sm font-bold text-ink">Piezas vendidas</h3>
            <span
              v-if="totalSelectedUnits > 0"
              class="text-xs font-bold tabular-nums text-brand-primary"
            >
              {{ totalSelectedUnits }}
              {{ totalSelectedUnits === 1 ? 'pieza marcada' : 'piezas marcadas' }}
            </span>
          </div>
          <p v-if="balances.length === 0" class="py-4 text-center text-xs text-ink-muted">
            Sin piezas activas en consignación
          </p>

          <ul v-else class="flex flex-col gap-2">
            <li
              v-for="row in balancesPager.paginatedItems.value"
              :key="row.variantId"
              class="flex flex-col gap-2 rounded-xl border border-border-subtle/45 bg-surface-input/60 p-3 sm:flex-row sm:items-center sm:justify-between"
            >
              <div class="min-w-0">
                <p class="truncate text-sm font-bold text-ink">
                  {{ variantInfoById[row.variantId]?.productName ?? 'Variante' }}
                </p>
                <p class="truncate text-xs tabular-nums text-ink-muted">
                  {{ variantInfoById[row.variantId]?.variantLabel ?? row.variantId }} ·
                  {{ formatMoney(variantInfoById[row.variantId]?.priceCents ?? 0) }} MXN
                </p>
                <p class="mt-0.5 text-xs font-semibold tabular-nums text-ink-muted">
                  Saldo: {{ row.currentConsignmentStock }} →
                  {{ row.currentConsignmentStock - (qtyByVariant[row.variantId] ?? 0) }}
                </p>
              </div>
              <div class="flex shrink-0 items-center gap-2">
                <TouchButton
                  variant="secondary"
                  @click="
                    qtyByVariant[row.variantId] = row.currentConsignmentStock;
                    clearError();
                  "
                >
                  Todo
                </TouchButton>
                <QuantityStepper
                  :model-value="qtyByVariant[row.variantId] ?? 0"
                  :min="0"
                  :max="row.currentConsignmentStock"
                  :label="`Vendidas de ${variantInfoById[row.variantId]?.productName ?? 'variante'}`"
                  @update:model-value="
                    qtyByVariant[row.variantId] = $event;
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
        </section>

        <section
          aria-label="Resumen contable de liquidación"
          class="flex flex-col gap-3 rounded-2xl border border-border-subtle/50 bg-surface-base/60 p-3.5 lg:col-span-5"
        >
          <div class="flex flex-col gap-1">
            <label :for="commissionId" class="text-xs font-semibold text-ink">
              Comisión pactada (%)
            </label>
            <input
              :id="commissionId"
              v-model="commissionRaw"
              type="text"
              inputmode="decimal"
              :maxlength="PERCENT_INPUT_MAX_LENGTH"
              placeholder="Ej. 20"
              :aria-invalid="invalidFields.has('commission') ? 'true' : undefined"
              class="min-h-touch w-full rounded-lg bg-surface-input px-3 text-sm tabular-nums text-ink placeholder:text-ink-muted focus:outline-none"
              :class="
                invalidFields.has('commission')
                  ? 'border-2 border-status-danger'
                  : 'border border-border-subtle/70 focus:border-brand-primary'
              "
              @input="clearError"
            />
          </div>

          <fieldset aria-label="Forma de aplicar comisión" class="flex flex-col gap-1.5 border-0 p-0">
            <legend class="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-ink">
              <span>Cálculo de la comisión</span>
              <HelpTipButton
                title="Cálculo de la comisión con aliado"
                description="Define cómo se reparte el porcentaje pactado sobre cada pieza vendida en consignación."
                :details="[
                  'Descontar del precio: en $100 con 15 %, el aliado retiene $15 y el estudio recibe $85.',
                  'Recargo del aliado: el aliado suma el porcentaje al precio (ej. $115) y el estudio recibe $100 íntegros.',
                ]"
              />
            </legend>
            <div class="grid grid-cols-2 gap-2">
              <button
                type="button"
                :aria-pressed="commissionMode === 'deduct_from_base'"
                class="min-h-touch rounded-lg border px-2 py-1.5 text-xs font-bold leading-tight transition-colors duration-150 ease-pos"
                :class="
                  commissionMode === 'deduct_from_base'
                    ? 'border-2 border-brand-primary bg-brand-primary/15 text-ink'
                    : 'border-border-subtle/70 bg-surface-input text-ink-muted'
                "
                @click="commissionMode = 'deduct_from_base'"
              >
                Descontar del precio
              </button>
              <button
                type="button"
                :aria-pressed="commissionMode === 'markup_on_base'"
                class="min-h-touch rounded-lg border px-2 py-1.5 text-xs font-bold leading-tight transition-colors duration-150 ease-pos"
                :class="
                  commissionMode === 'markup_on_base'
                    ? 'border-2 border-brand-primary bg-brand-primary/15 text-ink'
                    : 'border-border-subtle/70 bg-surface-input text-ink-muted'
                "
                @click="commissionMode = 'markup_on_base'"
              >
                Recargo del aliado
              </button>
            </div>
            <p class="text-[11px] leading-snug text-ink-muted">
              {{
                commissionMode === 'deduct_from_base'
                  ? 'Ej. producto $100 con 15 %: el aliado retiene $15 y recibes $85.'
                  : 'Ej. producto $100 + 15 %: el aliado lo vende en $115 y recibes $100 íntegros.'
              }}
            </p>
          </fieldset>

          <TouchSelect
            :model-value="paymentMethodCode"
            :options="PARTNER_PAYMENT_METHOD_OPTIONS"
            label="Método de cobro recibido"
            :searchable="false"
            @update:model-value="
              paymentMethodCode = $event as PaymentMethodCode;
              clearError();
            "
          />

          <DateRangePicker
            :start-date="periodStart"
            :end-date="periodEnd"
            label="Periodo liquidado (opcional)"
            placeholder="Sin periodo específico"
            :disable-past="false"
            @update:range="handlePeriodChange"
          />

          <div class="flex flex-col gap-1">
            <div class="flex items-center justify-between text-xs">
              <label :for="notesId" class="font-semibold text-ink">Notas opcionales</label>
              <CharCounter :current="notes.length" :max="SETTLEMENT_NOTES_MAX_LENGTH" />
            </div>
            <textarea
              :id="notesId"
              v-model="notes"
              rows="2"
              :maxlength="SETTLEMENT_NOTES_MAX_LENGTH"
              placeholder="Ej. Corte quincenal galería"
              class="w-full rounded-lg border border-border-subtle/70 bg-surface-input p-3 text-sm text-ink placeholder:text-ink-muted focus:border-brand-primary focus:outline-none"
            />
          </div>

          <div
            v-if="previewSummary"
            class="flex flex-col gap-1.5 rounded-xl border border-brand-primary/35 bg-surface-elevated p-3 text-xs"
          >
            <div class="flex justify-between">
              <span class="text-ink-muted">Venta bruta ({{ previewSummary.totalUnitsSold }} pzas)</span>
              <span class="font-semibold tabular-nums text-ink">
                {{ formatMoney(previewSummary.grossSalesCents) }} MXN
              </span>
            </div>
            <div class="flex justify-between">
              <span class="text-ink-muted">
                {{
                  commissionMode === 'markup_on_base'
                    ? 'Recargo del aliado'
                    : 'Comisión aliado'
                }}
              </span>
              <span
                class="font-semibold tabular-nums"
                :class="
                  commissionMode === 'markup_on_base' ? 'text-ink-muted' : 'text-status-danger'
                "
              >
                {{ commissionMode === 'markup_on_base' ? '+' : '-' }}{{ formatMoney(previewSummary.partnerCommissionCents) }} MXN
              </span>
            </div>
            <div class="flex justify-between border-t border-border-subtle/35 pt-1.5 text-sm font-bold">
              <span class="text-ink">Pago neto recibido</span>
              <span class="tabular-nums text-brand-primary">
                {{ formatMoney(previewSummary.netPayoutCents) }} MXN
              </span>
            </div>
            <div class="flex justify-between pt-0.5">
              <span class="text-ink-muted">Costo de producción</span>
              <span class="tabular-nums text-ink-muted">
                {{ formatMoney(previewSummary.totalProductionCostCents) }} MXN
              </span>
            </div>
            <div class="flex justify-between font-bold">
              <span class="text-ink">Ganancia neta real</span>
              <span
                class="tabular-nums"
                :class="
                  previewSummary.netProfitCents >= 0 ? 'text-status-ok' : 'text-status-danger'
                "
              >
                {{ formatMoney(previewSummary.netProfitCents) }} MXN
              </span>
            </div>
          </div>

          <p class="text-[11px] text-ink-muted">
            Libro independiente: no altera el corte de caja ni las existencias locales.
          </p>
        </section>
      </div>

      <div class="grid grid-cols-2 gap-2.5">
        <TouchButton variant="secondary" @click="emit('close')">Cancelar</TouchButton>
        <TouchButton type="submit" variant="cta" :loading="saving">
          Confirmar liquidación
        </TouchButton>
      </div>
    </form>
  </BottomSheet>
</template>
