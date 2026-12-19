/**
 * @file index.ts
 * @description Enrutador principal del shell POS con las 6 secciones operativas (`/pos`,
 * `/inventory`, `/partners`, `/sessions`, `/csv-sync`, `/settings`).
 * @satisfies RC-01, RNF-01
 */
import { defineComponent, h } from 'vue';
import { type RouteRecordRaw, createRouter, createWebHistory } from 'vue-router';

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

export const routes: RouteRecordRaw[] = [
  {
    path: '/',
    redirect: '/pos',
  },
  {
    path: '/pos',
    name: 'pos',
    component: createModulePlaceholder(
      'Punto de venta',
      'Selector visual y multi-ticket listos para conectarse en la siguiente subfase.',
    ),
    meta: { title: 'Punto de venta' },
  },
  {
    path: '/inventory',
    name: 'inventory',
    component: createModulePlaceholder(
      'Catálogo',
      'Gestión de inventario, variantes, entradas y existencias locales.',
    ),
    meta: { title: 'Catálogo' },
  },
  {
    path: '/partners',
    name: 'partners',
    component: createModulePlaceholder(
      'Aliados',
      'Remisiones en consignación, compras en firme y liquidaciones independientes.',
    ),
    meta: { title: 'Aliados' },
  },
  {
    path: '/sessions',
    name: 'sessions',
    component: createModulePlaceholder(
      'Sesiones',
      'Apertura de bazar, cortes de caja, arqueo y archivo histórico de 60 días.',
    ),
    meta: { title: 'Sesiones' },
  },
  {
    path: '/csv-sync',
    name: 'csv-sync',
    component: createModulePlaceholder(
      'Importar y exportar',
      'Importa listas de productos y exporta existencias para la tienda web o PDF sin internet.',
    ),
    meta: { title: 'Importar y exportar' },
  },
  {
    path: '/settings',
    name: 'settings',
    component: createModulePlaceholder(
      'Ajustes',
      'Comisiones de pago, datos de transferencia, respaldo local y Modo Demo.',
    ),
    meta: { title: 'Ajustes' },
  },
];

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes,
});

export default router;
