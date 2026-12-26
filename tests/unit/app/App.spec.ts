/**
 * @file Pruebas unitarias de renderizado real para el shell raíz App.vue.
 * @satisfies RC-01, RC-07, RNF-05, RNF-09
 */
import { flushPromises, mount } from '@vue/test-utils';
import { createPinia } from 'pinia';
import { createMemoryHistory, createRouter } from 'vue-router';
import { afterEach, describe, expect, it } from 'vitest';
import App from '@/App.vue';
import { resetAppServices, setAppServices } from '@/platform/appServices';
import { routes } from '@/router';
import { clearOverlayStack, registerOverlayCloser } from '@/shared/composables/useModalStack';
import { resetOnboardingGuideState } from '@/shared/composables/useOnboardingGuide';
import { resetThemeState } from '@/shared/composables/useTheme';
import {
  CURRENT_ONBOARDING_GUIDE_VERSION,
  ONBOARDING_SEEN_VERSION_PREF_KEY,
} from '@/shared/utils/onboardingGuideSteps';
import { setupPosTestServices } from '../../factories/posTestAppServices';

function createTestRouter() {
  return createRouter({
    history: createMemoryHistory(),
    routes,
  });
}

describe('App.vue — shell adaptativo, redirección /pos y Modo Demo', () => {
  const wrappers: Array<ReturnType<typeof mount>> = [];

  afterEach(() => {
    while (wrappers.length > 0) {
      wrappers.pop()?.unmount();
    }
    resetThemeState();
    resetOnboardingGuideState();
    clearOverlayStack();
  });

  it('redirige "/" a "/pos", muestra encabezado con logotipo oficial y oculta banner demo por defecto', async () => {
    const router = createTestRouter();
    await router.push('/');
    await router.isReady();

    const wrapper = mount(App, {
      global: { plugins: [router, createPinia()] },
    });
    wrappers.push(wrapper);

    expect(router.currentRoute.value.path).toBe('/pos');
    expect(wrapper.text()).toContain('LectorPobre POS');
    expect(wrapper.text()).toContain('Punto de venta');
    expect(wrapper.text()).not.toContain('MODO DEMO — Datos ficticios');
    expect(wrapper.find('img[alt="Lector Pobre"]').exists()).toBe(true);
    expect(wrapper.get('header').classes()).toContain('pt-safe-header');
  });

  it('muestra banner fijo de Modo Demo cuando VITE_FORCE_DEMO_MODE está activo', async () => {
    const router = createTestRouter();
    await router.push('/settings');
    await router.isReady();

    const wrapper = mount(App, {
      props: {
        envSource: {
          VITE_APP_ENV: 'demo',
          VITE_FORCE_DEMO_MODE: 'true',
          VITE_LOW_STOCK_DEFAULT: '5',
        },
      },
      global: { plugins: [router, createPinia()] },
    });
    wrappers.push(wrapper);

    const demoBanner = wrapper.get('output');
    expect(demoBanner.text()).toBe('MODO DEMO — Datos ficticios');
    expect(demoBanner.classes()).toContain('pt-safe-banner');
    expect(wrapper.get('header').classes()).not.toContain('pt-safe-header');
    expect(wrapper.text()).toContain('Entorno: demo');
    expect(wrapper.text()).not.toContain('Mínimo de piezas:');

    // Conmutar tema Claro/Oscuro desde el shell
    await wrapper.get('button[aria-label="Cambiar a modo oscuro"]').trigger('click');
    expect(document.documentElement.classList.contains('dark')).toBe(true);

    // Verifica que la pila modal limpia estado al usarse
    let closed = false;
    registerOverlayCloser(() => {
      closed = true;
    });
    clearOverlayStack();
    expect(closed).toBe(false);
  });

  it('reacciona en vivo al cambio de modo de base de datos mediante subscribeAppServices y maneja botón Atrás', async () => {
    const ctx = await setupPosTestServices();
    try {
      const backHolder: { handler: (() => boolean | Promise<boolean>) | null } = {
        handler: null,
      };
      ctx.services.appLifecycle.onBackButton = (handler) => {
        backHolder.handler = handler;
        return Promise.resolve(() => undefined);
      };
      await ctx.services.preferences.set(
        ONBOARDING_SEEN_VERSION_PREF_KEY,
        CURRENT_ONBOARDING_GUIDE_VERSION,
      );
      const router = createTestRouter();
      await router.push('/settings');
      await router.isReady();

      const wrapper = mount(App, {
        global: { plugins: [router, createPinia()] },
      });
      wrappers.push(wrapper);
      await flushPromises();

      expect(wrapper.text()).not.toContain('MODO DEMO — Datos ficticios');
      setAppServices({ ...ctx.services, dbMode: 'demo' });
      await flushPromises();
      expect(wrapper.get('output').text()).toBe('MODO DEMO — Datos ficticios');

      // Botón Atrás cierra overlay superior primero, luego regresa a /pos y finalmente cede al sistema
      let closedByBack = false;
      registerOverlayCloser(() => {
        closedByBack = true;
      });
      expect(await backHolder.handler?.()).toBe(true);
      expect(closedByBack).toBe(true);
      expect(router.currentRoute.value.path).toBe('/settings');

      expect(await backHolder.handler?.()).toBe(true);
      await flushPromises();
      expect(router.currentRoute.value.path).toBe('/pos');

      expect(await backHolder.handler?.()).toBe(false);

      // Cierre reactivo en unmount
      wrapper.unmount();
      wrappers.pop();
    } finally {
      resetAppServices();
      await ctx.cleanup();
    }
  });

  it('abre automáticamente la guía rápida en primera apertura y persiste su omisión', async () => {
    const ctx = await setupPosTestServices();
    try {
      const router = createTestRouter();
      await router.push('/pos');
      await router.isReady();

      const wrapper = mount(App, {
        global: { plugins: [router, createPinia()] },
      });
      wrappers.push(wrapper);
      await flushPromises();

      expect(wrapper.text()).toContain('Guía rápida');
      expect(wrapper.text()).toContain('Cómo funciona el día a día');

      await wrapper.findAll('button').find((b) => b.text().trim() === 'Omitir')?.trigger('click');
      await flushPromises();

      expect(await ctx.services.preferences.get(ONBOARDING_SEEN_VERSION_PREF_KEY)).toBe(
        CURRENT_ONBOARDING_GUIDE_VERSION,
      );
      expect(wrapper.text()).not.toContain('Cómo funciona el día a día');
    } finally {
      resetAppServices();
      await ctx.cleanup();
    }
  });
});
