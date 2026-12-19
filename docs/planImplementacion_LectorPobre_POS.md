# Plan de Implementación Paso a Paso — `lectorpobre-pos` (v1.5)

> **Versión:** 1.5 · **Fecha:** 2026-12-15  
> **Alineado con:** [`ERS_LectorPobre_POS.md`](ERS_LectorPobre_POS.md) (`v1.6`) · [`Planificacion_BaseDatos_SQL_LectorPobre_POS.md`](Planificacion_BaseDatos_SQL_LectorPobre_POS.md) (`v2.5`) · [`Arquitectura_Detallada_LectorPobre_POS.md`](Arquitectura_Detallada_LectorPobre_POS.md) (`v2.6`) · [`VyV_LectorPobre_POS.md`](VyV_LectorPobre_POS.md) (`v2.6`) · [`DEVELOPMENT_GUIDELINES.md`](DEVELOPMENT_GUIDELINES.md) (`v1.4`) · `.agents/`  
> **Audiencia:** Desarrollador principal y agentes de codificación IA (Hydrogen, Neon, etc.).  
> **Principio rector:** **Infraestructura GitHub/CI/Releases/SonarCloud primero → scaffolding, scripts automáticos y docs → entorno Android `.apk` → desarrollo POS Mobile-First + Tableta hasta `.apk` productivo → Modo Demo Web y hosting al final.**

---

## Tabla de Contenido

