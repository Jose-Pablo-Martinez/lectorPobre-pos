import { mount } from '@vue/test-utils';
import { type RouteRecordRaw, createMemoryHistory, createRouter } from 'vue-router';
import { afterEach, describe, expect, it } from 'vitest';
import { routes } from '@/router';
import AppShellLayout from '@/shared/components/AppShellLayout.vue';
import { clearOverlayStack, closeTopOverlay } from '@/shared/composables/useModalStack';

const EMPTY_VIEW = { template: '<div />' };

function createTestRouter() {
  const shellRoutes: RouteRecordRaw[] = routes.map((route) =>
    route.path === '/pos'
      ? { path: route.path, name: route.name, meta: route.meta, component: EMPTY_VIEW }
      : route,
  );
  return createRouter({
    history: createMemoryHistory(),
    routes: shellRoutes,
  });
}

function setViewportSize(width: number, height: number): void {
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: width });
  Object.defineProperty(window, 'innerHeight', { configurable: true, value: height });
  window.dispatchEvent(new Event('resize'));
}

describe('AppShellLayout — navegación adaptativa MD3 (vertical, horizontal y tableta)', () => {
  const wrappers: Array<ReturnType<typeof mount>> = [];
  const originalWidth = window.innerWidth;
  const originalHeight = window.innerHeight;

  afterEach(() => {
    while (wrappers.length > 0) {
      wrappers.pop()?.unmount();
    }
    clearOverlayStack();
    setViewportSize(originalWidth, originalHeight);
  });

  it('en celular vertical muestra 4 tabs fijos + botón Menú (sin Tag en header) abriendo AppNavDrawer', async () => {
    setViewportSize(360, 800);
    const router = createTestRouter();
    await router.push('/pos');
    await router.isReady();

    const wrapper = mount(AppShellLayout, {
      props: { activeTitle: 'Punto de venta', isDark: false, appEnv: 'test' },
      global: { plugins: [router] },
    });
    wrappers.push(wrapper);

    const tabLinks = wrapper.findAll('nav[aria-label="Navegación principal"] a');
    expect(tabLinks).toHaveLength(4);
    const tabLabels = tabLinks.map((link) => link.text());
    expect(tabLabels).toEqual(['Ventas', 'Catálogo', 'Promos', 'Sesiones']);
    expect(wrapper.find('header a[aria-label="Promociones"]').exists()).toBe(false);
    expect(wrapper.find('nav[aria-label="Navegación principal"] a[aria-label="Promociones"]').exists()).toBe(true);
    expect(wrapper.find('nav[aria-label="Navegación lateral"]').exists()).toBe(false);
    expect(wrapper.find('button[aria-label="Ocultar menú de navegación"]').exists()).toBe(false);
    expect(wrapper.find('img[alt="Lector Pobre"]').exists()).toBe(true);

    const menuButton = wrapper.get('nav[aria-label="Navegación principal"] button[aria-label="Abrir menú de navegación"]');
    expect(menuButton.text()).toBe('Menú');
    await menuButton.trigger('click');
    const drawer = wrapper.get('dialog');
    expect(drawer.findAll('nav[aria-label="Menú de secciones"] a')).toHaveLength(7);
    await wrapper.get('button[aria-label="Cerrar menú de navegación"]').trigger('click');
    expect(wrapper.find('dialog').exists()).toBe(false);

    // Al navegar a un módulo dentro de Menú (ej. /settings), el botón Menú se resalta
    await router.push('/settings');
    await wrapper.vm.$nextTick();
    expect(
      wrapper
        .get('nav[aria-label="Navegación principal"] button[aria-label="Abrir menú de navegación"]')
        .classes(),
    ).toContain('bg-brand-primary');

    const themeButton = wrapper.get('button[aria-label="Cambiar a modo oscuro"]');
    expect(themeButton.attributes('title')).toBe('Cambiar a modo oscuro');
    expect(themeButton.classes()).toContain('rounded-lg');
    expect(themeButton.classes()).toContain('shadow-hard-sm');
    await themeButton.trigger('click');
    expect(wrapper.emitted('toggle-theme')).toHaveLength(1);
  });

  it('en celular horizontal oculta el riel y abre AppNavDrawer con 6 destinos y soporte botón Atrás', async () => {
    setViewportSize(800, 360);
    const router = createTestRouter();
    await router.push('/inventory');
    await router.isReady();

    const wrapper = mount(AppShellLayout, {
      props: { isDemoMode: true, activeTitle: 'Inventario', isDark: true, appEnv: 'demo' },
      global: { plugins: [router] },
    });
    wrappers.push(wrapper);

    expect(wrapper.text()).toContain('MODO DEMO — Datos ficticios');
    const darkThemeButton = wrapper.get('button[aria-label="Cambiar a modo claro"]');
    expect(darkThemeButton.attributes('title')).toBe('Cambiar a modo claro');
    expect(darkThemeButton.find('svg').classes()).toContain('text-status-warn');
    expect(wrapper.find('nav[aria-label="Navegación principal"]').exists()).toBe(false);
    expect(wrapper.find('nav[aria-label="Navegación lateral"]').exists()).toBe(false);

    const openBtn = wrapper.get('button[aria-label="Abrir menú de navegación"]');
    expect(openBtn.classes()).toContain('shadow-hard-sm');
    await openBtn.trigger('click');
    const drawer = wrapper.get('dialog');
    expect(drawer.text()).toContain('Menú');
    expect(drawer.text()).not.toContain('Navegación');
    const drawerLinks = drawer.findAll('nav[aria-label="Menú de secciones"] a');
    expect(drawerLinks).toHaveLength(7);
    expect(drawerLinks.map((link) => link.text())).toEqual([
      'Ventas',
      'Catálogo',
      'Promos',
      'Aliados',
      'Sesiones',
      'Archivos',
      'Ajustes',
    ]);
    expect(drawerLinks.map((link) => link.text())).not.toContain('Importar y exportar');
    expect(drawerLinks.map((link) => link.text())).not.toContain('Punto de venta');
    expect(drawerLinks.map((link) => link.text())).not.toContain('Promociones');
    const overlay = wrapper.get('div.fixed.inset-0');
    expect(overlay.classes()).toContain('overscroll-contain');
    const scrim = wrapper.get('button.fixed.inset-0');
    expect(scrim.classes()).toContain('bg-scrim/55');
    expect(scrim.classes()).toContain('dark:bg-scrim/75');
    expect(scrim.classes()).not.toContain('bg-ink/50');

    // El botón físico Atrás cierra el drawer antes de navegar fuera
    expect(closeTopOverlay()).toBe(true);
    await wrapper.vm.$nextTick();
    expect(wrapper.find('dialog').exists()).toBe(false);
  });

  it('en tableta XPPen muestra Navigation Rail de 6 destinos y permite colapsarlo/expandirlo', async () => {
    setViewportSize(1024, 768);
    const router = createTestRouter();
    await router.push('/partners');
    await router.isReady();

    const wrapper = mount(AppShellLayout, {
      props: { activeTitle: 'Aliados', lowStockDefault: 4, appEnv: 'test' },
      global: { plugins: [router] },
    });
    wrappers.push(wrapper);

    const railLinks = wrapper.findAll('nav[aria-label="Navegación lateral"] a');
    expect(railLinks).toHaveLength(7);
    expect(railLinks.some((link) => link.attributes('href') === '/promotions')).toBe(true);
    expect(railLinks.some((link) => link.attributes('href') === '/partners')).toBe(true);
    expect(wrapper.text()).toContain('Mínimo de piezas: 4');
    expect(wrapper.text()).not.toContain('Stock mínimo:');
    expect(wrapper.get('main').classes()).toContain('max-w-[1600px]');

    const toggleButton = wrapper.get('button[aria-label="Ocultar menú de navegación"]');
    expect(toggleButton.classes()).toContain('shadow-hard-sm');
    expect(toggleButton.attributes('aria-expanded')).toBe('true');
    await toggleButton.trigger('click');
    expect(wrapper.find('nav[aria-label="Navegación lateral"]').exists()).toBe(false);

    const reopenButton = wrapper.get('button[aria-label="Mostrar menú de navegación"]');
    expect(reopenButton.attributes('aria-expanded')).toBe('false');
    await reopenButton.trigger('click');
    expect(wrapper.find('nav[aria-label="Navegación lateral"]').exists()).toBe(true);
  });

  it('oculta la etiqueta "Entorno" en el encabezado cuando appEnv es production', async () => {
    setViewportSize(360, 800);
    const router = createTestRouter();
    await router.push('/pos');
    await router.isReady();

    const wrapper = mount(AppShellLayout, {
      props: { activeTitle: 'Punto de venta', isDark: false, appEnv: 'production' },
      global: { plugins: [router] },
    });
    wrappers.push(wrapper);

    expect(wrapper.text()).toContain('Punto de venta');
    expect(wrapper.text()).not.toContain('Entorno:');
    expect(wrapper.text()).not.toContain('production');
  });
});
