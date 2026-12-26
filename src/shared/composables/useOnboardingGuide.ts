/**
 * @file useOnboardingGuide.ts
 * @description Composable singleton para el estado y la persistencia de la guía rápida inicial
 * usando `IPreferencesAdapter` con dos claves independientes (`onboarding_seen_version` y
 * `onboarding_disabled`) que sobreviven a Modo Demo, respaldos `.db` y actualizaciones de `.apk`.
 * @satisfies RC-01, RC-02, RNF-10
 */
import { computed, ref } from 'vue';
import type { IPreferencesAdapter } from '@/core/ports';
import {
  CURRENT_ONBOARDING_GUIDE_VERSION,
  ONBOARDING_DISABLED_PREF_KEY,
  ONBOARDING_GUIDE_STEPS,
  ONBOARDING_SEEN_VERSION_PREF_KEY,
} from '@/shared/utils/onboardingGuideSteps';

/** Dependencias inyectables opcionales para persistir preferencias. */
export interface UseOnboardingGuideDeps {
  readonly preferences?: IPreferencesAdapter;
}

const isGuideOpen = ref(false);
const activeStepIndex = ref(0);
const isGuideDisabled = ref(false);
const seenVersion = ref<string | null>(null);
const hasInitialized = ref(false);
let activePreferences: IPreferencesAdapter | null = null;

function clampStepIndex(index: number): number {
  const maxIndex = Math.max(0, ONBOARDING_GUIDE_STEPS.length - 1);
  if (index < 0) {
    return 0;
  }
  return Math.min(index, maxIndex);
}

function resolvePreferences(
  override?: IPreferencesAdapter,
  depPrefs?: IPreferencesAdapter,
): IPreferencesAdapter | null {
  return override ?? depPrefs ?? activePreferences;
}

async function syncFromPreferences(prefs: IPreferencesAdapter): Promise<void> {
  const [savedVersion, savedDisabled] = await Promise.all([
    prefs.get(ONBOARDING_SEEN_VERSION_PREF_KEY),
    prefs.get(ONBOARDING_DISABLED_PREF_KEY),
  ]);
  seenVersion.value = savedVersion;
  isGuideDisabled.value = savedDisabled === 'true';
  hasInitialized.value = true;
}

/** Reinicia el estado reactivo compartido de la guía rápida (uso exclusivo en pruebas). */
export function resetOnboardingGuideState(): void {
  isGuideOpen.value = false;
  activeStepIndex.value = 0;
  isGuideDisabled.value = false;
  seenVersion.value = null;
  hasInitialized.value = false;
  activePreferences = null;
}

/**
 * Controla apertura, navegación no lineal y persistencia de la guía rápida de primera apertura.
 *
 * @param deps - Adaptador opcional de preferencias del dispositivo.
 * @returns Estado reactivo y acciones para inicializar, navegar, omitir o desactivar la guía.
 * @satisfies RC-01, RC-02, RNF-10
 */
export function useOnboardingGuide(deps: UseOnboardingGuideDeps = {}) {
  const isAutoShowEnabled = computed(() => !isGuideDisabled.value);
  const activeStep = computed(
    () => ONBOARDING_GUIDE_STEPS[activeStepIndex.value] ?? ONBOARDING_GUIDE_STEPS[0]!,
  );
  const isFirstStep = computed(() => activeStepIndex.value <= 0);
  const isLastStep = computed(() => activeStepIndex.value >= ONBOARDING_GUIDE_STEPS.length - 1);
  const totalSteps = ONBOARDING_GUIDE_STEPS.length;

  async function initOnboardingGuide(preferences?: IPreferencesAdapter): Promise<void> {
    const prefs = resolvePreferences(preferences, deps.preferences);
    if (!prefs) {
      hasInitialized.value = true;
      return;
    }
    activePreferences = prefs;
    await syncFromPreferences(prefs);
    if (!isGuideDisabled.value && seenVersion.value !== CURRENT_ONBOARDING_GUIDE_VERSION) {
      activeStepIndex.value = 0;
      isGuideOpen.value = true;
    }
  }

  async function loadGuidePreferences(preferences?: IPreferencesAdapter): Promise<void> {
    const prefs = resolvePreferences(preferences, deps.preferences);
    if (!prefs) {
      return;
    }
    activePreferences = prefs;
    await syncFromPreferences(prefs);
  }

  function openGuide(stepIndex = 0): void {
    activeStepIndex.value = clampStepIndex(stepIndex);
    isGuideOpen.value = true;
  }

  function goToStep(index: number): void {
    activeStepIndex.value = clampStepIndex(index);
  }

  function nextStep(): void {
    goToStep(activeStepIndex.value + 1);
  }

  function previousStep(): void {
    goToStep(activeStepIndex.value - 1);
  }

  async function completeOrSkipGuide(preferences?: IPreferencesAdapter): Promise<void> {
    isGuideOpen.value = false;
    seenVersion.value = CURRENT_ONBOARDING_GUIDE_VERSION;
    const prefs = resolvePreferences(preferences, deps.preferences);
    if (prefs) {
      await prefs.set(ONBOARDING_SEEN_VERSION_PREF_KEY, CURRENT_ONBOARDING_GUIDE_VERSION);
    }
  }

  async function setGuideDisabled(
    disabled: boolean,
    preferences?: IPreferencesAdapter,
  ): Promise<void> {
    isGuideDisabled.value = disabled;
    const prefs = resolvePreferences(preferences, deps.preferences);
    if (prefs) {
      await prefs.set(ONBOARDING_DISABLED_PREF_KEY, disabled ? 'true' : 'false');
    }
  }

  return {
    isGuideOpen,
    activeStepIndex,
    activeStep,
    isGuideDisabled,
    isAutoShowEnabled,
    seenVersion,
    hasInitialized,
    isFirstStep,
    isLastStep,
    totalSteps,
    initOnboardingGuide,
    loadGuidePreferences,
    openGuide,
    goToStep,
    nextStep,
    previousStep,
    completeOrSkipGuide,
    setGuideDisabled,
  };
}
