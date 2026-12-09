# Plan de Implementación Paso a Paso — `lectorpobre-pos` (v1.0)

> **Versión:** 1.0 · **Fecha:** 2026-12-09  
> **Alineado con:** [`ERS_LectorPobre_POS.md`](ERS_LectorPobre_POS.md) (`v1.2`) · [`Planificacion_BaseDatos_SQL_LectorPobre_POS.md`](Planificacion_BaseDatos_SQL_LectorPobre_POS.md) (`v2.2`) · [`Arquitectura_Detallada_LectorPobre_POS.md`](Arquitectura_Detallada_LectorPobre_POS.md) (`v2.2`) · [`VyV_LectorPobre_POS.md`](VyV_LectorPobre_POS.md) (`v2.2`) · [`DEVELOPMENT_GUIDELINES.md`](DEVELOPMENT_GUIDELINES.md) (`v1.2`) · `agent-config/`  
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
> - **Alcance estricto:** cero login/roles (`RF-27`), cero impresión térmica/ESC-POS (`RF-15`), cero pasarelas bancarias, cero piezas defectuosas/`quality_grade`, cero SDK directo de Sanity, cero barra de búsqueda libre dentro del ticket (`RF-07`), cero compilación Tauri en Fase 1.
> - **Frontera hexagonal (`RNF-10`):** `src/core/` 100 % TypeScript puro; `@capacitor/*` (y futuro `@tauri-apps/*`) únicamente en `src/platform/`.
> - **Idioma:** 100 % código/SQL/archivos/tests helpers en **inglés**; comentarios del *por qué*, JSDoc (`@satisfies`), textos UI y `describe`/`it` en **español**.
> - **Dinero y SQLite:** importes en centavos MXN (`INTEGER`), comisiones en `bps`, `PRAGMA auto_vacuum = INCREMENTAL` antes de `WAL` y fuera de transacción en BD nueva, `ticket_items` con `UNIQUE (ticket_id, variant_id)`, variante implícita `is_default = 1`, cero `BLOB`s y cero `v-html`.

---

## 2. Fase 0 — Gobernanza GitHub, Automatización de Releases (`.apk`), CI/CD y SonarQube Cloud

### 2.1 Estructura inicial y `.gitignore` blindado (`add-initialdoc` → `develop` → `main`)

Antes de generar código fuente, migra la documentación y configuración base al repositorio `lectorPobre-pos`:

1. **Ubicación exacta en la raíz de `lectorPobre-pos/`:**
   - `AGENTS.md` (desde `agent-config/AGENTS.md`)
   - `.agents/rules/quality-security-sonarqube.md` y `.agents/rules/sqlite-testing.md`
   - `.agents/skills/pos-ui-ux-quality/SKILL.md` y `.agents/skills/check-pr/SKILL.md`
   - `README.md` y `.github/PULL_REQUEST_TEMPLATE.md`
   - `.github/ISSUE_TEMPLATE/` (`bug_report.md`, `feature_request.md`)
   - `docs/`: `ERS_LectorPobre_POS.md`, `Planificacion_BaseDatos_SQL_LectorPobre_POS.md`, `Arquitectura_Detallada_LectorPobre_POS.md`, `VyV_LectorPobre_POS.md`, `DEVELOPMENT_GUIDELINES.md`, `stack_tecnologico.md` y `planImplementacion_LectorPobre_POS.md`.
2. **`.gitignore` blindado (`SEC-01`, obligatorio desde el primer commit):**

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
1. **`actions/setup-java@v4`** (`distribution: temurin`, `java-version: 17`): instala JDK 17 para Gradle/Android.
2. **`android-actions/setup-android@v3`**: instala Android SDK y build-tools en el runner `ubuntu-24.04`.
3. **`gradle/actions/setup-gradle@v4`**: cachea dependencias Gradle y reduce tiempos de compilación Android a ~1–2 minutos.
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

permissions:
  contents: write

concurrency:
  group: release-${{ github.ref }}
  cancel-in-progress: false

