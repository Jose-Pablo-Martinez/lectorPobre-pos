/**
 * @file router.spec.ts
 * @description Pruebas unitarias del enrutador principal y la selección opcional de historial hash
 * para despliegues estáticos en GitHub Pages (`VITE_ROUTER_MODE=hash`).
 * @satisfies RC-01, RNF-01, RF-32
 */
import { describe, expect, it } from 'vitest';
import { createAppRouterHistory, routes } from '@/router';

describe('createAppRouterHistory', () => {
  it('usa createWebHistory por defecto cuando VITE_ROUTER_MODE no es hash', () => {
    const defaultHistory = createAppRouterHistory(undefined, '/');
    const explicitHistory = createAppRouterHistory('history', '/app/');

    expect(defaultHistory.createHref('/sessions')).toBe('/sessions');
    expect(explicitHistory.createHref('/sessions')).toBe('/app/sessions');
  });

  it('usa createWebHashHistory cuando routerMode es hash (sin importar mayúsculas ni espacios)', () => {
    const lowerHash = createAppRouterHistory('hash', '/lectorPobre-pos/');
    const paddedHash = createAppRouterHistory(' HASH ', '/lectorPobre-pos/');

    expect(lowerHash.base).toBe('/lectorPobre-pos/#');
    expect(lowerHash.createHref('/sessions')).toBe('#/sessions');
    expect(paddedHash.base).toBe('/lectorPobre-pos/#');
    expect(paddedHash.createHref('/inventory')).toBe('#/inventory');
  });

  it('expone las redirecciones y las 7 rutas operativas del POS', () => {
    const paths = routes.map((route) => route.path);

    expect(paths).toContain('/');
    expect(paths).toContain('/pos/promotions');
    for (const modulePath of [
      '/pos',
      '/inventory',
      '/promotions',
      '/partners',
      '/sessions',
      '/csv-sync',
      '/settings',
    ]) {
      expect(paths).toContain(modulePath);
    }
  });
});
