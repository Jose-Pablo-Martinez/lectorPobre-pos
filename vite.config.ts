import { fileURLToPath, URL } from 'node:url';
import vue from '@vitejs/plugin-vue';
import { defineConfig } from 'vite';

/**
 * Configuración base de Vite para lectorpobre-pos.
 * Aísla módulos nativos de Node (better-sqlite3) fuera del bundle cliente/Android.
 */
export default defineConfig({
  plugins: [vue()],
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
