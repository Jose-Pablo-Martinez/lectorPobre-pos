<script setup lang="ts">
/**
 * @file ProductFormSheet.vue
 * @description Formulario táctil adaptativo (`BottomSheet placement="form"`) para alta manual
 * (`pos_only` por defecto o `web_sync` con `Sanity ID`) y edición de productos padre y variantes.
 * Coordina `ProductMetadataFields`, `ProductVariantsEditor` y validación inline auto-descartable.
 * @satisfies RF-01, RF-02, RF-05, RNF-03, RC-01, RC-02
 */
import { computed, nextTick, onBeforeUnmount, ref, useTemplateRef, watch } from 'vue';
import type { Category, ProductScope, ProductWithVariants, Subcategory } from '@/core/domain';
import BottomSheet from '@/shared/components/BottomSheet.vue';
import TouchButton from '@/shared/components/TouchButton.vue';
import TouchSwitch from '@/shared/components/TouchSwitch.vue';
import { showToast } from '@/shared/composables/useToast';
import { TOAST_DURATION_SHORT_MS, TOAST_MESSAGES } from '@/shared/utils/toastMessages';
import {
  type ProductFormDraft,
  type VariantDraftRow,
  createEmptyProductDraft,
  createEmptyVariantDraft,
  createProductDraftFromEntity,
} from '../utils/productFormHelpers';
import {
  type SaveProductRequest,
  buildSaveProductRequest,
} from '../utils/productFormPayload';
import { validateProductFormDraft } from '../utils/productFormValidation';
import ProductMetadataFields from './ProductMetadataFields.vue';
import ProductVariantsEditor from './ProductVariantsEditor.vue';

const VALIDATION_AUTODISMISS_MS = 4500;

interface Props {
  readonly open: boolean;
  readonly product: ProductWithVariants | null;
  readonly categories: readonly Category[];
  readonly subcategories: readonly Subcategory[];
  readonly saving?: boolean;
  readonly pickImage: (cacheKey: string) => Promise<string | null>;
}

const {
  open,
  product,
  categories,
  subcategories,
  saving = false,
  pickImage,
} = defineProps<Props>();

const emit = defineEmits<{
  close: [];
  save: [request: SaveProductRequest];
  'request-delete': [product: ProductWithVariants];
}>();

const formRef = useTemplateRef<HTMLFormElement>('formRef');
const draft = ref<ProductFormDraft>(createEmptyProductDraft());
const removedVariantIds = ref<string[]>([]);
const errorText = ref<string | null>(null);
const invalidFields = ref<ReadonlySet<string>>(new Set());
const fieldErrors = ref<Readonly<Record<string, string>>>({});
let errorTimer: ReturnType<typeof setTimeout> | null = null;

const isEditing = computed(() => product !== null);
const sheetTitle = computed(() => (isEditing.value ? 'Editar producto' : 'Nuevo producto'));
const submitLabel = computed(() => (isEditing.value ? 'Guardar cambios' : 'Crear producto'));

function clearErrorTimer(): void {
  if (errorTimer !== null) {
    clearTimeout(errorTimer);
    errorTimer = null;
  }
}

function clearError(): void {
  clearErrorTimer();
  errorText.value = null;
  invalidFields.value = new Set();
  fieldErrors.value = {};
}

function setTransientError(
  message: string,
  fields: ReadonlySet<string>,
  errors: Readonly<Record<string, string>>,
): void {
  clearErrorTimer();
  errorText.value = message;
  invalidFields.value = fields;
  fieldErrors.value = errors;
  showToast(message, 'error');
  errorTimer = setTimeout(clearError, VALIDATION_AUTODISMISS_MS);
}

watch(
  () => [open, product] as const,
  ([isOpen, nextProduct]) => {
    if (!isOpen) {
      removedVariantIds.value = [];
      clearError();
      return;
    }
    removedVariantIds.value = [];
    draft.value = nextProduct
      ? createProductDraftFromEntity(nextProduct)
      : createEmptyProductDraft(categories[0]?.id ?? '');
    clearError();
  },
  { immediate: true },
);

