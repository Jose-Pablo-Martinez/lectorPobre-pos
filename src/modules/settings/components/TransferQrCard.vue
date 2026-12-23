<script setup lang="ts">
/**
 * @file TransferQrCard.vue
 * @description Datos bancarios offline (`banco`, `beneficiario`, `CLABE` de 18 dígitos) y
 * selección local de imagen QR (`<= 512×512 px` PNG) exhibida **siempre sobre caja blanca fija
 * `bg-white`** incluso en Modo Oscuro (`RF-36`).
 * @satisfies RF-36, RC-01, RC-02
 */
import { ImagePlus, Trash2 } from '@lucide/vue';
import { computed, ref, useId, watch } from 'vue';
import type { TransferPaymentInfo } from '@/core/domain';
import { getAppServices, hasAppServices } from '@/platform/appServices';
import CharCounter from '@/shared/components/CharCounter.vue';
import TouchButton from '@/shared/components/TouchButton.vue';
import { useTransientFormError } from '@/shared/composables/useTransientFormError';
import {
  TRANSFER_BANK_MAX_LENGTH,
  TRANSFER_BENEFICIARY_MAX_LENGTH,
  TRANSFER_CLABE_LENGTH,
  validateTransferFormDraft,
} from '../utils/settingsValidation';

const BASE_INPUT_CLASS =
  'min-h-touch w-full rounded-lg bg-surface-input px-3 text-sm text-ink placeholder:text-ink-muted focus:outline-none';

interface Props {
  readonly transferInfo: TransferPaymentInfo;
  readonly saving?: boolean;
}

const { transferInfo, saving = false } = defineProps<Props>();

const emit = defineEmits<{
  save: [info: TransferPaymentInfo];
  'pick-qr': [];
  'remove-qr': [];
}>();

const bankId = useId();
const beneficiaryId = useId();
const clabeId = useId();

const bankName = ref('');
const beneficiary = ref('');
const clabe = ref('');
const { errorText, invalidFields, fieldErrors, clearError, showFormError } =
  useTransientFormError();

watch(
  () => transferInfo,
  (next) => {
    bankName.value = next.bankName;
    beneficiary.value = next.beneficiary;
    clabe.value = next.clabe;
  },
  { immediate: true },
);

const qrDisplayUrl = computed(() => {
  const raw = transferInfo.qrLocalPath.trim();
  if (raw.length === 0) {
    return '';
  }
  return hasAppServices() ? getAppServices().fileTransfer.resolveDisplayUrl(raw) : raw;
});

function fieldBorderClass(key: string): string {
  return invalidFields.value.has(key)
    ? 'border-2 border-status-danger focus:border-status-danger'
    : 'border border-border-subtle/70 focus:border-brand-primary';
}

function handleSave(): void {
  const checked = validateTransferFormDraft({
    bankName: bankName.value,
    beneficiary: beneficiary.value,
    clabe: clabe.value,
  });
  if (!checked.valid) {
    showFormError(checked.message, checked.invalidFields, checked.fieldErrors);
    return;
  }
  clearError();
  emit('save', {
    bankName: checked.bankName,
    beneficiary: checked.beneficiary,
    clabe: checked.clabe,
    qrLocalPath: transferInfo.qrLocalPath,
  });
}
</script>

<template>
  <section
    aria-label="Datos y QR de transferencia offline"
    class="flex flex-col gap-3.5 rounded-2xl border border-border-subtle/50 bg-surface-elevated p-4 text-ink"
  >
    <div class="flex flex-col gap-1">
      <h3 class="font-display text-base font-bold text-ink">Transferencia y QR offline</h3>
      <p class="text-xs text-ink-muted">
        Datos bancarios visibles sin internet durante el cobro. La imagen QR se guarda localmente.
      </p>
    </div>

    <p
      v-if="errorText"
      role="alert"
      class="rounded-xl border border-status-danger/50 bg-status-danger/10 px-3 py-2 text-xs font-semibold text-status-danger"
    >
      {{ errorText }}
    </p>

    <form class="flex flex-col gap-3" @submit.prevent="handleSave">
      <div class="flex flex-col gap-1">
        <div class="flex items-center justify-between text-xs">
          <label :for="bankId" class="font-semibold text-ink">Banco</label>
          <CharCounter :current="bankName.length" :max="TRANSFER_BANK_MAX_LENGTH" />
        </div>
        <input
          :id="bankId"
          v-model="bankName"
          type="text"
          :maxlength="TRANSFER_BANK_MAX_LENGTH"
          placeholder="Ej. BBVA"
          :class="[BASE_INPUT_CLASS, fieldBorderClass('bankName')]"
        />
      </div>

      <div class="flex flex-col gap-1">
        <div class="flex items-center justify-between text-xs">
          <label :for="beneficiaryId" class="font-semibold text-ink">Beneficiario</label>
          <CharCounter :current="beneficiary.length" :max="TRANSFER_BENEFICIARY_MAX_LENGTH" />
        </div>
        <input
          :id="beneficiaryId"
          v-model="beneficiary"
          type="text"
          :maxlength="TRANSFER_BENEFICIARY_MAX_LENGTH"
          placeholder="Ej. Lector Pobre Estudio"
          :class="[BASE_INPUT_CLASS, fieldBorderClass('beneficiary')]"
        />
      </div>

      <div class="flex flex-col gap-1">
        <div class="flex items-center justify-between text-xs">
          <label :for="clabeId" class="font-semibold text-ink">CLABE (18 dígitos)</label>
          <CharCounter :current="clabe.length" :max="TRANSFER_CLABE_LENGTH" />
        </div>
        <input
          :id="clabeId"
          v-model="clabe"
          type="text"
          inputmode="numeric"
          :maxlength="TRANSFER_CLABE_LENGTH"
          placeholder="012180012345678901"
          class="tabular-nums"
          :aria-invalid="invalidFields.has('clabe') ? 'true' : undefined"
          :class="[BASE_INPUT_CLASS, fieldBorderClass('clabe')]"
          @input="clearError"
        />
        <p v-if="fieldErrors.clabe" role="alert" class="text-xs font-medium text-status-danger">
          {{ fieldErrors.clabe }}
        </p>
      </div>

      <TouchButton type="submit" variant="primary" full-width :loading="saving">
        Guardar datos bancarios
      </TouchButton>
    </form>

    <div class="flex flex-col gap-3 border-t border-border-subtle/35 pt-3">
      <div
        v-if="qrDisplayUrl"
        data-testid="settings-qr-preview"
        class="mx-auto rounded-xl border border-border-subtle/50 bg-white p-4"
      >
        <img
          :key="qrDisplayUrl"
          :src="qrDisplayUrl"
          alt="Vista previa del código QR de transferencia"
          class="h-44 w-44 object-contain"
          decoding="async"
        />
      </div>
      <p
        v-else
        class="rounded-xl border border-dashed border-border-subtle/60 px-4 py-6 text-center text-xs text-ink-muted"
      >
        Sin imagen QR seleccionada
      </p>

      <div class="flex flex-wrap gap-2">
        <TouchButton
          variant="secondary"
          :loading="saving"
          class="flex-1"
          @click="emit('pick-qr')"
        >
          <ImagePlus class="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Seleccionar imagen QR</span>
        </TouchButton>
        <TouchButton
          v-if="qrDisplayUrl"
          variant="danger-subtle"
          icon-only
          aria-label="Quitar imagen QR"
          :disabled="saving"
          @click="emit('remove-qr')"
        >
          <Trash2 class="h-5 w-5" aria-hidden="true" />
        </TouchButton>
      </div>
    </div>
  </section>
</template>
