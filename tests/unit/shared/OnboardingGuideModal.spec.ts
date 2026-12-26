/**
 * @file OnboardingGuideModal.spec.ts
 * @description Pruebas unitarias de renderizado e interacción real para `OnboardingGuideModal.vue`
 * y `OnboardingGuideStepNav.vue` (navegación no lineal, accesibilidad, cierre previo a navegar,
 * persistencia de omisión/desactivación y adaptación compacta horizontal).
 * @satisfies RC-01, RC-02
 */
import { flushPromises, mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createMemoryHistory, createRouter } from 'vue-router';
import type { IPreferencesAdapter } from '@/core/ports';
import OnboardingGuideModal from '@/shared/components/OnboardingGuideModal.vue';
import { clearOverlayStack, closeTopOverlay } from '@/shared/composables/useModalStack';
import {
  resetOnboardingGuideState,
  useOnboardingGuide,
} from '@/shared/composables/useOnboardingGuide';
import {
  CURRENT_ONBOARDING_GUIDE_VERSION,
  ONBOARDING_DISABLED_PREF_KEY,
  ONBOARDING_SEEN_VERSION_PREF_KEY,
} from '@/shared/utils/onboardingGuideSteps';

function createMemoryPreferences(): IPreferencesAdapter {
  const store = new Map<string, string>();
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

function createTestRouter() {
  return createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/pos', component: { template: '<div>POS</div>' } },
      { path: '/sessions', component: { template: '<div>Cortes</div>' } },
    ],
  });
}

describe('OnboardingGuideModal.vue — navegación por pasos, accesibilidad y persistencia', () => {
  const originalWidth = window.innerWidth;
  const originalHeight = window.innerHeight;
  const wrappers: Array<ReturnType<typeof mount>> = [];

  function setViewport(width: number, height: number): void {
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: width });
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: height });
    window.dispatchEvent(new Event('resize'));
  }

  beforeEach(() => {
    resetOnboardingGuideState();
    clearOverlayStack();
    setViewport(360, 800);
  });

  afterEach(() => {
    while (wrappers.length > 0) {
      wrappers.pop()?.unmount();
    }
    resetOnboardingGuideState();
    clearOverlayStack();
    setViewport(originalWidth, originalHeight);
  });

  it('permite salto no lineal, avanzar, retroceder y desactivar la apertura automática', async () => {
    const prefs = createMemoryPreferences();
    const router = createTestRouter();
    await router.push('/pos');
    await router.isReady();

    const guide = useOnboardingGuide({ preferences: prefs });
    await guide.initOnboardingGuide();

    const wrapper = mount(OnboardingGuideModal, {
      global: { plugins: [router] },
    });
    wrappers.push(wrapper);
    await flushPromises();

    // 8 pasos con aria-current="step" solo en el paso activo y sin <output>
    const navButtons = wrapper.findAll('nav[aria-label="Pasos de la guía rápida"] button');
    expect(navButtons).toHaveLength(8);
    expect(navButtons[0]?.attributes('aria-current')).toBe('step');
    expect(navButtons[5]?.attributes('aria-current')).toBeUndefined();
    expect(wrapper.find('output').exists()).toBe(false);

    // Salto directo paso 1 -> paso 6 (Cortes)
    await navButtons[5]!.trigger('click');
    await flushPromises();
    expect(wrapper.text()).toContain('Sesiones y cortes');
    expect(navButtons[5]?.attributes('aria-current')).toBe('step');

    // Retroceder con Anterior y avanzar con Siguiente
    await wrapper.findAll('button').find((b) => b.text().includes('Anterior'))?.trigger('click');
    expect(wrapper.text()).toContain('Aliados y terceros');
    await wrapper.findAll('button').find((b) => b.text().includes('Siguiente'))?.trigger('click');
    expect(wrapper.text()).toContain('Sesiones y cortes');

    // Salto al paso 8 reemplaza Siguiente por Empezar
    await navButtons[7]!.trigger('click');
    expect(wrapper.text()).toContain('Ajustes, respaldos y Modo Demo');
    expect(wrapper.findAll('button').some((b) => b.text().trim() === 'Empezar')).toBe(true);

    // Switch de desactivación permanente persiste en preferencias
    await wrapper.get('input[type="checkbox"]').setValue(true);
    await flushPromises();
    expect(await prefs.get(ONBOARDING_DISABLED_PREF_KEY)).toBe('true');
    await wrapper.get('input[type="checkbox"]').setValue(false);
    await flushPromises();
    expect(await prefs.get(ONBOARDING_DISABLED_PREF_KEY)).toBe('false');

    // Empezar cierra el diálogo y persiste versión vista
    await wrapper.findAll('button').find((b) => b.text().trim() === 'Empezar')?.trigger('click');
    await flushPromises();
    expect(guide.isGuideOpen.value).toBe(false);
    expect(await prefs.get(ONBOARDING_SEEN_VERSION_PREF_KEY)).toBe(
      CURRENT_ONBOARDING_GUIDE_VERSION,
    );
  });

  it('cierra el diálogo y libera la pila modal antes de navegar al módulo seleccionado', async () => {
    const prefs = createMemoryPreferences();
    const router = createTestRouter();
    await router.push('/pos');
    await router.isReady();

    const guide = useOnboardingGuide({ preferences: prefs });
    await guide.initOnboardingGuide();

    const wrapper = mount(OnboardingGuideModal, {
      global: { plugins: [router] },
    });
    wrappers.push(wrapper);
    await flushPromises();

    expect(wrapper.find('dialog[open]').exists()).toBe(true);
    const navButtons = wrapper.findAll('nav[aria-label="Pasos de la guía rápida"] button');
    await navButtons[5]!.trigger('click');
    await flushPromises();

    await wrapper
      .findAll('button')
      .find((b) => b.text().includes('Ir a Cortes'))
      ?.trigger('click');
    await flushPromises();

    expect(guide.isGuideOpen.value).toBe(false);
    expect(closeTopOverlay()).toBe(false);
    expect(router.currentRoute.value.path).toBe('/sessions');

    // Reabrir ya dentro de /sessions e ir a Cortes cierra sin error
    guide.openGuide(5);
    await flushPromises();
    await wrapper
      .findAll('button')
      .find((b) => b.text().includes('Ir a Cortes'))
      ?.trigger('click');
    await flushPromises();
    expect(guide.isGuideOpen.value).toBe(false);
    expect(router.currentRoute.value.path).toBe('/sessions');
  });

  it('oculta descripción secundaria del switch en celular horizontal y cierra con Omitir', async () => {
    setViewport(800, 360);
    const prefs = createMemoryPreferences();
    const router = createTestRouter();
    await router.push('/pos');
    await router.isReady();

    const guide = useOnboardingGuide({ preferences: prefs });
    await guide.initOnboardingGuide();

    const wrapper = mount(OnboardingGuideModal, {
      global: { plugins: [router] },
    });
    wrappers.push(wrapper);
    await flushPromises();

    expect(wrapper.text()).not.toContain('La guía seguirá disponible en Ajustes.');

    await wrapper.findAll('button').find((b) => b.text().trim() === 'Omitir')?.trigger('click');
    await flushPromises();
    expect(guide.isGuideOpen.value).toBe(false);
    expect(await prefs.get(ONBOARDING_SEEN_VERSION_PREF_KEY)).toBe(
      CURRENT_ONBOARDING_GUIDE_VERSION,
    );
  });
});
