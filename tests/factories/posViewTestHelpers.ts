/**
 * @file posViewTestHelpers.ts
 * @description Helpers compartidos para pruebas reales de `PosView.vue` sobre SQLite 3FN + Pinia,
 * evitando duplicación entre los specs de flujos móviles/responsivos y tableta/cobro (`< 1 %` CPD).
 * @satisfies RF-06..RF-13, RC-01, RC-02
 */
import { flushPromises, mount } from '@vue/test-utils';
import { createMemoryHistory, createRouter } from 'vue-router';
import PosView from '@/modules/pos/views/PosView.vue';

/** Crea un router de memoria mínimo para probar navegación desde `PosView.vue`. */
export function createPosTestRouter() {
  return createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/pos', component: PosView },
      { path: '/promotions', component: { template: '<div />' } },
      { path: '/pos/promotions', redirect: '/promotions' },
      { path: '/settings', component: { template: '<div />' } },
    ],
  });
}

/** Monta `PosView.vue` en `/pos` con un router de memoria listo. */
export async function mountPosView() {
  const router = createPosTestRouter();
  await router.push('/pos');
  await router.isReady();
  return mount(PosView, { global: { plugins: [router] } });
}

/** Ajusta el viewport simulado y dispara el evento `resize`. */
export function setViewport(width: number, height: number): void {
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: width });
  Object.defineProperty(window, 'innerHeight', { configurable: true, value: height });
  window.dispatchEvent(new Event('resize'));
}

/** Confirma una acción dentro del último `<dialog>` abierto. */
export async function confirmModalAction(
  wrapper: ReturnType<typeof mount>,
  buttonText: string,
): Promise<void> {
  const dialog = wrapper.findAll('dialog').at(-1)!;
  const confirmBtn = dialog.findAll('button').find((btn) => btn.text() === buttonText)!;
  await confirmBtn.trigger('click');
  await flushPromises();
}
