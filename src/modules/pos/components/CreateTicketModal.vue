<script setup lang="ts">
/**
 * @file CreateTicketModal.vue
 * @description Modal compacto de confirmación y referencia opcional antes de abrir un nuevo
 * ticket borrador, evitando folios creados por dedazos accidentales (`RC-03`).
 * @satisfies RF-08, RF-09, RC-01, RC-02, RC-03
 */
import { computed, ref, useId, watch } from 'vue';
import BottomSheet from '@/shared/components/BottomSheet.vue';
import TouchButton from '@/shared/components/TouchButton.vue';
import { MAX_TICKET_LABEL_LENGTH } from '../utils/ticketDisplay';

const LOW_REMAINING_CHARS_THRESHOLD = 5;

interface Props {
  readonly open: boolean;
  readonly busy?: boolean;
}

const { open, busy = false } = defineProps<Props>();

const emit = defineEmits<{
  confirm: [customerLabel: string];
  cancel: [];
}>();

const inputId = useId();
const labelInput = ref('');
const remainingChars = computed(() => MAX_TICKET_LABEL_LENGTH - labelInput.value.length);

watch(
  () => open,
  (isOpen) => {
    if (isOpen) {
      labelInput.value = '';
    }
  },
);

function handleSubmit(): void {
  if (busy) {
    return;
  }
  emit('confirm', labelInput.value.trim().slice(0, MAX_TICKET_LABEL_LENGTH));
}
</script>

<template>
  <BottomSheet
    :open="open"
    title="Nuevo ticket"
    placement="center"
    max-width="md"
    @close="emit('cancel')"
  >
    <form :id="`${inputId}-form`" class="flex flex-col gap-3" @submit.prevent="handleSubmit">
      <div class="flex flex-col gap-2">
        <div class="flex items-center justify-between gap-2">
          <label :for="inputId" class="min-w-0 truncate text-sm font-medium text-ink">
            Referencia o cliente (opcional)
          </label>
          <span
            data-testid="ticket-label-counter"
            class="shrink-0 text-xs tabular-nums"
            :class="
              remainingChars <= LOW_REMAINING_CHARS_THRESHOLD
                ? 'font-semibold text-status-warn'
                : 'text-ink-muted'
            "
          >
            {{ labelInput.length }} / {{ MAX_TICKET_LABEL_LENGTH }}
          </span>
        </div>
        <input
          :id="inputId"
          v-model="labelInput"
          type="text"
          :maxlength="MAX_TICKET_LABEL_LENGTH"
          placeholder="Ej. Mesa 2 o Chica lentes"
          class="min-h-touch w-full rounded-lg border border-border-subtle bg-surface-input px-3 text-sm text-ink placeholder:text-ink-muted"
        />
      </div>
    </form>

    <template #footer>
      <div class="grid grid-cols-2 gap-3 sm:flex sm:justify-end">
        <TouchButton variant="secondary" :disabled="busy" @click="emit('cancel')">
          Cancelar
        </TouchButton>
        <TouchButton
          type="submit"
          variant="primary"
          :disabled="busy"
          :form="`${inputId}-form`"
        >
          Crear ticket
        </TouchButton>
      </div>
    </template>
  </BottomSheet>
</template>
