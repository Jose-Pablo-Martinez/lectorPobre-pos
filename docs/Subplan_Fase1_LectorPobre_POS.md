# Subplan de Implementación — Fase 1: Scaffolding Inicial, Scripts Automáticos y Documentación Interna (`lectorpobre-pos`)

> **Versión:** 1.0 · **Fecha:** 2026-12-11  
> **Documento padre:** [`planImplementacion_LectorPobre_POS.md`](planImplementacion_LectorPobre_POS.md) (§3 — Fase 1 y §2.5 — retiro de guardas de Fase 0)  
> **Documentos normativos aplicables:** [`AGENTS.md`](../AGENTS.md) · [`DEVELOPMENT_GUIDELINES.md`](DEVELOPMENT_GUIDELINES.md) · [`Arquitectura_Detallada_LectorPobre_POS.md`](Arquitectura_Detallada_LectorPobre_POS.md) · [`Planificacion_BaseDatos_SQL_LectorPobre_POS.md`](Planificacion_BaseDatos_SQL_LectorPobre_POS.md) · [`VyV_LectorPobre_POS.md`](VyV_LectorPobre_POS.md) · [`.agents/rules/quality-security-sonarqube.md`](../.agents/rules/quality-security-sonarqube.md) · [`.agents/rules/sqlite-testing.md`](../.agents/rules/sqlite-testing.md) · [`.agents/skills/pos-ui-ux-quality/SKILL.md`](../.agents/skills/pos-ui-ux-quality/SKILL.md)

---

## 1. Objetivo y Alcance Estricto de la Fase 1

El objetivo de la **Fase 1** es dejar completamente funcional, tipada, linteada, testeable y compilable la base técnica del proyecto (toolchain **Vue 3.5 + TypeScript 5 + Vite + Tailwind CSS + ESLint 9 Flat Config + Vitest + Capacitor**), junto con los **scripts automáticos de productividad/verificación**, la **documentación interna de operación** y la **activación incondicional del CI** (retirando las guardas de Fase 0 en `.github/workflows/ci.yml`).

### Qué SÍ entra en Fase 1
1. Configuración base de proyecto y normalización de finales de línea (`.gitattributes`, `.editorconfig`, `package.json`, `pnpm-workspace.yaml`).
2. Configuraciones estrictas de compilación, calidad y pruebas (`tsconfig.json`, `tsconfig.node.json`, actualización/alineación de `tsconfig.sonar.json`, `eslint.config.mjs`, `.prettierrc.json`, `vite.config.ts`, `vitest.config.ts`, `tailwind.config.ts`, `postcss.config.cjs`, `capacitor.config.ts`).
3. Shell web mínimo compilable (`index.html`, `src/env.d.ts`, `src/assets/css/main.css`, `src/router/index.ts`, `src/App.vue`, `src/main.ts`, utilidad mínima en `src/shared/utils/` + prueba unitaria de humo en `tests/unit/`) para que `vue-tsc`, `eslint`, `vitest --coverage` (generando `coverage/lcov.info` real para SonarCloud) y `vite build` pasen en verde al quitar las guardas de Fase 0.
4. Scripts automáticos en `scripts/` (`setup-env.mjs`, `verify-sqlite-schema.mjs`, `android-doctor.mjs`, stub inicial de `seed-demo.mjs`).
5. Documentación interna (`.env.example`, `CHANGELOG.md`, `docs/LOCAL_ANDROID_SETUP.md`).
6. Retiro de guardas de Fase 0 en [`.github/workflows/ci.yml`](../.github/workflows/ci.yml) y alineación de `pnpm`/`java-version` en `ci.yml` y `release.yml`.

### Qué NO entra en Fase 1 (Prohibido anticipar)
- **No** implementar entidades de dominio, puertos ni servicios (`src/core/*` es Fase 3.1).
- **No** crear migraciones SQL ni repositorios (`001_initial_schema.sql` y `src/database/*` son Fase 3.2).
- **No** generar la carpeta nativa `android/` (`pnpm exec cap add android` es Fase 2).
- **No** instalar `sql.js` ni configurar Vercel / GitHub Pages (es Fase 4).
- **No** incorporar nada fuera de alcance: sin login/roles (`RF-27`), sin ESC-POS (`RF-15`), sin SDK directo de Sanity, sin Tauri v2.

---

## 2. Precondición Git Antes de Empezar (Estado Real Verificado)

En la inspección del repositorio previa a este subplan se detectó que:
- La rama actual `chore/base-scaffolding` tiene **3 commits locales/remotos** (`f6d3ac7`, `624ca1a`, `79fded9`) por delante de `origin/develop` y `origin/main` (actualizaciones de GitHub Actions a Node 24, `cache-provider: basic`, notas del plan y `groups:` en `dependabot.yml`).
- No hay PRs abiertos en GitHub.

### Acción previa obligatoria
1. Integrar `chore/base-scaffolding` en `develop` (PR con **Squash** + etiqueta `ci` / `dependencies` / `docs`) y actualizar `develop` local (`git checkout develop; git pull origin develop`).
2. Crear la rama de trabajo de Fase 1 **desde `develop` actualizado**:
   ```powershell
   git checkout develop
   git pull origin develop
   git checkout -b chore/phase1-scaffolding
   ```

