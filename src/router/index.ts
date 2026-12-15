import { defineComponent, h } from 'vue';
import { createRouter, createWebHistory, type RouteRecordRaw } from 'vue-router';

/**
 * Vista marcador mínima para Fase 1 mientras se implementan los módulos POS en Fase 3.
 * Usa función render directa para no depender del compilador de plantillas en runtime.
 */
const ShellHomePlaceholder = defineComponent({
  name: 'ShellHomePlaceholder',
  setup() {
    return () =>
      h(
        'section',
        {
          class:
            'rounded-2xl border border-border-subtle/40 bg-surface-elevated p-5 text-ink shadow-sm',
          'aria-label': 'Estado inicial del punto de venta',
        },
        [
          h('h2', { class: 'font-display text-lg font-semibold' }, 'Base técnica lista'),
          h(
            'p',
            { class: 'mt-1 text-sm text-ink-muted' },
            'Shell offline-first preparado para los módulos POS e inventario SQLite 3FN.',
          ),
        ],
      );
  },
});

export const routes: RouteRecordRaw[] = [
  {
    path: '/',
    name: 'shell-home',
    component: ShellHomePlaceholder,
  },
];

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes,
});

export default router;
