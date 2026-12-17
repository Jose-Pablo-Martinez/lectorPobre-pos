/**
 * @file Pruebas unitarias de renderizado real para el shell raíz App.vue.
 * @satisfies RC-07, RNF-05
 */
import { mount } from '@vue/test-utils';
import { createMemoryHistory, createRouter } from 'vue-router';
import { afterEach, describe, expect, it } from 'vitest';
import App from '@/App.vue';
import { routes } from '@/router';

function createTestRouter() {
  return createRouter({
    history: createMemoryHistory(),
    routes,
  });
}

describe('App.vue — shell mínimo compilable', () => {
  const wrappers: Array<ReturnType<typeof mount>> = [];

  afterEach(() => {
    while (wrappers.length > 0) {
      wrappers.pop()?.unmount();
    }
  });

  it('renderiza encabezado POS, ruta inicial y oculta banner demo por defecto', async () => {
    // Arrange
    const router = createTestRouter();
    await router.push('/');
    await router.isReady();

    // Act
    const wrapper = mount(App, {
      global: {
        plugins: [router],
      },
    });
    wrappers.push(wrapper);

    // Assert
    expect(wrapper.text()).toContain('LectorPobre POS');
    expect(wrapper.text()).toContain('Base técnica lista');
    expect(wrapper.text()).not.toContain('MODO DEMO — Datos ficticios');
    expect(wrapper.get('header').classes()).toContain('pt-safe-header');
  });

  it('muestra banner fijo de Modo Demo cuando VITE_FORCE_DEMO_MODE está activo', async () => {
    // Arrange
    const router = createTestRouter();
    await router.push('/');
    await router.isReady();

    // Act
    const wrapper = mount(App, {
      props: {
        envSource: {
          VITE_APP_ENV: 'demo',
          VITE_FORCE_DEMO_MODE: 'true',
          VITE_LOW_STOCK_DEFAULT: '5',
        },
      },
      global: {
        plugins: [router],
      },
    });
    wrappers.push(wrapper);

    // Assert
    const demoBanner = wrapper.get('output');
    expect(demoBanner.text()).toBe('MODO DEMO — Datos ficticios');
    expect(demoBanner.classes()).toContain('pt-safe-banner');
    expect(wrapper.get('header').classes()).not.toContain('pt-safe-header');
    expect(wrapper.text()).toContain('Entorno: demo');
    expect(wrapper.text()).toContain('Stock mínimo: 5');
  });
});