jobs:
  build-and-release-apk:
    name: Build & Publish Android APK
    runs-on: ubuntu-24.04
    timeout-minutes: 20
    steps:
      - uses: actions/checkout@v4

      - uses: pnpm/action-setup@fe02b34f77f8bc703788d5817da081398fad5dd2 # v4.0.0
        with:
          version: 9

      - uses: actions/setup-node@v4
        with:
          node-version: '22'
          cache: 'pnpm'

      - run: pnpm install --frozen-lockfile
      - run: pnpm exec vue-tsc --noEmit
      - run: pnpm lint
      - run: pnpm exec vitest run
      - run: pnpm build

      - uses: actions/setup-java@v4
        with:
          distribution: temurin
          java-version: '17'

      - uses: android-actions/setup-android@v3
      - uses: gradle/actions/setup-gradle@v4

      - name: Sync Capacitor Android
        run: pnpm exec cap sync android

      - name: Build Debug APK (MVP / si aún no hay keystore en Secrets)
        if: ${{ vars.USE_SIGNED_RELEASE != 'true' }}
        working-directory: android
        run: |
          ./gradlew assembleDebug
          cp app/build/outputs/apk/debug/app-debug.apk ../lectorpobre-pos-${{ github.ref_name }}-debug.apk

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
        run: cp "${{ steps.sign_app.outputs.signedReleaseFile }}" "lectorpobre-pos-${{ github.ref_name }}.apk"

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

> **Ventaja del flag `vars.USE_SIGNED_RELEASE`:** Al inicio puedes publicar releases de prueba (`v0.1.0-alpha.1` / `v0.1.0`) entregando `lectorpobre-pos-v0.1.0-debug.apk` sin configurar secretos todavía; cuando vayas a instalar el `.apk` definitivo en el taller, agregas los 4 *Secrets* y creas la variable de repositorio `USE_SIGNED_RELEASE=true` en **Settings → Secrets and variables → Actions → Variables** sin modificar el workflow.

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

Siguiendo las lecciones aprendidas de `lectorPobre-catalog` (incluyendo la optimización de Playwright en `ubuntu-24.04` con caché de Chromium y Gitleaks verificado por SHA256), crea `.github/workflows/ci.yml` desde Fase 0 (inicialmente fallarán/se omitirán checks hasta crear `package.json` en Fase 1):

```yaml
name: CI — Quality, Security & APK

on:
  push:
    branches:
      - main
      - develop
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
    steps:
      - uses: actions/checkout@v4
        with:
          fetch-depth: 0
      - uses: pnpm/action-setup@fe02b34f77f8bc703788d5817da081398fad5dd2 # v4.0.0
        with:
          version: 9
      - uses: actions/setup-node@v4
        with:
          node-version: '22'
          cache: 'pnpm'
      - run: pnpm install --frozen-lockfile
      - name: TypeScript typecheck (vue-tsc)
        run: pnpm exec vue-tsc --noEmit
      - name: ESLint (Flat Config + Hexagonal boundary)
        run: pnpm lint
      - name: Vitest unit & SQLite integration tests with coverage
        run: pnpm run test:coverage
      - name: Build production bundle
        run: pnpm build
      - name: Upload coverage report
        uses: actions/upload-artifact@v4
        if: always()
        with:
          name: test-reports
          path: coverage/lcov.info

  security-scan:
    name: security-scan
    runs-on: ubuntu-24.04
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
      - uses: pnpm/action-setup@fe02b34f77f8bc703788d5817da081398fad5dd2 # v4.0.0
        with:
          version: 9
      - uses: actions/setup-node@v4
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
    steps:
      - uses: actions/checkout@v4
        with:
          fetch-depth: 0
      - name: Download Vitest coverage
        uses: actions/download-artifact@v4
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
      - uses: pnpm/action-setup@fe02b34f77f8bc703788d5817da081398fad5dd2 # v4.0.0
        with:
          version: 9
      - uses: actions/setup-node@v4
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
      - uses: actions/upload-artifact@v4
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
      - uses: pnpm/action-setup@fe02b34f77f8bc703788d5817da081398fad5dd2 # v4.0.0
        with:
          version: 9
      - uses: actions/setup-node@v4
        with:
          node-version: '22'
          cache: 'pnpm'
      - run: pnpm install --frozen-lockfile
      - run: pnpm build
      - uses: actions/setup-java@v4
        with:
          distribution: temurin
          java-version: '17'
      - uses: android-actions/setup-android@v3
      - uses: gradle/actions/setup-gradle@v4
      - run: pnpm exec cap sync android
      - run: cd android && ./gradlew assembleDebug
      - uses: actions/upload-artifact@v4
        with:
          name: lectorpobre-pos-debug-apk
          path: android/app/build/outputs/apk/debug/app-debug.apk
```

