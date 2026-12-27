/**
 * @file index.ts
 * @description Enrutador principal del shell POS con las 7 secciones operativas reales (`/pos`,
 * `/inventory`, `/promotions`, `/partners`, `/sessions`, `/csv-sync`, `/settings`).
 * @satisfies RC-01, RNF-01, RF-32
 */
import {
  type RouteRecordRaw,
  type RouterHistory,
  createRouter,
  createWebHashHistory,
  createWebHistory,
} from 'vue-router';
import { NAV_DESTINATIONS } from '@/shared/utils/navDestinations';

function resolveRouteComponent(path: string) {
  if (path === '/pos') {
    return () => import('@/modules/pos/views/PosView.vue');
  }
  if (path === '/inventory') {
    return () => import('@/modules/inventory/views/InventoryView.vue');
  }
  if (path === '/promotions') {
    return () => import('@/modules/pos/views/PromotionsAdminView.vue');
  }
  if (path === '/partners') {
    return () => import('@/modules/partners/views/PartnersView.vue');
  }
  if (path === '/sessions') {
    return () => import('@/modules/sessions/views/SessionsView.vue');
  }
  if (path === '/csv-sync') {
    return () => import('@/modules/csv-sync/views/CsvSyncView.vue');
  }
  return () => import('@/modules/settings/views/SettingsView.vue');
}

const moduleRoutes: RouteRecordRaw[] = NAV_DESTINATIONS.map((destination) => ({
  path: destination.to,
  name: destination.to.slice(1),
  component: resolveRouteComponent(destination.to),
  meta: { title: destination.label },
}));

export const routes: RouteRecordRaw[] = [
  { path: '/', redirect: '/pos' },
  ...moduleRoutes,
  { path: '/pos/promotions', redirect: '/promotions' },
];

/**
 * Crea el historial de navegación respetando `VITE_ROUTER_MODE=hash` únicamente en compilaciones
 * estáticas sin rewrites SPA (como GitHub Pages) y conservando `history` por defecto.
 * @param routerMode - Modo de enrutador (`hash` u otro valor para history API).
 * @param baseUrl - Ruta base pública de Vite (`import.meta.env.BASE_URL`).
 * @returns Instancia de historial lista para `createRouter`.
 */
export function createAppRouterHistory(
  routerMode: string | undefined = import.meta.env.VITE_ROUTER_MODE,
  baseUrl: string = import.meta.env.BASE_URL,
): RouterHistory {
  if (routerMode?.trim().toLowerCase() === 'hash') {
    return createWebHashHistory(baseUrl);
  }
  return createWebHistory(baseUrl);
}

const router = createRouter({
  history: createAppRouterHistory(),
  routes,
});

export default router;
