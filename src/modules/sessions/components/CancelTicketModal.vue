<script setup lang="ts">
/**
 * @file CancelTicketModal.vue
 * @description Diálogo crítico con doble confirmación (`ConfirmModal`, `variant="danger"` sólido)
 * para cancelar un ticket confirmado obligando a elegir explícitamente entre
 * **`Devolver piezas al stock`** o **`No devolver al stock`** (`RF-14`, `RC-03`).
 * @satisfies RF-14, RC-01, RC-02, RC-03
 */
import { computed, ref, useId, watch } from 'vue';
import type { TicketDetail } from '@/core/domain';
import CharCounter from '@/shared/components/CharCounter.vue';
import ConfirmModal from '@/shared/components/ConfirmModal.vue';
import { CANCEL_REASON_MAX_LENGTH } from '../utils/sessionValidation';

interface Props {
  readonly open: boolean;
  readonly detail: TicketDetail | null;
}

const { open, detail } = defineProps<Props>();

const emit = defineEmits<{
  cancel: [];
  confirm: [payload: { readonly ticketId: string; readonly restoreStock: boolean; readonly reason: string }];
}>();

const reasonId = useId();
const stockDecision = ref<boolean | null>(null);
const reason = ref('');

const canProceed = computed(() => detail !== null && stockDecision.value !== null);

watch(
  () => [open, detail?.ticket.id] as const,
  ([isOpen]) => {
    if (isOpen) {
      stockDecision.value = null;
      reason.value = '';
    }
  },
);

function handleConfirm(): void {
  if (!detail || stockDecision.value === null) {
    return;
  }
  emit('confirm', {
    ticketId: detail.ticket.id,
    restoreStock: stockDecision.value,
    reason: reason.value.trim(),
  });
}
</script>

<template>
  <ConfirmModal
    :open="open && detail !== null"
    :title="detail ? `¿Cancelar el ticket ${detail.ticket.folio}?` : 'Cancelar ticket'"
    confirm-label="Cancelar ticket"
    cancel-label="Volver"
    variant="danger"
    :confirm-disabled="!canProceed"
    :require-double-confirm="true"
    double-confirm-label="Confirmar cancelación irreversible del ticket"
    @cancel="emit('cancel')"
    @confirm="handleConfirm"
  >
    <div class="mt-4 flex flex-col gap-3">
      <fieldset aria-label="Destino del inventario" class="flex flex-col gap-2 border-0 p-0">
        <legend class="text-xs font-semibold text-ink">
          Acción obligatoria sobre las piezas del ticket
        </legend>
        <button
          type="button"
          :aria-pressed="stockDecision === true"
          class="min-h-touch w-full rounded-lg border px-3 py-2 text-left text-xs font-bold transition-colors duration-150 ease-pos"
          :class="
            stockDecision === true
              ? 'border-2 border-brand-primary bg-brand-primary/15 text-ink'
              : 'border-border-subtle/70 bg-surface-input text-ink-muted'
          "
          @click="stockDecision = true"
        >
          Devolver piezas al stock
        </button>
        <button
          type="button"
          :aria-pressed="stockDecision === false"
          class="min-h-touch w-full rounded-lg border px-3 py-2 text-left text-xs font-bold transition-colors duration-150 ease-pos"
          :class="
            stockDecision === false
              ? 'border-2 border-status-danger bg-status-danger/10 text-status-danger'
              : 'border-border-subtle/70 bg-surface-input text-ink-muted'
          "
          @click="stockDecision = false"
        >
          No devolver al stock
        </button>
      </fieldset>

      <div class="flex flex-col gap-1">
        <div class="flex items-center justify-between text-xs">
          <label :for="reasonId" class="font-semibold text-ink">Motivo (opcional)</label>
          <CharCounter :current="reason.length" :max="CANCEL_REASON_MAX_LENGTH" />
        </div>
        <textarea
          :id="reasonId"
          v-model="reason"
          rows="2"
          :maxlength="CANCEL_REASON_MAX_LENGTH"
          placeholder="Ej. Error de captura o cambio de pieza"
          class="w-full rounded-lg border border-border-subtle/70 bg-surface-input p-3 text-sm text-ink placeholder:text-ink-muted focus:border-brand-primary focus:outline-none"
        />
      </div>

      <p v-if="!canProceed" class="text-[11px] font-semibold text-status-warn">
        Seleccionar si las piezas se devuelven o no al stock antes de confirmar.
      </p>
    </div>
  </ConfirmModal>
</template>
