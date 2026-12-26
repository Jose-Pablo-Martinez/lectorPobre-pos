<script setup lang="ts">
/**
 * @file SessionMetadataSheet.vue
 * @description Hoja adaptativa para editar nombre del evento (*Bazar / Lucha Libre / Taller*),
 * tipo, ubicación y **Fondo Inicial de Caja (`opening_cash_float_cents`)** de la sesión activa (`RF-17`, `RF-37`).
 * @satisfies RF-17, RF-37, RC-01, RC-02
 */
import { ref, useId, watch } from 'vue';
import type { WorkSession, WorkSessionType } from '@/core/domain';
import type { UpdateSessionMetadataInput } from '@/database/repositories/sessionRepository';
import BottomSheet from '@/shared/components/BottomSheet.vue';
import CharCounter from '@/shared/components/CharCounter.vue';
import HelpTipButton from '@/shared/components/HelpTipButton.vue';
import TouchButton from '@/shared/components/TouchButton.vue';
import TouchSelect from '@/shared/components/TouchSelect.vue';
import { useTransientFormError } from '@/shared/composables/useTransientFormError';
import { MXN_INPUT_MAX_LENGTH } from '@/shared/utils/inputLimits';
import { SESSION_TYPE_OPTIONS, formatCentsForInput } from '../utils/sessionFormatters';
import {
  SESSION_LOCATION_MAX_LENGTH,
  SESSION_NAME_MAX_LENGTH,
  validateSessionMetadataDraft,
} from '../utils/sessionValidation';

const BASE_INPUT_CLASS =
  'min-h-touch w-full rounded-lg bg-surface-input px-3 text-sm text-ink placeholder:text-ink-muted focus:outline-none';

interface Props {
  readonly open: boolean;
  readonly session: WorkSession | null;
  readonly saving?: boolean;
}

const { open, session, saving = false } = defineProps<Props>();

const emit = defineEmits<{
  close: [];
  save: [patch: UpdateSessionMetadataInput];
}>();

const nameId = useId();
const locationId = useId();
const floatId = useId();

const name = ref('');
const sessionType = ref<WorkSessionType>('bazar');
const location = ref('');
const openingFloatRaw = ref('');
const { errorText, invalidFields, fieldErrors, clearError, showFormError } =
  useTransientFormError();

watch(
  () => [open, session] as const,
  ([isOpen, nextSession]) => {
    clearError();
    if (!isOpen || !nextSession) {
      return;
    }
    name.value = nextSession.name;
    sessionType.value = nextSession.sessionType;
    location.value = nextSession.location ?? '';
    openingFloatRaw.value = formatCentsForInput(nextSession.openingCashFloatCents);
  },
  { immediate: true },
);

function fieldBorderClass(key: string): string {
  return invalidFields.value.has(key)
    ? 'border-2 border-status-danger focus:border-status-danger'
    : 'border border-border-subtle/70 focus:border-brand-primary';
}

function handleSubmit(): void {
  const result = validateSessionMetadataDraft({
    name: name.value,
    sessionType: sessionType.value,
    location: location.value,
    openingFloatRaw: openingFloatRaw.value,
  });
  if (!result.valid) {
    showFormError(result.message, result.invalidFields, result.fieldErrors);
    return;
  }
  emit('save', {
    name: result.name,
    sessionType: result.sessionType,
    location: result.location,
    openingCashFloatCents: result.openingCashFloatCents,
  });
}
</script>

<template>
  <BottomSheet
    :open="open && session !== null"
    title="Editar sesión activa"
    placement="form"
    max-width="md"
    @close="emit('close')"
  >
    <form class="flex flex-col gap-3.5" @submit.prevent="handleSubmit">
      <p
        v-if="errorText"
        role="alert"
        class="rounded-xl border border-status-danger/50 bg-status-danger/10 px-3 py-2 text-xs font-semibold text-status-danger"
      >
        {{ errorText }}
      </p>

      <div class="flex flex-col gap-1">
        <div class="flex items-center justify-between text-xs">
          <label :for="nameId" class="font-semibold text-ink">Nombre del evento o jornada</label>
          <CharCounter :current="name.length" :max="SESSION_NAME_MAX_LENGTH" />
        </div>
        <input
          :id="nameId"
          v-model="name"
          type="text"
          :maxlength="SESSION_NAME_MAX_LENGTH"
          placeholder="Ej. Bazar Parque de Santa Lucía"
          :aria-invalid="invalidFields.has('name') ? 'true' : undefined"
          :class="[BASE_INPUT_CLASS, fieldBorderClass('name')]"
          @input="clearError"
        />
        <p v-if="fieldErrors.name" role="alert" class="text-xs font-medium text-status-danger">
          {{ fieldErrors.name }}
        </p>
      </div>

      <TouchSelect
        :model-value="sessionType"
        :options="SESSION_TYPE_OPTIONS"
        label="Tipo de jornada"
        :searchable="false"
        @update:model-value="
          sessionType = $event as WorkSessionType;
          clearError();
        "
      />

      <div class="flex flex-col gap-1">
        <div class="flex items-center justify-between text-xs">
          <label :for="locationId" class="font-semibold text-ink">Ubicación (opcional)</label>
          <CharCounter :current="location.length" :max="SESSION_LOCATION_MAX_LENGTH" />
        </div>
        <input
          :id="locationId"
          v-model="location"
          type="text"
          :maxlength="SESSION_LOCATION_MAX_LENGTH"
          placeholder="Ej. Stand 12, Mérida"
          :aria-invalid="invalidFields.has('location') ? 'true' : undefined"
          :class="[BASE_INPUT_CLASS, fieldBorderClass('location')]"
          @input="clearError"
        />
        <p v-if="fieldErrors.location" role="alert" class="text-xs font-medium text-status-danger">
          {{ fieldErrors.location }}
        </p>
      </div>

      <div class="flex flex-col gap-1">
        <div class="flex items-center gap-1.5">
          <label :for="floatId" class="text-xs font-semibold text-ink">
            Fondo inicial de caja ($ MXN)
          </label>
          <HelpTipButton
            title="Fondo inicial de caja"
            description="Efectivo (morralla y cambio) con el que inicia la jornada. No se cuenta como venta ni altera las ganancias."
          />
        </div>
        <input
          :id="floatId"
          v-model="openingFloatRaw"
          type="text"
          inputmode="decimal"
          :maxlength="MXN_INPUT_MAX_LENGTH"
          placeholder="0.00"
          :aria-invalid="invalidFields.has('openingFloat') ? 'true' : undefined"
          class="tabular-nums"
          :class="[BASE_INPUT_CLASS, fieldBorderClass('openingFloat')]"
          @input="clearError"
        />
        <p
          v-if="fieldErrors.openingFloat"
          role="alert"
          class="text-xs font-medium text-status-danger"
        >
          {{ fieldErrors.openingFloat }}
        </p>
        <p class="text-[11px] text-ink-muted">
          Cambio inicial colocado en caja; se suma al efectivo esperado sin inflar la venta bruta.
        </p>
      </div>

      <div class="grid grid-cols-2 gap-2.5 pt-1">
        <TouchButton variant="secondary" @click="emit('close')">Cancelar</TouchButton>
        <TouchButton type="submit" variant="primary" :loading="saving">
          Guardar cambios
        </TouchButton>
      </div>
    </form>
  </BottomSheet>
</template>
