import { fileURLToPath, URL } from 'node:url';
import vue from '@vitejs/plugin-vue';
import { defineConfig } from 'vite';
import { type Plugin, defineConfig } from 'vite';

/**
 * Configuración base de Vite para lectorpobre-pos.
 * Aísla módulos nativos de Node (better-sqlite3) fuera del bundle cliente/Android.
 */
/**
 * CSP estricta inyectada únicamente en build de producción (`dist/index.html` y `.apk` Android).
 * En producción todo el CSS se emite como archivo externo (`style-src 'self'`) sin `'unsafe-inline'`,
 * preservando el HMR de `pnpm dev` y evitando el hotspot `Web:S7039`.
 */
const PRODUCTION_CSP = [
  "default-src 'self'",
  "script-src 'self' 'wasm-unsafe-eval'",
  "style-src 'self'",
  "img-src 'self' data: blob: https:",
  "font-src 'self' data:",
  "connect-src 'self' https:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join('; ');

function strictCspPlugin(): Plugin {
  return {
    name: 'lectorpobre-strict-csp',
    apply: 'build',
    transformIndexHtml() {
      return [
        {
          tag: 'meta',
          attrs: {
            'http-equiv': 'Content-Security-Policy',
            content: `${PRODUCTION_CSP};`,
          },
          injectTo: 'head-prepend',
        },
      ];
    },
  };
}

/**
 * Configuración base de Vite para lectorpobre-pos.
 * Aísla módulos nativos de Node (better-sqlite3) fuera del bundle cliente/Android.
 */
export default defineConfig({
  plugins: [vue()],
  plugins: [vue(), strictCspPlugin()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  optimizeDeps: {
    // Evita que Vite pre-empaquete el binario nativo de pruebas Node
    exclude: ['better-sqlite3'],
  },
  build: {
    target: 'es2022',
    rollupOptions: {
      // Garantiza que ningún adaptador Node entre accidentalmente en dist/
      external: ['better-sqlite3'],
    },
  },
});
