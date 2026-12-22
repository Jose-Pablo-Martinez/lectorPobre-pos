<script setup lang="ts">
/**
 * @file DiscountQuickSheet.vue
 * @description Hoja táctil rápida para aplicar descuentos de la casa (`%` o `$ MXN`), promociones
 * manuales activas y cortesía `100 %` con vista previa `tabular-nums` (`RF-33`).
 * @satisfies RF-32, RF-33, RC-01, RC-02, RC-03, RNF-06
 */
import { computed, ref, useId, watch } from 'vue';
import type { PromotionWithTargets, TicketDetail } from '@/core/domain';
import { calculateManualDiscountCents } from '@/core/services/promotionEngine';
import BottomSheet from '@/shared/components/BottomSheet.vue';
import TouchButton from '@/shared/components/TouchButton.vue';
import { formatMoney } from '@/shared/utils/formatMoney';
import { UI_VALIDATION_MESSAGES } from '@/shared/utils/validationMessages';
import { parseOptionalMxnCents } from '../utils/checkoutHelpers';
import { formatPromotionRuleSummary } from '../utils/promotionFormHelpers';
import { parsePercentInputToBps } from '../utils/promotionPayloadBuilder';

const QUICK_PERCENT_OPTIONS = [5, 10, 15, 20] as const;
const MAX_REASON_LENGTH = 40;
const LOW_REMAINING_REASON_CHARS = 5;

interface Props {
  readonly open: boolean;
  readonly ticketDetail: TicketDetail;
  readonly manualPromotions: readonly PromotionWithTargets[];
  readonly busy?: boolean;
}

const { open, ticketDetail, manualPromotions, busy = false } = defineProps<Props>();

const emit = defineEmits<{
  'apply-house': [
    payload: {
      readonly mode: 'fixed_cents' | 'percent_bps';
      readonly value: number;
      readonly ticketItemId: string | null;
      readonly reason: string | null;
    },
  ];
  'apply-manual-promo': [promotionId: string];
  'apply-courtesy': [reason: string | null];
  'open-promos-admin': [];
  close: [];
}>();

const valueInputId = useId();
const reasonInputId = useId();
const scopeGroupName = useId();

const discountMode = ref<'percent_bps' | 'fixed_cents'>('percent_bps');
const valueRaw = ref('');
const reasonRaw = ref('');
const selectedItemId = ref<string | null>(null);

watch(
  () => open,
  (isOpen) => {
    if (isOpen) {
      discountMode.value = 'percent_bps';
      valueRaw.value = '';
      reasonRaw.value = '';
      selectedItemId.value = null;
    }
  },
);

const targetItem = computed(() =>
  selectedItemId.value
    ? (ticketDetail.items.find((item) => item.id === selectedItemId.value) ?? null)
    : null,
);

const baseAmountCents = computed(() => {
  if (targetItem.value) {
    return targetItem.value.unitPriceCentsSnapshot * targetItem.value.quantity;
  }
  return ticketDetail.totals.grossTotalCents;
});

const parsedValue = computed<number | null>(() => {
  if (valueRaw.value.trim().length === 0) {
    return null;
  }
  return discountMode.value === 'percent_bps'
    ? parsePercentInputToBps(valueRaw.value)
    : parseOptionalMxnCents(valueRaw.value);
});

const previewDiscountCents = computed<number | null>(() => {
  if (parsedValue.value === null || parsedValue.value <= 0) {
    return null;
  }
  try {
    return calculateManualDiscountCents({
      mode: discountMode.value,
      value: parsedValue.value,
      baseAmountCents: baseAmountCents.value,
    });
  } catch {
    return null;
  }
});

const previewTotalCents = computed(() => {
  if (previewDiscountCents.value === null) {
    return ticketDetail.totals.grossTotalCents;
  }
  return Math.max(0, ticketDetail.totals.grossTotalCents - previewDiscountCents.value);
});

const inputError = computed<string | null>(() => {
  if (valueRaw.value.trim().length === 0) {
    return null;
  }
  if (discountMode.value === 'percent_bps') {
    const bps = parsePercentInputToBps(valueRaw.value);
    return bps === null || bps < 1 ? UI_VALIDATION_MESSAGES.invalidPercent : null;
  }
  const cents = parseOptionalMxnCents(valueRaw.value);
  if (cents === null || cents <= 0) {
    return UI_VALIDATION_MESSAGES.invalidDiscountAmount;
  }
  if (cents > baseAmountCents.value) {
    return UI_VALIDATION_MESSAGES.discountExceedsBase;
  }
  return null;
});

