<script setup lang="ts">
/**
 * @file App.vue
 * @description Raíz del shell adaptativo LectorPobre POS: coordina tema Claro/Oscuro (`useTheme`),
 * banner persistente reactivo Modo Demo (`RC-07`) y botón físico Atrás Android (`IAppLifecycleAdapter`).
 * @satisfies RC-01, RC-02, RC-06, RC-07, RNF-05, RNF-09, RNF-10
 */
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { RouterView, useRoute, useRouter } from 'vue-router';
import type { UnsubscribeFn } from '@/core/ports';
import { type DatabaseMode, getAppServices, hasAppServices, subscribeAppServices } from '@/platform';
import AppShellLayout from '@/shared/components/AppShellLayout.vue';
import OnboardingGuideModal from '@/shared/components/OnboardingGuideModal.vue';
import { closeTopOverlay } from '@/shared/composables/useModalStack';
import { useOnboardingGuide } from '@/shared/composables/useOnboardingGuide';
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
const activeDbMode = ref<DatabaseMode>(services?.dbMode ?? 'prod');

const { isDark, initTheme, toggleLightDark } = useTheme({
  preferences: services?.preferences,
  appLifecycle: services?.appLifecycle,
});

const { initOnboardingGuide } = useOnboardingGuide({
  preferences: services?.preferences,
});

const isDemoMode = computed(() => config.value.forceDemoMode || activeDbMode.value === 'demo');

const activeTitle = computed(() => {
  const title = route.meta.title;
  return typeof title === 'string' && title.length > 0 ? title : 'Punto de venta';
});

let unsubscribeBack: UnsubscribeFn | null = null;
let unsubscribeServices: UnsubscribeFn | null = null;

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
  unsubscribeServices = subscribeAppServices((next) => {
    activeDbMode.value = next?.dbMode ?? 'prod';
  });
  await initTheme();
  await initOnboardingGuide(services?.preferences);
  if (services) {
    unsubscribeBack = await services.appLifecycle.onBackButton(handleBackButton);
  }
});

onBeforeUnmount(() => {
  unsubscribeBack?.();
  unsubscribeBack = null;
  unsubscribeServices?.();
  unsubscribeServices = null;
});
</script>

<template>
  <AppShellLayout
    :is-demo-mode="isDemoMode"
    :active-title="activeTitle"
    :is-dark="isDark"
    :app-env="config.appEnv"
    @toggle-theme="toggleLightDark"
  >
    <RouterView v-slot="{ Component }">
      <Transition name="pos-route" mode="out-in">
        <component :is="Component" />
      </Transition>
    </RouterView>
  </AppShellLayout>
  <OnboardingGuideModal />
</template>