---

## 3. Auditoría de Entorno y Decisiones Técnicas (Versiones y Compatibilidad)

Antes de fijar `package.json`, se verificó el entorno real de la máquina local y los rangos `peerDependencies` / `engines` del registro npm (Diciembre 2026). Varias versiones "latest" del registro (TypeScript 7, ESLint 10, Tailwind 4, Capacitor 9) introducen incompatibilidades con las reglas del proyecto o con el ecosistema de plugins. A continuación se documentan las decisiones óptimas y su justificación.

### 3.1 Matriz de Decisiones Técnicas de Stack

| Herramienta / Paquete | Entorno / Última npm | Decisión Fase 1 | Por qué es la mejor decisión |
|---|---|---|---|
| **Node.js** | Local `v24.16.0` · CI `'22'` | `engines.node >= 22.0.0` (CI en `'22'` o `'24'`) | `better-sqlite3@13.2.0` exige `node >= 22`, `vitest` soporta `^22 \|\| >=24`, y Capacitor 8 exige `node >= 22`. Mantener CI en `'22'` LTS (o `'24'`) garantiza compatibilidad binaria estable en `ubuntu-24.04`. |
| **pnpm** | Local `12.18.0` (npm `12.29.0`) · CI actual `version: 9` | Fijar `"packageManager": "pnpm@12.18.0"` y quitar `version: 9` en workflows | **Precaución crítica:** `pnpm/action-setup@v6.1.1` falla con `ERR_PNPM_BAD_PM_VERSION` si `package.json` declara `packageManager` y el YAML fija `version: 9` distinto. Además, `pnpm 12` emite `pnpm-lock.yaml` multi-documento (`packageManagerDependencies`) y usa `allowBuilds` en `pnpm-workspace.yaml` en lugar de `onlyBuiltDependencies`. Dejar que `pnpm/action-setup@v6.1.1` lea `packageManager` elimina toda deriva entre local y CI. |
| **TypeScript** | npm `5.9.3` / `6.0.3` / `7.0.2` | **`~5.9.3`** (`^5.9.0`, `< 6.0.0`) | `AGENTS.md` exige TS 5 estricto, `typescript-eslint@8.75.0` declara `peerDependencies: "typescript": ">=4.8.4 <6.1.0"`, y tanto `vue-tsc@3.4.1` como el analizador de SonarCloud mantienen máxima estabilidad sobre TS 5.x sin regresiones de TS 6/7. |
| **Vue / Router / Pinia** | `vue@3.5.47` · `vue-router@5.7.1` · `pinia@4.1.0` | `vue@^3.5.47`, `vue-router@^4` o `^5`*, `pinia@^3` o `^4`* | `vue@^3.5` garantiza *Reactive Props Destructure*, `defineModel()`, `useTemplateRef()` y `useId()` (`DEVELOPMENT_GUIDELINES.md`). *Nota:* al instalar `vue-router` y `pinia`, verificar con `pnpm install` que `vue-router` y `pinia` no exijan `vue@3.6+`; si `vue-router@5`/`pinia@4` introdujeran cambios disruptivos respecto a Vue 3.5, fijar la rama estable compatible con Vue 3.5 (`vue-router@^4.5` / `pinia@^3.0`). |
| **Vite y `@vitejs/plugin-vue`** | `vite@6.4.6` / `7.3.8` / `8.4.2` · `@vitejs/plugin-vue@6.1.1` | **`vite@^7.3.8`** (o **`^6.4.6`**) + `@vitejs/plugin-vue@^6.1.1` | `vitest@4/5` requiere `vite >= 6.4.0`. Elegir **`vite@^7.3.8`** (o `^6.4.6` si se prefiere apego literal al rango `^6`) evita los *breaking changes* recientes de Vite 8 (Rolldown/Oxc) mientras mantiene compatibilidad completa con `@vitejs/plugin-vue@6.1.1` y Vitest. |
| **Vitest y Cobertura V8** | `vitest@4.1.12` / `5.1.2` · `happy-dom@21.0.4` | **`vitest@^4.1.12`**, `@vitest/coverage-v8@^4.1.12`, `@vue/test-utils@^2.6.0`, `happy-dom@^21.0.4` | Vitest 4 soporta nativamente **`test.projects`** (reemplazando `environmentMatchGlobs`, ya deprecado) para separar unitarias (`happy-dom`) e integración SQLite real (`node` + `better-sqlite3`), sin saltar a la recién publicada `5.1.x` hasta validar plugins. |
| **Tailwind CSS** | `tailwindcss@3.4.19` / `4.3.5` | **`tailwindcss@^3.4.19`**, `postcss@^8`, `autoprefixer@^10`, `prettier-plugin-tailwindcss@^0.8` | El plan, `AGENTS.md` y `pos-ui-ux-quality` exigen `tailwind.config.ts`. Tailwind v3 genera CSS plano compatible con WebViews Android antiguos (API 24+ / tabletas XPPen) sin depender de `@property`, `@layer` avanzado ni `oklch()`/`color-mix()` de Tailwind v4. |
| **ESLint + Flat Config** | `eslint@9.39.5` / `10.16.0` | **`eslint@^9.39.5`** (`< 10.0.0`), `typescript-eslint@^8.75.0`, `eslint-plugin-vue@^10.13.0`, `eslint-config-prettier@^10.2.0`, `globals@^17.15.0` | `AGENTS.md` y `DEVELOPMENT_GUIDELINES.md` especifican ESLint 9 Flat Config (`eslint.config.mjs`). Fijar `^9.39.5` evita *breaking changes* de ESLint 10 en plugins comunitarios y mantiene total compatibilidad con `eslint-plugin-vue@10` y `typescript-eslint@8`. |
| **Capacitor & SQLite Nativo** | `@capacitor/core@7.6.11` / `8.7.1` / `9.2.0` · `@capacitor-community/sqlite@8.1.1` | **Capacitor 8 (`^8.7.1`)** + `@capacitor-community/sqlite@^8.1.1` | `@capacitor-community/sqlite` llega hasta `8.1.1` (`peerDependencies: @capacitor/core >= 8.0.0`); aún no soporta Capacitor 9. Además, **tanto Capacitor 7 como Capacitor 8 requieren JDK 21** (ya no JDK 17). Capacitor 8 alinea con `node >= 22`, API 36 y las últimas correcciones de edge-to-edge en Android 15/16. |
| **Java JDK (Local y CI)** | Local global `java 25.0.1` + `C:\Program Files\Java\jdk-21` disponible · CI actual `'17'` | **CI a `'21'` (`Temurin`) y JDK 21 acotado solo a este proyecto en local** | **Decisión adoptada:** se conserva `JAVA_HOME` global en JDK 25 en el equipo anfitrión y se activa **JDK 21 LTS** únicamente durante las sesiones/pruebas de este proyecto (Capacitor 7/8 compila con `VERSION_21`; JDK 17 falla y Gradle 8.x/AGP 8.x no soportan JDK 25). `android-doctor.mjs` y `LOCAL_ANDROID_SETUP.md` deben documentar el comando PowerShell de sesión para las pruebas de `android:doctor` y el pin en `android/gradle.properties` para Fase 2. |
| **Line Endings Git (Windows)** | `core.autocrlf=true`, sin `.gitattributes` ni `.editorconfig` | Crear **`.gitattributes`** y **`.editorconfig`** en la raíz | Evita la conversión automática LF ↔ CRLF en Windows que provoca falsos diffs en `.yml`, `.sql`, `.ts`, `.vue` y fallos en scripts shell/YAML en `ubuntu-24.04`. |

