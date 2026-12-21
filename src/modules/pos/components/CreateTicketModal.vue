<script setup lang="ts">
/**
 * @file CreateTicketModal.vue
 * @description Modal compacto de confirmación y referencia opcional antes de abrir un nuevo
 * ticket borrador, evitando folios creados por dedazos accidentales (`RC-03`).
 * @satisfies RF-08, RF-09, RC-01, RC-02, RC-03
 */
import { ref, useId, watch } from 'vue';
import BottomSheet from '@/shared/components/BottomSheet.vue';
import TouchButton from '@/shared/components/TouchButton.vue';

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
  emit('confirm', labelInput.value.trim());
}
</script>

<template>
  <BottomSheet
    :open="open"
    title="Nuevo ticket"
    description="Confirma para abrir otro borrador sin perder el ticket actual"
    @close="emit('cancel')"
  >
    <form :id="`${inputId}-form`" class="flex flex-col gap-3" @submit.prevent="handleSubmit">
      <div class="flex flex-col gap-2">
        <label :for="inputId" class="text-sm font-medium text-ink">
          Referencia o cliente (opcional)
        </label>
        <input
          :id="inputId"
          v-model="labelInput"
          type="text"
          maxlength="40"
          placeholder="Ej. Mesa 2 o Chica lentes"
          class="min-h-touch w-full rounded-xl border border-border-subtle bg-surface-input px-3 text-sm text-ink placeholder:text-ink-muted"
        />
      </div>
    </form>

    <template #footer>
      <div class="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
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
