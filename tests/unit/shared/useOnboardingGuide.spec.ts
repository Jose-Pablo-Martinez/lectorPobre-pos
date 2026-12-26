/**
 * @file useOnboardingGuide.spec.ts
 * @description Pruebas unitarias de `useOnboardingGuide` y del catálogo declarativo
 * `ONBOARDING_GUIDE_STEPS` usando un adaptador `IPreferencesAdapter` real en memoria.
 * @satisfies RC-01, RC-02, RNF-10
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { IPreferencesAdapter } from '@/core/ports';
import {
  resetOnboardingGuideState,
  useOnboardingGuide,
} from '@/shared/composables/useOnboardingGuide';
import {
  CURRENT_ONBOARDING_GUIDE_VERSION,
  ONBOARDING_DISABLED_PREF_KEY,
  ONBOARDING_GUIDE_STEPS,
  ONBOARDING_SEEN_VERSION_PREF_KEY,
  resolveOnboardingNavDestination,
} from '@/shared/utils/onboardingGuideSteps';

function createMemoryPreferences(initial: Record<string, string> = {}): IPreferencesAdapter {
  const store = new Map<string, string>(Object.entries(initial));
  return {
    get: (key: string) => Promise.resolve(store.get(key) ?? null),
    set: (key: string, value: string) => {
      store.set(key, value);
      return Promise.resolve();
    },
    remove: (key: string) => {
      store.delete(key);
      return Promise.resolve();
    },
  };
}

describe('useOnboardingGuide — persistencia de versión, desactivación y navegación', () => {
  beforeEach(() => {
    resetOnboardingGuideState();
  });

  afterEach(() => {
    resetOnboardingGuideState();
  });

  it('expone los 8 pasos declarativos en lenguaje cotidiano, breve y sin emojis', () => {
    expect(ONBOARDING_GUIDE_STEPS).toHaveLength(8);
    expect(ONBOARDING_GUIDE_STEPS[0]?.route).toBeNull();
    expect(ONBOARDING_GUIDE_STEPS.slice(1).every((step) => step.route !== null)).toBe(true);
    expect(ONBOARDING_GUIDE_STEPS.every((step) => step.highlights.length === 2)).toBe(true);

    const serialized = ONBOARDING_GUIDE_STEPS.map((step) =>
      [step.shortTitle, step.title, step.summary, step.routeLabel ?? '', ...step.highlights].join(' '),
    ).join(' ');
    expect(serialized).not.toMatch(/\p{Extended_Pictographic}/u);
    expect(serialized).not.toContain('!');
    expect(serialized).not.toMatch(/\b(?:Toca|Elige|Revisa|Agrega|Verifica|Deseas)\b/);
    expect(serialized).not.toMatch(/SQLite|Kardex|P6\.5-C|Dry-Run|web_sync|UTF-8|ENT-/);
    expect(() => resolveOnboardingNavDestination('/ruta-inexistente')).toThrow(
      'Destino de navegación no encontrado',
    );
  });

  it('abre automáticamente en primera instalación y no reabre tras omitir en la misma versión', async () => {
    const prefs = createMemoryPreferences();
    const guide = useOnboardingGuide({ preferences: prefs });

    await guide.initOnboardingGuide();
    expect(guide.hasInitialized.value).toBe(true);
    expect(guide.isGuideOpen.value).toBe(true);
    expect(guide.activeStepIndex.value).toBe(0);
    expect(guide.isFirstStep.value).toBe(true);
    expect(guide.isLastStep.value).toBe(false);

    await guide.completeOrSkipGuide();
    expect(guide.isGuideOpen.value).toBe(false);
    expect(await prefs.get(ONBOARDING_SEEN_VERSION_PREF_KEY)).toBe(
      CURRENT_ONBOARDING_GUIDE_VERSION,
    );

    resetOnboardingGuideState();
    const reloaded = useOnboardingGuide({ preferences: prefs });
    await reloaded.initOnboardingGuide();
    expect(reloaded.isGuideOpen.value).toBe(false);
  });

  it('reabre automáticamente si cambió la versión vista y la guía no está desactivada', async () => {
    const prefs = createMemoryPreferences({
      [ONBOARDING_SEEN_VERSION_PREF_KEY]: '0',
      [ONBOARDING_DISABLED_PREF_KEY]: 'false',
    });
    const guide = useOnboardingGuide({ preferences: prefs });

    await guide.initOnboardingGuide();
    expect(guide.isGuideOpen.value).toBe(true);
    expect(guide.isAutoShowEnabled.value).toBe(true);
  });

  it('no reabre nunca si onboarding_disabled está en true incluso tras subir versión', async () => {
    const prefs = createMemoryPreferences({
      [ONBOARDING_SEEN_VERSION_PREF_KEY]: '0',
      [ONBOARDING_DISABLED_PREF_KEY]: 'true',
    });
    const guide = useOnboardingGuide({ preferences: prefs });

    await guide.initOnboardingGuide();
    expect(guide.isGuideOpen.value).toBe(false);
    expect(guide.isGuideDisabled.value).toBe(true);
    expect(guide.isAutoShowEnabled.value).toBe(false);

    // Permite reactivar la apertura automática y persistirla
    await guide.setGuideDisabled(false);
    expect(await prefs.get(ONBOARDING_DISABLED_PREF_KEY)).toBe('false');
    expect(guide.isAutoShowEnabled.value).toBe(true);
  });

  it('maneja ausencia de adaptador y loadGuidePreferences sin auto-abrir el modal', async () => {
    const withoutPrefs = useOnboardingGuide();
    await withoutPrefs.initOnboardingGuide();
    expect(withoutPrefs.hasInitialized.value).toBe(true);
    expect(withoutPrefs.isGuideOpen.value).toBe(false);
    await withoutPrefs.loadGuidePreferences();
    await withoutPrefs.completeOrSkipGuide();
    await withoutPrefs.setGuideDisabled(true);
    expect(withoutPrefs.isGuideDisabled.value).toBe(true);

    resetOnboardingGuideState();
    const prefs = createMemoryPreferences({ [ONBOARDING_DISABLED_PREF_KEY]: 'true' });
    const loaded = useOnboardingGuide();
    await loaded.loadGuidePreferences(prefs);
    expect(loaded.isGuideDisabled.value).toBe(true);
    expect(loaded.isGuideOpen.value).toBe(false);
  });

  it('permite apertura manual, salto no lineal y acota límites negativos o mayores al total', () => {
    const guide = useOnboardingGuide();

    guide.openGuide(5);
    expect(guide.isGuideOpen.value).toBe(true);
    expect(guide.activeStepIndex.value).toBe(5);
    expect(guide.activeStep.value.id).toBe('sessions');

    guide.goToStep(-10);
    expect(guide.activeStepIndex.value).toBe(0);
    guide.previousStep();
    expect(guide.activeStepIndex.value).toBe(0);

    guide.nextStep();
    expect(guide.activeStepIndex.value).toBe(1);

    guide.goToStep(99);
    expect(guide.activeStepIndex.value).toBe(guide.totalSteps - 1);
    expect(guide.isLastStep.value).toBe(true);
    guide.nextStep();
    expect(guide.activeStepIndex.value).toBe(guide.totalSteps - 1);
  });
});
