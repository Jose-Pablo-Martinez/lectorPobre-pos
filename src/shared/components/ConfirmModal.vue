<script setup lang="ts">
/**
 * @file ConfirmModal.vue
 * @description Diálogo explícito para acciones destructivas o irreversibles (`RC-03`) con soporte
 * opcional de doble confirmación (ej. purga de sesiones dentro de retención de 60 días).
 * @satisfies RC-02, RC-03, RF-22
 */
import { computed, ref, useId, watch } from 'vue';
import BottomSheet from './BottomSheet.vue';
import TouchButton from './TouchButton.vue';

interface Props {
  readonly open: boolean;
  readonly title: string;
  readonly message: string;
  readonly confirmLabel: string;
  readonly cancelLabel?: string;
  readonly variant?: 'danger' | 'primary';
  readonly requireDoubleConfirm?: boolean;
  readonly doubleConfirmLabel?: string;
}

const {
  open,
  title,
  message,
  confirmLabel,
  cancelLabel = 'Cancelar',
  variant = 'danger',
  requireDoubleConfirm = false,
  doubleConfirmLabel = 'Confirmo que deseo ejecutar esta acción irreversible',
} = defineProps<Props>();

const emit = defineEmits<{ confirm: []; cancel: [] }>();
const checkboxId = useId();
const acknowledged = ref(false);

const canConfirm = computed(() => !requireDoubleConfirm || acknowledged.value);

watch(
  () => open,
  (isOpen) => {
    if (!isOpen) {
      acknowledged.value = false;
    }
  },
);

function handleConfirm(): void {
  if (!canConfirm.value) {
    return;
  }
  emit('confirm');
}
</script>

<template>
  <BottomSheet :open="open" :title="title" @close="emit('cancel')">
    <p class="text-sm leading-relaxed text-ink">{{ message }}</p>

    <label
      v-if="requireDoubleConfirm"
      :for="checkboxId"
      class="mt-4 flex min-h-touch cursor-pointer items-center gap-3 rounded-xl border border-status-danger/40 bg-status-danger/10 p-3 text-sm font-medium text-ink"
    >
      <input
        :id="checkboxId"
        v-model="acknowledged"
        type="checkbox"
        class="h-5 w-5 shrink-0 accent-status-danger"
      />
      <span>{{ doubleConfirmLabel }}</span>
    </label>

    <slot />

    <template #footer>
      <div class="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <TouchButton variant="secondary" @click="emit('cancel')">
          {{ cancelLabel }}
        </TouchButton>
        <TouchButton :variant="variant" :disabled="!canConfirm" @click="handleConfirm">
          {{ confirmLabel }}
        </TouchButton>
      </div>
    </template>
  </BottomSheet>
</template>
