/**
 * @file promotionsStore.ts
 * @description Setup Store Pinia para administrar el catálogo local de promociones y objetivos
 * en SQLite 3FN (`promotions` + `promotion_targets`), nunca exportado a Sanity (`P6.5-C`).
 * @satisfies RF-32, RF-33, RNF-05
 */
import { defineStore } from 'pinia';
import { computed, ref, shallowRef } from 'vue';
import type { PromotionWithTargets } from '@/core/domain';
import type { SavePromotionInput } from '@/database/repositories/promotionRepository';
import { getAppServices } from '@/platform/appServices';
import { showToast } from '@/shared/composables/useToast';
import { getUserErrorMessage } from '@/shared/utils/errorMessages';
import { TOAST_DURATION_SHORT_MS, TOAST_MESSAGES } from '@/shared/utils/toastMessages';

export const usePromotionsStore = defineStore('promotions', () => {
  const promotions = shallowRef<readonly PromotionWithTargets[]>([]);
  const loaded = ref(false);
  const loading = ref(false);
  const saving = ref(false);
  const errorMessage = ref<string | null>(null);

  const activePromotions = computed(() => promotions.value.filter((promo) => promo.isActive));
  const manualPromotions = computed(() =>
    promotions.value.filter((promo) => promo.isActive && !promo.isAutoApply),
  );

  async function loadPromotions(): Promise<void> {
    loading.value = true;
    errorMessage.value = null;
    try {
      promotions.value = await getAppServices().repos.promotions.listPromotions(false);
      loaded.value = true;
    } catch (error) {
      errorMessage.value = getUserErrorMessage(error);
    } finally {
      loading.value = false;
    }
  }

  async function persistPromotion(
    input: SavePromotionInput,
    successMessage?: string,
  ): Promise<PromotionWithTargets | null> {
    saving.value = true;
    errorMessage.value = null;
    try {
      const { repos } = getAppServices();
      const saved = input.id
        ? await repos.promotions.updatePromotion(input.id, input)
        : await repos.promotions.createPromotion(input);
      promotions.value = await repos.promotions.listPromotions(false);
      loaded.value = true;
      const defaultMessage = input.id
        ? TOAST_MESSAGES.promoUpdated
        : TOAST_MESSAGES.promoCreated;
      showToast(successMessage ?? defaultMessage, 'success', TOAST_DURATION_SHORT_MS);
      return saved;
    } catch (error) {
      const message = getUserErrorMessage(error);
      errorMessage.value = message;
      showToast(message, 'error');
      return null;
    } finally {
      saving.value = false;
    }
  }

  async function savePromotion(input: SavePromotionInput): Promise<PromotionWithTargets | null> {
    return persistPromotion(input);
  }

  async function togglePromotionActive(promotionId: string): Promise<boolean> {
    const target = promotions.value.find((promo) => promo.id === promotionId);
    if (!target) {
      return false;
    }
    const nextIsActive = !target.isActive;
    const saved = await persistPromotion(
      {
        id: target.id,
        name: target.name,
        description: target.description,
        promoType: target.promoType,
        scopeType: target.scopeType,
        minQty: target.minQty,
        buyQty: target.buyQty,
        payQty: target.payQty,
        bundlePriceCents: target.bundlePriceCents,
        discountBps: target.discountBps,
        discountCents: target.discountCents,
        minSubtotalCents: target.minSubtotalCents,
        priority: target.priority,
        isStackable: target.isStackable,
        isAutoApply: target.isAutoApply,
        startsAt: target.startsAt,
        endsAt: target.endsAt,
        isActive: nextIsActive,
        targets: target.targets,
      },
      nextIsActive ? TOAST_MESSAGES.promoActivated : TOAST_MESSAGES.promoDeactivated,
    );
    return saved !== null;
  }

  async function deletePromotion(promotionId: string): Promise<boolean> {
    saving.value = true;
    try {
      const { repos } = getAppServices();
      await repos.promotions.deletePromotion(promotionId);
      promotions.value = await repos.promotions.listPromotions(false);
      showToast(TOAST_MESSAGES.promoDeleted, 'success', TOAST_DURATION_SHORT_MS);
      return true;
    } catch (error) {
      showToast(getUserErrorMessage(error), 'error');
      return false;
    } finally {
      saving.value = false;
    }
  }

  function reset(): void {
    promotions.value = [];
    loaded.value = false;
    loading.value = false;
    saving.value = false;
    errorMessage.value = null;
  }

  return {
    promotions,
    loaded,
    loading,
    saving,
    errorMessage,
    activePromotions,
    manualPromotions,
    loadPromotions,
    savePromotion,
    togglePromotionActive,
    deletePromotion,
    reset,
  };
});
