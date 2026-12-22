<script setup lang="ts">
/**
 * @file AppShellLayout.vue
 * @description Shell adaptativo Material Design 3 basado en *Window Size Classes* (ancho y alto):
 * - Celular vertical (`phone-portrait`): Bottom Tab Bar fija (4 accesos + botón `Menú` que abre `AppNavDrawer`).
 * - Celular horizontal (`compact-height <= 500 px`): header delgado + `AppNavDrawer` colapsable.
 * - Tableta XPPen (`tablet-desktop`): Navigation Rail visible con botón opcional para colapsar.
 * @satisfies RC-01, RC-02, RC-06, RC-07, RF-26
 */
import { Menu, Moon, Sun } from '@lucide/vue';
import { computed, ref, watch } from 'vue';
import { RouterLink, useRoute } from 'vue-router';
import logoUrl from '@/assets/images/logo-lector-pobre.webp';
import { useViewportLayout } from '@/shared/composables/useViewportLayout';
import { DEFAULT_LOW_STOCK_THRESHOLD } from '@/shared/utils/envConfig';
import { MOBILE_NAV_DESTINATIONS, NAV_DESTINATIONS } from '@/shared/utils/navDestinations';
import AppNavDrawer from './AppNavDrawer.vue';
import DemoBanner from './DemoBanner.vue';
import ToastRegion from './ToastRegion.vue';

interface Props {
  readonly isDemoMode?: boolean;
  readonly activeTitle?: string;
  readonly isDark?: boolean;
  readonly lowStockDefault?: number;
  readonly appEnv?: string;
}

const {
  isDemoMode = false,
  activeTitle = 'Punto de venta',
  isDark = false,
  lowStockDefault = DEFAULT_LOW_STOCK_THRESHOLD,
  appEnv = 'development',
} = defineProps<Props>();

const emit = defineEmits<{ 'toggle-theme': [] }>();
const route = useRoute();
const { isPhonePortrait, isCompactHeight, isTabletDesktop } = useViewportLayout();

const drawerOpen = ref(false);
const railCollapsed = ref(false);

watch(
  () => route.path,
  () => {
    drawerOpen.value = false;
  },
);

watch(isTabletDesktop, (tablet) => {
  if (tablet) {
    drawerOpen.value = false;
  }
});

function isActiveRoute(path: string): boolean {
  return route.path === path || route.path.startsWith(`${path}/`);
}

const isRouteInsideMenuOnly = computed(
  () => !MOBILE_NAV_DESTINATIONS.some((item) => isActiveRoute(item.to)),
);
const isMobileMenuHighlighted = computed(() => drawerOpen.value || isRouteInsideMenuOnly.value);
</script>

