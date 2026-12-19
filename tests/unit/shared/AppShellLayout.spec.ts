import { mount } from '@vue/test-utils';
import { createMemoryHistory, createRouter } from 'vue-router';
import { afterEach, describe, expect, it } from 'vitest';
import { routes } from '@/router';
import AppShellLayout from '@/shared/components/AppShellLayout.vue';

function createTestRouter() {
  return createRouter({
    history: createMemoryHistory(),
    routes,
  });
}

describe('AppShellLayout — navegación adaptativa y logotipo oficial', () => {
  const wrappers: Array<ReturnType<typeof mount>> = [];

  afterEach(() => {
    while (wrappers.length > 0) {
      wrappers.pop()?.unmount();
    }
  });

  it('muestra 5 destinos en Bottom Tab Bar móvil, 6 en Navigation Rail tableta y emite toggle-theme', async () => {
    const router = createTestRouter();
    await router.push('/partners');
    await router.isReady();

    const wrapper = mount(AppShellLayout, {
      props: {
        isDemoMode: true,
        activeTitle: 'Aliados',
        isDark: false,
        lowStockDefault: 4,
        appEnv: 'demo',
      },
      slots: { default: '<p>Contenido activo</p>' },
      global: { plugins: [router] },
    });
    wrappers.push(wrapper);

    expect(wrapper.text()).toContain('MODO DEMO — Datos ficticios');
    expect(wrapper.findAll('nav[aria-label="Navegación principal"] a')).toHaveLength(5);
    const railLinks = wrapper.findAll('nav[aria-label="Navegación lateral"] a');
    expect(railLinks).toHaveLength(6);
    expect(railLinks.some((link) => link.attributes('href') === '/partners')).toBe(true);
    expect(wrapper.findAll('img[alt="Lector Pobre"]')).toHaveLength(2);

    await wrapper.get('button[aria-label="Cambiar a modo oscuro"]').trigger('click');
    expect(wrapper.emitted('toggle-theme')).toHaveLength(1);
  });
});