---

## 4. Diseño Detallado de Implementación (Paso a Paso)

Se recomienda ejecutar la Fase 1 en **5 bloques ordenados por dependencia**, validando cada bloque localmente antes de pasar al siguiente.

### Bloque A — Normalización del Repositorio, `package.json` y TypeScript

#### 1. `.gitattributes` y `.editorconfig`
- **`.gitattributes`:**
  - `* text=auto eol=lf` por defecto para todo código fuente, SQL, Markdown, YAML y JSON (`*.ts`, `*.vue`, `*.mjs`, `*.cjs`, `*.sql`, `*.yml`, `*.yaml`, `*.json`, `*.md`, `*.css`, `*.html`, `*.sh`).
  - `*.bat text eol=crlf` y `*.cmd text eol=crlf` para scripts batch de Windows (como `gradlew.bat` en Fase 2).
  - `*.png`, `*.jpg`, `*.webp`, `*.woff2`, `*.pdf`, `*.db` marcados como `binary`.
- **`.editorconfig`:**
  - `root = true`, `charset = utf-8`, `end_of_line = lf`, `insert_final_newline = true`, `trim_trailing_whitespace = true`, `indent_style = space`, `indent_size = 2` (con excepción `indent_size = 4` opcional para SQL/Java si se desea, o `2` uniforme).

#### 2. `pnpm-workspace.yaml` (Aprobación segura de compilaciones nativas en pnpm 12)
- En pnpm 11/12 las dependencias con scripts nativos (`esbuild`, `better-sqlite3`) ya no usan `pnpm.onlyBuiltDependencies` en `package.json`, sino `allowBuilds` en `pnpm-workspace.yaml`:
  ```yaml
  allowBuilds:
    better-sqlite3: true
    esbuild: true
  ```
- **Por qué:** evita `ERR_PNPM_IGNORED_BUILDS` en `pnpm install` en local y en CI (`--frozen-lockfile`) sin permitir ejecución arbitraria de scripts post-install de terceros (`SEC-01`).

#### 3. `package.json`
- `"name": "lectorpobre-pos"`, `"private": true`, `"version": "0.1.0"`, `"type": "module"`, `"packageManager": "pnpm@12.18.0"`, `"engines": { "node": ">=22.0.0", "pnpm": ">=12.0.0" }`.
- **Scripts obligatorios (exactos para CI, `AGENTS.md` y `/check-pr`):**
  - `"dev": "vite"`
  - `"build": "vite build"`
  - `"preview": "vite preview"`
  - `"typecheck": "vue-tsc --noEmit"`
  - `"lint": "eslint ."`
  - `"lint:fix": "eslint . --fix"`
  - `"format": "prettier --write ."`
  - `"format:check": "prettier --check ."`
  - `"test": "vitest run"`
  - `"test:coverage": "vitest run --coverage"`
  - `"test:e2e": "playwright test"`
  - `"setup": "node scripts/setup-env.mjs"`
  - `"db:verify": "node scripts/verify-sqlite-schema.mjs"`
  - `"android:doctor": "node scripts/android-doctor.mjs"`
  - `"seed:demo": "node scripts/seed-demo.mjs"`