1. [Mapa de Fases y Orden Obligatorio](#1-mapa-de-fases-y-orden-obligatorio)
2. [Fase 0 — Gobernanza GitHub, Automatización de Releases (`.apk`), CI/CD y SonarQube Cloud](#2-fase-0--gobernanza-github-automatización-de-releases-apk-cicd-y-sonarqube-cloud)
3. [Fase 1 — Scaffolding Inicial, Scripts Automáticos y Documentación Interna](#3-fase-1--scaffolding-inicial-scripts-automáticos-y-documentación-interna)
4. [Fase 2 — Configuración de Entorno Local (Solo para `.apk`, sin hosting web)](#4-fase-2--configuración-de-entorno-local-solo-para-apk-sin-hosting-web)
5. [Fase 3 — Desarrollo de la App POS Offline-First (Prioridad `.apk` Mobile + Tableta)](#5-fase-3--desarrollo-de-la-app-pos-offline-first-prioridad-apk-mobile--tableta)
6. [Fase 4 (Último) — Modo Demo Web (`sql.js`) y Hosting de Portafolio](#6-fase-4-último--modo-demo-web-sqljs-y-hosting-de-portafolio)
7. [Anexo — Protocolo Operativo para Agentes IA (Hydrogen / Neon)](#7-anexo--protocolo-operativo-para-agentes-ia-hydrogen--neon)

---

## 1. Mapa de Fases y Orden Obligatorio

```text
[Fase 0: GitHub + Rulesets + CI/CD + Release .apk + SonarCloud]
        │
        ▼
[Fase 1: Scaffolding Vite/Vue/TS/ESLint/Vitest + Scripts + Docs]
        │
        ▼
[Fase 2: Entorno Android SDK/JDK/Capacitor + Compilación .apk base]
        │
        ▼
[Fase 3: Núcleo SQLite 3FN -> Puertos -> UI Mobile/Tableta -> Módulos POS -> E2E/UAT -> Release v0.1.0 / v1.0.0 .apk]
        │
        ▼
[Fase 4 (Último): Modo Demo sql.js + Semillas + Hosting Vercel/GitHub Pages]
```

> **Invariantes transversales (nunca romper en ninguna fase):**
> - **Alcance estricto:** cero login/roles (`RF-27`), cero impresión térmica/ESC-POS (`RF-15`), cero pasarelas bancarias (ni SDK *Tap to Pay* embebido), cero piezas defectuosas/`quality_grade`, cero SDK directo de Sanity, cero barra de búsqueda libre dentro del ticket (`RF-07`), cero compilación Tauri en Fase 1 (Pago Mixto `ticket_payments` SÍ incluido en Fase 1 MVP).
> - **Frontera hexagonal (`RNF-10`):** `src/core/` 100 % TypeScript puro; `@capacitor/*` (y futuro `@tauri-apps/*`) únicamente en `src/platform/`.
> - **Idioma:** 100 % código/SQL/archivos/tests helpers en **inglés**; comentarios del *por qué*, JSDoc (`@satisfies`), textos UI y `describe`/`it` en **español**.
> - **Dinero y SQLite:** importes en centavos MXN (`INTEGER`), comisiones en `bps`, `PRAGMA auto_vacuum = INCREMENTAL` antes de `WAL` y fuera de transacción en BD nueva, `ticket_items` con `UNIQUE (ticket_id, variant_id)`, variante implícita `is_default = 1`, cero `BLOB`s y cero `v-html`.

---

## 2. Fase 0 — Gobernanza GitHub, Automatización de Releases (`.apk`), CI/CD y SonarQube Cloud

### 2.1 Blindaje inicial (`.gitignore`), distribución de carpetas (`.gitkeep`) y documentación base

Antes de generar cualquier código fuente o instalar dependencias, ejecuta estos 3 pasos en orden estricto sobre la raíz de `lectorPobre-pos`:

1. **Paso 1 — Crear `.gitignore` blindado desde el minuto cero (`SEC-01`):**
   Evita desde el primer commit que entren por error llaves de firma, bases de datos locales, CSVs reales o artefactos de compilación:

```gitignore
# Dependencias y builds
node_modules/
dist/
coverage/
.scannerwork/
playwright-report/
test-results/

# Android nativo / Gradle / Firmas (NUNCA versionar llaves ni APKs compilados)
android/app/build/
android/.gradle/
android/local.properties
*.apk
*.aab
*.keystore
*.jks
keystore.properties

# Bases de datos, exportaciones reales y variables privadas
*.db
*.sqlite
*.sqlite3
*.wal
*.shm
*.csv
!tests/fixtures/**/*.csv
.env
.env.*
!.env.example
```

2. **Paso 2 — Crear la distribución completa de carpetas del repositorio con `.gitkeep`:**
   Como Git no rastrea directorios vacíos, crea la arquitectura de carpetas desde el inicio y coloca un archivo `.gitkeep` en cada carpeta vacía para fijar la estructura en `develop` y `main`:

   - `.github/ISSUE_TEMPLATE`, `.github/workflows`, `.vscode`, `scripts`
   - `src/assets/css`, `src/router`
   - `src/core/domain`, `src/core/ports`, `src/core/services`
   - `src/database/migrations`, `src/database/repositories`, `src/database/seeds`
   - `src/platform/capacitor`, `src/platform/web`
   - `src/modules/pos`, `src/modules/inventory`, `src/modules/partners`, `src/modules/sessions`, `src/modules/csv-sync`, `src/modules/settings`
   - `src/shared/components`, `src/shared/utils`
   - `tests/factories`, `tests/unit/core`, `tests/unit/csv`, `tests/unit/modules`, `tests/integration`, `tests/e2e/pages`, `tests/fixtures`

   Comando listo para ejecutar en **Windows PowerShell 5.1** desde la raíz de `lectorPobre-pos`:

```powershell
$dirs = @(
  '.github/ISSUE_TEMPLATE', '.github/workflows', '.vscode', 'scripts',
  'src/assets/css', 'src/router',
  'src/core/domain', 'src/core/ports', 'src/core/services',
  'src/database/migrations', 'src/database/repositories', 'src/database/seeds',
  'src/platform/capacitor', 'src/platform/web',
  'src/modules/pos', 'src/modules/inventory', 'src/modules/partners', 'src/modules/sessions', 'src/modules/csv-sync', 'src/modules/settings',
  'src/shared/components', 'src/shared/utils',
  'tests/factories', 'tests/unit/core', 'tests/unit/csv', 'tests/unit/modules',
  'tests/integration', 'tests/e2e/pages', 'tests/fixtures'
)
foreach ($d in $dirs) {
  New-Item -ItemType Directory -Force -Path $d | Out-Null
  if (-not (Get-ChildItem -Path $d -Force | Where-Object { $_.Name -ne '.gitkeep' })) {
    New-Item -ItemType File -Force -Path (Join-Path $d '.gitkeep') | Out-Null
  }
}
```

   > **Regla de limpieza:** En cuanto una subfase cree el primer archivo real dentro de una carpeta, elimina su `.gitkeep` dentro de ese mismo commit para no dejar archivos vacíos residuales.

3. **Paso 3 — Verificar ubicación de documentación base y `agent-config`:**
   - `AGENTS.md` en raíz; `.agents/rules/` (`quality-security-sonarqube.md`, `sqlite-testing.md`); `.agents/skills/` (`pos-ui-ux-quality/SKILL.md`, `check-pr/SKILL.md`).
   - `README.md` en raíz; `.github/PULL_REQUEST_TEMPLATE.md` y `.github/ISSUE_TEMPLATE/` (`bug_report.md`, `feature_request.md`).
   - `docs/`: `ERS_LectorPobre_POS.md`, `Planificacion_BaseDatos_SQL_LectorPobre_POS.md`, `Arquitectura_Detallada_LectorPobre_POS.md`, `VyV_LectorPobre_POS.md`, `DEVELOPMENT_GUIDELINES.md`, `stack_tecnologico.md` y `planImplementacion_LectorPobre_POS.md`.

---

### 2.2 Protección de ramas (Rulesets) y **Status Checks exactos en GitHub**

Con base en tu estrategia (`Squash` en `develop`, `Merge commit` en `main`, sincronización limpia `main` → `develop` por `git merge --ff-only`), configura dos **Repository Rulesets** en **Settings → Rules → Rulesets**:

| Rama | Método de Merge permitido | Bypass List | **Status Checks requeridos (nombres exactos de job)** |
|---|---|---|---|
| **`develop`** | Solo **`Squash`** | `Repository admin` *(solo para `git merge --ff-only origin/main` tras cada release)* | 1. **`quality-and-tests`** *(desde Fase 1)*<br>2. **`security-scan`** *(desde Fase 1)*<br>3. **`sonarcloud`** *(activar al configurar `SONAR_TOKEN` en Fase 0.6)* |
| **`main`** | Solo **`Merge`** *(Merge commit)* | Ninguno *(0 bypass)* | 1. **`quality-and-tests`** *(desde Fase 1)*<br>2. **`security-scan`** *(desde Fase 1)*<br>3. **`sonarcloud`** *(desde Fase 0.6)*<br>4. **`e2e-smoke`** *(agregar en Fase 3.8 al crear specs Playwright)* |

> **Regla de sincronización post-release (`develop` sin commits basura de PR inverso):**
> Cada vez que fusiones `develop` → `main` con *Merge commit*, ejecuta inmediatamente en tu terminal local (PowerShell 5.1):
> ```powershell
> git fetch origin; git checkout develop; git merge --ff-only origin/main; git push origin develop
> ```
> Así `develop` avanza por *fast-forward* al commit de merge de `main` quedando **`0 commits ahead, 0 commits behind`**.
> - **Nota sobre `android-apk-build`:** NO lo marques como *required status check* en PRs diarios hacia `develop` (compila solo en `main` y tags `v*` para no gastar minutos ni frenar cada PR).

---

### 2.3 Flujo obligatorio por Pull Request y `.github/release.yml`

En **cada PR** (hacia `develop` o hacia `main`) se debe seguir este flujo estandarizado:

1. **Pre-auditoría local con agente o manual (`/check-pr`):** valida `SEC-01`, `vue-tsc`, `lint`, `test:coverage`, `build` y crea commits atómicos manuales en español siguiendo Conventional Commits (`feat`, `fix`, `refactor`, `test`, `docs`, `chore`, `perf`, `style`, `ci`).
2. **Título del PR (en inglés, Conventional Commits):**
   - PR de feature/fix hacia `develop`: `feat(pos): add multi-ticket draft persistence` / `fix(sqlite): fix auto_vacuum pragma ordering`.
   - PR de release `develop` → `main`: `release(vX.Y.Z): <resumen en inglés>`.
3. **Descripción:** completar obligatoriamente `.github/PULL_REQUEST_TEMPLATE.md` en español con trazabilidad (`RF`/`RNF`/`RC` y `UT`/`IT-DB`/`ST`/`SEC`).
4. **Etiquetas (Labels) de GitHub:** asignar siempre una etiqueta compatible con `.github/release.yml` para que las notas de release se clasifiquen automáticamente.
5. **`CHANGELOG.md`:** si el PR agrega funcionalidad visible, corrige errores, fortalece seguridad o prepara un release, actualizar `CHANGELOG.md` (formato **Keep a Changelog** en español + **SemVer**).

Crea `.github/release.yml` en esta fase (y **asegúrate de tener creados estos labels en GitHub → Issues → Labels**):

```yaml
# .github/release.yml — Categorías para "Generate release notes" y workflow de Release
changelog:
  exclude:
    labels:
      - ignore-for-release
      - skip-changelog
      - duplicate
      - invalid
      - wontfix
  categories:
    - title: Cambios Incompatibles (Breaking Changes)
      labels:
        - breaking-change
        - semver-major
    - title: Seguridad y Privacidad
      labels:
        - security
    - title: Nuevas Funcionalidades
      labels:
        - enhancement
        - feat
        - feature
    - title: Correcciones de Errores
      labels:
        - bug
        - fix
    - title: Rendimiento y UI/UX Mobile-First
      labels:
        - perf
        - performance
        - ui/ux
        - a11y
    - title: Refactorización y Pruebas
      labels:
        - refactor
        - test
        - testing
    - title: Documentación
      labels:
        - documentation
        - docs
    - title: Infraestructura, CI/CD y Dependencias
      labels:
        - ci
        - chore
        - dependencies
    - title: Otros Cambios
      labels:
        - "*"
```

---

### 2.4 Automatización de Releases con `.apk` adjunto (`.github/workflows/release.yml`) y Extensiones

> **Importante:** `.github/release.yml` solo da **formato** a las notas. Quien **construye, firma, genera checksums y publica automáticamente el GitHub Release con el `.apk` adjunto** es el workflow **`.github/workflows/release.yml`** al crear un tag semántico (`v0.1.0`, `v1.0.0`, etc.) desde `main`.

#### A. Actions (extensiones de GitHub Actions) para automatizar el `.apk` y Release
1. **`actions/setup-java@v5`** (`distribution: temurin`, `java-version: '21'`): instala JDK 21 LTS para Gradle/Android (requerido por Capacitor 8).
2. **`android-actions/setup-android@v4`**: instala Android SDK y build-tools (`cmdline-tools` modernos, sin el paquete legado `tools`) en el runner `ubuntu-24.04`.
3. **`gradle/actions/setup-gradle@v6`** (`cache-provider: basic`): cachea dependencias Gradle usando caché abierta MIT (`actions/cache`) y reduce tiempos de compilación Android a ~1–2 minutos. *(Nota: desde `v6`, el proveedor por defecto `enhanced` usa `gradle-actions-caching` propietario; fijar `cache-provider: basic` evita depender de términos comerciales o previews).*
4. **`r0adkll/sign-android-release@v1`** *(opcional en MVP, obligatorio para `.apk` de producción firmada desde CI)*: firma `app-release-unsigned.apk` usando la llave almacenada únicamente en **GitHub Encrypted Secrets** (`ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`) para que el `.apk` descargado desde GitHub Releases actualice la app en el teléfono/tableta sin borrar la SQLite local.
   - **Cómo generar la `.keystore` una única vez fuera del repo y subirla a GitHub Secrets (PowerShell):**
     ```powershell
     # 1. Crear carpeta privada fuera de C:\Users\j_pab\Documents\dev\
     New-Item -ItemType Directory -Force -Path "$env:USERPROFILE\.android-keys"
     # 2. Generar keystore única (guardar contraseñas en gestor de contraseñas; NO perderla)
     keytool -genkey -v -keystore "$env:USERPROFILE\.android-keys\lectorpobre-pos.keystore" -alias lectorpobre-pos -keyalg RSA -keysize 2048 -validity 10000
     # 3. Copiar Base64 al portapapeles para pegarlo en el secret ANDROID_KEYSTORE_BASE64 de GitHub
     [Convert]::ToBase64String([IO.File]::ReadAllBytes("$env:USERPROFILE\.android-keys\lectorpobre-pos.keystore")) | Set-Clipboard
     ```
5. **`softprops/action-gh-release@v2`**: crea el Release en GitHub leyendo `.github/release.yml` (`generate_release_notes: true`) y adjunta automáticamente el `.apk` + `SHA256SUMS.txt`.

#### B. Contenido de `.github/workflows/release.yml`

```yaml
name: Release Android APK

on:
  push:
    tags:
      - 'v*.*.*'

# Menor privilegio a nivel global; escritura acotada solo al job que publica el Release
permissions:
  contents: read

concurrency:
  group: release-${{ github.ref }}
  cancel-in-progress: false

env:
  FORCE_JAVASCRIPT_ACTIONS_TO_NODE24: true

jobs:
  build-and-release-apk:
    name: Build & Publish Android APK
    runs-on: ubuntu-24.04
    timeout-minutes: 20
    permissions:
      contents: write
    steps:
      - uses: actions/checkout@v4

      - uses: pnpm/action-setup@73e46992e05b19abd31f2f3c20e0e7370d762115 # v6.1.1
        # Lee "packageManager" de package.json desde Fase 1 (sin fijar version: 9)

      - uses: actions/setup-node@8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce # v7.2.0
        with:
          node-version: '22'
          cache: 'pnpm'

      - run: pnpm install --frozen-lockfile
      - name: Verify no test files inside src/
        run: |
          if find src -type f \( -name '*.spec.ts' -o -name '*.test.ts' \) | grep -q .; then
            echo "Error: se encontraron archivos de prueba dentro de src/ (deben vivir en tests/)."
            exit 1
          fi
      - run: pnpm exec vue-tsc --noEmit
      - run: pnpm lint
      - run: pnpm run test:coverage
      - run: pnpm build

      - uses: actions/setup-java@v5
        with:
          distribution: temurin
          java-version: '21'

      - uses: android-actions/setup-android@v4
      - uses: gradle/actions/setup-gradle@v6
        with:
          cache-provider: basic

      - name: Sync Capacitor Android
        run: pnpm exec cap sync android

      - name: Build Debug APK (MVP / si aún no hay keystore en Secrets)
        if: ${{ vars.USE_SIGNED_RELEASE != 'true' }}
        working-directory: android
        env:
          TAG_NAME: ${{ github.ref_name }}
        run: |
          ./gradlew assembleDebug
          cp app/build/outputs/apk/debug/app-debug.apk "../lectorpobre-pos-${TAG_NAME}-debug.apk"

      - name: Build & Sign Release APK (Producción)
        if: ${{ vars.USE_SIGNED_RELEASE == 'true' }}
        working-directory: android
        run: ./gradlew assembleRelease

      - name: Sign Release APK
        if: ${{ vars.USE_SIGNED_RELEASE == 'true' }}
        id: sign_app
        uses: r0adkll/sign-android-release@v1
        with:
          releaseDirectory: android/app/build/outputs/apk/release
          signingKeyBase64: ${{ secrets.ANDROID_KEYSTORE_BASE64 }}
          alias: ${{ secrets.ANDROID_KEY_ALIAS }}
          keyStorePassword: ${{ secrets.ANDROID_KEYSTORE_PASSWORD }}
          keyPassword: ${{ secrets.ANDROID_KEY_PASSWORD }}

      - name: Rename Signed APK
        if: ${{ vars.USE_SIGNED_RELEASE == 'true' }}
        env:
          TAG_NAME: ${{ github.ref_name }}
          SIGNED_APK: ${{ steps.sign_app.outputs.signedReleaseFile }}
        run: cp "${SIGNED_APK}" "lectorpobre-pos-${TAG_NAME}.apk"

      - name: Generate SHA256 Checksum
        run: sha256sum lectorpobre-pos-*.apk > SHA256SUMS.txt

      - name: Publish GitHub Release
        uses: softprops/action-gh-release@v2
        with:
          name: "LectorPobre POS ${{ github.ref_name }}"
          generate_release_notes: true
          draft: false
          prerelease: ${{ contains(github.ref_name, '-') }}
          files: |
            lectorpobre-pos-*.apk
            SHA256SUMS.txt
```

> **Ventajas y endurecimiento de `.github/workflows/release.yml`:**
> - **Anti-*script injection*:** `${{ github.ref_name }}` y `${{ steps.sign_app.outputs.signedReleaseFile }}` nunca se interpolan directo dentro de `run:`; se pasan por `env:` (`TAG_NAME`, `SIGNED_APK`).
> - **Pinning SHA en producción:** Al configurar el repo definitivo, fija también por commit SHA completo (como en `pnpm/action-setup`) los Actions externos `android-actions/setup-android`, `gradle/actions/setup-gradle`, `r0adkll/sign-android-release` y `softprops/action-gh-release`.
> - **Flag `vars.USE_SIGNED_RELEASE`:** Al inicio puedes publicar releases de prueba (`v0.1.0-alpha.1` / `v0.1.0`) entregando `lectorpobre-pos-v0.1.0-debug.apk` sin secretos; cuando instales el `.apk` definitivo en el taller, agrega los 4 *Secrets* y crea la variable `USE_SIGNED_RELEASE=true` en **Settings → Secrets and variables → Actions → Variables** sin editar el workflow.

#### C. Extensiones recomendadas en Antigravity / VS Code y cómo instalarlas

Incluye un archivo `.vscode/extensions.json` en el repo para que Antigravity sugiera automáticamente estas extensiones (o instálalas desde terminal PowerShell):

```powershell
# Soporte Vue 3.5 + TypeScript + Tailwind + ESLint + Prettier
code --install-extension Vue.volar
code --install-extension dbaeumer.vscode-eslint
code --install-extension bradlc.vscode-tailwindcss
code --install-extension esbenp.prettier-vscode

# Análisis estático local conectado a SonarCloud (detecta Code Smells / S5852 / S6819 antes del push)
code --install-extension SonarSource.sonarlint-vscode

# Inspección de pruebas Playwright y esquemas SQLite locales (para tests/dev)
code --install-extension ms-playwright.playwright
code --install-extension qwtel.sqlite-viewer
```

- **Para automatizar la instalación/captura de evidencia del `.apk` en dispositivo físico:** usa **`adb` (Android Platform Tools)** en terminal (o la skill `android-cli` / `android-device-hub` si activas el plugin Android CLI en Antigravity para reflejar pantalla y tomar capturas UAT directamente para tus PRs):
  ```powershell
  adb devices
  adb install -r android\app\build\outputs\apk\debug\app-debug.apk
  ```

---

### 2.5 Tubería de CI/CD en `.github/workflows/ci.yml`

#### A. Buenas prácticas obligatorias en archivos `.yml` (heredadas de `lectorPobre-catalog`)
1. **Menor privilegio (`permissions`):** declarar `permissions: contents: read` en la raíz de `ci.yml` y `release.yml`, otorgando `contents: write` únicamente al job específico que publica el GitHub Release.
2. **Pinning por SHA en Actions de terceros:** fijar por commit SHA completo + comentario de versión (`pnpm/action-setup@73e4699... # v6.1.1`, `actions/setup-node@8fccf15... # v7.2.0`, `SonarSource/sonarqube-scan-action@0303d6b... # v5.0.0`, y los Actions de Android/Release en `ci.yml` y `release.yml`). En instalaciones globales puntuales de CLI (si se añade algún workflow auxiliar como `lighthouse.yml`), usar `--ignore-scripts`.
   - **Nota sobre versiones Node 24 y `setup-gradle@v6`:** Las versiones adoptadas en los workflows (`setup-node@v7.2.0`, `pnpm/action-setup@v6.1.1`, `upload-artifact@v7.0.2`, `download-artifact@v8.0.2`, `setup-android@v4.0.4`, `setup-gradle@v6.4.1`) corren nativamente sobre el runtime Node 24 exigido por `FORCE_JAVASCRIPT_ACTIONS_TO_NODE24: true`. En `actions/setup-node@v7`, el proyecto sigue usando `node-version: '22'` y el caché de pnpm requiere `cache: 'pnpm'` explícito (ya configurado). En `gradle/actions/setup-gradle@v6`, mantener siempre `with: cache-provider: basic` para conservar caché 100 % open-source (`actions/cache`) sin usar `gradle-actions-caching` propietario.
3. **Runners estables y `timeout-minutes` en todos los jobs:** usar `runs-on: ubuntu-24.04` (evita `ubuntu-latest` / Ubuntu 26.04 `resolute`, donde `apt-get` en Playwright provocaba cancelaciones por tiempo) y asignar `timeout-minutes` explícito a **cada job** (`10` en calidad/seguridad/Sonar/E2E; `20` en Gradle/APK).
4. **Disparadores en ramas de trabajo + concurrencia:** incluir `'*-*'` y `'*/**'` en `on.push.branches` junto con `concurrency: { group: ci-${{ github.ref }}, cancel-in-progress: true }` para validar cada rama `feat/*` o `fix/*` desde el primer push sin desperdiciar minutos.
5. **Node 24 para Actions + historial completo (`fetch-depth: 0`):** definir `FORCE_JAVASCRIPT_ACTIONS_TO_NODE24: true` y exigir `fetch-depth: 0` tanto en `security-scan` (Gitleaks sobre todo el historial Git) como en `sonarcloud` (cálculo exacto de *New Code* y cobertura nueva).
6. **Integridad criptográfica y anti-*script injection*:** descargar binarios como Gitleaks forzando TLS `>= 1.2` (`curl --proto "=https" --tlsv1.2`) y validando su hash con `sha256sum -c -` antes de ejecutar; nunca interpolar `${{ github.ref_name }}` ni outputs externos directo en `run:` (pasarlos siempre vía `env:`).
7. **Caché de Playwright sin `--with-deps`:** cachear `~/.cache/ms-playwright` con `actions/cache@v4` usando clave `playwright-chromium-ubuntu-24.04-${{ hashFiles('pnpm-lock.yaml') }}`, condicionar `if: steps.playwright-cache.outputs.cache-hit != 'true'` y ejecutar `pnpm exec playwright install chromium` (sin `--with-deps`).
8. **Reglas YAML de `.github/release.yml`:** cero tabulaciones (`tabs: false`), comodín `"*"` siempre entrecomillado y recordar que GitHub aplica `.github/release.yml` una vez fusionado en `main`.

#### B. Contenido de `.github/workflows/ci.yml`

Siguiendo todas las prácticas anteriores, crea `.github/workflows/ci.yml` desde Fase 0 (con guardas seguras para `e2e-smoke` y `android-apk-build` durante Fase 0/1):

```yaml
name: CI — Quality, Security & APK

on:
  push:
    branches:
      - main
      - develop
      - '*-*'
      - '*/**'
  pull_request:
    branches:
      - main
      - develop

concurrency:
  group: ci-${{ github.ref }}
  cancel-in-progress: true

permissions:
  contents: read

env:
  FORCE_JAVASCRIPT_ACTIONS_TO_NODE24: true

jobs:
  quality-and-tests:
    name: quality-and-tests
    runs-on: ubuntu-24.04
    timeout-minutes: 10
    steps:
      - uses: actions/checkout@v4
        with:
          fetch-depth: 0
      - uses: pnpm/action-setup@73e46992e05b19abd31f2f3c20e0e7370d762115 # v6.1.1
        # Lee "packageManager" de package.json desde Fase 1 (sin fijar version: 9)
      - uses: actions/setup-node@8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce # v7.2.0
        with:
          node-version: '22'
          cache: 'pnpm'
      - run: pnpm install --frozen-lockfile
      - name: Verify no test files inside src/
        run: |
          if find src -type f \( -name '*.spec.ts' -o -name '*.test.ts' \) | grep -q .; then
            echo "Error: se encontraron archivos de prueba dentro de src/ (deben vivir en tests/)."
            exit 1
          fi
      - name: TypeScript typecheck (vue-tsc)
        run: pnpm exec vue-tsc --noEmit
      - name: ESLint (Flat Config + Hexagonal boundary)
        run: pnpm lint
      - name: Vitest unit & SQLite integration tests with coverage
        run: pnpm run test:coverage
      - name: Build production bundle
        run: pnpm build
      - name: Upload coverage report
        uses: actions/upload-artifact@v7
        if: always()
        with:
          name: test-reports
          path: coverage/lcov.info

  security-scan:
    name: security-scan
    runs-on: ubuntu-24.04
    timeout-minutes: 10
    steps:
      - uses: actions/checkout@v4
        with:
          fetch-depth: 0
      - name: Run Gitleaks (Secret Detection)
        run: |
          curl --proto "=https" --tlsv1.2 -sSfLO https://github.com/gitleaks/gitleaks/releases/download/v8.21.2/gitleaks_8.21.2_linux_x64.tar.gz
          curl --proto "=https" --tlsv1.2 -sSfLO https://github.com/gitleaks/gitleaks/releases/download/v8.21.2/gitleaks_8.21.2_checksums.txt
          grep "gitleaks_8.21.2_linux_x64.tar.gz$" gitleaks_8.21.2_checksums.txt | sha256sum -c -
          tar -xzf gitleaks_8.21.2_linux_x64.tar.gz
          ./gitleaks detect --source . -v
          rm -f gitleaks gitleaks_8.21.2_linux_x64.tar.gz gitleaks_8.21.2_checksums.txt
      - uses: pnpm/action-setup@73e46992e05b19abd31f2f3c20e0e7370d762115 # v6.1.1
        # Lee "packageManager" de package.json desde Fase 1 (sin fijar version: 9)
      - uses: actions/setup-node@8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce # v7.2.0
        with:
          node-version: '22'
          cache: 'pnpm'
      - run: pnpm install --frozen-lockfile
      - name: Dependency vulnerability audit
        run: pnpm audit --audit-level=high

  sonarcloud:
    name: sonarcloud
    needs: [quality-and-tests]
    runs-on: ubuntu-24.04
    timeout-minutes: 10
    steps:
      - uses: actions/checkout@v4
        with:
          fetch-depth: 0
      - name: Download Vitest coverage
        uses: actions/download-artifact@v8
        with:
          name: test-reports
          path: coverage
      - name: SonarQube Cloud Scan
        uses: SonarSource/sonarqube-scan-action@0303d6b62e310685c0e34d0b9cde218036885c4d # v5.0.0
        env:
          SONAR_TOKEN: ${{ secrets.SONAR_TOKEN }}

  e2e-smoke:
    name: e2e-smoke
    needs: [quality-and-tests]
    if: hashFiles('tests/e2e/*.spec.ts') != ''
    runs-on: ubuntu-24.04
    timeout-minutes: 10
    steps:
      - uses: actions/checkout@v4
      - uses: pnpm/action-setup@73e46992e05b19abd31f2f3c20e0e7370d762115 # v6.1.1
        # Lee "packageManager" de package.json desde Fase 1 (sin fijar version: 9)
      - uses: actions/setup-node@8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce # v7.2.0
        with:
          node-version: '22'
          cache: 'pnpm'
      - run: pnpm install --frozen-lockfile
      - name: Cache Playwright browsers
        id: playwright-cache
        uses: actions/cache@v4
        with:
          path: ~/.cache/ms-playwright
          key: playwright-chromium-ubuntu-24.04-${{ hashFiles('pnpm-lock.yaml') }}
      - name: Install Playwright browsers
        if: steps.playwright-cache.outputs.cache-hit != 'true'
        run: pnpm exec playwright install chromium
      - name: Run Playwright E2E smoke tests (360x800 & 1024x768)
        run: pnpm run test:e2e
      - uses: actions/upload-artifact@v7
        if: failure()
        with:
          name: playwright-report
          path: playwright-report/

  android-apk-build:
    name: android-apk-build
    needs: [quality-and-tests, security-scan]
    if: (github.ref == 'refs/heads/main' || startsWith(github.ref, 'refs/tags/v')) && hashFiles('android/gradlew') != ''
    runs-on: ubuntu-24.04
    timeout-minutes: 20
    steps:
      - uses: actions/checkout@v4
      - uses: pnpm/action-setup@73e46992e05b19abd31f2f3c20e0e7370d762115 # v6.1.1
        # Lee "packageManager" de package.json desde Fase 1 (sin fijar version: 9)
      - uses: actions/setup-node@8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce # v7.2.0
        with:
          node-version: '22'
          cache: 'pnpm'
      - run: pnpm install --frozen-lockfile
      - run: pnpm build
      - uses: actions/setup-java@v5
        with:
          distribution: temurin
          java-version: '21'
      - uses: android-actions/setup-android@v4
      - uses: gradle/actions/setup-gradle@v6
        with:
          cache-provider: basic
      - run: pnpm exec cap sync android
      - run: cd android && ./gradlew assembleDebug
      - uses: actions/upload-artifact@v7
        with:
          name: lectorpobre-pos-debug-apk
          path: android/app/build/outputs/apk/debug/app-debug.apk
```

> Nota: las guardas `hashFiles('tests/e2e/*.spec.ts') != ''` y `hashFiles('android/gradlew') != ''` evitan fallos en Fase 0/1 mientras se crean los módulos y el proyecto `android/`. Una vez creados `tests/e2e/` y `android/`, elimina ambas guardas para ejecución incondicional.
> Asimismo, en **Fase 1** (apenas existan `package.json`, `pnpm-lock.yaml` y `tsconfig.json`), elimina de `.github/workflows/ci.yml` los dos steps `Phase 0 guard notice` y las condiciones `hashFiles('package.json') != ''` / `hashFiles('tsconfig.json') != ''` en `quality-and-tests`, `security-scan` y `sonarcloud` para dejar su ejecución incondicional.

---

### 2.6 Configuración de SonarQube Cloud (`SonarCloud`)

1. **En SonarQube Cloud (`sonarcloud.io`):**
   - Entra con tu cuenta de GitHub bajo la organización `jose-pablo` → **Analyze new project** → selecciona `Jose-Pablo-Martinez/lectorPobre-pos`.
   - En **Administration → Analysis Method**, **desactiva *Automatic Analysis*** (para usar análisis CI-based con cobertura `lcov.info` de Vitest).
   - Copia el **`SONAR_TOKEN`** generado y agrégalo en GitHub → **Settings → Secrets and variables → Actions → Repository secrets**.
2. **En tu proyecto (`sonar-project.properties` y `tsconfig.sonar.json` en la raíz):**

```properties
# sonar-project.properties
sonar.projectKey=Jose-Pablo-Martinez_lectorPobre-pos
sonar.organization=jose-pablo
sonar.projectName=lectorPobre-pos
sonar.sourceEncoding=UTF-8
sonar.typescript.tsconfigPaths=tsconfig.sonar.json

sonar.sources=src
sonar.tests=tests
sonar.test.inclusions=tests/**/*.spec.ts,tests/**/*.test.ts

sonar.exclusions=node_modules/**,dist/**,android/**,coverage/**,playwright-report/**,test-results/**,scripts/**,**/*.d.ts,src/database/seeds/**
sonar.cpd.exclusions=tests/**,src/database/seeds/**
sonar.coverage.exclusions=tests/**,scripts/**,**/*.d.ts,**/*.config.*,src/main.ts,src/router/**,src/platform/web/**,src/database/seeds/**,src/modules/**/*.vue,src/shared/components/**

sonar.javascript.lcov.reportPaths=coverage/lcov.info
```

- **Nota de cobertura en SonarCloud vs Vitest:** En `sonar.coverage.exclusions` puedes excluir las vistas `.vue` estáticas (acorde a `VyV_LectorPobre_POS.md` §10.2) o incluirlas si agregas tests de componente con `@vue/test-utils`; nunca excluyas `src/core/`, `src/database/` ni `src/modules/*/store/`.
- Crea `tsconfig.sonar.json` extendiendo `tsconfig.json` para que SonarCloud resuelva el alias `@/*` sin depender de builds previos de Vite.

---

## 3. Fase 1 — Scaffolding Inicial, Scripts Automáticos y Documentación Interna

> **Detalle auditado en [`implementationPlans/Subplan_Fase1_LectorPobre_POS.md`](implementationPlans/Subplan_Fase1_LectorPobre_POS.md):** las versiones exactas de Fase 1 (`pnpm@12.18.0`, `typescript ~5.9.3`, `vite ^7.3.8`, `vitest ^4.1.12`, `tailwindcss ^3.4.19`, `eslint ^9.39.5`, Capacitor `^8.7.1`, JDK 21 LTS y `.gitattributes`/`.editorconfig`/`pnpm-workspace.yaml`) siguen la matriz de decisiones verificada contra el entorno local y el registro npm.

### 3.1 Scaffolding base del proyecto

1. **Normalización y proyecto base (`.gitattributes`, `.editorconfig`, `pnpm-workspace.yaml` con `allowBuilds` para `better-sqlite3` y `esbuild`, y `package.json` con `"private": true`, `"type": "module"`, `"packageManager": "pnpm@12.18.0"`, `"engines": { "node": ">=22.0.0", "pnpm": ">=12.0.0" }`):**
   - **Runtime / UI:** `vue` (`^3.5.47`), `vue-router`, `pinia`, `@lucide/vue`, `papaparse`, `@capacitor/core` (`^8.7.1`), `@capacitor/app`, `@capacitor/filesystem`, `@capacitor/haptics`, `@capacitor/preferences`, `@capacitor/share`, `@capacitor/status-bar`, `@capacitor-community/sqlite` (`^8.1.1`).
   - **Dev / Calidad / Testing:** `vite` (`^7.3.8`, o `^6.4.6`), `@vitejs/plugin-vue` (`^6.1.1`), `typescript` (`~5.9.3`, `< 6.0.0`), `vue-tsc`, `tailwindcss` (`^3.4.19`), `autoprefixer`, `postcss`, `eslint` (`^9.39.5`, `< 10.0.0`), `@eslint/js`, `typescript-eslint`, `eslint-plugin-vue`, `eslint-config-prettier`, `globals`, `prettier`, `prettier-plugin-tailwindcss`, `vitest` (`^4.1.12`), `@vitest/coverage-v8`, `@vue/test-utils`, `happy-dom`, `better-sqlite3`, `@types/better-sqlite3`, `@types/papaparse`, `@types/node`, `@capacitor/cli`, `@capacitor/android`, `@playwright/test`.
   - *(Para Fase 4 se agregará `sql.js` al implementar `src/platform/web/`).*
2. **Configuraciones estrictas y shell mínimo compilable:**
   - `tsconfig.json`, `tsconfig.node.json` y alineación de `tsconfig.sonar.json`: `"strict": true`, `"noImplicitAny": true`, `"noUncheckedIndexedAccess": true`, `"verbatimModuleSyntax": true`, `"paths": { "@/*": ["./src/*"] }`.
   - `eslint.config.mjs` (ESLint 9 **Flat Config**, sin `.eslintrc.*`): integra `eslint-plugin-vue` (`flat/recommended`), `typescript-eslint`, `prettier` y **`no-restricted-imports`** bloqueando:
     - `@capacitor/*` y `@tauri-apps/*` en `src/core/**`, `src/database/**`, `src/modules/**`, `src/shared/**`, `src/router/**`.
     - `vue`, `pinia`, `vue-router`, `src/database/**`, `src/modules/**`, `src/platform/**`, `src/shared/**` dentro de `src/core/**`.
   - `vitest.config.ts`: `test.projects` separando `unit` (`happy-dom`) e `integration` (Node + `better-sqlite3`), y cobertura V8 (`lcov` + `text`) ejercitada desde Fase 1 con un shell web mínimo (`index.html`, `src/env.d.ts`, `src/App.vue`, `src/main.ts`, `src/router/index.ts`, `src/shared/utils/envConfig.ts` + `tests/unit/shared/envConfig.spec.ts`).
   - `capacitor.config.ts`: `appId: 'com.lectorpobre.pos'`, `appName: 'LectorPobre POS'`, `webDir: 'dist'`.
   - `tailwind.config.ts`: tokens *Taller Urbano Neo-Pop* (`Outfit`, `Inter`), utilidades `tabular-nums`, sin hexadecimales hardcodeados fuera del tema ni `<link>` externos a Google Fonts CDN.

### 3.2 Scripts automáticos en `scripts/` (productividad y consistencia)

Implementa estos scripts ejecutables con `node` desde `package.json`:

1. **`scripts/setup-env.mjs` (`"setup": "node scripts/setup-env.mjs"`):**
   - Equivalente al de `lectorPobre-catalog`: verifica `.env.example`, crea `.env.local` **sin sobrescribir** si ya existe, detecta variables vacías, valida si existe `ANDROID_HOME` y muestra los siguientes pasos en consola (`pnpm install`, `pnpm run android:doctor`, `pnpm run db:verify`).
2. **`scripts/verify-sqlite-schema.mjs` (`"db:verify": "node scripts/verify-sqlite-schema.mjs"`):**
   - Abre una BD temporal en memoria con `better-sqlite3`, ejecuta `src/database/migrations/001_initial_schema.sql`, verifica los pragmas, las **25 tablas** *(incluyendo `ticket_payments` en `EXPECTED_TABLES`)*, **3 vistas** (`v_variant_available_stock`, `v_ticket_totals`, `v_partner_consignment_stock`), **3 triggers** de subcategorías y `PRAGMA integrity_check`. En Fase 1/2 (antes de Fase 3.2, cuando aún no existe `001_initial_schema.sql`), informa que el esquema está pendiente y sale con código `0` salvo que se invoque `--strict`.
3. **`scripts/android-doctor.mjs` (`"android:doctor": "node scripts/android-doctor.mjs"`):**
   - Diagnostica en Windows/macOS/Linux si están disponibles `node` (`>= 22.0.0`), `pnpm` (`>= 12.0.0`), `java` (**JDK 21 LTS**; advierte si es `< 21` como 17 o `> 21` como Java 25 por compatibilidad con Gradle/Capacitor 8, e indica cómo activar JDK 21 solo para la sesión actual), variable `ANDROID_HOME`, `adb` y la carpeta `android/`, indicando qué falta antes de compilar un `.apk`.
4. **`scripts/seed-demo.mjs` (`"seed:demo": "node scripts/seed-demo.mjs"`):** *(se completa en Fase 4)*
   - Genera datos sintéticos deterministas (productos simples, productos con variantes, sesiones de ejemplo) consumibles por el Modo Demo (`lectorpobre_demo.db`) sin tocar datos reales.

### 3.3 Documentación interna necesaria

Crea o completa dentro del repositorio antes de programar lógica:
- **`.env.example`:** variables de desarrollo no sensibles (`VITE_APP_ENV=development`, `VITE_FORCE_DEMO_MODE=false`, `VITE_LOW_STOCK_DEFAULT=3`).
- **`CHANGELOG.md`:** encabezado Keep a Changelog + sección `## [Unreleased]` lista para registrar `v0.1.0`.
- **`docs/LOCAL_ANDROID_SETUP.md`:** guía interna paso a paso en Windows documentando la decisión de mantener el `JAVA_HOME` global del equipo (p. ej. JDK 25) y activar **JDK 21 LTS** solo para este proyecto durante las pruebas de `android:doctor` y compilación Android (comando de sesión PowerShell y wrapper `scripts/android-gradle.mjs`, manteniendo `android/gradle.properties` portable sin `org.gradle.java.home`), además de Android Command-Line Tools / SDK (`android sdk install`), creación de `.keystore` fuera del repo, compilación de `.apk` firmada sin perder datos de SQLite y depuración por USB/Wi-Fi con `adb`.
- **`.vscode/extensions.json`:** *(ya creado en Fase 0; verificar alineación con la sección 2.4 C)*.

---

## 4. Fase 2 — Configuración de Entorno Local (Solo para `.apk`, sin hosting web)

> **Detalle auditado en [`implementationPlans/Subplan_Fase2_LectorPobre_POS.md`](implementationPlans/Subplan_Fase2_LectorPobre_POS.md):** incluye el wrapper portable `scripts/android-gradle.mjs`, el endurecimiento de `AndroidManifest.xml` (`allowBackup="false"`, `SystemBars` edge-to-edge, `launchMode="singleTask"`) y la evaluación de `@capacitor/clipboard`. En esta fase **NO** se configura Vercel ni GitHub Pages (eso va en Fase 4). El único objetivo es dejar tu máquina lista para compilar e instalar el `.apk` base.

1. **Instalar dependencias y aprobar builds nativos en Windows:**
   ```powershell
   pnpm install
   npx pnpm approve-builds
   ```
   *(Validado vía `allowBuilds` en `pnpm-workspace.yaml` para `esbuild` y `better-sqlite3` en tests de integración SQLite real).*
2. **Activar JDK 21 en la sesión actual (decisión: conservar JDK 25 global y usar JDK 21 solo para este proyecto):**
   ```powershell
   $env:JAVA_HOME = 'C:\Program Files\Java\jdk-21'; $env:Path = "$env:JAVA_HOME\bin;$env:Path"
   java -version
   ```
   *(Verificar que imprima `21.x`; este cambio aplica únicamente a la ventana actual de PowerShell sin modificar tus variables globales).*
3. **Generar `.env.local` y diagnosticar entorno:**
   ```powershell
   pnpm run setup
   pnpm run android:doctor
   ```
4. **Completar Android SDK (si `android:doctor` reporta faltantes):**
   - Configurar `ANDROID_HOME` (`%LOCALAPPDATA%\Android\Sdk`) con `platform-tools` (`adb`), `platforms;android-36`, `build-tools;36.0.0` (y `platforms;android-35` / `build-tools;35.0.0`) usando `android sdk install`.
   - Mantener `android/gradle.properties` libre de `org.gradle.java.home` para no romper CI en `ubuntu-24.04`; compilar siempre mediante `pnpm run android:apk:debug` (`scripts/android-gradle.mjs`), que inyecta JDK 21 solo al subproceso Gradle aunque el equipo tenga JDK 25 global.
5. **Inicializar plataforma Android, endurecer configuración nativa y probar el primer `.apk` base:**
   ```powershell
   pnpm build; pnpm exec cap add android; pnpm exec cap sync android
   pnpm run android:doctor -- --strict
   pnpm run android:apk:debug
   ```
   - Verificar con `adb devices` y `adb install -r` (celular Android o tableta conectada por USB con Depuración USB activa) que la app shell vacía instala, respeta *edge-to-edge* (`SystemBars`) y conserva el estado al volver de segundo plano (`singleTask`).

---

## 5. Fase 3 — Desarrollo de la App POS Offline-First (Prioridad `.apk` Mobile + Tableta)

> **Protocolo estándar por cada subfase (`3.1` → `3.9`):**
> 1. Crear rama corta desde `develop` (`feat/...` o `test/...`).
> 2. Leer los contratos aplicables en `docs/` y las reglas/skills en `.agents/`.
> 3. Retirar los `.gitkeep` de las carpetas donde se creen archivos reales.
> 4. Implementar en orden estricto por capas: **dominio puro → persistencia SQLite → store Pinia → componentes/vistas Vue → pruebas unitarias/integración**.
> 5. Ejecutar siempre la puerta local antes de entregar:
>    `pnpm exec vue-tsc --noEmit; pnpm lint; pnpm run test:coverage; pnpm build`
> 6. Auditar con `/check-pr` (`.agents/skills/check-pr/SKILL.md`), dividir en commits atómicos manuales, crear PR con **Squash** hacia `develop` y etiquetar acorde a `.github/release.yml`.

---

### 3.1 Núcleo de Dominio Puro, Contratos de Puertos y Fábricas de Pruebas (`src/core/`, `tests/factories/`)

- **Rama sugerida:** `feat/core-domain-ports`
- **Requisitos cubiertos:** `RF-03`, `RF-04`, `RF-05`, `RF-06`, `RF-13`, `RF-16`, `RF-19`, `RF-20`, `RF-28`, `RF-29`, `RF-30`, `RF-32`, `RF-33`, `RF-34`, `RF-35`, `RF-36`, `RF-37`, `RF-38`, `RF-39`, `RNF-05`, `RNF-06`, `RNF-08`, `RNF-10`

#### Archivos a crear
1. **Modelos y errores en `src/core/domain/`:**
   - `errors.ts`: clase `AppError` y objeto `APP_ERROR_CODES` (`as const`) con los **19 códigos cerrados** (`INSUFFICIENT_STOCK`, `PRODUCT_NOT_FOUND`, `VARIANT_NOT_FOUND`, `PARTNER_NOT_FOUND`, `INSUFFICIENT_CONSIGNMENT_STOCK`, `SUBCATEGORY_CATEGORY_MISMATCH`, `TICKET_NOT_EDITABLE`, `EMPTY_TICKET`, `EMPTY_INVENTORY_NOTE`, `INVALID_AMOUNT`, `PROMOTION_NOT_FOUND`, `INVALID_PROMOTION_RULE`, `SESSION_ALREADY_CLOSED`, `INVALID_CSV_FORMAT`, `INVALID_CSV_HEADER`, `CSV_LIMIT_EXCEEDED`, `BACKUP_CORRUPTED`, `MIGRATION_FAILED`, `FILE_TRANSFER_CANCELLED`).
   - `product.ts`: `Product`, `ProductVariant`, `VariantAttribute`, `ProductScope` (`'web_sync' | 'pos_only'`), `Category`, `Subcategory`, `StockStatus` (`'available' | 'low_stock' | 'out_of_stock'`).
   - `ticket.ts`: `Ticket`, `TicketItem`, `TicketPayment`, `TicketDiscount`, `DiscountSourceType` (`'auto_promo' | 'manual_promo' | 'house_discount' | 'courtesy'`), `DiscountKind` (`'fixed_cents' | 'percent_bps' | 'bundle_price' | 'buy_x_get_y' | 'combo'`), `TicketStatus` (`'draft' | 'confirmed' | 'cancelled'`), `PaymentMethod`, `PaymentMethodCode` (`'cash' | 'transfer' | 'terminal'`), `PaymentFeeConfig`, `ConfirmTicketPaymentInput`, `ConfirmTicketInput`.
   - `promotion.ts`: `Promotion`, `PromotionTarget`, `PromoType` (`'bundle_price' | 'buy_x_get_y' | 'percent_off' | 'fixed_amount_off' | 'combo'`), `PromoScopeType`, `PromoTargetType`, `EvaluatedPromoDiscount`.
   - `session.ts`: `WorkSession`, `SessionCut`, `SessionCutBreakdown`, `TransferPaymentInfo`.
   - `inventory.ts`: `InventoryMovement`, `MovementType` (10 valores exactos: `'ticket_sale' | 'ticket_cancel_restore' | 'ticket_cancel_no_restore' | 'restock' | 'manual_adjust' | 'csv_import' | 'initial_load' | 'partner_consignment_out' | 'partner_consignment_return' | 'partner_wholesale_out'`).
   - `partner.ts`: `PartnerLocation`, `PartnerBusinessModel` (`'consignment' | 'wholesale' | 'both'`), `InventoryNote`, `InventoryNoteType` (`'entry' | 'partner_consignment_out' | 'partner_consignment_return' | 'partner_wholesale_out'`), `InventoryNoteItem`, `PartnerSettlement`, `PartnerSettlementItem`, `PartnerConsignmentBalance`.
   - `csv.ts`: `CsvImportMode` (`'set' | 'delta'`), `CsvStockRow`, `CsvDeltaRow`, `CsvImportAction` (`'create_web_sync' | 'update' | 'delta_adjust' | 'unchanged' | 'error'`), `CsvImportPlan`.
   - `index.ts`: re-exportación tipada (`export type`).
2. **Contratos de puertos en `src/core/ports/`:**
   - `IDatabaseAdapter.ts`: `SqlRunResult`, `IDatabaseTransaction`, `IDatabaseAdapter` (`open`, `close`, `query`, `execute`, `runTransaction`, `getUserVersion`, `setUserVersion`, `checkpointWalTruncate`, `exportDatabaseFile`, `validateAndRestoreDatabase`).
   - `IFileTransferAdapter.ts`: `PickedTextFile`, `PickedBinaryFile`, `IFileTransferAdapter` (`pickCsvFile`, `pickDatabaseBackupFile`, `pickImageFile`, `saveAndShareCsv`, `saveAndShareBinary`, `shareExistingFile`, `cacheThumbnail`).
   - `IDeviceFeedbackAdapter.ts`: `HapticImpact`, `IDeviceFeedbackAdapter` (`impact`, `notifySuccess`, `notifyWarning`, `notifyError`, `copyText`).
   - `IPreferencesAdapter.ts`: `get`, `set`, `remove`.
   - `IClock.ts`: interfaz `IClock` (`nowIsoUtc(): string`) + implementación `SystemClock` (ISO-8601 UTC `...T...Z`).
3. **Servicios puros en `src/core/services/` (`<= 25` líneas por función, máx. 3 parámetros):**
   - `money.ts`: aritmética en **centavos enteros MXN (`INTEGER`)**, `DEFAULT_TERMINAL_COMMISSION_BPS = 500`, `calculateCommissionCents` (soporta `commission_bps` + `fixed_fee_cents` + `commission_tax_bps` redondeado por tramo en `ticket_payments`, devolviendo `0` si `amountCents <= 0`), `calculateGrossProfitCents`, `calculateCashChangeCents` y `formatMxnCents`.
   - `stockRules.ts`: semáforo por variante (`evaluateVariantStockStatus`), estado agregado en tarjeta padre (`out_of_stock` únicamente si **todas** las variantes activas tienen stock `0`), validación de cupo en multi-ticket (`validateDraftReservation`), validación de saldo en consignación (`validateConsignmentBalance`) y filtro `isExportableToWeb(product)` (`productScope === 'web_sync' && sanityId !== null`).
   - `cutCalculator.ts`: agregación de tramos `ticket_payments` de tickets `'confirmed'` por método (`COUNT(DISTINCT ticket_id)` sin duplicar tickets mixtos) separando `physical_cash_gross_cents` (solo tramos `'cash'`, excluyendo `'transfer'`, `'terminal'` y fondo inicial), `opening_cash_float_cents`, `expected_physical_cash_cents`, `counted_physical_cash_cents`, `cash_discrepancy_cents`, `total_all_methods_gross_cents` (**Ingreso Bruto**), `total_discount_cents` (suma informativa de promociones, descuentos de la casa y cortesías), `gross_profit_before_fees_cents` (**Utilidad Bruta**), `total_commission_cents` y `net_profit_cents` (**Ganancia Neta**).
   - `promotionEngine.ts`: motor puro y determinista (`< 100 ms`) que valida reglas (`INVALID_PROMOTION_RULE`), evalúa promociones vigentes (`bundle_price`, `buy_x_get_y` bonificando piezas elegibles de menor precio, `percent_off`, `fixed_amount_off`, `combo` mixto) según `priority` y `is_stackable`, calcula descuentos manuales (`%`, `$ MXN`, cortesía `100 %` y por `ticket_item_id`) y garantiza `SUM(applied_amount_cents) <= subtotal_cents` (`INVALID_AMOUNT`).
   - `partnerCalculator.ts`: cálculo de liquidaciones de consignación en centavos MXN (`gross_sales_cents`, `partner_commission_cents` en `bps`, `net_payout_cents`, `total_production_cost_cents`, `net_profit_cents`) y totales referenciales de remisión/compra en firme.
   - `textNormalizer.ts`: normalización sin acentos + tokenización conjuntiva compartida para catálogo y búsqueda (`normalizeText`, `matchesSearchTokens`), sin regexes ReDoS (`S5852`).
   - `csvCodec.ts`: parser/serializador RFC 4180 sobre `PapaParse`: remoción BOM (`\xEF\xBB\xBF`), rechazo binario `\x00`, límites `<= 1 MB`, `<= 2,000` filas, `<= 15` columnas, cabeceras `P6.5-C` v2 (`sanity_id,variant_key,sku,slug,stock,precio,activo,updated_at,motivo`), modo `set` (agrupación de variantes nuevas bajo `sanity_id` padre) + modo `delta` (plantilla ligera `(sku | sanity_id + variant_key),delta,motivo` para `web_sync` y `pos_only`), y saneamiento ante `=`, `+`, `-`, `@`, `\t`, `\r` prefijando `'` (anti-*CSV Formula Injection*).
   - `pdfPrimitives.ts` + `pdfDocumentLayout.ts` + `ticketPdfBuilder.ts` + `inventoryNotePdfBuilder.ts` + `inventoryStockPdfBuilder.ts` *(el reporte de stock completo `RF-39` se integra en la subfase `3.5` de Inventario)*: constructor puro de PDFs sencillos (`%PDF-`) compartiendo primitivas comunes (`< 1 %` CPD) para **tickets de venta** (incluyendo desglose de promociones, descuentos de la casa y cortesías), **Notas de Entrada (`ENT-`)**, **Remisiones/Consignación/Compra en Firme/Devolución (`REM-`)**, **Liquidaciones (`LIQ-`)** y **Reporte de Inventario Completo (`RF-39`)** sin depender del DOM ni impresión térmica.
4. **Fábricas tipadas en `tests/factories/` y pruebas unitarias:**
   - `ticketFactory.ts` (`makeTicket`, `makeTicketItem`, `makeTicketPayment`, `makeTicketDiscount`), `promotionFactory.ts` (`makePromotion`, `makePromotionTarget`), `sessionFactory.ts` (`makeWorkSession`), `partnerFactory.ts` (`makePartnerLocation`, `makeInventoryNote`, `makePartnerSettlement`).
   - `tests/unit/core/`: `money.spec.ts`, `cutCalculator.spec.ts`, `promotionEngine.spec.ts` (**`UT-PROMO-01`..`UT-PROMO-06`**), `partnerCalculator.spec.ts`, `stockRules.spec.ts`, `textNormalizer.spec.ts`, `ticketPdfBuilder.spec.ts`, `inventoryNotePdfBuilder.spec.ts`, `inventoryStockPdfBuilder.spec.ts` cubriendo **`UT-DOM-01`..`UT-DOM-12`**.
   - `tests/unit/csv/`: `csvCodec.spec.ts` cubriendo **`UT-CSV-01`..`UT-CSV-07`** y **`SEC-05`**.

#### Definition of Done (`3.1`)
- Cobertura de ramas **`>= 90 %`** en `src/core/domain/` y `src/core/services/` sin mockear lógica de dominio.
- Cero imports de `vue`, `pinia`, `@capacitor/*` o `src/database/` dentro de `src/core/` (`SEC-06` validado por `pnpm lint`).

---

### 3.2 Persistencia SQLite 3FN (25 tablas), Repositorios y Adaptadores de Plataforma (`src/database/`, `src/platform/`)

- **Rama sugerida:** `feat/sqlite-3fn-adapters`
- **Requisitos cubiertos:** `RF-01`..`RF-04`, `RF-08`..`RF-14`, `RF-17`..`RF-25`, `RF-28`..`RF-38`, `RNF-01`, `RNF-03`, `RNF-04`, `RNF-05`, `RNF-06`, `RNF-07`, `RNF-09`, `RNF-10`

> **Guía obligatoria de implementación SQL (`docs/Planificacion_BaseDatos_SQL_LectorPobre_POS.md` v2.5):**
> Antes de escribir **una sola línea de SQL o repositorio**, todo agente IA debe leer y seguir literalmente [`Planificacion_BaseDatos_SQL_LectorPobre_POS.md`](Planificacion_BaseDatos_SQL_LectorPobre_POS.md):
> - **§2 (Paso 1):** mapeo campo por campo desde Sanity NoSQL (`category`, `subcategory`, `product`, `productVariant`, `variantAttribute`) hacia SQLite + entidades de entradas y puntos de venta terceros (§2.5) + entidades de promociones y descuentos (§2.6).
> - **§3 y §4 (Pasos 2–3):** diagrama ER completo (**25 tablas**), invariante de variante implícita `is_default = 1` y auditoría de normalización 1FN/2FN/3FN (snapshots históricos permitidos en `ticket_payments`, `ticket_items`, `ticket_discounts`, `inventory_note_items` y `partner_settlement_items`).
> - **§5 (Paso 4):** script DDL exacto de `001_initial_schema.sql`, las **3 vistas** (`v_variant_available_stock`, `v_ticket_totals` con CTEs sin producto cartesiano y fórmula `% + fija + IVA` por tramo de `ticket_payments`, `v_partner_consignment_stock`), los **3 triggers** padre-hija de subcategorías e índices únicos (`idx_unique_default_variant`, `UNIQUE (ticket_id, variant_id)`, `UNIQUE (ticket_id, payment_method_code)`, `UNIQUE (note_id, variant_id)`, `UNIQUE (settlement_id, variant_id)`).
> - **§6 (Paso 5):** consultas SQL de referencia y flujos transaccionales ACID (`BEGIN IMMEDIATE`, `upsertTicketItem`, confirmación validando `SUM(amount_cents) = gross_total_cents` y congelando tramos en `ticket_payments` + `ticket_discounts`, cancelación con `restoreStock`, corte/purga con fondo inicial/arqueo, y §6.5 para notas de entrada, terceros y liquidaciones).
> - **§7 y §8 (Pasos 6–7):** puente CSV `P6.5-C` v2 (`set` y actualización rápida `delta`), respaldo `PRAGMA wal_checkpoint(TRUNCATE)` + `PRAGMA integrity_check`, aislamiento físico de Modo Demo y evolución Fase 2 (Tauri v2 PC / Sync REST).
> - **Regla estricta:** prohibido inventar nombres de tablas, columnas, vistas, índices o triggers distintos a los definidos en [`Planificacion_BaseDatos_SQL_LectorPobre_POS.md`](Planificacion_BaseDatos_SQL_LectorPobre_POS.md).

#### Archivos a crear
1. **Esquema y migraciones en `src/database/`:**
   - `migrations/001_initial_schema.sql`: definición exacta según §5 de `Planificacion_BaseDatos_SQL_LectorPobre_POS.md` (**25 tablas en 3FN**: `categories`, `subcategories`, `products`, `product_variants`, `variant_attributes`, `product_subcategories`, `product_keywords`, `payment_methods`, `work_sessions`, `tickets`, `ticket_items`, `ticket_payments`, `session_cuts`, `session_cut_breakdowns`, `inventory_movements`, `sync_logs`, `partner_locations`, `inventory_notes`, `inventory_note_items`, `partner_settlements`, `partner_settlement_items`, `promotions`, `promotion_targets`, `ticket_discounts`, `app_settings`; **3 vistas** `v_variant_available_stock`, `v_ticket_totals` y `v_partner_consignment_stock`; **3 triggers**; índices únicos; `CHECK` y semillas iniciales incluyendo `last_inventory_note_seq`, `last_settlement_seq` y llaves `transfer_*`).
   - `migrationRunner.ts`: ejecuta al abrir BD: si `PRAGMA user_version === 0`, corre `PRAGMA auto_vacuum = INCREMENTAL;` **antes** de `WAL` y **fuera de transacción**; aplica siempre `PRAGMA foreign_keys = ON;`, `WAL`, `synchronous = NORMAL`, `busy_timeout = 5000`; corre migraciones pendientes *forward-only* incrementando `user_version`.
   - `repositories/` (100 % SQL parametrizado con `?` siguiendo §6 de `Planificacion_BaseDatos_SQL_LectorPobre_POS.md`, sin `BLOB`s):
     - `productRepository.ts`: CRUD manual `pos_only`, creación automática de variante implícita `is_default = 1` en productos simples, alta/edición multi-variante con atributos 3FN y actualización de caché de miniatura sin duplicar descargas cuando hereda del padre.
     - `promotionRepository.ts`: CRUD transaccional de `promotions` + `promotion_targets` (FKs explícitas por `target_type`), listado de promociones vigentes y validación de reglas (`INVALID_PROMOTION_RULE`, `PROMOTION_NOT_FOUND`).
     - `ticketRepository.ts`: `createDraftTicket` (folio monotónico vía `last_ticket_seq`), `upsertTicketItem` (`ON CONFLICT(ticket_id, variant_id)`), `removeTicketItem`, `clearDraftTicket`, `syncAutoPromotions`, `addManualDiscount`, `removeTicketDiscount`, `confirmTicket` en `BEGIN IMMEDIATE` (valida cupo con `WHERE stock >= ?` y `SUM(applied_amount_cents) <= subtotal_cents`, valida tramos únicos `SUM(amount_cents) = gross_total_cents`, lee y congela tarifa vigente de `payment_methods` por cada fila de `ticket_payments` `applied_commission_bps` / `applied_fixed_fee_cents` / `applied_commission_tax_bps`, congela snapshots en `ticket_items` y `ticket_discounts`, descuenta `product_variants.stock`, registra `inventory_movements` `'ticket_sale'`), `cancelConfirmedTicket` (decisión explícita `restoreStock`: `'ticket_cancel_restore'` vs `'ticket_cancel_no_restore'`).
     - `inventoryRepository.ts`: `adjustVariantStock` (`restock` / `manual_adjust` + Kardex), consultas por variante y listado de movimientos.
     - `inventoryNoteRepository.ts`: creación transaccional de Notas de Entrada (`entry`, folio `ENT-`), Envíos en Consignación (`partner_consignment_out`), Devoluciones de Consignación (`partner_consignment_return` validado contra `v_partner_consignment_stock`) y Compras en Firme (`partner_wholesale_out`, `pending` → `paid`), además de consultas cronológicas filtrables por fecha, tipo y aliado.
     - `partnerRepository.ts`: CRUD de `partner_locations` (ej. *Casa Esmeralda*), consulta de saldo vivo en `v_partner_consignment_stock`, registro ACID de liquidaciones (`partner_settlements` + `partner_settlement_items`, folio `LIQ-`) e historial financiero por aliado.
     - `sessionRepository.ts`: apertura/edición/cierre de `work_sessions` (incluyendo `opening_cash_float_cents`), cálculo/inserción inmutable de `session_cuts` (incluyendo `opening_cash_float_cents`, `expected_physical_cash_cents`, `counted_physical_cash_cents`, `cash_discrepancy_cents` y `total_discount_cents`) + `session_cut_breakdowns`, `retention_expires_at = closed_at + 60 días` (ISO-8601 UTC vía `IClock`), consultas históricas y `purgeArchivedSessions` (compactación con `PRAGMA incremental_vacuum` sin tocar `inventory_notes`, `partner_locations`, `partner_settlements`, `promotions` ni `promotion_targets`).
     - `syncRepository.ts`: ejecución transaccional del plan *Dry-Run* CSV v2 tanto en modo `set` (altas `'web_sync'` agrupadas por `sanity_id` + updates) como en modo `delta` (`+N`/`-N` compatible con `web_sync` y `pos_only` por `sku`, validando `stock + delta >= 0` y generando opcionalmente Nota de Entrada `ENT-` con `source = 'csv_delta'`), y registro en `sync_logs`.
     - `settingsRepository.ts`: lectura/escritura de `app_settings` (incluidos datos/QR transferencia `transfer_*`), edición de tarifas en `payment_methods` (`commission_bps`, `fixed_fee_cents`, `commission_tax_bps`) y métodos de respaldo/restauración.
2. **Adaptadores de plataforma en `src/platform/`:**
   - `capacitor/CapacitorSqliteAdapter.ts`: wrapper de `@capacitor-community/sqlite` implementando `IDatabaseAdapter`, `PRAGMA wal_checkpoint(TRUNCATE);`, exportación `lectorpobre-pos-backup-YYYYMMDD-HHmm.db` y restauración validada con `PRAGMA integrity_check` + `user_version` (`BACKUP_CORRUPTED`).
   - `capacitor/CapacitorFileTransferAdapter.ts`: `@capacitor/filesystem` + `@capacitor/share` + descarga/caché local de miniaturas (`<= 240×240 px`) + `pickImageFile()` para QR local.
   - `capacitor/CapacitorHapticsAdapter.ts`: `@capacitor/haptics` (`light`, `medium`, `heavy`) + `copyText()` vía Clipboard nativo WebView / fallback.
   - `capacitor/CapacitorPreferencesAdapter.ts`: `@capacitor/preferences`.
   - `web/nodeSqliteAdapter.ts`: adaptador real sobre `better-sqlite3` para correr la suite completa de integración en Vitest/Node.
   - `index.ts`: factory única de resolución de adaptadores por entorno.
3. **Pruebas de integración reales y rendimiento (`tests/integration/` — prohibido ubicar tests en `src/`):**
   - `database.integration.spec.ts`: **`IT-DB-01`..`IT-DB-15`** y **`SEC-03`** ejecutando `001_initial_schema.sql` real (sin DDL duplicado ni repositorios mockeados), validando en `IT-DB-14` promociones, `promotion_targets`, `ticket_discounts` sin producto cartesiano en `v_ticket_totals` y `total_discount_cents` en corte, y en `IT-DB-15` comisiones variables congeladas (`% + fija + IVA`), `opening_cash_float_cents` y arqueo en `session_cuts`.
   - `performance.spec.ts`: benchmark **`PT-01a`..`PT-01d`** con **`2,000` variantes** sembradas (`< 100 ms` filtro/búsqueda, `< 50 ms` confirmación ACID, `< 500 ms` exportación CSV).

#### Definition of Done (`3.2`)
- `pnpm run db:verify` pasa en verde (**25 tablas**, **3 vistas**, **3 triggers** exactos según `Planificacion_BaseDatos_SQL_LectorPobre_POS.md` v2.5).
- Cobertura **`>= 90 %`** en todo archivo nuevo o modificado (superando el piso histórico `>= 85 %` de `src/database/`), duplicación **`< 1 %`**, `0` tests en `src/` y `IT-DB-01..15`, `SEC-03`, `PT-01a..d` 100 % en verde contra SQLite real.

---

### 3.3 Shell Adaptativo Mobile-First → Tableta, Router y Componentes Base (`src/assets/css/`, `src/shared/`, `src/router/`)

- **Rama sugerida:** `feat/adaptive-shell-ui`
- **Requisitos cubiertos:** `RC-01`, `RC-02`, `RC-03`, `RC-06`, `RC-07`, `RNF-02`, `RNF-05`

#### Archivos a crear
1. **Estilos base (`src/assets/css/main.css`):** tokens *Taller Urbano Neo-Pop* (`Outfit`, `Inter`), clase utilitaria `tabular-nums`, variables *safe area* (`env(safe-area-inset-top)`, `env(safe-area-inset-bottom)`), anillos `focus-visible` de alto contraste (`>= 4.5:1`), `scroll-margin-top`/`bottom` (`WCAG 2.2 2.4.11`) y soporte `@media (prefers-reduced-motion: reduce)`.
2. **Router (`src/router/index.ts`):** rutas `/pos`, `/inventory`, `/partners`, `/sessions`, `/csv-sync`, `/settings` y manejador del botón físico/gesto *Atrás* de Android vía `@capacitor/app` (en `src/platform/capacitor/`).
3. **Utilidades (`src/shared/utils/`):** `formatMoney.ts`, `formatDate.ts`.
4. **Componentes reutilizables en `src/shared/components/` (Vue 3.5 nativo: *Reactive Props Destructure*, `defineModel`, `useTemplateRef`, `useId`, cero `v-html`, cero emojis, solo `@lucide/vue`):**
   - `AppShellLayout.vue`: layout adaptativo Material Design 3 por ancho **y** alto (`useViewportLayout`, sin bloquear orientación según `WCAG 2.2 AA 1.3.4`) — *Bottom Tab Bar* fija con 5 destinos principales en celular vertical (Zona del Pulgar, no ocultable: `POS`, `Inventario` [con sub-tabs *Catálogo* | *Promos* | *Entradas* | *Aliados*], `Sesiones`, `CSV`, `Ajustes`), menú colapsable `AppNavDrawer.vue` con scroll interno en celular horizontal (`height <= 500 px`), y *Navigation Rail* lateral colapsable opcional en tableta XPPen (`768–1279 px`, acceso directo a `/partners`), integrando `DemoBanner.vue` arriba con `env(safe-area-inset-top)` y micro-interacciones rápidas POS (`100–220 ms`, `prefers-reduced-motion`, cero skeletons sobre SQLite local).
   - `TouchButton.vue`: mínimo **`48×48 px`** (`min-h-12 min-w-12`) y variante `cta` **`>= 56 px`** (`min-h-14`).
   - `BottomSheet.vue`: `role="dialog"`, `aria-modal="true"`, `aria-labelledby`, *focus trap*, cierre con `Escape`, retorno de foco y botón explícito de cierre (`WCAG 2.2 2.5.7`).
   - `ConfirmModal.vue`: modal reutilizable para acciones destructivas (`RC-03`) con confirmación simple o doble confirmación explícita.
   - `StockBadge.vue`: semáforo multimodal (texto + icono Lucide + color).
   - `QuantityStepper.vue`: botones `-` / `+` de **`>= 48×48 px`** con separación **`>= 8 px`** y cifras `tabular-nums`.
   - `DemoBanner.vue`: banner fijo `"MODO DEMO — Datos ficticios"` (`RC-07`).
   - `CachedThumbnail.vue`: contenedor `aspect-square` (`<= 240×240 px`) con fallback gráfico offline sin CLS y limpieza obligatoria `URL.revokeObjectURL` en `onBeforeUnmount`.

#### Definition of Done (`3.3`)
- Cero scroll horizontal en `360×800 px` y transición limpia a *Navigation Rail* en `1024×768 px`.
- Tests de componentes en Vitest verificando DOM real, teclado (`Escape`/foco), `aria-live` y limpieza tras `wrapper.unmount()`.

---

### 3.4 Módulo POS — Selector Visual, Multi-Ticket, Promociones y Cobro Rápido (`src/modules/pos/`)

- **Rama sugerida:** `feat/pos-fast-checkout`
- **Requisitos cubiertos:** `RF-06`, `RF-07`, `RF-08`, `RF-09`, `RF-10`, `RF-11`, `RF-12`, `RF-13`, `RF-14`, `RF-32`, `RF-33`, `RF-34`, `RF-35`, `RF-36`, `RF-38`, `RNF-04`, `RNF-09`, `RC-01`, `RC-02`, `RC-03`

#### Stores Pinia (`Setup Stores`)
- `catalogStore.ts`: carga productos padre, variantes, categorías, subcategorías, palabras clave y `v_variant_available_stock` usando `shallowRef` para soportar hasta `2,000` ítems (`<= 150 MB` RAM); búsqueda normalizada y filtros combinables `AND`.
- `promotionsStore.ts`: administra catálogo local de promociones (`promotions` + `promotion_targets`) vía `promotionRepository` para evaluación automática y administración offline.
- `ticketsStore.ts`: crea y conmuta múltiples tickets `'draft'`; toda mutación (`addVariant`, `updateQuantity`, `removeItem`, `clearTicket`, `applyHouseDiscount`, `applyManualPromotion`, `applyCourtesy`, `removeDiscount`) re-evalúa promociones automáticas con `promotionEngine.ts`, escribe primero en `ticketRepository` en SQLite (`RNF-09`) y después actualiza el store; calcula subtotal, descuentos y `totalCents` con precios vigentes; dispara `IDeviceFeedbackAdapter` (`light` al sumar, `medium` al confirmar, `heavy` en `INSUFFICIENT_STOCK`).

#### Vistas y Componentes (`src/modules/pos/`)
- `PosView.vue`: en smartphone (`< 768 px`), ocupa toda la pantalla con el selector visual y ancla abajo un resumen compacto `"Ver ticket (N) · $XX.XX"` + botón `"Cobrar"` (`>= 56 px`) que abre el *Bottom Sheet*; en tableta (`768–1279 px`), muestra **Split View** permanente (selector visual a la izquierda, `MultiTicketTabs` + `ActiveTicketPane` a la derecha).
- `VisualCatalogGrid.vue`: filtros rápidos por categoría/subcategoría/búsqueda normalizada y grid paginado/virtualizado con **1 tarjeta por producto padre**.
- `ProductSelectorCard.vue`: miniatura `CachedThumbnail`, nombre (`line-clamp-2`), precio único o `"Desde $XX.XX"` (`tabular-nums`), `StockBadge` agregado; **1 toque** agrega producto simple, **tap** en producto con variantes abre `VariantQuickPickerModal`.
- `VariantQuickPickerModal.vue`: `role="radiogroup"` (`useId()`), chips táctiles **`>= 48×48 px`** agrupados por atributo, miniatura propia o heredada, precio y stock disponible; variantes agotadas visibles pero atenuadas y deshabilitadas con etiqueta `"Agotado"`.
- `MultiTicketTabs.vue`: pestañas accesibles (`role="tablist"` / `role="tab"`) para alternar borradores y botón `"+ Nuevo ticket"`.
- `ActiveTicketPane.vue`: **estrictamente prohibido incluir input de búsqueda aquí (`RF-07`)**; lista de ítems con `QuantityStepper` en línea, chips visibles de promociones/descuentos aplicados, acceso rápido `"+ Descuento / Promo"` (`>= 48×48 px`) para descuento por ítem o global, precios en `tabular-nums`, separación **`>= 12–16 px`** entre el botón primario `"Cobrar"` (`>= 56 px`) y acciones destructivas (`"Vaciar ticket"` con `ConfirmModal`).
- `DiscountQuickSheet.vue`: *Bottom Sheet* / modal táctil (`>= 48×48 px`) para aplicar al ticket completo o a un `ticket_item_id` individual: chips de porcentaje rápido (`5 %`, `10 %`, `15 %`, `20 %` o `%` libre), monto fijo (`$ MXN`), promociones manuales activas o botón `"Cortesía 100 %"`, con motivo opcional y vista previa en `tabular-nums`.
- `CheckoutSheet.vue` y `TransferPaymentInfoModal.vue`: desglose claro de subtotal, promociones/descuentos aplicados y total neto a cobrar; selector rápido de pago único en `1` toque (`Efectivo`, `Transferencia`, `Terminal (Tarjeta)`) y conmutador táctil `"Dividir pago"` (`RF-38`) para repartir el total entre `2` o `3` métodos distintos (`ticket_payments`) con saldo restante en vivo (`tabular-nums`); muestra comisión configurable por tramo (`% + cuota fija + IVA`) y neto; asistentes offline contextuales (`RF-36`) sobre cada tramo: en **Efectivo**, botones rápidos (`Exacto`, `$50`, `$100`, `$200`, `$500`, `$1,000`) + captura manual y cálculo inmediato de cambio/faltante; en **Transferencia**, botón `"Mostrar datos / QR"` que abre `TransferPaymentInfoModal.vue` con CLABE/banco/beneficiario/QR local sin internet; en **Terminal**, botón `"Copiar monto"` (`>= 48×48 px`) llamando a `copyText` para apps NFC externas (Point Tap / Clip Tap); y confirmación ACID (`< 50 ms`) liberando botón instantáneo para nuevo ticket.
- `PromotionsAdminView.vue` y `PromotionFormSheet.vue`: alta/edición/activación de reglas promocionales locales (`bundle_price`, `buy_x_get_y`, `percent_off`, `fixed_amount_off`, `combo`) con selector táctil de objetivos (`category`, `subcategory`, `product`, `variant`), prioridad, apilamiento y vigencia opcional.

#### Pruebas y DoD (`3.4`)
- Suites en `tests/unit/modules/`: **`UT-UI-01`** (`ticketsStore`), **`UT-UI-02`** (preview con miniatura, **0 inputs de búsqueda dentro del ticket**, badge `"Agotado"` deshabilitado), **`UT-UI-04`** (asistentes offline en `CheckoutSheet`) y cobertura **`>= 70 %`** en `catalogStore` y `ticketsStore`.

---

### 3.5 Módulo Inventario, Variantes, Notas de Entrada y Reporte PDF de Stock (`src/modules/inventory/`)

- **Rama sugerida:** `feat/inventory-variants`
- **Requisitos cubiertos:** `RF-01`, `RF-02`, `RF-05`, `RF-06`, `RF-28`, `RF-39`, `RNF-02`, `RNF-03`

#### Archivos a crear
- `src/core/services/inventoryStockPdfBuilder.ts` (reutilizando `pdfPrimitives.ts` y `pdfDocumentLayout.ts` con `< 1 %` CPD) + `tests/unit/core/inventoryStockPdfBuilder.spec.ts` (**`UT-DOM-12`**): genera el PDF offline de consulta interna con el inventario completo vigente (`web_sync` + `pos_only`), filtros aplicados, semáforo, totales y conmutador opcional de costos, sin alterar `P6.5-C` (`RF-04`).
- `InventoryView.vue` (con navegación interna en móvil a *Catálogo* | *Promos* | *Entradas* | *Aliados*, más botón táctil `"Exportar stock PDF"` para descargar/compartir el listado completo o filtrado vía `inventoryStockPdfBuilder.ts` + `IFileTransferAdapter.saveAndShareBinary`) y `InventoryFiltersBar.vue`: búsqueda difusa local (nombre padre, etiqueta/atributos de variante, SKU, palabras clave) + filtros `AND` por categoría/subcategorías y estado de stock.
- `ProductFormSheet.vue`: formulario Touch-First para **alta manual 1 a 1 (`pos_only` por defecto)** y edición; conmutador *Producto simple* (crea/edita variante implícita `is_default = 1`) vs *Producto con variantes* (`product_variants` + `variant_attributes`, precio, `cost_cents`, SKU opcional y miniatura propia o heredada del padre); limpia subcategorías si cambia `category_id` (coherente con trigger SQLite).
- `StockAdjustModal.vue`: ajustes positivos/negativos (`restock` vs `manual_adjust`) por `variant_id` con motivo obligatorio.
- `KardexHistoryDrawer.vue`: historial cronológico de `inventory_movements` por variante (`stock_before` → `stock_after`, `movement_type`, fecha ISO local).
- `InventoryEntrySheet.vue` e `InventoryNotesReportView.vue`: captura agrupada de **Notas de Entrada** (`ENT-`, fecha/hora exacta, selector visual táctil multi-variante), consulta cronológica filtrable por fechas y generación/compartición de **PDF sencillo de Nota de Entrada** vía `inventoryNotePdfBuilder.ts`.

#### Pruebas y DoD (`3.5`)
- Verificar `UT-DOM-12` (`RF-39`), `IT-DB-07` y `IT-DB-12` integrados con UI/store: alta `pos_only`, creación implícita `is_default = 1`, ajuste con Kardex, nota agrupada `ENT-` con PDF válido, reporte PDF completo de stock (`web_sync + pos_only`) y no duplicación de archivo cuando variante hereda miniatura padre (`RNF-03`).

---

### 3.6 Módulo Puntos de Venta de Terceros — Consignación y Compra en Firme (`src/modules/partners/`)

- **Rama sugerida:** `feat/partners-consignment-wholesale`
- **Requisitos cubiertos:** `RF-28`, `RF-29`, `RF-30`, `RF-31`, `RNF-06`, `RC-01`..`RC-03`

#### Archivos a crear
- `partnersStore.ts` (`Setup Store`): gestiona catálogo de aliados (`partner_locations`, ej. *Casa Esmeralda*), registro ACID de notas (`entry`, `partner_consignment_out`, `partner_consignment_return`, `partner_wholesale_out`), actualización de pago en firme (`pending` → `paid`), liquidaciones de consignación (`settleConsignment`), reporte cronológico independiente (`RF-31`) y disparo de PDFs vía `inventoryNotePdfBuilder.ts`.
- `PartnersView.vue`: vista adaptativa (tarjetas apiladas en smartphone / *Split View* en tableta) mostrando aliados activos, saldo total en consignación y acceso directo a *Enviar mercancía*, *Devolución*, *Liquidar* y *Reporte cronológico*.
- `PartnerFormSheet.vue`: alta y edición de punto de venta tercero (`name`, `business_model`: `'consignment' | 'wholesale' | 'both'`, `default_commission_bps`, contacto y notas).
- `PartnerDispatchSheet.vue`: formulario táctil con el mismo selector visual de variantes para enviar piezas en consignación/compra en firme (`-N` al stock local) o registrar devolución desde consignación (`+N` validado contra `v_partner_consignment_stock`) con exportación inmediata a PDF (`REM-`).
- `PartnerConsignmentBalanceCard.vue` y `PartnerSettlementSheet.vue`: tablero en vivo del saldo por variante en consignación (`v_partner_consignment_stock`), captura de unidades vendidas, cálculo automático en `tabular-nums` de venta bruta, comisión pactada (`bps`), pago neto, costo y ganancia neta, emisión de liquidación (`LIQ-`) y PDF comprobante.

#### Pruebas y DoD (`3.6`)
- Cobertura **`>= 90 %`** en `partnersStore` y nuevos componentes/servicios, verificación de `UT-DOM-09`, `UT-DOM-10`, `IT-DB-13` (consignación *Casa Esmeralda* + compra en firme + aislamiento frente a `session_cuts` y purga de sesiones archivadas + impacto en exportación `P6.5-C`).

---

### 3.7 Módulo Sesiones, Cortes, Historial 2 Meses y Ticket PDF (`src/modules/sessions/`)

- **Rama sugerida:** `feat/sessions-cuts-pdf`
- **Requisitos cubiertos:** `RF-14`, `RF-15`, `RF-16`, `RF-17`, `RF-18`, `RF-19`, `RF-20`, `RF-21`, `RF-22`, `RF-23`, `RF-37`, `RC-03`

#### Archivos a crear
- `sessionStore.ts`: abre sesión activa (`work_sessions`, con `opening_cash_float_cents` opcional), lista tickets de la sesión, calcula totales y comisiones en vivo usando `cutCalculator.ts`, ejecuta corte inmutable (`session_cuts` + `session_cut_breakdowns` con arqueo opcional), consulta historial (`>= 60 días`) y purga manuales (garantizando intactas las tablas de notas, terceros y promociones).
- `SessionsView.vue`: vista adaptativa (tabs en móvil / paneles en tableta) entre **Sesión Activa** e **Historial de Sesiones**, permitiendo abrir/editar el fondo inicial de caja (`opening_cash_float_cents`).
- `ActiveSessionTicketsList.vue`: tarjetas de tickets `'confirmed'` / `'cancelled'` con fecha/hora, método (o desglose de Pago Mixto) y variante; acción **Cancelar ticket** abriendo `ConfirmModal` con opción obligatoria `Devolver piezas al stock` vs `No devolver al stock` (`RF-14`, `RC-03`); acción **Exportar PDF** llamando a `ticketPdfBuilder.ts` + `IFileTransferAdapter.saveAndShareBinary`.
- `SessionCutSummaryCard.vue`: tarjeta de corte con cifras `tabular-nums` resaltando por separado **Venta Bruta en Efectivo Físico (`physical_cash_gross_cents`)**, **Fondo Inicial + Efectivo Esperado en Caja (`expected_physical_cash_cents`)**, campo opcional para **Arqueo Contado (`counted_physical_cash_cents`)** y diferencia (`cash_discrepancy_cents`), Transferencia, Terminal, **Ingreso Bruto**, **Descuentos / Cortesías (`total_discount_cents`)**, **Utilidad Bruta**, **Comisiones** y **Ganancia Neta** (aclarando que corresponde solo a ventas de la sesión, excluyendo terceros); advierte con modal `ConfirmModal` si hay tickets `'draft'` abiertos antes de cerrar sesión (`RC-03`).
- `ArchivedSessionsView.vue`: consulta detallada de sesiones pasadas (`>= 60 días`) y purga manual exigiendo **doble confirmación** si la sesión aún está dentro de sus `60 días` de retención, ejecutando `PRAGMA incremental_vacuum` al terminar.

#### Pruebas y DoD (`3.7`)
- Cobertura **`>= 70 %`** en `sessionStore` (`>= 90 %` en código nuevo), cero referencias a impresión ESC-POS/Bluetooth (`RF-15`) y verificación de cancelación + corte + fondo/arqueo + retención (`IT-DB-06`, `IT-DB-08`, `IT-DB-15`, `UT-DOM-08`).

---

### 3.8 Módulo Sincronización CSV `P6.5-C` v2 (`set` y `delta`) y Ajustes/Respaldo (`src/modules/csv-sync/`, `src/modules/settings/`)

- **Rama sugerida:** `feat/csv-sync-settings-backup`
- **Requisitos cubiertos:** `RF-03`, `RF-04`, `RF-24`, `RF-25`, `RF-27`, `RF-35`, `RF-36`, `RNF-03`, `RNF-05`, `RNF-08`

#### Archivos a crear
- **`src/modules/csv-sync/`:**
  - `syncStore.ts`: lee CSV vía `IFileTransferAdapter.pickCsvFile`, detecta/selecciona modo `set` o `delta`, genera el plan *Dry-Run* con `csvCodec.ts`, aplica en transacción `syncRepository` (permitiendo crear Nota de Entrada `ENT-` si hubo incrementos `+N` en modo `delta`) y dispara exportación `P6.5-C` v2 (`set`) vía `saveAndShareCsv`.
  - `CsvSyncView.vue`, `CsvImportDryRunPanel.vue` (muestra resumen agrupado: nuevos productos + variantes `web_sync`, actualizaciones en `set`, ajustes `delta` `+N`/`-N` en `web_sync`/`pos_only`, opción de Nota de Entrada y errores antes de confirmar), `CsvExportPanel.vue` (muestra conteo exacto de variantes exportables `web_sync AND sanity_id IS NOT NULL`, aclarando exclusión de `pos_only` y descuento previo de salidas a terceros, y botón `"Exportar CSV P6.5-C"`).
- **`src/modules/settings/`:**
  - `settingsStore.ts`: umbral global `low_stock_threshold`, tarifas configurables de comisiones por método (`payment_methods`: `commission_bps`, `fixed_fee_cents`, `commission_tax_bps`), datos/QR local de transferencia (`app_settings` + `pickImageFile`), ejecución de respaldo/restauración `.db`, conmutador de Modo Demo (preparado para Fase 4) y diagnóstico de espacio/registros.
  - `SettingsView.vue`: configuración de comisiones (`% + cuota fija + IVA`, ej. `5 %` por defecto, `2.99 % + $1 + IVA`, `3.6 % + $3 + IVA`), formulario de datos/QR offline de transferencia (banco, beneficiario, CLABE 18 dígitos, imagen QR local), botones táctiles para **Respaldar BD en 1 toque** (`checkpointWalTruncate` → `lectorpobre-pos-backup-YYYYMMDD-HHmm.db`) y **Restaurar respaldo** (`pickDatabaseBackupFile` + `ConfirmModal` + validación `PRAGMA integrity_check` rechazando corruptos con `BACKUP_CORRUPTED`).

#### Pruebas y DoD (`3.8`)
- Cobertura **`>= 70 %`** (`>= 90 %` en nuevo código) en `syncStore` y `settingsStore`, verificación de `IT-DB-09`, `IT-DB-11`, `IT-DB-12`, `UT-CSV-07`, `SEC-04` (XSS en nombres importados sin `v-html`) y `SEC-05` (anti-*CSV Formula Injection*).

---

### 3.9 Pruebas E2E Playwright (`ST-01`..`ST-08`), UAT en Hardware Real y Release `.apk` (`v0.1.0` / `v1.0.0`)

- **Rama sugerida:** `test/e2e-uat-release`
- **Requisitos cubiertos:** `ST-01`..`ST-08`, `PT-01`, `SEC-01`..`SEC-07`, `UAT-01`..`UAT-10`, `RNF-01`..`RNF-04`

#### Actividades paso a paso
1. **Suite E2E Playwright (`tests/e2e/`, `playwright.config.ts`):**
   - Configurar `webServer` (`command: 'pnpm build && pnpm preview --port 4173'`, `url: 'http://localhost:4173'`) y proyectos **`mobile-360x800`** (`360×800 px`) y **`tablet-1024x768`** (`1024×768 px`).
   - Crear Page Objects en `tests/e2e/pages/` (`PosPage.ts`, `InventoryPage.ts`, `PartnersPage.ts`, `SessionsPage.ts`, `CsvSyncPage.ts`) usando exclusivamente locators accesibles (`getByRole`, `getByLabel`, `getByText`, `data-testid`) y **cero `waitForTimeout`**.
   - Automatizar los 8 flujos críticos (`ST-01`..`ST-08` de `VyV_LectorPobre_POS.md`):
     - `ST-01`: multi-ticket + selector visual 1 toque simple / 2 toques variantes (sin buscador en ticket) + descuento de stock (`360×800`).
     - `ST-02`: *Split View* estable en tableta (`1024×768`, targets `>= 48 px`).
     - `ST-03`: búsqueda normalizada + filtros combinados `AND` (`360×800`).
     - `ST-04`: importación CSV v2 *Dry-Run* (`set` + `delta`) y exportación `P6.5-C` v2 (`1024×768`).
     - `ST-05`: cancelación devolviendo stock + corte físico vs terminal 5 % + verificación de `DemoBanner` (`360×800`).
     - `ST-06`: historial de sesiones (retención 60 días) + generación PDF + purga manual (`1024×768`).
     - `ST-07`: nota de entrada, exportación PDF de inventario completo (`RF-39`), envío a tercero (*Casa Esmeralda*), liquidación, reporte cronológico y PDF (`1024×768`).
     - `ST-08`: promoción automática (`3x$50` / `2x1`), descuento manual de la casa / cortesía `100 %`, Pago Mixto (`Efectivo` + `Transferencia`/`Terminal`) + asistentes en caja + PDF con desglose y corte exacto (`360×800` y `1024×768`).
   - En `.github/workflows/ci.yml`, verificar que `e2e-smoke` pasa en `ubuntu-24.04` en `< 10` minutos.
2. **Validación UAT en Hardware Real (`UAT-01`..`UAT-10`, smartphone Android y tableta en Modo Avión real):**
   - Compilar e instalar `.apk` por USB (`adb install -r ...`) y probar físicamente: venta simple en 1 toque, variante en `<= 3` toques, cierre forzado de app conservando borradores `'draft'` (`RNF-09`), respuesta háptica, Pago Mixto, asistentes offline en caja (calculadora de cambio, QR transferencia offline, copiar monto hacia app NFC externa), fondo inicial y arqueo, *Android Share* de PDFs (ticket, reporte de inventario completo `RF-39`, nota de entrada y remisión *Casa Esmeralda*) y CSV `P6.5-C` (`set` + `delta`), respaldo/restauración `.db`, contraste bajo luz exterior (`>= 4.5:1`), consumo de RAM `<= 150 MB` y SQLite `< 20 MB`.
   - Probar actualización instalando un segundo `.apk` firmado con la **misma `.keystore`** comprobando conservación íntegra de datos SQLite.
3. **Liberación oficial del primer release `.apk` (`v0.1.0` MVP / `v1.0.0` Consolidada):**
   - Actualizar `CHANGELOG.md` con los cambios de la versión y enlaces de comparación.
   - Abrir PR `develop` → `main` (`release(v0.1.0): ...` o `release(v1.0.0): ...`), verificar `quality-and-tests`, `security-scan`, `sonarcloud` y `e2e-smoke` en verde, y fusionar con **Merge commit**.
   - Sincronizar `develop` sin commits basura: `git fetch origin; git checkout develop; git merge --ff-only origin/main; git push origin develop`.
   - Activar **`e2e-smoke`** como *required status check* en el Ruleset de `main`.
   - Crear y publicar el tag en `main` (`git tag -a v0.1.0 -m "Release v0.1.0"; git push origin v0.1.0`) para que `.github/workflows/release.yml` genere el GitHub Release con el `.apk` adjunto, `SHA256SUMS.txt` y notas autogeneradas de `.github/release.yml`.

---

## 6. Fase 4 (Último) — Modo Demo Web (`sql.js`) y Hosting de Portafolio

> Se ejecuta **exclusivamente después** de validar el `.apk` en Fase 3, para no desviar el foco de la entrega móvil.

### 4.1 Adaptador Web `sql.js` y Semillas Deterministas (`src/platform/web/`, `src/database/seeds/`)
- Instalar `sql.js` (WASM) e implementar `WebSqlJsDatabaseAdapter` sobre `IDatabaseAdapter` + `WebFileTransferAdapter` (descarga/carga de archivos en navegador) + `NoopFeedbackAdapter` / `LocalStoragePreferencesAdapter`.
- Ejecutar `001_initial_schema.sql` + `scripts/seed-demo.mjs` sobre la BD aislada `lectorpobre_demo.db` (jamás `lectorpobre_prod.db`).
- Validar conmutador en Ajustes y banner superior fijo `"MODO DEMO — Datos ficticios"` visible en todas las rutas (`RF-26`, `RC-07`, `UT-UI-03`, `IT-DB-10`, `ST-05`, `SEC-07`).

### 4.2 Hosting estático para la Demo Web (GitHub Pages o Vercel)
1. **Variable de entorno web:** `VITE_FORCE_DEMO_MODE=true` (fuerza arranque directo en `lectorpobre_demo.db` con datos ficticios cuando corre en navegador público).
2. **Opción A — GitHub Pages (gratis en mismo repo):** configurar `base` en `vite.config.ts` para subruta si aplica y añadir `.github/workflows/deploy-demo.yml` desplegando `dist/` tras build en `main`.
3. **Opción B — Vercel (recomendada si quieres URL limpia tipo `demo-pos.lectorpobre.com`):** conectar el repo `lectorPobre-pos` a Vercel con *Framework Preset: Vite*, Build Command `pnpm build`, Output Directory `dist`, variable `VITE_FORCE_DEMO_MODE=true` y `rewrites` SPA a `/index.html` en `vercel.json`.

---

## 7. Anexo — Protocolo Operativo para Agentes IA (Hydrogen / Neon)

1. **Lectura obligatoria previa por tarea:** consultar `AGENTS.md`, las reglas en `.agents/rules/` y `.agents/skills/pos-ui-ux-quality/SKILL.md` (si toca UI).
2. **Comandos en Windows PowerShell 5.1:** usar `;` (nunca `&&`) y verificar `$LASTEXITCODE`:
   ```powershell
   pnpm exec vue-tsc --noEmit; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
   pnpm lint; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
   pnpm run test:coverage; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
   pnpm build
   ```
3. **Auditoría final obligatoria:** ejecutar el flujo completo de `.agents/skills/check-pr/SKILL.md` (`/check-pr`) antes de cerrar cualquier fase o PR. **Nunca ejecutar `git commit` ni `git push` automáticamente:** entregar siempre los comandos atómicos manuales en Conventional Commits, el checklist prellenado de `PULL_REQUEST_TEMPLATE.md` y las etiquetas recomendadas de `.github/release.yml`.
