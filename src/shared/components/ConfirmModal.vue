<script setup lang="ts">
/**
 * @file ConfirmModal.vue
 * @description Diálogo explícito para acciones destructivas o irreversibles (`RC-03`) con soporte
 * opcional de doble confirmación (ej. purga de sesiones dentro de retención de 60 días).
 * @satisfies RC-02, RC-03, RF-22
 */
import { computed, ref, useId, useSlots, watch } from 'vue';
import BottomSheet from './BottomSheet.vue';
import TouchButton from './TouchButton.vue';
import TouchSwitch from './TouchSwitch.vue';

interface Props {
  readonly open: boolean;
  readonly title: string;
  readonly message?: string;
  readonly confirmLabel: string;
  readonly cancelLabel?: string;
  readonly variant?: 'danger' | 'primary';
  readonly requireDoubleConfirm?: boolean;
  readonly doubleConfirmLabel?: string;
  readonly confirmDisabled?: boolean;
}

const {
  open,
  title,
  message = undefined,
  confirmLabel,
  cancelLabel = 'Cancelar',
  variant = 'danger',
  requireDoubleConfirm = false,
  doubleConfirmLabel = 'Confirmación de ejecución irreversible',
  confirmDisabled = false,
} = defineProps<Props>();

const emit = defineEmits<{ confirm: []; cancel: [] }>();
const slots = useSlots();
const checkboxId = useId();
const acknowledged = ref(false);

const canConfirm = computed(() => !confirmDisabled && (!requireDoubleConfirm || acknowledged.value));
const hasBody = computed(
  () => (message?.trim().length ?? 0) > 0 || requireDoubleConfirm || Boolean(slots.default),
);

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
  <BottomSheet
    :open="open"
    :title="title"
    :hide-body="!hasBody"
    placement="center"
    max-width="sm"
    @close="emit('cancel')"
  >
    <p v-if="message" class="text-sm leading-relaxed text-ink">{{ message }}</p>

    <div v-if="requireDoubleConfirm" :class="message ? 'mt-4' : ''">
      <TouchSwitch
        :id="checkboxId"
        v-model="acknowledged"
        :label="doubleConfirmLabel"
        tone="danger"
      />
    </div>

    <slot />

    <template #footer>
      <div class="grid grid-cols-2 gap-3 sm:flex sm:justify-end">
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
