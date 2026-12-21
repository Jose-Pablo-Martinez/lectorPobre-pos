<script setup lang="ts">
/**
 * @file CheckoutSheet.vue
 * @description Flujo táctil de cobro con pago único, Pago Mixto (`RF-38`), comisiones reales de
 * `payment_methods` (`RF-35`), asistentes offline por tramo (`RF-36`) y pantalla post-venta no
 * bloqueante con opción `"Compartir ticket PDF"` (`RF-16`). Cero pasarelas bancarias/NFC.
 * @satisfies RF-13, RF-16, RF-35, RF-36, RF-38, RC-01, RC-02, RC-03, RNF-06
 */
import { CheckCircle2, Copy, QrCode } from '@lucide/vue';
import { computed, reactive, ref, useId, watch } from 'vue';
import {
  PAYMENT_METHOD_CODES,
  type ConfirmTicketPaymentInput,
  type PaymentMethod,
  type PaymentMethodCode,
  type TicketDetail,
  type TransferPaymentInfo,
} from '@/core/domain';
import { formatPlainMxnAmount, validateSplitPayments } from '@/core/services/money';
import { getAppServices, hasAppServices } from '@/platform/appServices';
import BottomSheet from '@/shared/components/BottomSheet.vue';
import TouchButton from '@/shared/components/TouchButton.vue';
import { showToast } from '@/shared/composables/useToast';
import { formatLocalDateTime } from '@/shared/utils/formatDate';
import { formatMoney } from '@/shared/utils/formatMoney';
import {
  PAYMENT_METHOD_LABELS,
  buildActivePaymentLegs,
  calculateRemainingSplitCents,
  estimateLegCommissions,
  formatPaymentSummaryLabel,
  parseOptionalMxnCents,
} from '../utils/checkoutHelpers';
import CashChangeCalculator from './CashChangeCalculator.vue';
import TransferPaymentInfoModal from './TransferPaymentInfoModal.vue';

interface Props {
  readonly open: boolean;
  readonly ticketDetail: TicketDetail | null;
  readonly confirmedTicket?: TicketDetail | null;
  readonly paymentMethods: readonly PaymentMethod[];
  readonly transferInfo: TransferPaymentInfo;
  readonly busy?: boolean;
  readonly sharingPdf?: boolean;
}

const {
  open,
  ticketDetail,
  confirmedTicket = null,
  paymentMethods,
  transferInfo,
  busy = false,
  sharingPdf = false,
} = defineProps<Props>();

const emit = defineEmits<{
  confirm: [payments: readonly ConfirmTicketPaymentInput[]];
  'share-pdf': [detail: TicketDetail];
  'next-sale': [];
  'go-settings': [];
  close: [];
}>();

const singleGroupName = useId();
const splitMode = ref(false);
const singleMethod = ref<PaymentMethodCode>('cash');
const enabledMethods = ref<PaymentMethodCode[]>(['cash', 'terminal']);
const splitRaw = reactive<Record<PaymentMethodCode, string>>({
  cash: '',
  transfer: '',
  terminal: '',
});
const transferModalOpen = ref(false);

const grossTotalCents = computed(() => ticketDetail?.totals.grossTotalCents ?? 0);
const isCourtesy = computed(() => ticketDetail !== null && grossTotalCents.value === 0);

const parsedSplitMap = computed<Record<PaymentMethodCode, number | null>>(() => ({
  cash: parseOptionalMxnCents(splitRaw.cash),
  transfer: parseOptionalMxnCents(splitRaw.transfer),
  terminal: parseOptionalMxnCents(splitRaw.terminal),
}));

const safeSplitCents = computed<Record<PaymentMethodCode, number>>(() => ({
  cash: parsedSplitMap.value.cash ?? 0,
  transfer: parsedSplitMap.value.transfer ?? 0,
  terminal: parsedSplitMap.value.terminal ?? 0,
}));

const hasInvalidSplitInput = computed(
  () => splitMode.value && enabledMethods.value.some((code) => parsedSplitMap.value[code] === null),
);

const activeLegs = computed(() =>
  buildActivePaymentLegs({
    grossTotalCents: grossTotalCents.value,
    splitMode: splitMode.value,
    singleMethod: singleMethod.value,
    enabledMethods: enabledMethods.value,
    splitCents: safeSplitCents.value,
  }),
);