> Nota: las guardas `hashFiles('tests/e2e/*.spec.ts') != ''` y `hashFiles('android/gradlew') != ''` evitan fallos en Fase 0/1 mientras se crean los módulos y el proyecto `android/`. Una vez creado `tests/e2e/`, elimina esa guarda si quieres ejecución obligatoria en `main`.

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

### 3.1 Scaffolding base del proyecto

1. **Inicializar proyecto y paquetes (`package.json` con `"private": true`, `"type": "module"`):**
   - **Runtime / UI:** `vue` (`^3.5`), `vue-router`, `pinia`, `lucide-vue-next`, `papaparse`, `@capacitor/core`, `@capacitor/app`, `@capacitor/filesystem`, `@capacitor/haptics`, `@capacitor/preferences`, `@capacitor/share`, `@capacitor/status-bar`, `@capacitor-community/sqlite`.
   - **Dev / Calidad / Testing:** `vite` (`^6`), `@vitejs/plugin-vue`, `typescript` (`^5`), `vue-tsc`, `tailwindcss` (`^3`), `autoprefixer`, `postcss`, `eslint` (`^9`), `@eslint/js`, `typescript-eslint`, `eslint-plugin-vue`, `eslint-config-prettier`, `prettier`, `prettier-plugin-tailwindcss`, `vitest`, `@vitest/coverage-v8`, `@vue/test-utils`, `happy-dom`, `better-sqlite3`, `@types/better-sqlite3`, `@types/papaparse`, `@capacitor/cli`, `@capacitor/android`, `@playwright/test`.
   - *(Para Fase 4 se agregará `sql.js` al implementar `src/platform/web/`).*
2. **Configuraciones estrictas:**
   - `tsconfig.json`: `"strict": true`, `"noImplicitAny": true`, `"noUncheckedIndexedAccess": true`, `"verbatimModuleSyntax": true`, `"paths": { "@/*": ["./src/*"] }`.
   - `eslint.config.mjs` (ESLint 9 **Flat Config**, sin `.eslintrc.*`): integra `eslint-plugin-vue` (`flat/recommended`), `typescript-eslint`, `prettier` y **`no-restricted-imports`** bloqueando:
     - `@capacitor/*` y `@tauri-apps/*` en `src/core/**`, `src/database/**`, `src/modules/**`, `src/shared/**`.
     - `vue`, `pinia`, `src/database/**` dentro de `src/core/**`.
   - `vitest.config.ts`: cobertura V8 (`lcov` + `text`), `happy-dom` para unitarias/UI y separación limpia para tests Node/SQLite (`better-sqlite3`).
   - `capacitor.config.ts`: `appId: 'com.lectorpobre.pos'`, `appName: 'LectorPobre POS'`, `webDir: 'dist'`.
   - `tailwind.config.ts`: tokens *Taller Urbano Neo-Pop* (`Outfit`, `Inter`), utilidades `tabular-nums`, sin hexadecimales hardcodeados fuera del tema.

### 3.2 Scripts automáticos en `scripts/` (productividad y consistencia)

Implementa estos scripts ejecutables con `node` desde `package.json`:

1. **`scripts/setup-env.mjs` (`"setup": "node scripts/setup-env.mjs"`):**
   - Equivalente al de `lectorPobre-catalog`: verifica `.env.example`, crea `.env.local` **sin sobrescribir** si ya existe, detecta variables vacías, valida si existe `ANDROID_HOME` y muestra los siguientes pasos en consola (`pnpm install`, `pnpm run android:doctor`, `pnpm run db:verify`).
