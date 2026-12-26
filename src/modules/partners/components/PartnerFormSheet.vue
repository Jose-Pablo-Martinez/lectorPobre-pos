<script setup lang="ts">
/**
 * @file PartnerFormSheet.vue
 * @description Formulario táctil adaptativo (`BottomSheet placement="form"`) para alta y
 * edición de puntos de venta terceros (`partner_locations`): nombre, modelo comercial,
 * comisión base (`%`), contacto, teléfono, dirección, notas y estado activo.
 * @satisfies RF-29, RNF-06, RC-01, RC-02
 */
import { computed, ref, useId, watch } from 'vue';
import type { PartnerBusinessModel, PartnerLocation } from '@/core/domain';
import BottomSheet from '@/shared/components/BottomSheet.vue';
import CharCounter from '@/shared/components/CharCounter.vue';
import HelpTipButton from '@/shared/components/HelpTipButton.vue';
import TouchButton from '@/shared/components/TouchButton.vue';
import TouchSelect from '@/shared/components/TouchSelect.vue';
import TouchSwitch from '@/shared/components/TouchSwitch.vue';
import { useTransientFormError } from '@/shared/composables/useTransientFormError';
import { PERCENT_INPUT_MAX_LENGTH } from '@/shared/utils/inputLimits';
import { PARTNER_MODEL_OPTIONS } from '../utils/partnerFormatters';
import {
  PARTNER_ADDRESS_MAX_LENGTH,
  PARTNER_CONTACT_MAX_LENGTH,
  PARTNER_NAME_MAX_LENGTH,
  PARTNER_NOTES_MAX_LENGTH,
  PARTNER_PHONE_MAX_LENGTH,
  type PartnerFormDraft,
  type SavePartnerRequest,
  createEmptyPartnerDraft,
  createPartnerDraftFromEntity,
  validatePartnerFormDraft,
} from '../utils/partnerFormValidation';

const BASE_INPUT_CLASS =
  'min-h-touch w-full rounded-lg bg-surface-input px-3 text-sm text-ink placeholder:text-ink-muted focus:outline-none';

interface Props {
  readonly open: boolean;
  readonly partner: PartnerLocation | null;
  readonly saving?: boolean;
}

const { open, partner, saving = false } = defineProps<Props>();

const emit = defineEmits<{
  close: [];
  save: [request: SavePartnerRequest];
}>();

const nameId = useId();
const commissionId = useId();
const contactId = useId();
const phoneId = useId();
const addressId = useId();
const notesId = useId();

const draft = ref<PartnerFormDraft>(createEmptyPartnerDraft());
const { errorText, invalidFields, fieldErrors, clearError, showFormError } =
  useTransientFormError();

const isEditing = computed(() => partner !== null);
const showCommission = computed(() => draft.value.businessModel !== 'wholesale');

watch(
  () => [open, partner] as const,
  ([isOpen, nextPartner]) => {
    clearError();
    if (!isOpen) {
      return;
    }
    draft.value = nextPartner
      ? createPartnerDraftFromEntity(nextPartner)
      : createEmptyPartnerDraft();
  },
  { immediate: true },
);

function updateDraft(patch: Partial<PartnerFormDraft>): void {
  draft.value = { ...draft.value, ...patch };
  clearError();
}

function fieldBorderClass(key: string): string {
  return invalidFields.value.has(key)
    ? 'border-2 border-status-danger focus:border-status-danger'
    : 'border border-border-subtle/70 focus:border-brand-primary';
}

function handleSubmit(): void {
  const result = validatePartnerFormDraft(draft.value);
  if (!result.valid) {
    showFormError(result.message, result.invalidFields, result.fieldErrors);
    return;
  }
  emit('save', result.request);
}
</script>

