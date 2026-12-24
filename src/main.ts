import '@fontsource-variable/inter';
import '@fontsource-variable/outfit';
import { createPinia } from 'pinia';
import { createApp } from 'vue';
import { bootstrapPlatformAppServices } from '@/platform';
import App from './App.vue';
import './assets/css/main.css';
import router from './router';

function renderBootstrapError(error: unknown): void {
  const root = document.querySelector('#app');
  if (!root) {
    return;
  }
  root.replaceChildren();
  const wrapper = document.createElement('main');
  wrapper.className = 'min-h-screen flex flex-col items-center justify-center p-6 text-center';
  const heading = document.createElement('h1');
  heading.className = 'text-xl font-bold';
  heading.textContent = 'No fue posible iniciar la base de datos local';
  const detail = document.createElement('p');
  detail.className = 'mt-2 text-sm opacity-80';
  detail.textContent =
    error instanceof Error
      ? error.message
      : 'Reinicia la aplicación o contacta soporte con tu respaldo local.';
  wrapper.append(heading, detail);
  root.append(wrapper);
}

try {
  await bootstrapPlatformAppServices();
  const app = createApp(App);
  app.use(createPinia());
  app.use(router);
  app.mount('#app');
} catch (error) {
  renderBootstrapError(error);
}
