/**
 * @file index.ts
 * @description Enrutador principal del shell POS con las 7 secciones operativas (`/pos`,
 * `/inventory`, `/promotions`, `/partners`, `/sessions`, `/csv-sync`, `/settings`).
 * @satisfies RC-01, RNF-01, RF-32
 */
import { defineComponent, h } from 'vue';
import { type RouteRecordRaw, createRouter, createWebHistory } from 'vue-router';
import { NAV_DESTINATIONS } from '@/shared/utils/navDestinations';

const MODULE_DESCRIPTIONS: Readonly<Record<string, string>> = {
  '/pos': 'Selector visual y multi-ticket listos para conectarse en la siguiente subfase.',
  '/inventory': 'Gestión de inventario, variantes, entradas y existencias locales.',
  '/promotions': 'Reglas promocionales locales, paquetes y combos del punto de venta.',
  '/partners': 'Remisiones en consignación, confirmar compra y liquidaciones independientes.',
  '/sessions': 'Apertura de bazar, cortes de caja, arqueo y archivo histórico de 60 días.',
  '/csv-sync':
    'Importa listas de productos y exporta existencias para la tienda web o PDF sin internet.',
  '/settings': 'Comisiones de pago, datos de transferencia, respaldo local y Modo Demo.',
};

function createModulePlaceholder(title: string, description: string) {
  return defineComponent({
    name: `Placeholder${title.replaceAll(/\s+/g, '')}`,
    setup() {
      return () =>
        h(
          'section',
          {
            class: 'rounded-2xl border border-border-subtle/50 bg-surface-elevated p-5 text-ink',
            'aria-label': title,
          },
          [
            h('h2', { class: 'font-display text-lg font-bold' }, title),
            h('p', { class: 'mt-1 text-sm text-ink-muted' }, description),
          ],
        );
    },
  });
}

function resolveRouteComponent(path: string, label: string) {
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
  return createModulePlaceholder(label, MODULE_DESCRIPTIONS[path] ?? label);
}

const moduleRoutes: RouteRecordRaw[] = NAV_DESTINATIONS.map((destination) => ({
  path: destination.to,
  name: destination.to.slice(1),
  component: resolveRouteComponent(destination.to, destination.label),
  meta: { title: destination.label },
}));

export const routes: RouteRecordRaw[] = [
  { path: '/', redirect: '/pos' },
  ...moduleRoutes,
  { path: '/pos/promotions', redirect: '/promotions' },
];

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes,
});

export default router;