2. **`scripts/verify-sqlite-schema.mjs` (`"db:verify": "node scripts/verify-sqlite-schema.mjs"`):**
   - Abre una BD temporal en memoria con `better-sqlite3`, ejecuta `src/database/migrations/001_initial_schema.sql`, verifica los pragmas, las **16 tablas**, **2 vistas** (`v_variant_available_stock`, `v_ticket_totals`), **3 triggers** de subcategorías y `PRAGMA integrity_check`. Ideal para correr en CI o tras tocar SQL.
3. **`scripts/android-doctor.mjs` (`"android:doctor": "node scripts/android-doctor.mjs"`):**
   - Diagnostica en Windows/macOS/Linux si están disponibles `node` (`>= 20`), `pnpm`, `java` (JDK 17 o 21), variable `ANDROID_HOME`, `adb` y la carpeta `android/`, indicando qué falta antes de compilar un `.apk`.
4. **`scripts/seed-demo.mjs` (`"seed:demo": "node scripts/seed-demo.mjs"`):** *(se completa en Fase 4)*
   - Genera datos sintéticos deterministas (productos simples, productos con variantes, sesiones de ejemplo) consumibles por el Modo Demo (`lectorpobre_demo.db`) sin tocar datos reales.

### 3.3 Documentación interna necesaria

Crea o completa dentro del repositorio antes de programar lógica:
- **`.env.example`:** variables de desarrollo no sensibles (`VITE_APP_ENV=development`, `VITE_FORCE_DEMO_MODE=false`, `VITE_LOW_STOCK_DEFAULT=3`).
- **`CHANGELOG.md`:** encabezado Keep a Changelog + sección `## [Unreleased]` lista para registrar `v0.1.0`.
- **`docs/LOCAL_ANDROID_SETUP.md`:** guía interna paso a paso en Windows para instalar JDK 17, Android Command-Line Tools / SDK, crear `.keystore` fuera del repo, compilar `.apk` firmada localmente sin perder datos de SQLite y depurar por USB/Wi-Fi con `adb`.
- **`.vscode/extensions.json`:** lista recomendada de extensiones de la sección 2.4 C.

---

## 4. Fase 2 — Configuración de Entorno Local (Solo para `.apk`, sin hosting web)

> En esta fase **NO** se configura Vercel ni GitHub Pages (eso va en Fase 4). El único objetivo es dejar tu máquina lista para compilar e instalar el `.apk` base.

1. **Instalar dependencias y aprobar builds nativos en Windows:**
   ```powershell
   pnpm install
   npx pnpm approve-builds
   ```
   *(Aprobar `esbuild` y `better-sqlite3` para los tests de integración SQLite real).*
2. **Generar `.env.local` y diagnosticar entorno:**
   ```powershell
   pnpm run setup
   pnpm run android:doctor
   ```
3. **Instalar JDK 17 y Android SDK (si `android:doctor` reporta faltantes):**
   - Configurar `JAVA_HOME` (Temurin 17) y `ANDROID_HOME` (`%LOCALAPPDATA%\Android\Sdk`) con `platform-tools` (`adb`) y `platforms;android-35` (o la API objetivo de Capacitor).
4. **Inicializar plataforma Android y probar el primer `.apk` base:**
   ```powershell
   pnpm build; pnpm exec cap add android; pnpm exec cap sync android
   cd android; .\gradlew.bat assembleDebug
   ```
   - Verificar con `adb devices` (celular Android o tableta conectada por USB con Depuración USB activa) que la app shell vacía instala y abre correctamente.

---

## 5. Fase 3 — Desarrollo de la App POS Offline-First (Prioridad `.apk` Mobile + Tableta)

Cada subfase termina con `pnpm exec vue-tsc --noEmit; pnpm lint; pnpm run test:coverage; pnpm build`, commits atómicos manuales y verificación contra `.agents/rules/` y `.agents/skills/`.