<template>
  <BottomSheet
    :open="open"
    :title="isEditing ? 'Editar aliado' : 'Nuevo aliado'"
    placement="form"
    max-width="lg"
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
          <label :for="nameId" class="font-semibold text-ink">Nombre del aliado</label>
          <CharCounter :current="draft.name.length" :max="PARTNER_NAME_MAX_LENGTH" />
        </div>
        <input
          :id="nameId"
          :value="draft.name"
          type="text"
          :maxlength="PARTNER_NAME_MAX_LENGTH"
          placeholder="Ej. Casa Esmeralda"
          :aria-invalid="invalidFields.has('name') ? 'true' : undefined"
          :class="[BASE_INPUT_CLASS, fieldBorderClass('name')]"
          @input="updateDraft({ name: ($event.target as HTMLInputElement).value })"
        />
        <p v-if="fieldErrors.name" role="alert" class="text-xs font-medium text-status-danger">
          {{ fieldErrors.name }}
        </p>
      </div>

      <div class="flex flex-col gap-1">
        <div class="flex items-center gap-1.5">
          <span class="text-xs font-semibold text-ink">Modelo comercial</span>
          <HelpTipButton
            title="Modelos comerciales con aliados"
            description="Define cómo se controla el inventario enviado a un punto de venta tercero. Ningún modelo altera el corte de caja del POS."
            :details="[
              'Consignación: el stock sigue siendo propio hasta liquidar piezas vendidas con comisión pactada.',
              'Compra en firme: salida inmediata a precio acordado de mayoreo (pagada o pendiente).',
              'Ambos: habilita consignación y compra en firme para el mismo aliado.',
            ]"
          />
        </div>
        <TouchSelect
          :model-value="draft.businessModel"
          :options="PARTNER_MODEL_OPTIONS"
          label="Modelo comercial"
          :hide-label="true"
          :searchable="false"
          @update:model-value="
            updateDraft({ businessModel: $event as PartnerBusinessModel })
          "
        />
      </div>

      <div v-if="showCommission" class="flex flex-col gap-1">
        <label :for="commissionId" class="text-xs font-semibold text-ink">
          Comisión base del aliado (%)
        </label>
        <input
          :id="commissionId"
          :value="draft.commissionRaw"
          type="text"
          inputmode="decimal"
          :maxlength="PERCENT_INPUT_MAX_LENGTH"
          placeholder="Ej. 20"
          :aria-invalid="invalidFields.has('commission') ? 'true' : undefined"
          class="tabular-nums"
          :class="[BASE_INPUT_CLASS, fieldBorderClass('commission')]"
          @input="updateDraft({ commissionRaw: ($event.target as HTMLInputElement).value })"
        />
        <p
          v-if="fieldErrors.commission"
          role="alert"
          class="text-xs font-medium text-status-danger"
        >
          {{ fieldErrors.commission }}
        </p>
      </div>

      <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div class="flex flex-col gap-1">
          <div class="flex items-center justify-between text-xs">
            <label :for="contactId" class="font-semibold text-ink">Contacto opcional</label>
            <CharCounter :current="draft.contactName.length" :max="PARTNER_CONTACT_MAX_LENGTH" />
          </div>
          <input
            :id="contactId"
            :value="draft.contactName"
            type="text"
            :maxlength="PARTNER_CONTACT_MAX_LENGTH"
            placeholder="Nombre de contacto"
            :aria-invalid="invalidFields.has('contactName') ? 'true' : undefined"
            :class="[BASE_INPUT_CLASS, fieldBorderClass('contactName')]"
            @input="updateDraft({ contactName: ($event.target as HTMLInputElement).value })"
          />
          <p
            v-if="fieldErrors.contactName"
            role="alert"
            class="text-xs font-medium text-status-danger"
          >
            {{ fieldErrors.contactName }}
          </p>
        </div>

        <div class="flex flex-col gap-1">
          <div class="flex items-center justify-between text-xs">
            <label :for="phoneId" class="font-semibold text-ink">Teléfono opcional</label>
            <CharCounter :current="draft.contactPhone.length" :max="PARTNER_PHONE_MAX_LENGTH" />
          </div>
          <input
            :id="phoneId"
            :value="draft.contactPhone"
            type="tel"
            :maxlength="PARTNER_PHONE_MAX_LENGTH"
            placeholder="Ej. 999 123 4567"
            :aria-invalid="invalidFields.has('contactPhone') ? 'true' : undefined"
            :class="[BASE_INPUT_CLASS, fieldBorderClass('contactPhone')]"
            @input="updateDraft({ contactPhone: ($event.target as HTMLInputElement).value })"
          />
          <p
            v-if="fieldErrors.contactPhone"
            role="alert"
            class="text-xs font-medium text-status-danger"
          >
            {{ fieldErrors.contactPhone }}
          </p>
        </div>
      </div>

      <div class="flex flex-col gap-1">
        <div class="flex items-center justify-between text-xs">
          <label :for="addressId" class="font-semibold text-ink">Dirección opcional</label>
          <CharCounter :current="draft.address.length" :max="PARTNER_ADDRESS_MAX_LENGTH" />
        </div>
        <input
          :id="addressId"
          :value="draft.address"
          type="text"
          :maxlength="PARTNER_ADDRESS_MAX_LENGTH"
          placeholder="Calle, colonia o referencia"
          :aria-invalid="invalidFields.has('address') ? 'true' : undefined"
          :class="[BASE_INPUT_CLASS, fieldBorderClass('address')]"
          @input="updateDraft({ address: ($event.target as HTMLInputElement).value })"
        />
        <p v-if="fieldErrors.address" role="alert" class="text-xs font-medium text-status-danger">
          {{ fieldErrors.address }}
        </p>
      </div>

      <div class="flex flex-col gap-1">
        <div class="flex items-center justify-between text-xs">
          <label :for="notesId" class="font-semibold text-ink">Notas opcionales</label>
          <CharCounter :current="draft.notes.length" :max="PARTNER_NOTES_MAX_LENGTH" />
        </div>
        <textarea
          :id="notesId"
          :value="draft.notes"
          rows="2"
          :maxlength="PARTNER_NOTES_MAX_LENGTH"
          :aria-invalid="invalidFields.has('notes') ? 'true' : undefined"
          placeholder="Acuerdos de entrega o días de corte"
          class="w-full rounded-lg bg-surface-input p-3 text-sm text-ink placeholder:text-ink-muted focus:outline-none"
          :class="fieldBorderClass('notes')"
          @input="updateDraft({ notes: ($event.target as HTMLTextAreaElement).value })"
        />
        <p v-if="fieldErrors.notes" role="alert" class="text-xs font-medium text-status-danger">
          {{ fieldErrors.notes }}
        </p>
      </div>

      <TouchSwitch
        v-if="isEditing"
        :model-value="draft.isActive"
        label="Aliado activo"
        description="Disponible para nuevas remisiones y liquidaciones"
        @update:model-value="updateDraft({ isActive: $event })"
      />

      <div class="grid grid-cols-2 gap-2.5 pt-1">
        <TouchButton variant="secondary" @click="emit('close')">Cancelar</TouchButton>
        <TouchButton type="submit" variant="primary" :loading="saving">
          {{ isEditing ? 'Guardar cambios' : 'Crear aliado' }}
        </TouchButton>
      </div>
    </form>
  </BottomSheet>
</template>