- **Dependencias (`dependencies`):**
  - `vue`, `vue-router`, `pinia`, `lucide-vue-next`, `papaparse`
  - `@capacitor/core`, `@capacitor/app`, `@capacitor/filesystem`, `@capacitor/haptics`, `@capacitor/preferences`, `@capacitor/share`, `@capacitor/status-bar`, `@capacitor-community/sqlite` *(todos alineados a Capacitor `^8.7.1` / `sqlite@^8.1.1`)*.
- **Dependencias de desarrollo (`devDependencies`):**
  - `vite`, `@vitejs/plugin-vue`, `typescript`, `vue-tsc`
  - `tailwindcss`, `postcss`, `autoprefixer`
  - `eslint`, `@eslint/js`, `typescript-eslint`, `eslint-plugin-vue`, `eslint-config-prettier`, `globals`
  - `prettier`, `prettier-plugin-tailwindcss`
  - `vitest`, `@vitest/coverage-v8`, `@vue/test-utils`, `happy-dom`
  - `better-sqlite3`, `@types/better-sqlite3`, `@types/papaparse`, `@types/node`
  - `@capacitor/cli`, `@capacitor/android`, `@playwright/test`
- **Precaución:** **NO** instalar `@tauri-apps/*` ni `@sanity/*` ni `sql.js` en Fase 1 (`AGENTS.md` §1).

#### 4. `tsconfig.json`, `tsconfig.node.json` y `tsconfig.sonar.json`
- **`tsconfig.json` (código de app y tests):**
  - Opciones obligatorias: `"strict": true`, `"noImplicitAny": true`, `"noUncheckedIndexedAccess": true`, `"verbatimModuleSyntax": true`, `"noUnusedLocals": true`, `"noUnusedParameters": true`, `"noFallthroughCasesInSwitch": true`, `"exactOptionalPropertyTypes": false` *(recomendado dejar `false` o evaluar cuidadosamente para no complicar props opcionales de Vue)*, `"moduleResolution": "Bundler"`, `"target": "ES2022"`, `"module": "ESNext"`, `"lib": ["ES2023", "DOM", "DOM.Iterable"]`, `"types": ["vite/client"]`, `"paths": { "@/*": ["./src/*"] }`.
  - `"include": ["src/**/*.ts", "src/**/*.d.ts", "src/**/*.vue", "tests/**/*.ts"]`, `"exclude": ["node_modules", "dist", "android", "coverage", "playwright-report", "test-results"]`.
- **`tsconfig.node.json` (archivos de tooling Node):**
  - Para `vite.config.ts`, `vitest.config.ts`, `tailwind.config.ts`, `capacitor.config.ts`, `playwright.config.ts` (`"types": ["node"]`, `"moduleResolution": "Bundler"`, `"strict": true`).
- **Alineación de `tsconfig.sonar.json`:**
  - Ya existe en la raíz. Verificar que sus `compilerOptions` permanezcan idénticas a `tsconfig.json` (o usar `"extends": "./tsconfig.json"` sobrescribiendo únicamente `include`/`exclude` para excluir `tests` del análisis de tipos de producción si así lo prefiere SonarCloud). Mantener `paths: { "@/*": ["./src/*"] }` intacto.

---

### Bloque B — Linter, Formato y Frontera Hexagonal Automática