onBeforeUnmount(clearErrorTimer);

function updateDraft(patch: Partial<ProductFormDraft>): void {
  draft.value = { ...draft.value, ...patch };
  clearError();
}

function handleCategoryChange(nextCategoryId: string): void {
  const validSubIds = new Set(
    subcategories.filter((sub) => sub.categoryId === nextCategoryId).map((sub) => sub.id),
  );
  updateDraft({
    categoryId: nextCategoryId,
    subcategoryIds: draft.value.subcategoryIds.filter((id) => validSubIds.has(id)),
  });
}

function toggleSubcategory(subId: string): void {
  const current = draft.value.subcategoryIds;
  const next = current.includes(subId)
    ? current.filter((id) => id !== subId)
    : [...current, subId];
  updateDraft({ subcategoryIds: next });
}

function setScope(scope: ProductScope): void {
  updateDraft({ productScope: scope, sanityId: scope === 'web_sync' ? draft.value.sanityId : '' });
}

function setMultiVariant(enabled: boolean): void {
  if (!enabled) {
    updateDraft({ multiVariant: false });
    return;
  }
  const nextVariants =
    draft.value.variants.length > 0
      ? draft.value.variants
      : [createEmptyVariantDraft({ isDefault: true, sortOrder: 0 })];
  updateDraft({ multiVariant: true, variants: nextVariants });
}

function handleUpdateVariant(index: number, patch: Partial<VariantDraftRow>): void {
  const nextVariants = draft.value.variants.map((item, idx) =>
    idx === index ? { ...item, ...patch } : item,
  );
  updateDraft({ variants: nextVariants });
}

function handleAddVariant(): void {
  const nextVariant = createEmptyVariantDraft({
    isDefault: draft.value.variants.length === 0,
    sortOrder: draft.value.variants.length,
  });
  updateDraft({ multiVariant: true, variants: [...draft.value.variants, nextVariant] });
}

function handleRemoveVariant(index: number): void {
  const target = draft.value.variants[index];
  if (!target || draft.value.variants.length <= 1) {
    return;
  }
  if (target.id !== null) {
    removedVariantIds.value = [...removedVariantIds.value, target.id];
  }
  updateDraft({ variants: draft.value.variants.filter((_, idx) => idx !== index) });
  showToast(TOAST_MESSAGES.variantRemoved, 'info', TOAST_DURATION_SHORT_MS);
}

async function handlePickProductImage(): Promise<void> {
  const path = await pickImage(`product-${draft.value.productId ?? 'new'}-${Date.now()}`);
  if (path) {
    updateDraft({ localImagePath: path });
  }
}

function handleRemoveProductImage(): void {
  updateDraft({ localImagePath: null });
  showToast(TOAST_MESSAGES.photoRemoved, 'info', TOAST_DURATION_SHORT_MS);
}

async function handlePickVariantImage(index: number): Promise<void> {
  const variant = draft.value.variants[index];
  if (!variant) {
    return;
  }
  const path = await pickImage(`variant-${variant.id ?? variant.key}-${Date.now()}`);
  if (path) {
    handleUpdateVariant(index, { localImagePath: path });
  }
}

function handleRemoveVariantImage(index: number): void {
  handleUpdateVariant(index, { localImagePath: null });
  showToast(TOAST_MESSAGES.photoRemoved, 'info', TOAST_DURATION_SHORT_MS);
}

