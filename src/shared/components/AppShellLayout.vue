<script setup lang="ts">
/**
 * @file AppShellLayout.vue
 * @description Shell adaptativo Material Design 3 con Bottom Tab Bar fija en smartphone (5 tabs),
 * Navigation Rail lateral en tableta XPPen (6 destinos incluyendo Aliados), logotipo oficial
 * de Lector Pobre y conmutador de tema Claro/Oscuro.
 * @satisfies RC-01, RC-02, RC-06, RC-07, RF-26
 */
import {
  CalendarClock,
  FileSpreadsheet,
  Handshake,
  Moon,
  Package,
  Settings,
  ShoppingBag,
  Sun,
} from '@lucide/vue';
import { type Component, computed } from 'vue';
import { RouterLink, useRoute } from 'vue-router';
import logoUrl from '@/assets/images/logo-lector-pobre.webp';
import DemoBanner from './DemoBanner.vue';
import ToastRegion from './ToastRegion.vue';

interface Props {
  readonly isDemoMode?: boolean;
  readonly activeTitle?: string;
  readonly isDark?: boolean;
  readonly lowStockDefault?: number;
  readonly appEnv?: string;
}

interface NavDestination {
  readonly to: string;
  readonly label: string;
  readonly shortLabel: string;
  readonly icon: Component;
  readonly mobileVisible: boolean;
}

const {
  isDemoMode = false,
  activeTitle = 'Punto de venta',
  isDark = false,
  lowStockDefault = 3,
  appEnv = 'development',
} = defineProps<Props>();

const emit = defineEmits<{ 'toggle-theme': [] }>();
const route = useRoute();

const NAV_DESTINATIONS: readonly NavDestination[] = [
  {
    to: '/pos',
    label: 'Punto de venta',
    shortLabel: 'POS',
    icon: ShoppingBag,
    mobileVisible: true,
  },
  {
    to: '/inventory',
    label: 'Inventario',
    shortLabel: 'Stock',
    icon: Package,
    mobileVisible: true,
  },
  {
    to: '/partners',
    label: 'Aliados',
    shortLabel: 'Aliados',
    icon: Handshake,
    mobileVisible: false,
  },
  {
    to: '/sessions',
    label: 'Sesiones',
    shortLabel: 'Sesiones',
    icon: CalendarClock,
    mobileVisible: true,
  },
  {
    to: '/csv-sync',
    label: 'Sincronización CSV',
    shortLabel: 'CSV',
    icon: FileSpreadsheet,
    mobileVisible: true,
  },
  { to: '/settings', label: 'Ajustes', shortLabel: 'Ajustes', icon: Settings, mobileVisible: true },
];

const mobileDestinations = computed(() => NAV_DESTINATIONS.filter((item) => item.mobileVisible));

function isActiveRoute(path: string): boolean {
  return route.path === path || route.path.startsWith(`${path}/`);
}
</script>

<template>
  <div class="flex min-h-dvh flex-col bg-surface text-ink">
    <DemoBanner v-if="isDemoMode" />

    <div class="flex flex-1">
      <nav
        aria-label="Navegación lateral"
        class="hidden w-24 shrink-0 flex-col items-center gap-2 border-r border-border-subtle/40 bg-surface-elevated px-2 py-4 md:flex"
      >
        <img
          :src="logoUrl"
          alt="Lector Pobre"
          class="mb-2 h-11 w-11 rounded-xl border border-border-subtle/40 object-cover"
        />
        <RouterLink
          v-for="item in NAV_DESTINATIONS"
          :key="item.to"
          :to="item.to"
          :aria-label="item.label"
          :aria-current="isActiveRoute(item.to) ? 'page' : undefined"
          class="flex min-h-touch w-full flex-col items-center justify-center gap-1 rounded-xl px-1 py-2 text-xs font-semibold transition-colors duration-150 ease-pos"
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

      <div class="flex min-w-0 flex-1 flex-col">
        <header
          class="px-safe-viewport border-b border-border-subtle/40 bg-surface-elevated py-2"
          :class="{ 'pt-safe-header': !isDemoMode }"
        >
          <div class="flex items-center justify-between gap-3">
            <div class="flex min-w-0 items-center gap-3">
              <img
                :src="logoUrl"
                alt="Lector Pobre"
                class="h-10 w-10 shrink-0 rounded-xl border border-border-subtle/40 object-cover md:hidden"
              />
              <div class="min-w-0">
                <h1 class="truncate font-display text-lg font-bold leading-tight text-ink">
                  LectorPobre POS
                </h1>
                <p class="truncate text-xs text-ink-muted">
                  {{ activeTitle }} · Entorno:
                  <span class="font-medium text-ink">{{ appEnv }}</span>
                </p>
              </div>
            </div>

            <div class="flex shrink-0 items-center gap-2">
              <span class="hidden text-xs font-medium tabular-nums text-ink-muted sm:inline">
                Stock mínimo: <span class="text-ink">{{ lowStockDefault }}</span>
              </span>
              <button
                type="button"
                :aria-label="isDark ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'"
                :aria-pressed="isDark"
                class="inline-flex min-h-touch min-w-touch items-center justify-center rounded-xl border border-border-subtle bg-surface-elevated text-ink transition-colors duration-150 ease-pos hover:bg-surface-input"
                @click="emit('toggle-theme')"
              >
                <Sun v-if="isDark" class="h-5 w-5" aria-hidden="true" />
                <Moon v-else class="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
          </div>
        </header>

        <main class="px-safe-viewport pb-safe-tabs mx-auto w-full max-w-6xl flex-1 py-4 md:pb-6">
          <slot />
        </main>
      </div>
    </div>

    <nav
      aria-label="Navegación principal"
      class="pb-safe-viewport fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 gap-1 border-t border-border-subtle/40 bg-surface-elevated px-2 pt-1 md:hidden"
    >
      <RouterLink
        v-for="item in mobileDestinations"
        :key="item.to"
        :to="item.to"
        :aria-label="item.label"
        :aria-current="isActiveRoute(item.to) ? 'page' : undefined"
        class="flex min-h-touch flex-col items-center justify-center gap-0.5 rounded-xl px-1 py-1 text-xs font-semibold transition-colors duration-150 ease-pos"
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

    <ToastRegion />
  </div>
</template>
