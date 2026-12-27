<script setup lang="ts">
/**
 * @file CollapsibleVariantItem.vue
 * @description Tarjeta plegable individual de variante para `ProductVariantsEditor.vue`:
 * las variantes existentes (`id !== null`) inician contraídas mostrando resumen tabular
 * (etiqueta, SKU, precio MXN, piezas y estado) para evitar desplazamientos largos; las nuevas
 * inician desplegadas. Si un campo interno falla validación, se expande automáticamente.
 * Incluye confirmación inline en 2 pasos al eliminar tanto variantes nuevas como existentes.
 * @satisfies RF-01, RF-02, RF-05, RNF-03, RC-01, RC-03
 */
import { ChevronDown, ImagePlus, Trash2 } from '@lucide/vue';
import { computed, ref, watch } from 'vue';
import CachedThumbnail from '@/shared/components/CachedThumbnail.vue';
import CharCounter from '@/shared/components/CharCounter.vue';
import HelpTipButton from '@/shared/components/HelpTipButton.vue';
import TouchButton from '@/shared/components/TouchButton.vue';
import TouchSwitch from '@/shared/components/TouchSwitch.vue';
import { formatMoney } from '@/shared/utils/formatMoney';
import {
  LOW_STOCK_THRESHOLD_MAX_LENGTH,
  MXN_INPUT_MAX_LENGTH,
  STOCK_INPUT_MAX_LENGTH,
} from '@/shared/utils/inputLimits';
import {
  SKU_MAX_LENGTH,
  VARIANT_LABEL_MAX_LENGTH,
  type VariantDraftRow,
  parseDecimalMxnToCents,
} from '../utils/productFormHelpers';
import VariantAttributesEditor from './VariantAttributesEditor.vue';

interface Props {
  readonly variant: VariantDraftRow;
  readonly index: number;
  readonly multiVariant: boolean;
  readonly globalLowStockThreshold?: number;
  readonly canDelete: boolean;
  readonly invalidFields: ReadonlySet<string>;
  readonly fieldErrors?: Readonly<Record<string, string>>;
}

const {
  variant,
  index,
  multiVariant,
  globalLowStockThreshold,
  canDelete,
  invalidFields,
  fieldErrors = {},
} = defineProps<Props>();

const emit = defineEmits<{
  update: [patch: Partial<VariantDraftRow>];
  remove: [];
  'pick-image': [];
  'remove-image': [];
}>();

const expanded = ref(!multiVariant || variant.id === null);
const pendingRemove = ref(false);

const BASE_INPUT_CLASS =
  'min-h-touch w-full rounded-lg bg-surface-input px-3 text-sm text-ink placeholder:text-ink-muted focus:outline-none';

const isExpanded = computed(() => !multiVariant || expanded.value);

const summaryLabel = computed(() => {
  const clean = variant.label.trim();
  return clean.length > 0 ? clean : `Variante ${index + 1}`;
});

const summaryPrice = computed(() => {
  const cents = parseDecimalMxnToCents(variant.priceRaw);
  return cents === null ? null : `${formatMoney(cents)} MXN`;
});

const variantThumbnailSrc = computed(() => variant.localImagePath ?? variant.remoteImageUrl);
const variantThumbnailFallbackSrc = computed(() =>
  variant.localImagePath ? variant.remoteImageUrl : null,
);

watch(
  () => invalidFields,
  (fields) => {
    const prefix = `variant-${index}-`;
    for (const key of fields) {
      if (key.startsWith(prefix)) {
        expanded.value = true;
        return;
      }
    }
  },
);

watch(
  () => multiVariant,
  (isMulti) => {
    if (!isMulti) {
      expanded.value = true;
    }
  },
);

function fieldBorderClass(fieldKey: string): string {
  return invalidFields.has(fieldKey)
    ? 'border-2 border-status-danger focus:border-status-danger'
    : 'border border-border-subtle/70 focus:border-brand-primary';
}

function confirmRemove(): void {
  pendingRemove.value = false;
  emit('remove');
}
</script>

