import js from '@eslint/js';
import eslintConfigPrettier from 'eslint-config-prettier';
import pluginVue from 'eslint-plugin-vue';
import globals from 'globals';
import tseslint from 'typescript-eslint';

/**
 * Configuración ESLint 9 Flat Config para lectorpobre-pos.
 * Protege la frontera hexagonal (RNF-10), evita XSS en plantillas Vue (RNF-05)
 * y mantiene compatibilidad con Vue 3.5+ y Prettier.
 */
export default [
  {
    ignores: [
      'dist/**',
      'coverage/**',
      'node_modules/**',
      'android/**',
      '.scannerwork/**',
      'playwright-report/**',
      'test-results/**',
    ],
  },

  js.configs.recommended,
  ...tseslint.configs.recommended,
  ...pluginVue.configs['flat/recommended'],

  // Configuración del parser TypeScript dentro de componentes Vue Single-File (.vue)
  {
    files: ['**/*.vue'],
    languageOptions: {
      parserOptions: {
        parser: tseslint.parser,
        extraFileExtensions: ['.vue'],
      },
    },
  },

  // Reglas base transversales de código productivo y pruebas
  {
    files: ['**/*.{ts,mts,cts,vue}'],
    languageOptions: {
      globals: {
        ...globals.browser,
      },
    },
    rules: {
      // Prohibir v-html para prevenir XSS sobre datos importados por CSV (RNF-05)
      'vue/no-v-html': 'error',
      // Fomentar nombres descriptivos en PascalCase conservando App.vue como raíz
      'vue/multi-word-component-names': ['error', { ignores: ['App'] }],
      // Necesario en Vue 3.5+ al usar Reactive Props Destructure con defaults nativos
      'vue/require-default-prop': 'off',
      // TypeScript estricto sin escapes inseguros
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/consistent-type-imports': [
        'error',
        { prefer: 'type-imports', fixStyle: 'inline-type-imports' },
      ],
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
      'no-console': ['warn', { allow: ['warn', 'error'] }],
    },
  },

  // Frontera Hexagonal (RNF-10): el núcleo puro no puede depender de UI, BD ni plataforma
  {
    files: ['src/core/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [
            {
              name: 'vue',
              message: 'src/core/ debe ser TypeScript puro sin dependencias de Vue (RNF-10).',
            },
            {
              name: 'pinia',
              message: 'src/core/ no puede importar Pinia (RNF-10).',
            },
            {
              name: 'vue-router',
              message: 'src/core/ no puede importar vue-router (RNF-10).',
            },
          ],
          patterns: [
            {
              group: ['@capacitor/*', '@tauri-apps/*'],
              message: 'Los plugins nativos solo se permiten dentro de src/platform/ (RNF-10).',
            },
            {
              group: [
                '@/database/**',
                '@/modules/**',
                '@/platform/**',
                '@/shared/**',
                '**/database/**',
                '**/modules/**',
                '**/platform/**',
                '**/shared/**',
              ],
              message:
                'src/core/ no puede importar capas externas (database, modules, platform, shared).',
            },
          ],
        },
      ],
    },
  },

  // Frontera Hexagonal (RNF-10): BD, módulos, compartidos y router acceden solo vía puertos
  {
    files: [
      'src/database/**/*.ts',
      'src/modules/**/*.{ts,vue}',
      'src/shared/**/*.{ts,vue}',
      'src/router/**/*.ts',
      'src/main.ts',
      'src/App.vue',
    ],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['@capacitor/*', '@tauri-apps/*'],
              message:
                'Usa los puertos de src/core/ports/ o la factory src/platform/; prohibido importar plugins nativos aquí (RNF-10).',
            },
            {
              group: [
                '@/platform/capacitor/**',
                '@/platform/tauri/**',
                '**/platform/capacitor/**',
                '**/platform/tauri/**',
              ],
              message:
                'No importes adaptadores nativos concretos directamente; usa src/core/ports/ o src/platform/index.ts (RNF-10).',
            },
          ],
        },
      ],
    },
  },

  // Entorno Node para archivos de configuración, tests y scripts de automatización
  {
    files: ['*.config.{ts,mjs,cjs}', 'tests/**/*.ts', 'src/platform/web/nodeSqliteAdapter.ts'],
    languageOptions: {
      globals: {
        ...globals.node,
      },
    },
  },
  {
    files: ['scripts/**/*.mjs'],
    languageOptions: {
      globals: {
        ...globals.node,
      },
    },
    rules: {
      'no-console': 'off',
    },
  },
  {
    files: ['*.cjs'],
    languageOptions: {
      globals: {
        ...globals.node,
      },
      sourceType: 'commonjs',
    },
  },

  // Desactiva al final las reglas de formato que colisionan con Prettier
  eslintConfigPrettier,
];
