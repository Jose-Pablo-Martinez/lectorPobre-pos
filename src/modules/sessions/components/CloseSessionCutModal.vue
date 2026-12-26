<script setup lang="ts">
/**
 * @file CloseSessionCutModal.vue
 * @description Diálogo de confirmación para ejecutar el corte de la sesión activa, registrar su
 * resumen inmutable y abrir la siguiente jornada. Exige confirmación explícita solo cuando existen
 * borradores `'draft'` **con artículos** (`RC-03`).
 * @satisfies RF-18, RF-19, RF-20, RF-37, RC-01, RC-02, RC-03
 */
import { computed, ref, useId, watch } from 'vue';
import type { WorkSessionType } from '@/core/domain';
import type { SessionCutSummary } from '@/core/services/cutCalculator';
import BottomSheet from '@/shared/components/BottomSheet.vue';
import CharCounter from '@/shared/components/CharCounter.vue';
import HelpTipButton from '@/shared/components/HelpTipButton.vue';
import TouchButton from '@/shared/components/TouchButton.vue';
import TouchSelect from '@/shared/components/TouchSelect.vue';
import TouchSwitch from '@/shared/components/TouchSwitch.vue';
import { useTransientFormError } from '@/shared/composables/useTransientFormError';
import { formatMoney } from '@/shared/utils/formatMoney';
import { MXN_INPUT_MAX_LENGTH } from '@/shared/utils/inputLimits';
import { UI_VALIDATION_MESSAGES } from '@/shared/utils/validationMessages';
import type { ExecuteSessionCutParams } from '../store/sessionStore';
import { SESSION_TYPE_OPTIONS, parseOptionalMxnCents } from '../utils/sessionFormatters';
import {
  SESSION_LOCATION_MAX_LENGTH,
  SESSION_NAME_MAX_LENGTH,
  validateSessionMetadataDraft,
} from '../utils/sessionValidation';

const BASE_INPUT_CLASS =
  'min-h-touch w-full rounded-lg bg-surface-input px-3 text-sm text-ink placeholder:text-ink-muted focus:outline-none';

interface Props {
  readonly open: boolean;
  readonly summary: SessionCutSummary | null;
  readonly countedCashRaw: string;
  readonly draftTicketsCount: number;
  readonly draftReservedPiecesCount?: number;
  readonly saving?: boolean;
}

const {
  open,
  summary,
  countedCashRaw,
  draftTicketsCount,
  draftReservedPiecesCount = 0,
  saving = false,
} = defineProps<Props>();

const emit = defineEmits<{
  close: [];
  confirm: [params: ExecuteSessionCutParams];
}>();

const nextNameId = useId();
const nextLocationId = useId();
const nextFloatId = useId();
const ackDraftsId = useId();

const nextName = ref('Nueva jornada');
const nextType = ref<WorkSessionType>('bazar');
const nextLocation = ref('');
const nextFloatRaw = ref('');
const ackDiscardDrafts = ref(false);
const { errorText, invalidFields, fieldErrors, clearError, showFormError } =
  useTransientFormError();

const canSubmit = computed(() => draftTicketsCount === 0 || ackDiscardDrafts.value);

const draftWarningText = computed(() => {
  const ticketsLabel =
    draftTicketsCount === 1 ? '1 ticket en borrador' : `${draftTicketsCount} tickets en borrador`;
  if (draftReservedPiecesCount > 0) {
    const piecesLabel =
      draftReservedPiecesCount === 1
        ? '1 pieza reservada'
        : `${draftReservedPiecesCount} piezas reservadas`;
    return `Existen ${ticketsLabel} con artículos. Al cerrar la sesión se descartarán y se liberará ${piecesLabel}.`;
  }
  return `Existen ${ticketsLabel} con artículos sin cobrar. Al cerrar la sesión se descartarán.`;
});

watch(
  () => open,
  (isOpen) => {
    clearError();
    if (!isOpen) {
      return;
    }
    nextName.value = 'Nueva jornada';
    nextType.value = 'bazar';
    nextLocation.value = '';
    nextFloatRaw.value = '';
    ackDiscardDrafts.value = false;
  },
);

function fieldBorderClass(key: string): string {
  return invalidFields.value.has(key)
    ? 'border-2 border-status-danger focus:border-status-danger'
    : 'border border-border-subtle/70 focus:border-brand-primary';
}

function handleSubmit(): void {
  if (!canSubmit.value) {
    return;
  }
  const counted = parseOptionalMxnCents(countedCashRaw);
  if (!counted.ok) {
    showFormError(UI_VALIDATION_MESSAGES.invalidCountedCash);
    return;
  }
  const nextMeta = validateSessionMetadataDraft({
    name: nextName.value,
    sessionType: nextType.value,
    location: nextLocation.value,
    openingFloatRaw: nextFloatRaw.value,
  });
  if (!nextMeta.valid) {
    showFormError(nextMeta.message, nextMeta.invalidFields, nextMeta.fieldErrors);
    return;
  }
  emit('confirm', {
    countedPhysicalCashCents: counted.value,
    nextSessionName: nextMeta.name,
    nextSessionType: nextMeta.sessionType,
    nextSessionLocation: nextMeta.location,
    nextOpeningCashFloatCents: nextMeta.openingCashFloatCents,
  });
}
</script>

