<script setup lang="ts">
/**
 * @file App.vue
 * @description Raíz del shell adaptativo LectorPobre POS: coordina tema Claro/Oscuro (`useTheme`),
 * banner persistente Modo Demo (`RC-07`) y botón físico Atrás Android (`IAppLifecycleAdapter`).
 * @satisfies RC-01, RC-02, RC-06, RC-07, RNF-05, RNF-09, RNF-10
 */
import { computed, onBeforeUnmount, onMounted } from 'vue';
import { RouterView, useRoute, useRouter } from 'vue-router';
import type { UnsubscribeFn } from '@/core/ports';
import { getAppServices, hasAppServices } from '@/platform';
import AppShellLayout from '@/shared/components/AppShellLayout.vue';
import { closeTopOverlay } from '@/shared/composables/useModalStack';
import { useTheme } from '@/shared/composables/useTheme';
import { type AppEnvConfig, readEnvConfig } from '@/shared/utils/envConfig';

interface Props {
  readonly envSource?: Readonly<Partial<Record<string, string | undefined>>>;
}

const { envSource = undefined } = defineProps<Props>();

const route = useRoute();
const router = useRouter();
const config = computed<AppEnvConfig>(() => readEnvConfig(envSource));
const services = hasAppServices() ? getAppServices() : null;

const { isDark, initTheme, toggleLightDark } = useTheme({
  preferences: services?.preferences,
  appLifecycle: services?.appLifecycle,
});

const isDemoMode = computed(
  () => config.value.forceDemoMode || (hasAppServices() && getAppServices().dbMode === 'demo'),
);

const activeTitle = computed(() => {
  const title = route.meta.title;
  return typeof title === 'string' && title.length > 0 ? title : 'Punto de venta';
});

let unsubscribeBack: UnsubscribeFn | null = null;

async function handleBackButton(): Promise<boolean> {
  if (closeTopOverlay()) {
    return true;
  }
  if (route.path !== '/pos') {
    await router.push('/pos');
    return true;
  }
  return false;
}

onMounted(async () => {
  await initTheme();
  if (services) {
    unsubscribeBack = await services.appLifecycle.onBackButton(handleBackButton);
  }
});

onBeforeUnmount(() => {
  unsubscribeBack?.();
  unsubscribeBack = null;
});
</script>

<template>
  <AppShellLayout
    :is-demo-mode="isDemoMode"
    :active-title="activeTitle"
    :is-dark="isDark"
    :low-stock-default="config.lowStockDefault"
    :app-env="config.appEnv"
    @toggle-theme="toggleLightDark"
  >
    <RouterView v-slot="{ Component }">
      <Transition name="pos-route" mode="out-in">
        <component :is="Component" />
      </Transition>
    </RouterView>
  </AppShellLayout>
</template>
