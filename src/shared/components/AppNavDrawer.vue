<script setup lang="ts">
/**
 * @file AppNavDrawer.vue
 * @description Menú lateral deslizable (*Navigation Drawer*) usado en celulares en orientación
 * horizontal (*compact height* `<= 500 px`), con `<dialog>` nativo (`Web:S6819`), scroll interno,
 * `safe-area-inset-left`, `useFocusTrap` y registro en `useModalStack` para botón Atrás Android.
 * @satisfies RC-01, RC-02, RNF-09
 */
import { X } from '@lucide/vue';
import { onBeforeUnmount, toRef, useId, useTemplateRef, watch } from 'vue';
import { RouterLink, useRoute } from 'vue-router';
import logoUrl from '@/assets/images/logo-lector-pobre.webp';
import { useFocusTrap } from '@/shared/composables/useFocusTrap';
import { registerOverlayCloser, unregisterOverlayCloser } from '@/shared/composables/useModalStack';
import { NAV_DESTINATIONS } from '@/shared/utils/navDestinations';

interface Props {
  readonly open: boolean;
}

const { open } = defineProps<Props>();
const emit = defineEmits<{ close: [] }>();

const route = useRoute();
const titleId = useId();
const drawerRef = useTemplateRef<HTMLElement>('drawerRef');
const isOpenRef = toRef(() => open);
let overlayId: number | null = null;

function handleClose(): void {
  emit('close');
}

function isActiveRoute(path: string): boolean {
  return route.path === path || route.path.startsWith(`${path}/`);
}

useFocusTrap(drawerRef, isOpenRef, handleClose);

watch(
  isOpenRef,
  (isOpen) => {
    if (isOpen && overlayId === null) {
      overlayId = registerOverlayCloser(handleClose);
      return;
    }
    if (!isOpen && overlayId !== null) {
      unregisterOverlayCloser(overlayId);
      overlayId = null;
    }
  },
  { immediate: true },
);

onBeforeUnmount(() => {
  if (overlayId !== null) {
    unregisterOverlayCloser(overlayId);
    overlayId = null;
  }
});
</script>

<template>
  <Transition name="pos-backdrop">
    <div v-if="open" class="fixed inset-0 z-40 flex overscroll-contain">
      <button
        type="button"
        tabindex="-1"
        aria-label="Cerrar menú al tocar fuera"
        class="fixed inset-0 border-0 bg-scrim/55 p-0 dark:bg-scrim/75"
        @click="handleClose"
      />
      <Transition name="pos-drawer" appear>
        <dialog
          ref="drawerRef"
          open
          aria-modal="true"
          :aria-labelledby="titleId"
          tabindex="-1"
          class="pl-safe-rail pb-safe-viewport relative z-10 m-0 flex h-full w-64 max-w-[82vw] flex-col border-0 border-r border-border-subtle/50 bg-surface-elevated p-0 text-ink"
        >
          <header
            class="flex items-center justify-between gap-2 border-b border-border-subtle/30 px-3 py-2"
          >
            <div class="flex min-w-0 items-center gap-2">
              <img
                :src="logoUrl"
                alt="Lector Pobre"
                class="h-9 w-9 shrink-0 rounded-lg border border-border-subtle/40 object-cover"
              />
              <span :id="titleId" class="truncate font-display text-base font-bold text-ink">
                Menú
              </span>
            </div>
            <button
              type="button"
              aria-label="Cerrar menú de navegación"
              class="inline-flex min-h-touch min-w-touch shrink-0 items-center justify-center rounded-xl text-ink-muted transition-colors duration-150 ease-pos hover:bg-surface-input hover:text-ink"
              @click="handleClose"
            >
              <X class="h-5 w-5" aria-hidden="true" />
            </button>
          </header>

          <nav aria-label="Menú de secciones" class="flex-1 overflow-y-auto px-2 py-2">
            <ul class="flex flex-col gap-1">
              <li v-for="item in NAV_DESTINATIONS" :key="item.to">
                <RouterLink
                  :to="item.to"
                  :aria-current="isActiveRoute(item.to) ? 'page' : undefined"
                  class="flex min-h-touch items-center gap-3 rounded-xl px-3 py-2 text-sm font-semibold transition-colors duration-150 ease-pos"
                  :class="
                    isActiveRoute(item.to)
                      ? 'bg-brand-primary text-brand-primary-ink'
                      : 'text-ink-muted hover:bg-surface-input hover:text-ink'
                  "
                  @click="handleClose"
                >
                  <component :is="item.icon" class="h-5 w-5 shrink-0" aria-hidden="true" />
                  <span class="truncate">{{ item.label }}</span>
                </RouterLink>
              </li>
            </ul>
          </nav>
        </dialog>
      </Transition>
    </div>
  </Transition>
</template>
