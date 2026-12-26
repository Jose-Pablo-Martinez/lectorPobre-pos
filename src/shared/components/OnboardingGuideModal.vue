<script setup lang="ts">
/**
 * @file OnboardingGuideModal.vue
 * @description Modal autocontenido de guía rápida por pasos sobre `BottomSheet.vue`
 * con navegación no lineal, salto directo a módulos (cerrando `<dialog>` antes de navegar),
 * omisión y opción persistente para desactivar la apertura automática.
 * @satisfies RC-01, RC-02
 */
import { ArrowUpRight, Check, ChevronLeft, ChevronRight, Info } from '@lucide/vue';
import { computed, nextTick } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useOnboardingGuide } from '@/shared/composables/useOnboardingGuide';
import { useViewportLayout } from '@/shared/composables/useViewportLayout';
import { ONBOARDING_GUIDE_STEPS } from '@/shared/utils/onboardingGuideSteps';
import BottomSheet from './BottomSheet.vue';
import OnboardingGuideStepNav from './OnboardingGuideStepNav.vue';
import TouchButton from './TouchButton.vue';
import TouchSwitch from './TouchSwitch.vue';

const route = useRoute();
const router = useRouter();
const { isCompactHeight } = useViewportLayout();
const {
  isGuideOpen,
  activeStepIndex,
  activeStep,
  isGuideDisabled,
  isFirstStep,
  isLastStep,
  totalSteps,
  goToStep,
  nextStep,
  previousStep,
  completeOrSkipGuide,
  setGuideDisabled,
} = useOnboardingGuide();

const stepCounterText = computed(
  () => `Paso ${activeStepIndex.value + 1} de ${totalSteps} · Recorrido por módulos`,
);

async function handleDismiss(): Promise<void> {
  await completeOrSkipGuide();
}

async function handleToggleDisabled(disabled: boolean): Promise<void> {
  await setGuideDisabled(disabled);
}

async function handleNavigateToModule(): Promise<void> {
  const targetRoute = activeStep.value.route;
  if (!targetRoute) {
    return;
  }
  await completeOrSkipGuide();
  await nextTick();
  if (route.path !== targetRoute) {
    await router.push(targetRoute);
  }
}
</script>

<template>
  <BottomSheet
    :open="isGuideOpen"
    title="Guía rápida"
    :description="stepCounterText"
    close-label="Cerrar guía rápida"
    placement="center"
    max-width="xl"
    @close="handleDismiss"
  >
    <div class="grid grid-cols-1 gap-4 md:grid-cols-[212px_minmax(0,1fr)] md:items-start">
      <OnboardingGuideStepNav
        :steps="ONBOARDING_GUIDE_STEPS"
        :active-index="activeStepIndex"
        @select="goToStep"
      />

      <article
        class="flex min-w-0 flex-col gap-3 rounded-xl border border-border-subtle/60 bg-surface-input/55 p-4"
      >
        <div class="flex items-start gap-3">
          <div
            aria-hidden="true"
            class="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border-[1.5px] border-brand-primary/40 bg-brand-primary/15 text-brand-primary"
          >
            <component :is="activeStep.icon" class="h-5 w-5" />
          </div>
          <div class="min-w-0 flex-1">
            <p class="text-xs font-bold tabular-nums text-brand-primary">
              Paso {{ activeStepIndex + 1 }} de {{ totalSteps }}
            </p>
            <h3 class="mt-0.5 font-display text-lg font-bold leading-snug text-ink">
              {{ activeStep.title }}
            </h3>
          </div>
        </div>

        <p class="text-sm leading-relaxed text-ink">
          {{ activeStep.summary }}
        </p>

        <ul class="m-0 flex list-none flex-col gap-2 p-0">
          <li
            v-for="item in activeStep.highlights"
            :key="item"
            class="flex items-start gap-2 text-sm leading-snug text-ink"
          >
            <Check class="mt-0.5 h-4 w-4 shrink-0 text-status-ok" aria-hidden="true" />
            <span>{{ item }}</span>
          </li>
        </ul>

        <div
          class="flex items-start gap-2 rounded-lg border border-border-subtle/50 bg-surface-elevated px-3 py-2.5 text-xs leading-relaxed text-ink-muted"
        >
          <Info class="mt-0.5 h-4 w-4 shrink-0 text-brand-primary" aria-hidden="true" />
          <span>{{ activeStep.tip }}</span>
        </div>

        <TouchButton
          v-if="activeStep.route !== null && activeStep.routeLabel !== null"
          type="button"
          variant="secondary"
          class="self-start"
          @click="handleNavigateToModule"
        >
          <span>{{ activeStep.routeLabel }}</span>
          <ArrowUpRight class="h-4 w-4 shrink-0" aria-hidden="true" />
        </TouchButton>
      </article>
    </div>

    <template #footer>
      <div class="flex flex-col gap-3">
        <TouchSwitch
          :model-value="isGuideDisabled"
          label="No volver a mostrar automáticamente"
          :description="isCompactHeight ? undefined : 'La guía seguirá disponible en Ajustes.'"
          @update:model-value="handleToggleDisabled"
        />

        <div class="flex flex-wrap items-center justify-between gap-2">
          <TouchButton type="button" variant="ghost" @click="handleDismiss">
            Omitir
          </TouchButton>

          <div class="flex items-center gap-2">
            <TouchButton
              v-if="!isFirstStep"
              type="button"
              variant="secondary"
              @click="previousStep"
            >
              <ChevronLeft class="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Anterior</span>
            </TouchButton>

            <TouchButton
              v-if="!isLastStep"
              type="button"
              variant="primary"
              @click="nextStep"
            >
              <span>Siguiente</span>
              <ChevronRight class="h-4 w-4 shrink-0" aria-hidden="true" />
            </TouchButton>

            <TouchButton v-else type="button" variant="primary" @click="handleDismiss">
              Empezar
            </TouchButton>
          </div>
        </div>
      </div>
    </template>
  </BottomSheet>
</template>
