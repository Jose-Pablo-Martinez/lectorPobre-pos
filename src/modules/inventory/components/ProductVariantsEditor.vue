<script setup lang="ts">
/**
 * @file ProductVariantsEditor.vue
 * @description Sub-componente cohesivo para editar una o múltiples variantes vendibles en
 * `ProductFormSheet.vue`: confirmación inline en 2 pasos al quitar variantes, errores específicos
 * debajo de cada campo, stock inicial (solo nuevas), imagen opcional y `VariantAttributesEditor`.
 * @satisfies RF-01, RF-02, RF-05, RNF-03, RC-01, RC-03
 */
import { ImagePlus, Plus, Trash2 } from '@lucide/vue';
import { ref } from 'vue';
import CachedThumbnail from '@/shared/components/CachedThumbnail.vue';
import TouchButton from '@/shared/components/TouchButton.vue';
import TouchSwitch from '@/shared/components/TouchSwitch.vue';
import {
  SKU_MAX_LENGTH,
  VARIANT_LABEL_MAX_LENGTH,
  type VariantDraftRow,
} from '../utils/productFormHelpers';
import VariantAttributesEditor from './VariantAttributesEditor.vue';

interface Props {
  readonly variants: readonly VariantDraftRow[];
  readonly multiVariant: boolean;
  readonly invalidFields: ReadonlySet<string>;
  readonly fieldErrors?: Readonly<Record<string, string>>;
}

const { variants, multiVariant, invalidFields, fieldErrors = {} } = defineProps<Props>();

const emit = defineEmits<{
  'update-variant': [index: number, patch: Partial<VariantDraftRow>];
  'add-variant': [];
  'remove-variant': [index: number];
  'pick-variant-image': [index: number];
  'remove-variant-image': [index: number];
}>();

const pendingRemoveKey = ref<string | null>(null);

const BASE_INPUT_CLASS =
  'min-h-touch w-full rounded-lg bg-surface-input px-3 text-sm text-ink placeholder:text-ink-muted focus:outline-none';

function fieldBorderClass(fieldKey: string): string {
  return invalidFields.has(fieldKey)
    ? 'border-2 border-status-danger focus:border-status-danger'
    : 'border border-border-subtle/70 focus:border-brand-primary';
}

function confirmRemoveVariant(index: number): void {
  pendingRemoveKey.value = null;
  emit('remove-variant', index);
}
</script>