#### 1. `eslint.config.mjs` (ESLint 9 Flat Config)
- **Por qué Flat Config `.mjs`:** ESLint 9 desaprueba `.eslintrc.*`; usar `.mjs` evita compilar TS antes de lintear y trabaja nativamente con `node` ESM (`"type": "module"`).
- **Capas de reglas:**
  1. `ignores`: `['dist/**', 'coverage/**', 'node_modules/**', 'android/**', '.scannerwork/**', 'playwright-report/**', 'test-results/**']`.
  2. Base JS (`@eslint/js` recommended) + `typescript-eslint` (`recommendedTypeChecked` o `recommended` + reglas de tipos) + `eslint-plugin-vue` (`flat/recommended`).
  3. **`parserOptions` para `.vue` + TS:** `vue-eslint-parser` con `parser: tseslint.parser` y `extraFileExtensions: ['.vue']`.
  4. **Seguridad y estándares obligatorios:**
     - `'vue/no-v-html': 'error'` (`RNF-05` — cero XSS).
     - `'vue/multi-word-component-names': 'off'` o `'error'` *(si se activa, `App.vue` se excluye o se mantiene `'error'` salvo `App.vue` para fomentar nombres descriptivos en PascalCase)*.
     - `'vue/require-default-prop': 'off'` *(indispensable en Vue 3.5+ cuando se usa Reactive Props Destructure `const { disabled = false } = defineProps<Props>()`, ya que la regla clásica no siempre detecta defaults nativos en la desestructuración)*.
     - `'@typescript-eslint/no-explicit-any': 'error'`.
     - `'@typescript-eslint/consistent-type-imports': ['error', { prefer: 'type-imports', fixStyle: 'inline-type-imports' }]` (refuerza `verbatimModuleSyntax`).
     - `'no-console': ['warn', { allow: ['warn', 'error'] }]` en `src/**` (permitido libre en `scripts/**`).
  5. **Frontera Hexagonal automática (`no-restricted-imports`, `RNF-10`):**
     - **Bloque `files: ['src/core/**/*.ts']`:** prohibir `vue`, `pinia`, `vue-router`, `@capacitor/*`, `@tauri-apps/*`, `@/database/**`, `../database/**`, `@/modules/**`, `@/platform/**`, `@/shared/**` (salvo tipos/puros si aplica; el dominio puro en `src/core/` no depende de UI, DB ni plataforma).
     - **Bloque `files: ['src/database/**/*.ts', 'src/modules/**/*.{ts,vue}', 'src/shared/**/*.{ts,vue}', 'src/router/**/*.ts']`:** prohibir `@capacitor/*`, `@tauri-apps/*`, `@/platform/capacitor/**`, `@/platform/tauri/**`.
     - **Bloque `files: ['src/main.ts']`:** puede importar la factory `src/platform/index.ts` (nunca plugins `@capacitor/*` directos si pasan por la factory).
     - **Bloque `files: ['scripts/**/*.mjs']`:** configurar `globals.node` y permitir `console.log`.
  6. Al final del array, incluir `eslintConfigPrettier` para desactivar reglas de estilo en conflicto con Prettier.

#### 2. `.prettierrc.json` y `.prettierignore`
- **`.prettierrc.json`:**
  - `semi: true`, `singleQuote: true`, `trailingComma: 'all'`, `printWidth: 100`, `tabWidth: 2`, `endOfLine: 'lf'`.
  - `plugins: ['prettier-plugin-tailwindcss']`, `tailwindConfig: './tailwind.config.ts'`.
- **`.prettierignore`:** `dist/`, `coverage/`, `node_modules/`, `android/`, `pnpm-lock.yaml`, `.scannerwork/`, `playwright-report/`.

---

### Bloque C — Vite, Tailwind CSS (*Taller Urbano Neo-Pop*), Vitest y Capacitor

#### 1. `vite.config.ts`
- Configurar `@vitejs/plugin-vue` y `resolve.alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) }`.
- Configurar `build.target: 'es2022'` (o `'chrome90'` / `'es2020'` pensando en Android System WebView seguro).
- **Precaución:** No incluir `better-sqlite3` ni adaptadores Node en el grafo del cliente; aislar `src/platform/web/nodeSqliteAdapter.ts` para que solo sea importado por tests Node/Vitest.

#### 2. `tailwind.config.ts`, `postcss.config.cjs` y `src/assets/css/main.css`
- **`tailwind.config.ts`:**
  - `content: ['./index.html', './src/**/*.{vue,ts}']`.
  - `fontFamily`: `display: ['Outfit', 'system-ui', 'sans-serif']`, `sans: ['Inter', 'system-ui', 'sans-serif']`.
  - **Tokens centralizados (*Taller Urbano Neo-Pop*, `RC-02`, `RC-06`):** definir colores semánticos respaldados por variables CSS (`--color-surface`, `--color-surface-elevated`, `--color-ink`, `--color-ink-muted`, `--color-brand-primary`, `--color-brand-accent`, `--color-status-ok`, `--color-status-warn`, `--color-status-danger`, `--color-demo-bg`, `--color-demo-ink`) con contraste verificado **`>= 4.5:1`** bajo luz exterior de bazar.
  - **Ergonomía táctil (`RC-01`):** `minHeight: { touch: '48px', cta: '56px' }`, `minWidth: { touch: '48px' }`, `spacing: { 'safe-top': 'env(safe-area-inset-top)', 'safe-bottom': 'env(safe-area-inset-bottom)' }`.
- **`src/assets/css/main.css`:**
  - Directivas `@tailwind base; @tailwind components; @tailwind utilities;`.
  - Definición de variables CSS `:root` (y base `font-variant-numeric: tabular-nums` en `.tabular-nums`).
  - Reglas base de accesibilidad (`focus-visible` de alto contraste, `scroll-margin-top`/`scroll-margin-bottom` para evitar obstrucción por banner Demo / *Bottom Tab Bar* según WCAG 2.2 `2.4.11`), soporte `@media (prefers-reduced-motion: reduce)` y fuentes locales/fallback seguras para ejecución 100 % offline sin depender de Google Fonts CDN en el `.apk`.
  - **Precaución offline-first:** Nunca cargar fuentes mediante `<link href="https://fonts.googleapis.com/...">` bloqueante en `index.html`; usar pila local/auto-hospedada en `src/assets/` o fallback del sistema (`Outfit`, `Inter`, `system-ui`) para que la app no genere peticiones de red ni retrasos en Modo Avión.