const remainingSplitCents = computed(() =>
  calculateRemainingSplitCents(grossTotalCents.value, activeLegs.value),
);

const feeEstimate = computed(() => estimateLegCommissions(activeLegs.value, paymentMethods));

const canConfirm = computed(() => {
  if (!ticketDetail || busy || hasInvalidSplitInput.value) {
    return false;
  }
  try {
    validateSplitPayments(grossTotalCents.value, activeLegs.value);
    return true;
  } catch {
    return false;
  }
});

const cashDueCents = computed(
  () => activeLegs.value.find((leg) => leg.paymentMethodCode === 'cash')?.amountCents ?? 0,
);
const transferDueCents = computed(
  () => activeLegs.value.find((leg) => leg.paymentMethodCode === 'transfer')?.amountCents ?? 0,
);
const terminalDueCents = computed(
  () => activeLegs.value.find((leg) => leg.paymentMethodCode === 'terminal')?.amountCents ?? 0,
);

const showCashAssistant = computed(() => !isCourtesy.value && cashDueCents.value > 0);
const showTransferAssistant = computed(() => !isCourtesy.value && transferDueCents.value > 0);
const showTerminalAssistant = computed(() => !isCourtesy.value && terminalDueCents.value > 0);

watch(
  () => open,
  (isOpen) => {
    if (isOpen) {
      splitMode.value = false;
      singleMethod.value = 'cash';
      enabledMethods.value = ['cash', 'terminal'];
      splitRaw.cash = '';
      splitRaw.transfer = '';
      splitRaw.terminal = '';
      transferModalOpen.value = false;
    }
  },
);

function toggleSplitMethod(code: PaymentMethodCode): void {
  if (enabledMethods.value.includes(code)) {
    if (enabledMethods.value.length <= 2) {
      return;
    }
    enabledMethods.value = enabledMethods.value.filter((item) => item !== code);
    splitRaw[code] = '';
    return;
  }
  enabledMethods.value = PAYMENT_METHOD_CODES.filter(
    (item) => item === code || enabledMethods.value.includes(item),
  );
}

function fillRemainder(code: PaymentMethodCode): void {
  const currentLeg = safeSplitCents.value[code];
  const target = Math.max(0, currentLeg + remainingSplitCents.value);
  splitRaw[code] = formatPlainMxnAmount(target);
}

function getMethodFeeLabel(code: PaymentMethodCode): string {
  const amount = splitMode.value ? safeSplitCents.value[code] : grossTotalCents.value;
  const est = estimateLegCommissions([{ paymentMethodCode: code, amountCents: amount }], paymentMethods);
  return est.totalCommissionCents > 0 ? `Comisión est.: ${formatMoney(est.totalCommissionCents)}` : '';
}

async function copyTerminalAmount(): Promise<void> {
  if (!hasAppServices() || terminalDueCents.value <= 0) {
    return;
  }
  const copied = await getAppServices().feedback.copyText(
    formatPlainMxnAmount(terminalDueCents.value),
  );
  if (copied) {
    showToast('Monto copiado', 'success', 2200);
  }
}

function handleConfirm(): void {
  if (!canConfirm.value) {
    return;
  }
  emit('confirm', activeLegs.value);
}

function handleGoSettings(): void {
  transferModalOpen.value = false;
  emit('go-settings');
}
</script>