<template>
  <div class="flex min-h-dvh flex-col bg-surface text-ink">
    <DemoBanner v-if="isDemoMode" />

    <div class="flex flex-1 overflow-x-clip">
      <Transition name="pos-rail">
        <nav
          v-if="isTabletDesktop && !railCollapsed"
          aria-label="Navegación lateral"
          class="pl-safe-rail flex w-24 shrink-0 flex-col items-center gap-2 overflow-y-auto border-r border-border-subtle/40 bg-surface-elevated px-2 py-4"
        >
          <img
            :src="logoUrl"
            alt="Lector Pobre"
            class="mb-1 h-11 w-11 shrink-0 rounded-xl border border-border-subtle/40 object-cover"
          />
          <RouterLink
            v-for="item in NAV_DESTINATIONS"
            :key="item.to"
            :to="item.to"
            :aria-label="item.label"
            :aria-current="isActiveRoute(item.to) ? 'page' : undefined"
            class="flex min-h-touch w-full shrink-0 flex-col items-center justify-center gap-1 rounded-xl px-1 py-2 text-xs font-semibold transition-colors duration-150 ease-pos active:scale-[0.98]"
            :class="
              isActiveRoute(item.to)
                ? 'bg-brand-primary text-brand-primary-ink'
                : 'text-ink-muted hover:bg-surface-input hover:text-ink'
            "
          >
            <component :is="item.icon" class="h-5 w-5 shrink-0" aria-hidden="true" />
            <span class="truncate">{{ item.shortLabel }}</span>
          </RouterLink>
        </nav>
      </Transition>

      <div class="flex min-w-0 flex-1 flex-col">
        <header
          class="px-safe-viewport border-b border-border-subtle/40 bg-surface-elevated"
          :class="[isCompactHeight ? 'py-1.5' : 'py-2', { 'pt-safe-header': !isDemoMode }]"
        >
          <div class="flex items-center justify-between gap-2">
            <div class="flex min-w-0 items-center gap-2">
              <button
                v-if="isCompactHeight"
                type="button"
                aria-label="Abrir menú de navegación"
                :aria-expanded="drawerOpen"
                class="inline-flex min-h-touch min-w-touch shrink-0 items-center justify-center rounded-lg border-[1.5px] border-neopop-outline bg-surface-elevated text-ink shadow-hard-sm transition-[background-color,border-color,color,transform,box-shadow] duration-150 ease-pos hover:bg-surface-input active:translate-x-[1px] active:translate-y-[1px] active:shadow-none"
                @click="drawerOpen = true"
              >
                <Menu class="h-5 w-5" aria-hidden="true" />
              </button>

              <button
                v-if="isTabletDesktop"
                type="button"
                :aria-label="
                  railCollapsed ? 'Mostrar menú de navegación' : 'Ocultar menú de navegación'
                "
                :aria-expanded="!railCollapsed"
                class="inline-flex min-h-touch min-w-touch shrink-0 items-center justify-center rounded-lg border-[1.5px] border-neopop-outline bg-surface-elevated text-ink shadow-hard-sm transition-[background-color,border-color,color,transform,box-shadow] duration-150 ease-pos hover:bg-surface-input active:translate-x-[1px] active:translate-y-[1px] active:shadow-none"
                @click="railCollapsed = !railCollapsed"
              >
                <Menu class="h-5 w-5" aria-hidden="true" />
              </button>

              <img
                v-if="isPhonePortrait || isCompactHeight || railCollapsed"
                :src="logoUrl"
                alt="Lector Pobre"
                class="shrink-0 rounded-xl border border-border-subtle/40 object-cover"
                :class="isCompactHeight ? 'h-9 w-9' : 'h-10 w-10'"
              />

              <div class="min-w-0">
                <h1
                  class="truncate font-display font-bold leading-tight text-ink"
                  :class="isCompactHeight ? 'text-base' : 'text-lg'"
                >
                  LectorPobre POS
                </h1>
                <p class="truncate text-xs text-ink-muted">
                  {{ activeTitle }}
                  <template v-if="appEnv !== 'production'">
                    · Entorno: <span class="font-medium text-ink">{{ appEnv }}</span>
                  </template>
                </p>
              </div>
            </div>

            <div class="flex shrink-0 items-center gap-2">
              <span class="hidden text-xs font-medium tabular-nums text-ink-muted sm:inline">
                Mínimo de piezas: <span class="text-ink">{{ lowStockDefault }}</span>
              </span>
              <button
                type="button"
                :aria-label="isDark ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'"
                :title="isDark ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'"
                :aria-pressed="isDark"
                class="group inline-flex min-h-touch min-w-touch items-center justify-center rounded-lg border-[1.5px] border-neopop-outline bg-surface-elevated text-ink shadow-hard-sm transition-[background-color,border-color,color,transform,box-shadow] duration-150 ease-pos hover:bg-surface-input active:translate-x-[1px] active:translate-y-[1px] active:shadow-none"
                @click="emit('toggle-theme')"
              >
                <span data-theme-icon class="inline-flex items-center justify-center">
                  <Transition name="pos-icon-swap" mode="out-in">
                    <Sun
                      v-if="isDark"
                      key="sun"
                      class="h-5 w-5 text-status-warn transition-transform duration-200 group-hover:rotate-45"
                      aria-hidden="true"
                    />
                    <Moon
                      v-else
                      key="moon"
                      class="h-5 w-5 -rotate-12 text-ink transition-transform duration-200 group-hover:rotate-0"
                      aria-hidden="true"
                    />
                  </Transition>
                </span>
              </button>
            </div>
          </div>
        </header>

        <main
          class="px-safe-viewport mx-auto w-full max-w-[1600px] flex-1"
          :class="isPhonePortrait ? 'pb-safe-tabs py-4' : 'pb-safe-viewport py-3'"
        >
          <slot />
        </main>
      </div>
    </div>

    <nav
      v-if="isPhonePortrait"
      aria-label="Navegación principal"
      class="pb-safe-bar fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 gap-1 border-t border-border-subtle/40 bg-surface-elevated px-2 pt-1.5"
    >
      <RouterLink
        v-for="item in MOBILE_NAV_DESTINATIONS"
        :key="item.to"
        :to="item.to"
        :aria-label="item.label"
        :aria-current="isActiveRoute(item.to) ? 'page' : undefined"
        class="flex min-h-touch flex-col items-center justify-center gap-0.5 rounded-xl px-1 py-1 text-xs font-semibold transition-colors duration-150 ease-pos active:scale-[0.98]"
        :class="
          isActiveRoute(item.to)
            ? 'bg-brand-primary text-brand-primary-ink'
            : 'text-ink-muted hover:bg-surface-input hover:text-ink'
        "
      >
        <component :is="item.icon" class="h-5 w-5 shrink-0" aria-hidden="true" />
        <span class="truncate">{{ item.shortLabel }}</span>
      </RouterLink>
      <button
        type="button"
        aria-label="Abrir menú de navegación"
        :aria-expanded="drawerOpen"
        class="flex min-h-touch flex-col items-center justify-center gap-0.5 rounded-xl px-1 py-1 text-xs font-semibold transition-colors duration-150 ease-pos active:scale-[0.98]"
        :class="
          isMobileMenuHighlighted
            ? 'bg-brand-primary text-brand-primary-ink'
            : 'text-ink-muted hover:bg-surface-input hover:text-ink'
        "
        @click="drawerOpen = !drawerOpen"
      >
        <Menu class="h-5 w-5 shrink-0" aria-hidden="true" />
        <span class="truncate">Menú</span>
      </button>
    </nav>

    <AppNavDrawer
      :open="(isPhonePortrait || isCompactHeight) && drawerOpen"
      @close="drawerOpen = false"
    />
    <ToastRegion />
  </div>
</template>