#### 3. `vitest.config.ts`
- Usar **`test.projects`** (en lugar de `environmentMatchGlobs`) para garantizar aislamiento limpio:
  1. Proyecto `unit`: `include: ['tests/unit/**/*.spec.ts']`, `environment: 'happy-dom'`.
  2. Proyecto `integration`: `include: ['tests/integration/**/*.spec.ts']`, `environment: 'node'`.
- **Cobertura (`coverage`):**
  - `provider: 'v8'`, `reporter: ['text', 'lcov']`, `reportsDirectory: 'coverage'`.
  - `include: ['src/**/*.{ts,vue}']`.
  - `exclude`: `['src/main.ts', 'src/env.d.ts', 'src/router/**', 'src/database/seeds/**', 'src/platform/web/**', 'src/**/*.d.ts']` *(coherente con `sonar.coverage.exclusions` en `sonar-project.properties`)*.
  - `thresholds`: configurar `lines: 75, functions: 75, branches: 75, statements: 75` como piso global (y verificar en `check-pr` que todo archivo nuevo o modificado tenga `>= 90 %`).
- **Precaución importante para Fase 1:** Como `tests/e2e/**` no corre bajo Vitest, asegurar explícitamente que `exclude` incluya `['tests/e2e/**', 'node_modules/**', 'dist/**']`. Además, incluir en Fase 1 al menos una utilidad pura mínima en `src/shared/utils/` (p. ej. `appVersion.ts` o `formatMoney.ts` base si aplica, o constante de metadatos) con su spec real en `tests/unit/` para que `coverage/lcov.info` se genere con métricas válidas no vacías desde el primer run de CI.

#### 4. `capacitor.config.ts`
- `appId: 'com.lectorpobre.pos'`, `appName: 'LectorPobre POS'`, `webDir: 'dist'`.
- Configuración de plugins base (`StatusBar: { overlaysWebView: false }` o configuración acorde al manejo de `safe-area-inset-*`, `android: { allowMixedContent: false }`).

---

### Bloque D — Shell Mínimo Compilable de Fase 1

Para que `vue-tsc --noEmit`, `pnpm lint`, `pnpm run test:coverage` y `pnpm build` validen código real desde Fase 1:
- `index.html`: idioma `lang="es"`, `<meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />`, título `"LectorPobre POS"`, sin peticiones CDN externas.
- `src/env.d.ts`: referencias `/// <reference types="vite/client" />` y tipado `ImportMetaEnv` para `VITE_APP_ENV`, `VITE_FORCE_DEMO_MODE`, `VITE_LOW_STOCK_DEFAULT`.
- `src/main.ts`, `src/App.vue`, `src/router/index.ts`: arranque mínimo limpio con Pinia + Router + `main.css` (sin `v-html`, sin emojis, sin imports prohibidos).
- `src/shared/utils/envConfig.ts` + `tests/unit/shared/envConfig.spec.ts`: lectura tipada y validada de variables de entorno (`VITE_APP_ENV`, `VITE_FORCE_DEMO_MODE`, `VITE_LOW_STOCK_DEFAULT`), cubierta al `100 %` sin mocks innecesarios, garantizando que `coverage/lcov.info` exista y sea válido para SonarCloud.
- **Limpieza de `.gitkeep`:** eliminar `.gitkeep` en `scripts/`, `src/assets/css/`, `src/router/`, `src/shared/utils/` y cualquier subcarpeta de `tests/` que reciba archivo real (manteniendo `.gitkeep` en las carpetas aún vacías como `src/core/*`, `src/database/*`, `src/modules/*`, `src/platform/*`).

---

### Bloque E — Scripts Automáticos en `scripts/`

Todos escritos en **ESM (`.mjs`)** usando APIs estándar de Node (`node:fs`, `node:path`, `node:child_process`), sin dependencias externas pesadas (salvo `better-sqlite3` en `db:verify`), compatibles con **Windows PowerShell 5.1** y **Linux (`ubuntu-24.04`)**:

1. **`scripts/setup-env.mjs` (`pnpm run setup`):**
   - Verifica existencia de `.env.example` (error claro si falta).
   - Si `.env.local` no existe, lo copia desde `.env.example` (**nunca sobrescribe** un `.env.local` existente).
   - Parsea líneas clave-valor e informa variables vacías o faltantes comparando contra `.env.example`.
   - Verifica si `process.env.ANDROID_HOME` está definido y si la ruta existe.
   - Imprime los siguientes pasos recomendados: `pnpm install`, `pnpm run android:doctor`, `pnpm run db:verify`.

