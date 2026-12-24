<script setup lang="ts">
/**
 * @file TransferPaymentInfoModal.vue
 * @description Diálogo compacto centrado con datos offline de transferencia bancaria y QR local
 * siempre sobre fondo blanco fijo (`bg-white`) incluso en Modo Oscuro para lectura confiable (`RF-36`).
 * @satisfies RF-36, RC-01, RC-02, RNF-05
 */
import { Copy, QrCode } from '@lucide/vue';
import { computed } from 'vue';
import type { TransferPaymentInfo } from '@/core/domain';
import { hasAppServices, getAppServices } from '@/platform/appServices';
import BottomSheet from '@/shared/components/BottomSheet.vue';
import TouchButton from '@/shared/components/TouchButton.vue';
import { showToast } from '@/shared/composables/useToast';
import { formatMoney } from '@/shared/utils/formatMoney';
import { resolveLocalMediaUrl } from '@/shared/utils/mediaUrl';
import { TOAST_DURATION_SHORT_MS, TOAST_MESSAGES } from '@/shared/utils/toastMessages';
import { formatClabeGrouped } from '../utils/checkoutHelpers';

interface Props {
  readonly open: boolean;
  readonly transferInfo: TransferPaymentInfo;
  readonly amountCents?: number;
}

const { open, transferInfo, amountCents = 0 } = defineProps<Props>();

const emit = defineEmits<{
  close: [];
  'go-settings': [];
}>();

const hasConfiguredData = computed(
  () =>
    transferInfo.bankName.trim().length > 0 ||
    transferInfo.beneficiary.trim().length > 0 ||
    transferInfo.clabe.trim().length > 0 ||
    transferInfo.qrLocalPath.trim().length > 0,
);

const groupedClabe = computed(() => formatClabeGrouped(transferInfo.clabe));
const qrDisplayUrl = computed(() => resolveLocalMediaUrl(transferInfo.qrLocalPath));

async function copyClabe(): Promise<void> {
  if (!hasAppServices() || transferInfo.clabe.trim().length === 0) {
    return;
  }
  const copied = await getAppServices().feedback.copyText(transferInfo.clabe.trim());
  if (copied) {
    showToast(TOAST_MESSAGES.clabeCopied, 'success', TOAST_DURATION_SHORT_MS);
    return;
  }
  showToast(TOAST_MESSAGES.copyFailed, 'error');
}
</script>

<template>
  <BottomSheet
    :open="open"
    title="Datos para transferencia"
    placement="center"
    max-width="sm"
    @close="emit('close')"
  >
    <div v-if="hasConfiguredData" class="flex flex-col gap-3">
      <div
        v-if="amountCents > 0"
        class="flex items-baseline justify-between rounded-xl border border-border-subtle/50 bg-surface-input px-3 py-2.5"
      >
        <span class="text-xs font-medium text-ink-muted">Monto a transferir</span>
        <output class="font-display text-lg font-bold tabular-nums text-ink">
          {{ formatMoney(amountCents) }}
          <span class="ml-1 text-xs font-semibold text-ink-muted">MXN</span>
        </output>
      </div>

      <dl class="flex flex-col gap-2 text-sm">
        <div v-if="transferInfo.bankName" class="flex flex-col">
          <dt class="text-xs text-ink-muted">Banco</dt>
          <dd class="font-semibold text-ink">{{ transferInfo.bankName }}</dd>
        </div>

        <div v-if="transferInfo.beneficiary" class="flex flex-col">
          <dt class="text-xs text-ink-muted">Beneficiario</dt>
          <dd class="font-semibold text-ink">{{ transferInfo.beneficiary }}</dd>
        </div>

        <div v-if="transferInfo.clabe" class="flex flex-col gap-1.5">
          <dt class="text-xs text-ink-muted">CLABE interbancaria</dt>
          <dd class="font-mono text-sm font-bold tabular-nums tracking-wide text-ink">
            {{ groupedClabe }}
          </dd>
          <TouchButton variant="secondary" full-width @click="copyClabe">
            <Copy class="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Copiar CLABE</span>
          </TouchButton>
        </div>
      </dl>

      <!-- El QR debe renderizarse siempre sobre fondo blanco para escaneo confiable en Modo Oscuro. -->
      <div
        v-if="qrDisplayUrl"
        data-testid="transfer-qr-container"
        class="flex justify-center rounded-xl border border-border-subtle/40 bg-white p-4"
      >
        <img
          :src="qrDisplayUrl"
          alt="Código QR de transferencia"
          class="h-48 w-48 object-contain"
        />
      </div>
    </div>

    <div
      v-else
      class="flex flex-col items-center gap-3 rounded-xl border border-border-subtle/50 bg-surface-input p-5 text-center"
    >
      <QrCode class="h-8 w-8 text-ink-muted" aria-hidden="true" />
      <p class="text-sm font-medium text-ink-muted">
        Sin datos de transferencia configurados
      </p>
      <TouchButton variant="secondary" @click="emit('go-settings')">
        Ir a Ajustes
      </TouchButton>
    </div>

    <template #footer>
      <TouchButton variant="primary" full-width @click="emit('close')">Cerrar</TouchButton>
    </template>
  </BottomSheet>
</template>
