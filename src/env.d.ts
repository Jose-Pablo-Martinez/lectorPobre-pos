/// <reference types="vite/client" />

/**
 * Variables de entorno públicas expuestas por Vite en tiempo de compilación.
 * Nunca declarar aquí secretos, contraseñas ni llaves privadas (SEC-01).
 */
interface ImportMetaEnv {
  readonly VITE_APP_ENV?: string;
  readonly VITE_FORCE_DEMO_MODE?: string;
  readonly VITE_LOW_STOCK_DEFAULT?: string;
  readonly VITE_ROUTER_MODE?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

declare module '*.vue' {
  import type { DefineComponent } from 'vue';

  const component: DefineComponent<Record<string, unknown>, Record<string, unknown>, unknown>;
  export default component;
}