<template>
  <article class="flex flex-col rounded-xl border border-border-subtle/50 bg-surface-base/60">
    <div v-if="multiVariant" class="flex items-center gap-2 p-2.5">
      <button
        type="button"
        :aria-expanded="isExpanded"
        class="flex min-h-touch min-w-0 flex-1 items-center gap-2.5 rounded-lg px-1.5 text-left transition-colors duration-150 ease-pos hover:bg-surface-input/70"
        @click="expanded = !expanded"
      >
        <CachedThumbnail
          v-if="variantThumbnailSrc"
          :src="variantThumbnailSrc"
          :fallback-src="variantThumbnailFallbackSrc"
          :alt="summaryLabel"
          size="sm"
        />

        <div class="min-w-0 flex-1">
          <div class="flex flex-wrap items-center gap-1.5">
            <span class="truncate font-display text-sm font-bold text-ink">
              {{ summaryLabel }}
            </span>
            <span
              v-if="variant.id === null"
              class="rounded bg-brand-primary/15 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-brand-primary"
            >
              Nueva
            </span>
            <span
              v-if="!variant.isActive"
              class="rounded bg-surface-input px-1.5 py-0.5 text-[10px] font-semibold text-ink-muted"
            >
              Inactiva
            </span>
          </div>

          <div class="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-ink-muted">
            <span v-if="variant.sku" class="tabular-nums">{{ variant.sku }}</span>
            <span v-if="summaryPrice" class="font-semibold tabular-nums text-ink">
              {{ summaryPrice }}
            </span>
            <span class="tabular-nums">{{ variant.stockRaw || '0' }} pzas</span>
          </div>
        </div>

        <ChevronDown
          class="h-5 w-5 shrink-0 text-ink-muted transition-transform duration-150 ease-pos"
          :class="isExpanded ? 'rotate-180' : ''"
          aria-hidden="true"
        />
      </button>

      <template v-if="canDelete && !isExpanded">
        <div v-if="pendingRemove" class="flex shrink-0 items-center gap-1.5">
          <TouchButton variant="secondary" @click="pendingRemove = false">Cancelar</TouchButton>
          <TouchButton variant="danger" @click="confirmRemove">Quitar</TouchButton>
        </div>
        <TouchButton
          v-else
          variant="danger-subtle"
          icon-only
          class="shrink-0"
          :aria-label="`Quitar variante ${index + 1}`"
          @click="pendingRemove = true"
        >
          <Trash2 class="h-4 w-4" aria-hidden="true" />
        </TouchButton>
      </template>
    </div>

    <div
      v-if="isExpanded"
      class="flex flex-col gap-3 p-3"
      :class="multiVariant ? 'border-t border-border-subtle/35' : ''"
    >
      <div v-if="multiVariant" class="flex flex-wrap items-center justify-between gap-2">
        <span class="font-display text-sm font-bold text-ink">Variante {{ index + 1 }}</span>

        <template v-if="canDelete">
          <div v-if="pendingRemove" class="flex items-center gap-2">
            <TouchButton variant="secondary" @click="pendingRemove = false">Cancelar</TouchButton>
            <TouchButton variant="danger" @click="confirmRemove">Quitar</TouchButton>
          </div>
          <TouchButton
            v-else
            variant="danger-subtle"
            icon-only
            :aria-label="`Quitar variante ${index + 1}`"
            @click="pendingRemove = true"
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
          <CharCounter :current="variant.label.length" :max="VARIANT_LABEL_MAX_LENGTH" />
        </div>
        <input
          :id="`var-label-${variant.key}`"
          :value="variant.label"
          type="text"
          :maxlength="VARIANT_LABEL_MAX_LENGTH"
          placeholder="Ej. Rojo, Chico o Holográfico"
          :aria-invalid="invalidFields.has(`variant-${index}-label`) ? 'true' : undefined"
          :class="[BASE_INPUT_CLASS, fieldBorderClass(`variant-${index}-label`)]"
          @input="emit('update', { label: ($event.target as HTMLInputElement).value })"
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
            :maxlength="MXN_INPUT_MAX_LENGTH"
            placeholder="0.00"
            :aria-invalid="invalidFields.has(`variant-${index}-price`) ? 'true' : undefined"
            class="tabular-nums"
            :class="[BASE_INPUT_CLASS, fieldBorderClass(`variant-${index}-price`)]"
            @input="emit('update', { priceRaw: ($event.target as HTMLInputElement).value })"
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
            :maxlength="MXN_INPUT_MAX_LENGTH"
            placeholder="0.00"
            :aria-invalid="invalidFields.has(`variant-${index}-cost`) ? 'true' : undefined"
            class="tabular-nums"
            :class="[BASE_INPUT_CLASS, fieldBorderClass(`variant-${index}-cost`)]"
            @input="emit('update', { costRaw: ($event.target as HTMLInputElement).value })"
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
            <CharCounter :current="variant.sku.length" :max="SKU_MAX_LENGTH" />
          </div>
          <input
            :id="`var-sku-${variant.key}`"
            :value="variant.sku"
            type="text"
            :maxlength="SKU_MAX_LENGTH"
            placeholder="Opcional"
            :class="[BASE_INPUT_CLASS, fieldBorderClass(`variant-${index}-sku`)]"
            @input="emit('update', { sku: ($event.target as HTMLInputElement).value })"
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
            :maxlength="STOCK_INPUT_MAX_LENGTH"
            placeholder="0"
            :aria-invalid="invalidFields.has(`variant-${index}-stock`) ? 'true' : undefined"
            class="tabular-nums"
            :class="[BASE_INPUT_CLASS, fieldBorderClass(`variant-${index}-stock`)]"
            @input="emit('update', { stockRaw: ($event.target as HTMLInputElement).value })"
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
          <div class="flex items-center justify-between gap-1 text-xs">
            <label :for="`var-min-${variant.key}`" class="font-semibold text-ink">
              Mínimo de piezas
            </label>
            <HelpTipButton
              title="Mínimo de piezas"
              description="Define desde cuántas piezas el semáforo se marca en amarillo (existencia baja)."
              :details="[
                'Si queda vacío, hereda el umbral global configurado en Ajustes.',
                'Si se captura un número, aplica únicamente a esta variante.',
              ]"
            />
          </div>
          <input
            :id="`var-min-${variant.key}`"
            :value="variant.lowStockThresholdRaw"
            type="text"
            inputmode="numeric"
            :maxlength="LOW_STOCK_THRESHOLD_MAX_LENGTH"
            :placeholder="
              globalLowStockThreshold !== undefined ? `Global (${globalLowStockThreshold})` : 'Global'
            "
            :aria-invalid="invalidFields.has(`variant-${index}-threshold`) ? 'true' : undefined"
            class="tabular-nums"
            :class="[BASE_INPUT_CLASS, fieldBorderClass(`variant-${index}-threshold`)]"
            @input="
              emit('update', {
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
        @update:model-value="emit('update', { isActive: $event })"
      />

      <div v-if="multiVariant" class="flex flex-wrap items-center gap-2.5">
        <CachedThumbnail
          :src="variantThumbnailSrc"
          :fallback-src="variantThumbnailFallbackSrc"
          :alt="variant.label || 'Variante'"
          size="sm"
        />
        <TouchButton variant="secondary" @click="emit('pick-image')">
          <ImagePlus class="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Elegir imagen</span>
        </TouchButton>
        <TouchButton v-if="variantThumbnailSrc" variant="ghost" @click="emit('remove-image')">
          Quitar imagen
        </TouchButton>
      </div>

      <VariantAttributesEditor
        v-if="multiVariant"
        :variant-key="variant.key"
        :variant-index="index"
        :attributes="variant.attributes"
        :invalid-fields="invalidFields"
        @update:attributes="emit('update', { attributes: $event })"
      />
    </div>
  </article>
</template>
