<script setup lang="ts">
/**
 * @file CheckoutSheet.vue
 * @description Flujo táctil de cobro con pago único, Pago Mixto (`RF-38`), comisiones reales de
 * `payment_methods` (`RF-35`), asistentes offline por tramo (`RF-36`) y pantalla post-venta no
 * bloqueante delegada a `CheckoutPostSaleSummary`. Cero pasarelas bancarias/NFC.
 * @satisfies RF-13, RF-16, RF-35, RF-36, RF-38, RC-01, RC-02, RC-03, RNF-06
 */
import { Copy, QrCode } from '@lucide/vue';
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
import HelpTipButton from '@/shared/components/HelpTipButton.vue';
import HoldConfirmButton from '@/shared/components/HoldConfirmButton.vue';
import TouchButton from '@/shared/components/TouchButton.vue';
import { showToast } from '@/shared/composables/useToast';
import { formatMoney } from '@/shared/utils/formatMoney';
import { TOAST_DURATION_SHORT_MS, TOAST_MESSAGES } from '@/shared/utils/toastMessages';
import {
  PAYMENT_METHOD_LABELS,
  buildActivePaymentLegs,
  calculateRemainingSplitCents,
  estimateLegCommissions,
  parseOptionalMxnCents,
} from '../utils/checkoutHelpers';
import CashChangeCalculator from './CashChangeCalculator.vue';
import CheckoutPostSaleSummary from './CheckoutPostSaleSummary.vue';
import SplitPaymentEditor from './SplitPaymentEditor.vue';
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

function updateSplitAmount(code: PaymentMethodCode, value: string): void {
  splitRaw[code] = value;
}

function fillRemainder(code: PaymentMethodCode): void {
  const currentLeg = safeSplitCents.value[code];
  const target = Math.max(0, currentLeg + remainingSplitCents.value);
  splitRaw[code] = formatPlainMxnAmount(target);
}

function getMethodFeeLabel(code: PaymentMethodCode): string {
  const est = estimateLegCommissions(
    [{ paymentMethodCode: code, amountCents: grossTotalCents.value }],
    paymentMethods,
  );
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
    showToast(TOAST_MESSAGES.amountCopied, 'success', TOAST_DURATION_SHORT_MS);
    return;
  }
  showToast(TOAST_MESSAGES.copyFailed, 'error');
}

function handleConfirm(): void {
  if (canConfirm.value) {
    emit('confirm', activeLegs.value);
  }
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
    placement="form"
    max-width="xl"
    @close="emit('close')"
  >
    <CheckoutPostSaleSummary v-if="confirmedTicket" :confirmed-ticket="confirmedTicket" />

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
            <span class="ml-1 text-xs font-semibold text-ink-muted">MXN</span>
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
          <div class="flex items-center gap-1.5">
            <h3 class="text-sm font-semibold text-ink">Método de pago</h3>
            <HelpTipButton
              title="Pago único y Pago Mixto"
              description="Permite cobrar con un solo método o dividir el total entre efectivo, transferencia y terminal."
              :details="[
                'En Pago Mixto, la comisión de terminal aplica únicamente al tramo cobrado con tarjeta.',
                'El botón Completar resto asigna automáticamente la diferencia pendiente.',
              ]"
            />
          </div>
          <TouchButton
            :variant="splitMode ? 'primary' : 'secondary'"
            :aria-pressed="splitMode"
            @click="splitMode = !splitMode"
          >
            Dividir pago
          </TouchButton>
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

        <SplitPaymentEditor
          v-else
          :enabled-methods="enabledMethods"
          :split-raw="splitRaw"
          :fee-by-code="feeEstimate.byCode"
          :remaining-split-cents="remainingSplitCents"
          :invalid-methods="enabledMethods.filter((code) => parsedSplitMap[code] === null)"
          @toggle-method="toggleSplitMethod"
          @update-amount="updateSplitAmount"
          @fill-remainder="fillRemainder"
        />

        <CashChangeCalculator v-if="showCashAssistant" :due-cents="cashDueCents" />

        <div
          v-if="showTransferAssistant"
          class="flex items-center justify-between gap-3 rounded-xl border border-border-subtle/50 bg-surface-input p-3"
        >
          <div class="min-w-0">
            <p class="text-sm font-semibold text-ink">Transferencia bancaria</p>
            <p class="text-xs tabular-nums text-ink-muted">{{ formatMoney(transferDueCents) }}</p>
          </div>
          <TouchButton
            variant="secondary"
            class="shrink-0 whitespace-nowrap"
            @click="transferModalOpen = true"
          >
            <QrCode class="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Mostrar datos</span>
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
          <TouchButton
            variant="secondary"
            class="shrink-0 whitespace-nowrap"
            @click="copyTerminalAmount"
          >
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
      <HoldConfirmButton
        v-else
        full-width
        :disabled="!canConfirm"
        :loading="busy"
        @confirm="handleConfirm"
      >
        Cobrar {{ formatMoney(grossTotalCents) }}
      </HoldConfirmButton>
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