<template>
  <BottomSheet
    :open="open"
    :title="confirmedTicket ? 'Venta registrada' : 'Cobrar ticket'"
    placement="auto"
    @close="emit('close')"
  >
    <div v-if="confirmedTicket" class="flex flex-col items-center gap-4 py-2 text-center">
      <CheckCircle2 class="h-12 w-12 text-status-ok" aria-hidden="true" />
      <div>
        <p class="font-display text-lg font-bold text-ink">
          {{ confirmedTicket.ticket.folio }}
        </p>
        <p class="text-xs tabular-nums text-ink-muted">
          {{ formatLocalDateTime(confirmedTicket.ticket.confirmedAt) }} ·
          {{ formatPaymentSummaryLabel(confirmedTicket.payments) }}
        </p>
      </div>

      <output class="font-display text-3xl font-bold tabular-nums text-ink">
        {{ formatMoney(confirmedTicket.totals.grossTotalCents) }}
      </output>

      <ul
        v-if="confirmedTicket.payments.length > 1"
        class="w-full rounded-xl border border-border-subtle/50 bg-surface-input p-3 text-left text-sm"
      >
        <li
          v-for="leg in confirmedTicket.payments"
          :key="leg.id"
          class="flex items-center justify-between py-1"
        >
          <span class="text-ink-muted">{{ PAYMENT_METHOD_LABELS[leg.paymentMethodCode] }}</span>
          <span class="font-semibold tabular-nums text-ink">{{ formatMoney(leg.amountCents) }}</span>
        </li>
      </ul>
    </div>

    <div v-else-if="ticketDetail" class="flex flex-col gap-4">
      <section
        aria-label="Resumen de cobro"
        class="flex flex-col gap-1.5 rounded-xl border border-border-subtle/50 bg-surface-input p-3"
      >
        <div class="flex items-center justify-between text-xs text-ink-muted">
          <span>Subtotal</span>
          <span class="tabular-nums">{{ formatMoney(ticketDetail.totals.subtotalCents) }}</span>
        </div>
        <div
          v-if="ticketDetail.totals.discountCents > 0"
          class="flex items-center justify-between text-xs font-medium text-status-ok"
        >
          <span>Descuentos y promociones</span>
          <span class="tabular-nums">-{{ formatMoney(ticketDetail.totals.discountCents) }}</span>
        </div>
        <div class="flex items-baseline justify-between border-t border-border-subtle/30 pt-2">
          <span class="text-sm font-semibold text-ink">Total a cobrar</span>
          <output class="font-display text-2xl font-bold tabular-nums text-ink">
            {{ formatMoney(grossTotalCents) }}
          </output>
        </div>
      </section>

      <div
        v-if="isCourtesy"
        class="rounded-xl border border-status-ok/40 bg-status-ok/10 px-3 py-3 text-sm font-medium text-ink"
      >
        Ticket en cortesía ($0.00). Listo para confirmar sin comisión.
      </div>

      <template v-else>
        <div class="flex items-center justify-between gap-2">
          <h3 class="text-sm font-semibold text-ink">Método de pago</h3>
          <button
            type="button"
            :aria-pressed="splitMode"
            class="min-h-touch rounded-lg border px-3 text-xs font-semibold transition-colors duration-150 ease-pos"
            :class="
              splitMode
                ? 'border-brand-primary bg-brand-primary/15 text-ink'
                : 'border-border-subtle bg-surface-elevated text-ink-muted hover:text-ink'
            "
            @click="splitMode = !splitMode"
          >
            Dividir pago
          </button>
        </div>

        <fieldset v-if="!splitMode" class="flex flex-col gap-2 border-0 p-0">
          <legend class="sr-only">Seleccionar método de pago</legend>
          <label
            v-for="code in PAYMENT_METHOD_CODES"
            :key="code"
            class="flex min-h-touch cursor-pointer items-center justify-between gap-2 rounded-lg border px-3 py-2 text-sm font-semibold transition-colors duration-150 ease-pos"
            :class="
              singleMethod === code
                ? 'border-2 border-brand-primary bg-brand-primary/15 text-ink'
                : 'border-border-subtle bg-surface-elevated text-ink-muted hover:bg-surface-input'
            "
          >
            <span class="flex items-center gap-2.5">
              <input
                type="radio"
                :name="singleGroupName"
                :value="code"
                :checked="singleMethod === code"
                class="h-4 w-4 accent-brand-primary"
                @change="singleMethod = code"
              />
              <span>{{ PAYMENT_METHOD_LABELS[code] }}</span>
            </span>
            <span v-if="getMethodFeeLabel(code)" class="text-xs font-normal tabular-nums text-ink-muted">
              {{ getMethodFeeLabel(code) }}
            </span>
          </label>
        </fieldset>

        <fieldset v-else class="flex flex-col gap-3 border-0 p-0">
          <legend class="sr-only">Configurar tramos de pago mixto</legend>
          <div
            v-for="code in PAYMENT_METHOD_CODES"
            :key="code"
            class="flex flex-col gap-2 rounded-xl border border-border-subtle/50 bg-surface-input p-3"
          >
            <div class="flex items-center justify-between gap-2">
              <label class="flex min-h-touch cursor-pointer items-center gap-2 text-sm font-semibold text-ink">
                <input
                  type="checkbox"
                  :checked="enabledMethods.includes(code)"
                  class="h-5 w-5 accent-brand-primary"
                  @change="toggleSplitMethod(code)"
                />
                <span>{{ PAYMENT_METHOD_LABELS[code] }}</span>
              </label>
              <span
                v-if="enabledMethods.includes(code) && feeEstimate.byCode[code] > 0"
                class="text-xs tabular-nums text-ink-muted"
              >
                Comisión: {{ formatMoney(feeEstimate.byCode[code]) }}
              </span>
            </div>

            <div v-if="enabledMethods.includes(code)" class="flex items-center gap-2">
              <input
                v-model="splitRaw[code]"
                type="text"
                inputmode="decimal"
                :aria-label="`Monto en ${PAYMENT_METHOD_LABELS[code]}`"
                placeholder="0.00"
                class="min-h-touch min-w-0 flex-1 rounded-lg border border-border-subtle bg-surface-elevated px-3 text-sm font-semibold tabular-nums text-ink placeholder:text-ink-muted"
              />
              <button
                v-if="remainingSplitCents > 0"
                type="button"
                class="min-h-touch shrink-0 rounded-lg border border-border-subtle bg-surface-elevated px-3 text-xs font-semibold text-ink hover:bg-surface-input"
                @click="fillRemainder(code)"
              >
                Completar resto
              </button>
            </div>
          </div>

          <output
            aria-live="polite"
            class="flex items-center justify-between rounded-lg border px-3 py-2.5 text-sm font-bold tabular-nums"
            :class="
              remainingSplitCents === 0 && !hasInvalidSplitInput
                ? 'border-status-ok/50 bg-status-ok/10 text-status-ok'
                : 'border-status-danger/50 bg-status-danger/10 text-status-danger'
            "
          >
            <span>Saldo restante</span>
            <span>{{ hasInvalidSplitInput ? 'Inválido' : formatMoney(remainingSplitCents) }}</span>
          </output>
        </fieldset>

        <CashChangeCalculator v-if="showCashAssistant" :due-cents="cashDueCents" />

        <div
          v-if="showTransferAssistant"
          class="flex items-center justify-between gap-3 rounded-xl border border-border-subtle/50 bg-surface-input p-3"
        >
          <div class="min-w-0">
            <p class="text-sm font-semibold text-ink">Transferencia bancaria</p>
            <p class="text-xs tabular-nums text-ink-muted">{{ formatMoney(transferDueCents) }}</p>
          </div>
          <TouchButton variant="secondary" @click="transferModalOpen = true">
            <QrCode class="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Mostrar datos / QR</span>
          </TouchButton>
        </div>

        <div
          v-if="showTerminalAssistant"
          class="flex items-center justify-between gap-3 rounded-xl border border-border-subtle/50 bg-surface-input p-3"
        >
          <div class="min-w-0">
            <p class="text-sm font-semibold text-ink">Cobro en terminal externa</p>
            <p class="text-xs tabular-nums text-ink-muted">
              {{ formatMoney(terminalDueCents) }}
              <template v-if="feeEstimate.byCode.terminal > 0">
                · Comisión est.: {{ formatMoney(feeEstimate.byCode.terminal) }}
              </template>
            </p>
          </div>
          <TouchButton variant="secondary" @click="copyTerminalAmount">
            <Copy class="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Copiar monto</span>
          </TouchButton>
        </div>
      </template>
    </div>

    <template #footer>
      <div v-if="confirmedTicket" class="flex flex-col gap-3">
        <TouchButton variant="cta" full-width @click="emit('next-sale')">
          Nuevo ticket
        </TouchButton>
        <TouchButton
          variant="secondary"
          full-width
          :loading="sharingPdf"
          @click="emit('share-pdf', confirmedTicket)"
        >
          Compartir ticket PDF
        </TouchButton>
      </div>
      <TouchButton
        v-else
        variant="cta"
        full-width
        :disabled="!canConfirm"
        :loading="busy"
        @click="handleConfirm"
      >
        Confirmar venta · {{ formatMoney(grossTotalCents) }}
      </TouchButton>
    </template>

    <TransferPaymentInfoModal
      :open="transferModalOpen"
      :transfer-info="transferInfo"
      :amount-cents="transferDueCents"
      @close="transferModalOpen = false"
      @go-settings="handleGoSettings"
    />
  </BottomSheet>
</template>