### 3.1 Núcleo de Dominio Puro y Puertos (`src/core/`)
- **Contratos y modelos (`src/core/domain/`):** `Product`, `ProductVariant`, `VariantAttribute`, `ProductScope`, `WorkSession`, `Ticket`, `TicketItem`, `PaymentMethod` (`cash`, `transfer`, `terminal`), `SessionCut`, `InventoryMovement`, `AppError` y los 14 códigos cerrados de `AppErrorCode` (incluyendo `VARIANT_NOT_FOUND`).
- **Puertos (`src/core/ports/`):** `IDatabaseAdapter`, `IFileTransferAdapter`, `IDeviceFeedbackAdapter`, `IPreferencesAdapter` e `IClock`.
- **Servicios puros (`src/core/services/`):**
  - `money.ts`: centavos `INTEGER`, redondeo de comisiones `bps` (`500 = 5.00 %`), cambio en efectivo.
  - `cutCalculator.ts`: `physical_cash_gross_cents` (solo `cash`), Ingreso Bruto, Utilidad Bruta y Ganancia Neta.
  - `csvCodec.ts`: `PapaParse` UTF-8, remoción BOM, rechazo binario `\x00`, límites `<= 1 MB`, `<= 2,000` filas, `<= 15` columnas, cabeceras `P6.5-C` v2 (`sanity_id,variant_key,sku,slug,stock,precio,activo,updated_at,motivo`), saneamiento anti-*CSV Formula Injection* (`'`).
  - `ticketPdfBuilder.ts`: generación offline de ticket PDF sencillo sin impresión térmica.
- **Pruebas unitarias (`tests/factories/`, `tests/unit/`):** `UT-DOM-01..08`, `UT-CSV-01..06` con **`>= 90 %` de cobertura** (ramas) sin mocks de lógica pura.

### 3.2 Persistencia SQLite 3FN y Adaptadores (`src/database/`, `src/platform/`)
- **Migración `001_initial_schema.sql` (`src/database/migrations/`):** **16 tablas**, `product_variants` (variante implícita `is_default = 1` en simples), `variant_attributes`, `ticket_items` con **`UNIQUE (ticket_id, variant_id)`** y snapshots congelados al confirmar, vistas `v_variant_available_stock` y `v_ticket_totals`, 3 triggers de subcategorías, `last_ticket_seq` en `app_settings` y `inventory_movements.variant_id`.
- **Ciclo de apertura (`IDatabaseAdapter`):** `PRAGMA auto_vacuum = INCREMENTAL;` antes de `WAL` y fuera de transacción cuando `user_version === 0`; `foreign_keys = ON`, `WAL`, `synchronous = NORMAL`, `busy_timeout = 5000`; `runTransaction` (`BEGIN IMMEDIATE ... COMMIT / ROLLBACK`).
- **Repositorios parametrizados (`src/database/repositories/`):** `productRepository`, `ticketRepository`, `inventoryRepository`, `sessionRepository`, `syncRepository`.
- **Adaptadores (`src/platform/capacitor/` y `src/platform/web/nodeSqliteAdapter.ts`):** implementaciones reales para Capacitor Android (`sqlite`, `filesystem`, `share`, `haptics`, `preferences`) y adaptador `better-sqlite3` para Vitest.
- **Integración y rendimiento (`tests/integration/`):** `IT-DB-01..11` (**`>= 85 %` cobertura**) y benchmark `PT-01` con `2,000` variantes (`< 100 ms` búsqueda, `< 50 ms` confirmación ACID, `< 500 ms` CSV).

### 3.3 Shell Adaptativo Mobile-First → Tableta y Componentes Compartidos (`src/shared/`, `src/router/`)
- Aplicar obligatoriamente **`.agents/skills/pos-ui-ux-quality/SKILL.md`**:
  - Smartphone (`360×800 px`): *Bottom Tab Bar* en Zona del Pulgar, *Bottom Sheet* con alternativa de toque simple (`2.5.7`), `0` scroll horizontal, `env(safe-area-inset-*)`.
  - Tableta (`768–1279 px`): *Navigation Rail* compacto + *Split View* (selector visual a la izquierda, ticket y total fijo a la derecha; compatible dedo y *stylus*).
  - Tokens *Taller Urbano Neo-Pop*, `tabular-nums` en montos `$ MXN`, targets `>= 48×48 px` (CTA primario `>= 56 px`), separación destructiva `>= 12 px`, contraste `>= 4.5:1`, **cero emojis** (solo `lucide-vue-next`), botón físico *Atrás* Android (`@capacitor/app`).

