<script setup lang="ts">
/**
 * @file PromotionsAdminView.vue
 * @description Administración offline de las 5 modalidades locales de promociones (`promotions`
 * + `promotion_targets`), nunca exportadas a Sanity (`P6.5-C`).
 * @satisfies RF-32, RC-01, RC-02, RC-03
 */
import { ArrowLeft, Plus, Tag, Trash2 } from '@lucide/vue';
import { computed, onMounted, ref } from 'vue';
import { RouterLink } from 'vue-router';
import type { PromotionWithTargets } from '@/core/domain';
import type { SavePromotionInput } from '@/database/repositories/promotionRepository';
import { hasAppServices } from '@/platform/appServices';
import ConfirmModal from '@/shared/components/ConfirmModal.vue';
import TouchButton from '@/shared/components/TouchButton.vue';
import PromotionFormSheet from '../components/PromotionFormSheet.vue';
import { useCatalogStore } from '../store/catalogStore';
import { usePromotionsStore } from '../store/promotionsStore';
import { PROMO_SCOPE_LABELS, formatPromotionRuleSummary } from '../utils/promotionFormHelpers';

const catalogStore = useCatalogStore();
const promotionsStore = usePromotionsStore();

const formOpen = ref(false);
const editingPromo = ref<PromotionWithTargets | null>(null);
const pendingDelete = ref<PromotionWithTargets | null>(null);
const deleteModalTitle = computed(() => `¿Eliminar "${pendingDelete.value?.name ?? ''}"?`);

onMounted(async () => {
  if (!hasAppServices()) {
    return;
  }
  await Promise.all([catalogStore.loadCatalog(), promotionsStore.loadPromotions()]);
});

function openCreate(): void {
  editingPromo.value = null;
  formOpen.value = true;
}

function openEdit(promo: PromotionWithTargets): void {
  editingPromo.value = promo;
  formOpen.value = true;
}

async function handleSave(input: SavePromotionInput): Promise<void> {
  const saved = await promotionsStore.savePromotion(input);
  if (saved) {
    formOpen.value = false;
    editingPromo.value = null;
  }
}

async function confirmDelete(): Promise<void> {
  const target = pendingDelete.value;
  pendingDelete.value = null;
  if (!target) {
    return;
  }
  await promotionsStore.deletePromotion(target.id);
}
</script>

<template>
  <div class="flex flex-col gap-4 pb-4">
    <header class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div class="flex min-w-0 items-center gap-2">
        <RouterLink
          to="/pos"
          aria-label="Volver a ventas"
          class="inline-flex min-h-touch min-w-touch shrink-0 items-center justify-center rounded-lg border border-border-subtle bg-surface-elevated text-ink hover:bg-surface-input"
        >
          <ArrowLeft class="h-5 w-5" aria-hidden="true" />
        </RouterLink>
        <div class="min-w-0">
          <h2 class="truncate font-display text-lg font-bold text-ink">Promociones locales</h2>
          <p class="truncate text-xs text-ink-muted">Reglas exclusivas del punto de venta</p>
        </div>
      </div>

      <TouchButton variant="primary" class="w-full sm:w-auto" @click="openCreate">
        <Plus class="h-4 w-4 shrink-0" aria-hidden="true" />
        <span>Nueva promoción</span>
      </TouchButton>
    </header>

    <div
      v-if="promotionsStore.promotions.length === 0"
      class="flex flex-col items-center gap-2 rounded-2xl border border-border-subtle/50 bg-surface-elevated p-8 text-center"
    >
      <Tag class="h-8 w-8 text-ink-muted" aria-hidden="true" />
      <p class="text-sm font-semibold text-ink">Sin promociones registradas</p>
    </div>

    <ul v-else class="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3" aria-label="Lista de promociones">
      <li
        v-for="promo in promotionsStore.promotions"
        :key="promo.id"
        class="flex flex-col gap-3 rounded-xl border border-border-subtle/50 bg-surface-elevated p-4"
      >
        <div class="flex items-start justify-between gap-2">
          <div class="min-w-0">
            <h3 class="truncate font-display text-base font-bold text-ink">{{ promo.name }}</h3>
            <p class="text-sm font-semibold tabular-nums text-brand-primary">
              {{ formatPromotionRuleSummary(promo) }}
            </p>
            <p class="mt-0.5 text-xs text-ink-muted">
              {{ PROMO_SCOPE_LABELS[promo.scopeType] }} ·
              {{ promo.isAutoApply ? 'Automática' : 'Manual' }}
            </p>
          </div>
          <span
            class="shrink-0 rounded-md px-2 py-0.5 text-xs font-bold"
            :class="
              promo.isActive
                ? 'bg-status-ok/15 text-status-ok'
                : 'bg-surface-input text-ink-muted'
            "
          >
            {{ promo.isActive ? 'Activa' : 'Inactiva' }}
          </span>
        </div>

        <div class="flex flex-wrap items-center gap-2 border-t border-border-subtle/30 pt-3">
          <TouchButton variant="secondary" @click="openEdit(promo)">Editar</TouchButton>
          <TouchButton
            variant="secondary"
            :disabled="promotionsStore.saving"
            @click="promotionsStore.togglePromotionActive(promo.id)"
          >
            {{ promo.isActive ? 'Desactivar' : 'Activar' }}
          </TouchButton>
          <button
            type="button"
            :disabled="promotionsStore.saving"
            :aria-label="`Eliminar ${promo.name}`"
            class="ml-auto inline-flex min-h-touch min-w-touch items-center justify-center rounded-lg border-[1.5px] border-status-danger bg-status-danger/10 text-status-danger shadow-hard-danger transition-[background-color,transform,box-shadow] duration-100 ease-pos hover:bg-status-danger/15 active:translate-x-[1px] active:translate-y-[1px] active:shadow-none disabled:cursor-not-allowed disabled:opacity-55 disabled:shadow-none dark:bg-status-danger/12"
            @click="pendingDelete = promo"
          >
            <Trash2 class="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
      </li>
    </ul>

    <PromotionFormSheet
      :open="formOpen"
      :editing-promotion="editingPromo"
      :categories="catalogStore.categories"
      :subcategories="catalogStore.subcategories"
      :products="catalogStore.products"
      :busy="promotionsStore.saving"
      @save="handleSave"
      @cancel="formOpen = false"
    />

    <ConfirmModal
      :open="pendingDelete !== null"
      :title="deleteModalTitle"
      confirm-label="Eliminar"
      cancel-label="Cancelar"
      @confirm="confirmDelete"
      @cancel="pendingDelete = null"
    />
  </div>
</template>
