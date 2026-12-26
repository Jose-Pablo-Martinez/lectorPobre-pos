<script setup lang="ts">
/**
 * @file ProductMetadataFields.vue
 * @description Campos base del formulario de producto padre (`ProductFormSheet.vue`): nombre,
 * categoría con buscador, chips de subcategoría, origen (`pos_only`/`web_sync`), `Sanity ID`,
 * descripción, palabras clave e imagen principal del producto.
 * @satisfies RF-01, RF-02, RNF-03, RC-01, RC-02
 */
import { ImagePlus } from '@lucide/vue';
import { computed, useId } from 'vue';
import type { Category, ProductScope, Subcategory } from '@/core/domain';
import CachedThumbnail from '@/shared/components/CachedThumbnail.vue';
import CharCounter from '@/shared/components/CharCounter.vue';
import HelpTipButton from '@/shared/components/HelpTipButton.vue';
import TouchButton from '@/shared/components/TouchButton.vue';
import TouchSelect, { type TouchSelectOption } from '@/shared/components/TouchSelect.vue';
import { PRODUCT_SCOPE_LABELS } from '../utils/inventoryFormatters';
import {
  KEYWORDS_MAX_LENGTH,
  PRODUCT_DESCRIPTION_MAX_LENGTH,
  PRODUCT_NAME_MAX_LENGTH,
  SANITY_ID_MAX_LENGTH,
  type ProductFormDraft,
} from '../utils/productFormHelpers';

interface Props {
  readonly draft: ProductFormDraft;
  readonly isEditing: boolean;
  readonly categories: readonly Category[];
  readonly subcategories: readonly Subcategory[];
  readonly invalidFields: ReadonlySet<string>;
  readonly fieldErrors?: Readonly<Record<string, string>>;
}

const { draft, isEditing, categories, subcategories, invalidFields, fieldErrors = {} } =
  defineProps<Props>();

const emit = defineEmits<{
  'update-draft': [patch: Partial<ProductFormDraft>];
  'change-category': [categoryId: string];
  'toggle-subcategory': [subcategoryId: string];
  'set-scope': [scope: ProductScope];
  'pick-image': [];
  'remove-image': [];
}>();

const nameId = useId();
const descId = useId();
const sanityIdInput = useId();
const keywordsId = useId();

const categoryOptions = computed<readonly TouchSelectOption[]>(() =>
  categories.map((cat) => ({ value: cat.id, label: cat.name, searchText: cat.slug })),
);

const availableSubcategories = computed(() =>
  draft.categoryId ? subcategories.filter((sub) => sub.categoryId === draft.categoryId) : [],
);

const BASE_INPUT_CLASS =
  'min-h-touch w-full rounded-lg bg-surface-input px-3 text-sm text-ink placeholder:text-ink-muted focus:outline-none';

function fieldBorderClass(key: string): string {
  return invalidFields.has(key)
    ? 'border-2 border-status-danger focus:border-status-danger'
    : 'border border-border-subtle/70 focus:border-brand-primary';
}
</script>