async function handleSubmit(): Promise<void> {
  const result = validateProductFormDraft(draft.value, isEditing.value);
  if (!result.valid) {
    setTransientError(result.message, result.invalidFields, result.fieldErrors);
    await nextTick();
    const firstInvalid = formRef.value?.querySelector<HTMLElement>('[aria-invalid="true"]');
    if (firstInvalid && typeof firstInvalid.scrollIntoView === 'function') {
      firstInvalid.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
    return;
  }
  emit('save', buildSaveProductRequest(draft.value, product, removedVariantIds.value));
}
</script>

<template>
  <BottomSheet
    :open="open"
    :title="sheetTitle"
    placement="form"
    max-width="xl"
    @close="emit('close')"
  >
    <form ref="formRef" class="flex flex-col gap-4" @submit.prevent="handleSubmit">
      <div
        v-if="errorText"
        role="alert"
        class="rounded-xl border border-status-danger/50 bg-status-danger/10 px-3 py-2 text-xs font-semibold text-status-danger"
      >
        {{ errorText }}
      </div>

      <ProductMetadataFields
        :draft="draft"
        :is-editing="isEditing"
        :categories="categories"
        :subcategories="subcategories"
        :invalid-fields="invalidFields"
        :field-errors="fieldErrors"
        @update-draft="updateDraft"
        @change-category="handleCategoryChange"
        @toggle-subcategory="toggleSubcategory"
        @set-scope="setScope"
        @pick-image="handlePickProductImage"
        @remove-image="handleRemoveProductImage"
      />

      <TouchSwitch
        v-if="isEditing"
        :model-value="draft.isActive"
        label="Producto activo"
        description="Visible en el selector de ventas y reportes activos"
        @update:model-value="updateDraft({ isActive: $event })"
      />

      <fieldset
        v-if="!isEditing"
        aria-label="Tipo de presentación"
        class="grid grid-cols-2 gap-2 border-0 p-0"
      >
        <button
          type="button"
          :aria-pressed="!draft.multiVariant"
          class="min-h-touch rounded-lg border px-3 text-sm font-semibold transition-colors duration-150 ease-pos"
          :class="
            !draft.multiVariant
              ? 'border-brand-primary bg-brand-primary/15 text-brand-primary'
              : 'border-border-subtle/60 bg-surface-input text-ink'
          "
          @click="setMultiVariant(false)"
        >
          Producto simple
        </button>
        <button
          type="button"
          :aria-pressed="draft.multiVariant"
          class="min-h-touch rounded-lg border px-3 text-sm font-semibold transition-colors duration-150 ease-pos"
          :class="
            draft.multiVariant
              ? 'border-brand-primary bg-brand-primary/15 text-brand-primary'
              : 'border-border-subtle/60 bg-surface-input text-ink'
          "
          @click="setMultiVariant(true)"
        >
          Múltiples variantes
        </button>
      </fieldset>
      <TouchButton
        v-else-if="!draft.multiVariant"
        variant="secondary"
        full-width
        @click="handleAddVariant"
      >
        Agregar variante adicional
      </TouchButton>

      <ProductVariantsEditor
        :variants="draft.multiVariant ? draft.variants : draft.variants.slice(0, 1)"
        :multi-variant="draft.multiVariant"
        :invalid-fields="invalidFields"
        :field-errors="fieldErrors"
        @update-variant="handleUpdateVariant"
        @add-variant="handleAddVariant"
        @remove-variant="handleRemoveVariant"
        @pick-variant-image="handlePickVariantImage"
        @remove-variant-image="handleRemoveVariantImage"
      />

      <div
        v-if="isEditing && product"
        class="flex flex-col gap-2 rounded-xl border border-status-danger/35 bg-status-danger/5 p-3 sm:flex-row sm:items-center sm:justify-between"
      >
        <p class="text-xs text-ink-muted">
          Si no tiene historial operativo se borrará; de lo contrario, se desactivará.
        </p>
        <TouchButton
          variant="danger-subtle"
          class="shrink-0"
          @click="emit('request-delete', product)"
        >
          Eliminar producto
        </TouchButton>
      </div>

      <div class="grid grid-cols-2 gap-3 pt-2">
        <TouchButton variant="secondary" @click="emit('close')">Cancelar</TouchButton>
        <TouchButton type="submit" variant="primary" :loading="saving">
          {{ submitLabel }}
        </TouchButton>
      </div>
    </form>
  </BottomSheet>
</template>