const canApplyHouse = computed(
  () =>
    inputError.value === null &&
    previewDiscountCents.value !== null &&
    previewDiscountCents.value > 0 &&
    !busy,
);

function selectQuickPercent(percent: number): void {
  discountMode.value = 'percent_bps';
  valueRaw.value = String(percent);
}

function submitHouseDiscount(): void {
  if (!canApplyHouse.value || parsedValue.value === null) {
    return;
  }
  const cleanReason = reasonRaw.value.trim();
  emit('apply-house', {
    mode: discountMode.value,
    value: parsedValue.value,
    ticketItemId: selectedItemId.value,
    reason: cleanReason.length > 0 ? cleanReason : null,
  });
}

function submitCourtesy(): void {
  const cleanReason = reasonRaw.value.trim();
  emit('apply-courtesy', cleanReason.length > 0 ? cleanReason : null);
}
</script>

<template>
  <BottomSheet
    :open="open"
    title="Aplicar descuento"
    placement="form"
    max-width="xl"
    @close="emit('close')"
  >
    <div class="flex flex-col gap-4">
      <fieldset v-if="ticketDetail.items.length > 1" class="flex flex-col gap-2 border-0 p-0">
        <legend class="mb-1 text-xs font-semibold text-ink-muted">Alcance</legend>
        <label
          class="flex min-h-touch cursor-pointer items-center gap-2 rounded-lg border px-3 text-sm font-medium"
          :class="
            selectedItemId === null
              ? 'border-brand-primary bg-brand-primary/10 text-ink'
              : 'border-border-subtle bg-surface-elevated text-ink-muted'
          "
        >
          <input
            type="radio"
            :name="scopeGroupName"
            :checked="selectedItemId === null"
            class="h-4 w-4 accent-brand-primary"
            @change="selectedItemId = null"
          />
          <span>Ticket completo ({{ formatMoney(ticketDetail.totals.grossTotalCents) }})</span>
        </label>
        <label
          v-for="item in ticketDetail.items"
          :key="item.id"
          class="flex min-h-touch cursor-pointer items-center gap-2 rounded-lg border px-3 text-sm font-medium"
          :class="
            selectedItemId === item.id
              ? 'border-brand-primary bg-brand-primary/10 text-ink'
              : 'border-border-subtle bg-surface-elevated text-ink-muted'
          "
        >
          <input
            type="radio"
            :name="scopeGroupName"
            :checked="selectedItemId === item.id"
            class="h-4 w-4 accent-brand-primary"
            @change="selectedItemId = item.id"
          />
          <span class="min-w-0 flex-1 truncate">{{ item.productNameSnapshot }}</span>
          <span class="shrink-0 text-xs tabular-nums">
            {{ formatMoney(item.unitPriceCentsSnapshot * item.quantity) }}
          </span>
        </label>
      </fieldset>

      <section aria-label="Descuento de la casa" class="flex flex-col gap-3">
        <div class="flex flex-wrap gap-2">
          <button
            v-for="percent in QUICK_PERCENT_OPTIONS"
            :key="percent"
            type="button"
            class="min-h-touch rounded-lg px-3 text-sm tabular-nums transition-colors duration-150 ease-pos"
            :class="
              discountMode === 'percent_bps' && valueRaw === String(percent)
                ? 'border-2 border-brand-primary bg-brand-primary/15 font-bold text-ink'
                : 'border border-border-subtle bg-surface-elevated font-semibold text-ink hover:bg-surface-input'
            "
            @click="selectQuickPercent(percent)"
          >
            {{ percent }} %
          </button>
        </div>

        <div class="grid grid-cols-2 gap-2">
          <button
            type="button"
            :aria-pressed="discountMode === 'percent_bps'"
            class="min-h-touch rounded-lg text-sm transition-colors duration-150 ease-pos"
            :class="
              discountMode === 'percent_bps'
                ? 'border-2 border-brand-primary bg-brand-primary/15 font-bold text-ink'
                : 'border border-border-subtle bg-surface-elevated font-semibold text-ink-muted'
            "
            @click="discountMode = 'percent_bps'"
          >
            Porcentaje (%)
          </button>
          <button
            type="button"
            :aria-pressed="discountMode === 'fixed_cents'"
            class="min-h-touch rounded-lg text-sm transition-colors duration-150 ease-pos"
            :class="
              discountMode === 'fixed_cents'
                ? 'border-2 border-brand-primary bg-brand-primary/15 font-bold text-ink'
                : 'border border-border-subtle bg-surface-elevated font-semibold text-ink-muted'
            "
            @click="discountMode = 'fixed_cents'"
          >
            Monto ($ MXN)
          </button>
        </div>

        <div class="flex flex-col gap-1.5">
          <label :for="valueInputId" class="text-xs font-medium text-ink-muted">
            {{ discountMode === 'percent_bps' ? 'Porcentaje a descontar' : 'Importe a descontar ($ MXN)' }}
          </label>
          <input
            :id="valueInputId"
            v-model="valueRaw"
            type="text"
            inputmode="decimal"
            maxlength="10"
            :aria-invalid="inputError ? 'true' : undefined"
            :placeholder="discountMode === 'percent_bps' ? 'Ej. 10' : 'Ej. 25.00'"
            class="min-h-touch w-full rounded-lg border bg-surface-input px-3 text-sm font-semibold tabular-nums text-ink placeholder:text-ink-muted"
            :class="inputError ? 'border-2 border-status-danger' : 'border-border-subtle'"
          />
          <p v-if="inputError" role="alert" class="text-xs font-medium text-status-danger">
            {{ inputError }}
          </p>
        </div>

        <div class="flex flex-col gap-1.5">
          <div class="flex items-center justify-between gap-2">
            <label :for="reasonInputId" class="text-xs font-medium text-ink-muted">
              Motivo (opcional)
            </label>
            <span
              class="shrink-0 text-xs tabular-nums"
              :class="
                MAX_REASON_LENGTH - reasonRaw.length <= LOW_REMAINING_REASON_CHARS
                  ? 'font-semibold text-status-warn'
                  : 'text-ink-muted'
              "
            >
              {{ reasonRaw.length }} / {{ MAX_REASON_LENGTH }}
            </span>
          </div>
          <input
            :id="reasonInputId"
            v-model="reasonRaw"
            type="text"
            :maxlength="MAX_REASON_LENGTH"
            placeholder="Ej. Cliente frecuente"
            class="min-h-touch w-full rounded-lg border border-border-subtle bg-surface-input px-3 text-sm text-ink placeholder:text-ink-muted"
          />
        </div>

        <output
          aria-live="polite"
          class="flex items-center justify-between rounded-xl border border-border-subtle/50 bg-surface-input px-3 py-2.5 text-sm"
        >
          <span class="text-ink-muted">Total estimado</span>
          <span class="font-display font-bold tabular-nums text-ink">
            {{ formatMoney(previewTotalCents) }}
          </span>
        </output>
      </section>

      <section
        v-if="manualPromotions.length > 0"
        aria-label="Promociones manuales"
        class="flex flex-col gap-2 border-t border-border-subtle/30 pt-3"
      >
        <h3 class="text-xs font-semibold text-ink-muted">Promociones manuales</h3>
        <div
          v-for="promo in manualPromotions"
          :key="promo.id"
          class="flex items-center justify-between gap-2 rounded-xl border border-border-subtle/50 bg-surface-input p-3"
        >
          <div class="min-w-0">
            <p class="truncate text-sm font-semibold text-ink">{{ promo.name }}</p>
            <p class="truncate text-xs tabular-nums text-ink-muted">
              {{ formatPromotionRuleSummary(promo) }}
            </p>
          </div>
          <TouchButton
            variant="secondary"
            :disabled="busy"
            @click="emit('apply-manual-promo', promo.id)"
          >
            Aplicar
          </TouchButton>
        </div>
      </section>

      <div class="flex flex-col gap-2 border-t border-border-subtle/30 pt-3">
        <TouchButton
          variant="danger-subtle"
          full-width
          :disabled="ticketDetail.totals.grossTotalCents <= 0 || busy"
          @click="submitCourtesy"
        >
          Aplicar cortesía 100 %
        </TouchButton>
        <TouchButton variant="ghost" full-width @click="emit('open-promos-admin')">
          Administrar promociones
        </TouchButton>
      </div>
    </div>

    <template #footer>
      <div class="grid grid-cols-2 gap-3 sm:flex sm:justify-end">
        <TouchButton variant="secondary" @click="emit('close')">Cancelar</TouchButton>
        <TouchButton variant="primary" :disabled="!canApplyHouse" @click="submitHouseDiscount">
          Aplicar descuento
        </TouchButton>
      </div>
    </template>
  </BottomSheet>
</template>