2. **`scripts/verify-sqlite-schema.mjs` (`pnpm run db:verify`):**
   - Busca `src/database/migrations/001_initial_schema.sql`.
   - **Precaución Fase 1 vs Fase 3.2:** En Fase 1 el archivo `001_initial_schema.sql` todavía no existe (se crea en Fase 3.2). Por eso el script debe soportar:
     - Si `001_initial_schema.sql` **no existe** y no se pasó `--strict`: imprime aviso claro `"Migración 001_initial_schema.sql aún no creada (se implementa en Fase 3.2). Esquema pendiente."` y sale con código `0` (o con código `1` si se invoca `--strict`, útil desde Fase 3.2 en adelante).
     - En cuanto `001_initial_schema.sql` **exista**: abre `:memory:` con `better-sqlite3`, valida pragmas (`auto_vacuum = INCREMENTAL` fuera de transacción antes de `WAL`, `foreign_keys = ON`), ejecuta el SQL completo y verifica programáticamente:
       - **Exactamente las 21 tablas:** `categories`, `subcategories`, `products`, `product_variants`, `variant_attributes`, `product_subcategories`, `product_keywords`, `payment_methods`, `work_sessions`, `tickets`, `ticket_items`, `session_cuts`, `session_cut_breakdowns`, `inventory_movements`, `sync_logs`, `partner_locations`, `inventory_notes`, `inventory_note_items`, `partner_settlements`, `partner_settlement_items`, `app_settings`.
       - **Exactamente las 3 vistas:** `v_variant_available_stock`, `v_ticket_totals`, `v_partner_consignment_stock`.
       - **Exactamente los 3 triggers:** `trg_validate_product_subcategory_parent`, `trg_validate_product_subcategory_parent_upd`, `trg_cleanup_subcategories_on_category_change`.
       - **`PRAGMA user_version >= 1`** y **`PRAGMA integrity_check` === `'ok'`**.

3. **`scripts/android-doctor.mjs` (`pnpm run android:doctor`):**
   - Detecta SO (`process.platform`) e inspecciona sin fallar de golpe (reporte tabular con `[OK]`, `[WARN]`, `[MISSING]`):
     - `node` (`>= 22.0.0`).
     - `pnpm` (`>= 12.0.0`).
     - `java -version` y `JAVA_HOME`: valida si la versión mayor es **21** (advierte si es `< 21` como 17, o `> 21` como Java 25, por compatibilidad con Gradle / Capacitor 8, mostrando el comando PowerShell para activar JDK 21 solo en la sesión actual si se mantiene otro JDK global).
     - `ANDROID_HOME` (y fallback `%LOCALAPPDATA%\Android\Sdk` en Windows), verificando existencia de `platform-tools` y `platforms/`.
     - `adb version` en `PATH` o dentro de `$ANDROID_HOME/platform-tools/adb(.exe)`.
     - Carpeta `android/` y `android/gradlew` (informativo en Fase 1, obligatorio en Fase 2).

4. **`scripts/seed-demo.mjs` (`pnpm run seed:demo`):**
   - Esqueleto inicial limpio con docstring JSDoc explicando su propósito determinista (`lectorpobre_demo.db` en Fase 4) y mensaje informativo claro sin tocar archivos reales.

---

### Bloque F — Documentación Interna y Actualización de Workflows CI/CD

1. **`.env.example`:**
   ```dotenv
   # Entorno de desarrollo (sin secretos ni credenciales privadas)
   VITE_APP_ENV=development
   VITE_FORCE_DEMO_MODE=false
   VITE_LOW_STOCK_DEFAULT=3
   ```
2. **`CHANGELOG.md`:**
   - Encabezado estándar **Keep a Changelog** en español + **SemVer**, sección `## [Unreleased]` con subsecciones (`Agregado`, `Cambiado`, `Seguridad`) registrando el scaffolding de Fase 1, y enlaces de comparación al pie del archivo.
3. **`docs/LOCAL_ANDROID_SETUP.md`:**
   - Guía práctica para Windows 10/11 cubriendo:
     - Instalación/uso de **Eclipse Temurin / Oracle JDK 21 LTS** acotado al proyecto sin alterar el `JAVA_HOME` global (documentando explícitamente el comando PowerShell por sesión `$env:JAVA_HOME = 'C:\Program Files\Java\jdk-21'; $env:Path = "$env:JAVA_HOME\bin;$env:Path"` para ejecutar las pruebas de `pnpm run android:doctor` y `gradlew`, además de `org.gradle.java.home` en `android/gradle.properties` en Fase 2).
     - Instalación de **Android Command-Line Tools / Android Studio**, configuración de `ANDROID_HOME`, `platform-tools`, `build-tools` y `platforms;android-35` / `platforms;android-36`.
     - Generación segura de `.keystore` fuera del repo (`%USERPROFILE%\.android-keys\lectorpobre-pos.keystore`), `keystore.properties` (ignorado por Git) y cómo evitar pérdida de datos SQLite al actualizar el `.apk`.
     - Comandos de compilación (`pnpm build`, `pnpm exec cap sync android`, `.\gradlew.bat assembleDebug` / `assembleRelease`) y depuración por USB/Wi-Fi con `adb devices` y `adb install -r`.
4. **Actualización de [`.github/workflows/ci.yml`](../.github/workflows/ci.yml) y [`.github/workflows/release.yml`](../.github/workflows/release.yml):**
   - Retirar en `ci.yml` los dos steps `Phase 0 guard notice` y las condiciones `if: hashFiles('package.json') != ''` / `if: hashFiles('tsconfig.json') != ''` en `quality-and-tests`, `security-scan` y `sonarcloud` (ejecución incondicional desde Fase 1).
   - Quitar `with: version: 9` en los pasos `pnpm/action-setup@v6.1.1` para que tome automáticamente `"packageManager": "pnpm@12.18.0"` desde `package.json`.
   - Actualizar `java-version: '17'` → `'21'` en `android-apk-build` (`ci.yml`) y `build-and-release-apk` (`release.yml`) para compatibilidad con Capacitor 8.
   - *(Opcional en `quality-and-tests`)*: añadir `pnpm run db:verify` tras `pnpm run test:coverage` para ejercitar el script desde el día 1.