### 3.4 Módulo POS — Venta Rápida y Multi-Ticket (`src/modules/pos/`)
- **Selector visual dedicado (`RF-07`):** 1 tarjeta por producto padre con miniatura cacheada (`<= 240×240 px`, herencia padre-variante sin duplicar descargas, `aspect-square` sin CLS); **0 barras de búsqueda dentro de la vista del ticket activo**.
- **Flujo en `<= 3` toques (`RC-01`):** 1 toque añade producto simple; en productos con variantes abre selector táctil rápido (chips `>= 48×48 px`, opciones agotadas atenuadas con badge `"Agotado"`).
- **Multi-ticket y cobro (`RF-08`..`RF-14`, `RNF-09`):** pestañas de borradores persistidos inmediatamente en SQLite, steppers en línea `+`/`-`, métodos `cash` / `transfer` / `terminal (5 %)`, botones rápidos de efectivo (`Exacto`, `$50`, `$100`, `$200`, `$500`), hápticos (`RC-03`) y confirmación ACID instantánea (`UT-UI-01`, `UT-UI-02`).

### 3.5 Módulo Inventario y Variantes (`src/modules/inventory/`)
- Búsqueda difusa local y filtros `AND` (`RF-06`), alta manual 1 a 1 como `pos_only` (simple o multi-variante, `RF-01`), edición y ajustes con trazabilidad en Kardex (`RF-02`), semáforo multimodal de stock (`RF-05`) y caché local optimizada de miniaturas.

### 3.6 Módulo Sesiones, Cortes, Historial 60 Días y PDF (`src/modules/sessions/`)
- Apertura/cierre de sesión (`RF-17`, `RF-18`), corte financiero exacto (`physical_cash_gross_cents`, Ingreso Bruto, Utilidad Bruta, Ganancia Neta, `RF-19`, `RF-20`), cancelación de ticket confirmado con modal de decisión sobre stock (`RC-03`), historial retenido `>= 60 días` con doble confirmación al purgar antes (`RF-21`, `RF-22`) + `PRAGMA incremental_vacuum` y exportación de ticket PDF sencillo (`RF-16`, `RF-23`).

### 3.7 Módulo Sincronización CSV `P6.5-C` v2 y Ajustes/Respaldo (`src/modules/csv-sync/`, `src/modules/settings/`)
- Importador CSV con previsualización **Dry-Run** creando/actualizando productos y variantes `web_sync` (`RF-03`).
- Exportador CSV `P6.5-C` v2 filtrando estrictamente `product_scope = 'web_sync' AND sanity_id IS NOT NULL` enviado vía Android Share (`RF-04`).
- Respaldo único `lectorpobre-pos-backup-YYYYMMDD-HHmm.db` ejecutando `PRAGMA wal_checkpoint(TRUNCATE);` (`RF-24`) y restauración validada con `PRAGMA integrity_check` + `user_version` (`RF-25`).

### 3.8 E2E Playwright (`ST-01`..`ST-06`), UAT en Hardware Real y Release `.apk` (`v0.1.0` / `v1.0.0`)
- Implementar suites Playwright en `tests/e2e/` (`360×800 px` y `1024×768 px`, Page Objects, cero `waitForTimeout`) corriendo contra `pnpm build && pnpm preview`.
- Ejecutar pruebas **UAT-01..UAT-08** en smartphone Android y tableta en **Modo Avión real**, validando RAM (`<= 150 MB`), SQLite (`< 20 MB`), hápticos, Android Share, respaldo/restauración y firma `.keystore` al actualizar encima de una versión previa.
- Hacer PR `develop` → `main` (*Merge commit*), sincronizar `develop` con `git merge --ff-only origin/main`, activar `e2e-smoke` como *required check* en `main` y crear el tag (`v0.1.0` / `v1.0.0`) para que `.github/workflows/release.yml` publique el Release con el `.apk` adjunto y `SHA256SUMS.txt`.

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