<template>
  <div class="flex flex-col gap-4">
    <div class="flex flex-col gap-1">
      <div class="flex items-center justify-between text-xs">
        <label :for="nameId" class="font-semibold text-ink">Nombre del producto</label>
        <CharCounter :current="draft.name.length" :max="PRODUCT_NAME_MAX_LENGTH" />
      </div>
      <input
        :id="nameId"
        :value="draft.name"
        type="text"
        :maxlength="PRODUCT_NAME_MAX_LENGTH"
        placeholder="Ej. Llavero Dragón Acrílico"
        :aria-invalid="invalidFields.has('name') ? 'true' : undefined"
        :class="[BASE_INPUT_CLASS, fieldBorderClass('name')]"
        @input="emit('update-draft', { name: ($event.target as HTMLInputElement).value })"
      />
      <p v-if="fieldErrors.name" role="alert" class="text-xs font-medium text-status-danger">
        {{ fieldErrors.name }}
      </p>
    </div>

    <div class="flex flex-col gap-1">
      <TouchSelect
        :model-value="draft.categoryId"
        :options="categoryOptions"
        label="Categoría"
        placeholder="Seleccionar categoría"
        :searchable="true"
        search-placeholder="Buscar categoría"
        :invalid="invalidFields.has('categoryId')"
        @update:model-value="emit('change-category', $event)"
      />
      <p v-if="fieldErrors.categoryId" role="alert" class="text-xs font-medium text-status-danger">
        {{ fieldErrors.categoryId }}
      </p>
    </div>

    <div v-if="availableSubcategories.length > 0" class="flex flex-col gap-1.5">
      <span class="text-xs font-semibold text-ink">Subcategorías</span>
      <fieldset aria-label="Subcategorías del producto" class="flex flex-wrap gap-2 border-0 p-0">
        <button
          v-for="sub in availableSubcategories"
          :key="sub.id"
          type="button"
          :aria-pressed="draft.subcategoryIds.includes(sub.id)"
          class="inline-flex min-h-touch items-center rounded-lg border px-3 text-xs font-semibold transition-colors duration-150 ease-pos"
          :class="
            draft.subcategoryIds.includes(sub.id)
              ? 'border-brand-primary bg-brand-primary/15 text-brand-primary'
              : 'border-border-subtle/60 bg-surface-input text-ink'
          "
          @click="emit('toggle-subcategory', sub.id)"
        >
          {{ sub.name }}
        </button>
      </fieldset>
    </div>

    <fieldset
      v-if="!isEditing"
      aria-label="Origen del producto"
      class="flex flex-col gap-1.5 border-0 p-0"
    >
      <legend class="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-ink">
        <span>Origen del producto</span>
        <HelpTipButton
          title="Origen del producto"
          description="Define si este artículo se sincroniza con la tienda web al exportar CSV."
          :details="[
            'Solo POS: producto exclusivo del punto de venta; no se exporta en el CSV P6.5-C.',
            'Sincronizar con Web: requiere un Identificador Sanity y sí se incluye al exportar.',
          ]"
        />
      </legend>
      <div class="grid grid-cols-2 gap-2">
        <button
          type="button"
          :aria-pressed="draft.productScope === 'pos_only'"
          class="min-h-touch rounded-lg border px-3 text-sm font-semibold transition-colors duration-150 ease-pos"
          :class="
            draft.productScope === 'pos_only'
              ? 'border-brand-primary bg-brand-primary/15 text-brand-primary'
              : 'border-border-subtle/60 bg-surface-input text-ink'
          "
          @click="emit('set-scope', 'pos_only')"
        >
          Solo POS
        </button>
        <button
          type="button"
          :aria-pressed="draft.productScope === 'web_sync'"
          class="min-h-touch rounded-lg border px-3 text-sm font-semibold transition-colors duration-150 ease-pos"
          :class="
            draft.productScope === 'web_sync'
              ? 'border-brand-primary bg-brand-primary/15 text-brand-primary'
              : 'border-border-subtle/60 bg-surface-input text-ink'
          "
          @click="emit('set-scope', 'web_sync')"
        >
          Sincronizar con Web
        </button>
      </div>
    </fieldset>

    <div
      v-else
      class="flex items-center justify-between rounded-xl border border-border-subtle/50 bg-surface-input/60 px-3 py-2 text-xs"
    >
      <span class="text-ink-muted">Origen del producto</span>
      <span class="font-bold text-ink">{{ PRODUCT_SCOPE_LABELS[draft.productScope] }}</span>
    </div>

    <div v-if="!isEditing && draft.productScope === 'web_sync'" class="flex flex-col gap-1">
      <div class="flex items-center justify-between text-xs">
        <label :for="sanityIdInput" class="font-semibold text-ink">Identificador Sanity</label>
        <CharCounter :current="draft.sanityId.length" :max="SANITY_ID_MAX_LENGTH" />
      </div>
      <input
        :id="sanityIdInput"
        :value="draft.sanityId"
        type="text"
        :maxlength="SANITY_ID_MAX_LENGTH"
        placeholder="Ej. product-llavero-dragon"
        :aria-invalid="invalidFields.has('sanityId') ? 'true' : undefined"
        :class="[BASE_INPUT_CLASS, fieldBorderClass('sanityId')]"
        @input="emit('update-draft', { sanityId: ($event.target as HTMLInputElement).value })"
      />
      <p v-if="fieldErrors.sanityId" role="alert" class="text-xs font-medium text-status-danger">
        {{ fieldErrors.sanityId }}
      </p>
    </div>

    <div class="flex flex-col gap-1">
      <div class="flex items-center justify-between text-xs">
        <label :for="descId" class="font-semibold text-ink">Descripción opcional</label>
        <CharCounter :current="draft.description.length" :max="PRODUCT_DESCRIPTION_MAX_LENGTH" />
      </div>
      <textarea
        :id="descId"
        :value="draft.description"
        rows="2"
        :maxlength="PRODUCT_DESCRIPTION_MAX_LENGTH"
        :aria-invalid="invalidFields.has('description') ? 'true' : undefined"
        placeholder="Detalles útiles para consulta interna"
        class="w-full rounded-lg bg-surface-input p-3 text-sm text-ink placeholder:text-ink-muted focus:outline-none"
        :class="fieldBorderClass('description')"
        @input="emit('update-draft', { description: ($event.target as HTMLTextAreaElement).value })"
      />
      <p
        v-if="fieldErrors.description"
        role="alert"
        class="text-xs font-medium text-status-danger"
      >
        {{ fieldErrors.description }}
      </p>
    </div>

    <div class="flex flex-col gap-1">
      <div class="flex items-center justify-between text-xs">
        <label :for="keywordsId" class="font-semibold text-ink">
          Palabras clave (separadas por coma)
        </label>
        <CharCounter :current="draft.keywordsRaw.length" :max="KEYWORDS_MAX_LENGTH" />
      </div>
      <input
        :id="keywordsId"
        :value="draft.keywordsRaw"
        type="text"
        :maxlength="KEYWORDS_MAX_LENGTH"
        :aria-invalid="invalidFields.has('keywords') ? 'true' : undefined"
        placeholder="Ej. dragon, acrilico, tornasol"
        :class="[BASE_INPUT_CLASS, fieldBorderClass('keywords')]"
        @input="emit('update-draft', { keywordsRaw: ($event.target as HTMLInputElement).value })"
      />
      <p v-if="fieldErrors.keywords" role="alert" class="text-xs font-medium text-status-danger">
        {{ fieldErrors.keywords }}
      </p>
    </div>

    <div
      class="flex flex-wrap items-center gap-2.5 rounded-xl border border-border-subtle/50 bg-surface-base/60 p-3"
    >
      <CachedThumbnail
        :src="draft.localImagePath ?? draft.remoteImageUrl"
        :fallback-src="draft.localImagePath ? draft.remoteImageUrl : null"
        :alt="draft.name || 'Producto'"
        size="md"
      />
      <div class="flex flex-wrap gap-2">
        <TouchButton variant="secondary" @click="emit('pick-image')">
          <ImagePlus class="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Elegir imagen</span>
        </TouchButton>
        <TouchButton v-if="draft.localImagePath" variant="ghost" @click="emit('remove-image')">
          Quitar imagen
        </TouchButton>
      </div>
    </div>
  </div>
</template>