---

## 5. Convenciones y Precauciones Obligatorias

| Categoría | Regla / Precaución |
|---|---|
| **Idioma** | Archivos, identificadores, config keys, helpers de tests y scripts en **inglés**. Comentarios del *por qué*, JSDoc (`@file`, `@description`, `@satisfies`), textos UI, docs y nombres `describe`/`it` en **español**. |
| **Frontera Hexagonal (`RNF-10`)** | Verificar que `eslint.config.mjs` bloquee efectivamente `@capacitor/*` fuera de `src/platform/**` y `vue`/`pinia`/`src/database/**` dentro de `src/core/**`. Probar mentalmente o con lint que la regla dispara error ante un import prohibido. |
| **Tests y SonarCloud (`RC-04`)** | Cero archivos `*.spec.ts` / `*.test.ts` dentro de `src/`. Cero `v-html`. Cero `any`. `< 1 %` de duplicación. Cobertura `>= 90 %` en todo código nuevo introducido en Fase 1. |
| **Sin secretos ni binarios (`SEC-01`)** | No crear `.env.local` commiteable ni `.db`/`.keystore`/`.apk` reales. Confirmar que `git status` no muestre archivos ignorables expuestos antes de cada commit. |
| **PowerShell 5.1** | Todos los comandos sugeridos o ejecutados localmente deben separar instrucciones con `;` (nunca `&&`) y revisar `$LASTEXITCODE`. |
| **Commits manuales** | Prohibido hacer `git commit` o `git push` automático; dividir la entrega en commits atómicos manuales ordenados por capa. |

---

## 6. Propuesta de Commits Atómicos para Fase 1

Al concluir la implementación y pasar las 4 puertas locales (`vue-tsc --noEmit`, `pnpm lint`, `pnpm run test:coverage`, `pnpm build`), dividir en commits atómicos:

1. `chore(tooling): configurar package.json, pnpm-workspace, gitattributes y tsconfig estricto`
   - `.gitattributes`, `.editorconfig`, `pnpm-workspace.yaml`, `package.json`, `pnpm-lock.yaml`, `tsconfig.json`, `tsconfig.node.json`, `tsconfig.sonar.json`
2. `chore(lint): configurar ESLint 9 Flat Config con frontera hexagonal y Prettier`
   - `eslint.config.mjs`, `.prettierrc.json`, `.prettierignore`
3. `chore(build): configurar Vite, Tailwind Neo-Pop, Vitest por proyectos y Capacitor`
   - `vite.config.ts`, `vitest.config.ts`, `tailwind.config.ts`, `postcss.config.cjs`, `capacitor.config.ts`
4. `feat(shell): agregar shell mínimo Vue 3.5 compilable y utilidades base con prueba unitaria`
   - `index.html`, `src/env.d.ts`, `src/assets/css/main.css`, `src/router/index.ts`, `src/App.vue`, `src/main.ts`, `src/shared/utils/envConfig.ts`, `tests/unit/shared/envConfig.spec.ts` (+ eliminación de `.gitkeep` correspondientes)
5. `chore(scripts): agregar scripts automáticos de entorno, doctor Android y verificación SQLite`
   - `scripts/setup-env.mjs`, `scripts/verify-sqlite-schema.mjs`, `scripts/android-doctor.mjs`, `scripts/seed-demo.mjs` (+ eliminación de `scripts/.gitkeep`)
6. `docs(setup): agregar .env.example, CHANGELOG.md y guía LOCAL_ANDROID_SETUP.md`
   - `.env.example`, `CHANGELOG.md`, `docs/LOCAL_ANDROID_SETUP.md`
7. `ci(workflows): retirar guardas de Fase 0, alinear pnpm desde packageManager y fijar JDK 21`
   - `.github/workflows/ci.yml`, `.github/workflows/release.yml`

---

## 7. Criterios de Aceptación (Definition of Done de Fase 1)

- [ ] `pnpm install` y `npx pnpm approve-builds` ejecutados en Windows sin errores ni scripts bloqueados (`pnpm-workspace.yaml` con `allowBuilds`).
- [ ] `pnpm exec vue-tsc --noEmit` pasa con `0` errores.
- [ ] `pnpm lint` pasa con `0` errores y `0` warnings (regla `no-restricted-imports` verificada).
- [ ] `pnpm run test:coverage` pasa en verde generando `coverage/lcov.info` con `>= 90 %` en código nuevo.
- [ ] `pnpm build` genera `dist/` sin errores ni dependencias nativas en el bundle.
- [ ] `pnpm run setup`, `pnpm run android:doctor` (validando `[OK]` en Java al activar JDK 21 en la sesión PowerShell) y `pnpm run db:verify` ejecutan correctamente en Windows PowerShell 5.1.
- [ ] Cero archivos de test dentro de `src/`.
- [ ] Al abrir el PR hacia `develop`, los jobs `quality-and-tests`, `security-scan` y `sonarcloud` ejecutan de forma incondicional (sin guardas de Fase 0) y terminan en verde.