<template>
  <div class="flex flex-col gap-3">
    <div
      v-for="(variant, index) in variants"
      :key="variant.key"
      class="flex flex-col gap-3 rounded-xl border border-border-subtle/50 bg-surface-base/60 p-3"
    >
      <div v-if="multiVariant" class="flex flex-wrap items-center justify-between gap-2">
        <span class="font-display text-sm font-bold text-ink">Variante {{ index + 1 }}</span>

        <template v-if="variant.id === null && variants.length > 1">
          <div v-if="pendingRemoveKey === variant.key" class="flex items-center gap-2">
            <TouchButton variant="secondary" @click="pendingRemoveKey = null">
              Cancelar
            </TouchButton>
            <TouchButton variant="danger" @click="confirmRemoveVariant(index)">
              Quitar
            </TouchButton>
          </div>
          <TouchButton
            v-else
            variant="danger-subtle"
            icon-only
            :aria-label="`Quitar variante ${index + 1}`"
            @click="pendingRemoveKey = variant.key"
          >
            <Trash2 class="h-4 w-4" aria-hidden="true" />
          </TouchButton>
        </template>
      </div>

      <div v-if="multiVariant" class="flex flex-col gap-1">
        <div class="flex items-center justify-between text-xs">
          <label :for="`var-label-${variant.key}`" class="font-semibold text-ink">
            Etiqueta de variante
          </label>
          <span class="tabular-nums text-ink-muted">
            {{ variant.label.length }} / {{ VARIANT_LABEL_MAX_LENGTH }}
          </span>
        </div>
        <input
          :id="`var-label-${variant.key}`"
          :value="variant.label"
          type="text"
          :maxlength="VARIANT_LABEL_MAX_LENGTH"
          placeholder="Ej. Rojo, Chico o Holográfico"
          :aria-invalid="invalidFields.has(`variant-${index}-label`) ? 'true' : undefined"
          :class="[BASE_INPUT_CLASS, fieldBorderClass(`variant-${index}-label`)]"
          @input="
            emit('update-variant', index, {
              label: ($event.target as HTMLInputElement).value,
            })
          "
        />
        <p
          v-if="fieldErrors[`variant-${index}-label`]"
          role="alert"
          class="text-xs font-medium text-status-danger"
        >
          {{ fieldErrors[`variant-${index}-label`] }}
        </p>
      </div>

      <div class="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        <div class="flex flex-col gap-1">
          <label :for="`var-price-${variant.key}`" class="text-xs font-semibold text-ink">
            Precio de venta ($ MXN)
          </label>
          <input
            :id="`var-price-${variant.key}`"
            :value="variant.priceRaw"
            type="text"
            inputmode="decimal"
            placeholder="0.00"
            :aria-invalid="invalidFields.has(`variant-${index}-price`) ? 'true' : undefined"
            class="tabular-nums"
            :class="[BASE_INPUT_CLASS, fieldBorderClass(`variant-${index}-price`)]"
            @input="
              emit('update-variant', index, {
                priceRaw: ($event.target as HTMLInputElement).value,
              })
            "
          />
          <p
            v-if="fieldErrors[`variant-${index}-price`]"
            role="alert"
            class="text-xs font-medium text-status-danger"
          >
            {{ fieldErrors[`variant-${index}-price`] }}
          </p>
        </div>

        <div class="flex flex-col gap-1">
          <label :for="`var-cost-${variant.key}`" class="text-xs font-semibold text-ink">
            Costo producción ($ MXN)
          </label>
          <input
            :id="`var-cost-${variant.key}`"
            :value="variant.costRaw"
            type="text"
            inputmode="decimal"
            placeholder="0.00"
            :aria-invalid="invalidFields.has(`variant-${index}-cost`) ? 'true' : undefined"
            class="tabular-nums"
            :class="[BASE_INPUT_CLASS, fieldBorderClass(`variant-${index}-cost`)]"
            @input="
              emit('update-variant', index, {
                costRaw: ($event.target as HTMLInputElement).value,
              })
            "
          />
          <p
            v-if="fieldErrors[`variant-${index}-cost`]"
            role="alert"
            class="text-xs font-medium text-status-danger"
          >
            {{ fieldErrors[`variant-${index}-cost`] }}
          </p>
        </div>
      </div>

      <div class="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
        <div class="flex flex-col gap-1">
          <div class="flex items-center justify-between text-xs">
            <label :for="`var-sku-${variant.key}`" class="font-semibold text-ink">SKU</label>
            <span class="tabular-nums text-ink-muted">
              {{ variant.sku.length }} / {{ SKU_MAX_LENGTH }}
            </span>
          </div>
          <input
            :id="`var-sku-${variant.key}`"
            :value="variant.sku"
            type="text"
            :maxlength="SKU_MAX_LENGTH"
            placeholder="Opcional"
            :class="[BASE_INPUT_CLASS, fieldBorderClass(`variant-${index}-sku`)]"
            @input="
              emit('update-variant', index, {
                sku: ($event.target as HTMLInputElement).value,
              })
            "
          />
        </div>

        <div class="flex flex-col gap-1">
          <label :for="`var-stock-${variant.key}`" class="text-xs font-semibold text-ink">
            {{ variant.id === null ? 'Existencias iniciales' : 'Existencias actuales' }}
          </label>
          <input
            v-if="variant.id === null"
            :id="`var-stock-${variant.key}`"
            :value="variant.stockRaw"
            type="text"
            inputmode="numeric"
            placeholder="0"
            :aria-invalid="invalidFields.has(`variant-${index}-stock`) ? 'true' : undefined"
            class="tabular-nums"
            :class="[BASE_INPUT_CLASS, fieldBorderClass(`variant-${index}-stock`)]"
            @input="
              emit('update-variant', index, {
                stockRaw: ($event.target as HTMLInputElement).value,
              })
            "
          />
          <output
            v-else
            class="inline-flex min-h-touch items-center rounded-lg border border-border-subtle/40 bg-surface-input/70 px-3 text-sm font-bold tabular-nums text-ink-muted"
          >
            {{ variant.stockRaw }}
          </output>
          <p
            v-if="fieldErrors[`variant-${index}-stock`]"
            role="alert"
            class="text-xs font-medium text-status-danger"
          >
            {{ fieldErrors[`variant-${index}-stock`] }}
          </p>
        </div>

        <div class="flex flex-col gap-1">
          <label :for="`var-min-${variant.key}`" class="text-xs font-semibold text-ink">
            Mínimo de piezas
          </label>
          <input
            :id="`var-min-${variant.key}`"
            :value="variant.lowStockThresholdRaw"
            type="text"
            inputmode="numeric"
            placeholder="Global"
            :aria-invalid="invalidFields.has(`variant-${index}-threshold`) ? 'true' : undefined"
            class="tabular-nums"
            :class="[BASE_INPUT_CLASS, fieldBorderClass(`variant-${index}-threshold`)]"
            @input="
              emit('update-variant', index, {
                lowStockThresholdRaw: ($event.target as HTMLInputElement).value,
              })
            "
          />
          <p
            v-if="fieldErrors[`variant-${index}-threshold`]"
            role="alert"
            class="text-xs font-medium text-status-danger"
          >
            {{ fieldErrors[`variant-${index}-threshold`] }}
          </p>
        </div>
      </div>

      <TouchSwitch
        v-if="variant.id !== null"
        :model-value="variant.isActive"
        label="Variante activa"
        @update:model-value="emit('update-variant', index, { isActive: $event })"
      />

      <div v-if="multiVariant" class="flex flex-wrap items-center gap-2.5">
        <CachedThumbnail :src="variant.localImagePath" :alt="variant.label || 'Variante'" size="sm" />
        <TouchButton variant="secondary" @click="emit('pick-variant-image', index)">
          <ImagePlus class="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Elegir imagen</span>
        </TouchButton>
        <TouchButton
          v-if="variant.localImagePath"
          variant="ghost"
          @click="emit('remove-variant-image', index)"
        >
          Quitar imagen
        </TouchButton>
      </div>

      <VariantAttributesEditor
        v-if="multiVariant"
        :variant-key="variant.key"
        :variant-index="index"
        :attributes="variant.attributes"
        :invalid-fields="invalidFields"
        @update:attributes="emit('update-variant', index, { attributes: $event })"
      />
    </div>

    <TouchButton
      v-if="multiVariant"
      variant="secondary"
      full-width
      @click="emit('add-variant')"
    >
      <Plus class="h-4 w-4 shrink-0" aria-hidden="true" />
      <span>Agregar variante</span>
    </TouchButton>
  </div>
</template>