<template>
  <BottomSheet
    :open="open && summary !== null"
    title="Realizar corte"
    placement="form"
    max-width="md"
    @close="emit('close')"
  >
    <form v-if="summary" class="flex flex-col gap-3.5" @submit.prevent="handleSubmit">
      <div class="flex flex-col gap-2 rounded-xl border border-border-subtle/50 bg-surface-input/60 p-3 text-xs">
        <p class="font-semibold text-ink">Resumen del corte actual</p>
        <div class="grid grid-cols-2 gap-x-3 gap-y-2">
          <div class="flex flex-col gap-0.5">
            <span class="text-ink-muted">Fondo inicial actual</span>
            <span class="font-display text-sm font-bold tabular-nums text-ink">
              {{ formatMoney(summary.openingCashFloatCents) }} MXN
            </span>
          </div>
          <div class="flex flex-col gap-0.5 text-right">
            <span class="text-ink-muted">Efectivo esperado</span>
            <span class="font-display text-sm font-bold tabular-nums text-brand-primary">
              {{ formatMoney(summary.expectedPhysicalCashCents) }} MXN
            </span>
          </div>
          <div class="flex flex-col gap-0.5">
            <span class="text-ink-muted">Ingreso bruto</span>
            <span class="font-display text-sm font-bold tabular-nums text-ink">
              {{ formatMoney(summary.totalAllMethodsGrossCents) }} MXN
            </span>
          </div>
          <div class="flex flex-col gap-0.5 text-right">
            <span class="text-ink-muted">Ganancia neta</span>
            <span class="font-display text-sm font-bold tabular-nums text-status-ok">
              {{ formatMoney(summary.netProfitCents) }} MXN
            </span>
          </div>
        </div>
      </div>

      <div
        v-if="draftTicketsCount > 0"
        class="flex flex-col gap-2 rounded-xl border border-status-danger/45 bg-status-danger/10 p-3"
      >
        <p class="text-xs font-semibold text-status-danger">
          {{ draftWarningText }}
        </p>
        <TouchSwitch
          :id="ackDraftsId"
          v-model="ackDiscardDrafts"
          label="Confirmar descarte de borradores con artículos"
          tone="danger"
        />
      </div>

      <p
        v-if="errorText"
        role="alert"
        class="rounded-xl border border-status-danger/50 bg-status-danger/10 px-3 py-2 text-xs font-semibold text-status-danger"
      >
        {{ errorText }}
      </p>

      <h3 class="border-t border-border-subtle/35 pt-3 font-display text-sm font-bold text-ink">
        Apertura de la siguiente jornada
      </h3>

      <div class="flex flex-col gap-1">
        <div class="flex items-center justify-between text-xs">
          <label :for="nextNameId" class="font-semibold text-ink">Nombre de la nueva sesión</label>
          <CharCounter :current="nextName.length" :max="SESSION_NAME_MAX_LENGTH" />
        </div>
        <input
          :id="nextNameId"
          v-model="nextName"
          type="text"
          :maxlength="SESSION_NAME_MAX_LENGTH"
          :aria-invalid="invalidFields.has('name') ? 'true' : undefined"
          :class="[BASE_INPUT_CLASS, fieldBorderClass('name')]"
          @input="clearError"
        />
        <p v-if="fieldErrors.name" role="alert" class="text-xs font-medium text-status-danger">
          {{ fieldErrors.name }}
        </p>
      </div>

      <TouchSelect
        :model-value="nextType"
        :options="SESSION_TYPE_OPTIONS"
        label="Tipo de jornada"
        :searchable="false"
        @update:model-value="
          nextType = $event as WorkSessionType;
          clearError();
        "
      />

      <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div class="flex flex-col gap-1">
          <div class="flex items-center justify-between text-xs">
            <label :for="nextLocationId" class="font-semibold text-ink">Ubicación</label>
            <CharCounter :current="nextLocation.length" :max="SESSION_LOCATION_MAX_LENGTH" />
          </div>
          <input
            :id="nextLocationId"
            v-model="nextLocation"
            type="text"
            :maxlength="SESSION_LOCATION_MAX_LENGTH"
            placeholder="Opcional"
            :aria-invalid="invalidFields.has('location') ? 'true' : undefined"
            :class="[BASE_INPUT_CLASS, fieldBorderClass('location')]"
            @input="clearError"
          />
          <p v-if="fieldErrors.location" role="alert" class="text-xs font-medium text-status-danger">
            {{ fieldErrors.location }}
          </p>
        </div>

        <div class="flex flex-col gap-1">
          <div class="flex items-center justify-between gap-1 text-xs">
            <label :for="nextFloatId" class="font-semibold text-ink">
              Fondo inicial siguiente ($ MXN)
            </label>
            <HelpTipButton
              title="Fondo inicial de caja"
              description="Es el efectivo (morralla y cambio) con el que arranca la siguiente jornada. No se cuenta como venta ni altera las ganancias."
            />
          </div>
          <input
            :id="nextFloatId"
            v-model="nextFloatRaw"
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
          <p class="text-[11px] text-ink-muted">Opcional · se puede editar después</p>
        </div>
      </div>

      <div class="grid grid-cols-2 gap-2.5 pt-1">
        <TouchButton variant="secondary" @click="emit('close')">Cancelar</TouchButton>
        <TouchButton type="submit" variant="cta" :disabled="!canSubmit" :loading="saving">
          Confirmar corte
        </TouchButton>
      </div>
    </form>
  </BottomSheet>
</template>
