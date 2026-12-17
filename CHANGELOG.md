# Registro de Cambios (`CHANGELOG.md`)

Todos los cambios relevantes de **`lectorpobre-pos`** se documentan en este archivo.

El formato se basa en [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/) y este proyecto sigue [Versionado Semántico (SemVer)](https://semver.org/lang/es/).

---

## [Unreleased]

### Agregado

- **Scaffolding técnico de Fase 1:** configuración base con `Vite 7`, `Vue 3.5`, `TypeScript 5.9` estricto (`tsconfig.json`, `tsconfig.node.json`, `tsconfig.sonar.json`), `Tailwind CSS 3` (_Taller Urbano Neo-Pop_ y tokens de ergonomía táctil), `Vitest 4` por proyectos (`unit` en `happy-dom` e `integration` en `node` con cobertura V8 `lcov`) y `Capacitor 8`.
- **Calidad y frontera hexagonal (`RNF-10`, `RNF-05`):** `ESLint 9` Flat Config (`eslint.config.mjs`) con `no-restricted-imports` protegiendo `src/core/` y aislando `@capacitor/*` en `src/platform/`, más formato uniforme con `Prettier` + `prettier-plugin-tailwindcss`.
- **Shell mínimo compilable y pruebas iniciales:** `index.html`, `src/env.d.ts`, `src/assets/css/main.css`, `src/shared/utils/envConfig.ts`, `src/router/index.ts`, `src/App.vue` (banner accesible con `<output>` para Modo Demo `RC-07`), `src/main.ts` y pruebas unitarias en `tests/unit/`.
- **Scripts de automatización (`scripts/`):** `setup-env.mjs`, `verify-sqlite-schema.mjs` (verificación de pragmas, 25 tablas incluyendo `ticket_payments`, 3 vistas y 3 triggers), `android-doctor.mjs` (diagnóstico con soporte para JDK 21 acotado por sesión) y esqueleto inicial `seed-demo.mjs`.
- **Documentación y normalización de entorno:** `.gitattributes`, `.editorconfig`, `pnpm-workspace.yaml` (`allowBuilds`), `.env.example` y guía operativa [`docs/LOCAL_ANDROID_SETUP.md`](docs/LOCAL_ANDROID_SETUP.md).
- **Especificación documental consolidada (`v1.5` / `v2.5`):** sincronización de `Arquitectura_Detallada`, `VyV`, `stack_tecnologico`, `DEVELOPMENT_GUIDELINES`, `Subplan_Fase2`, `AGENTS.md` y `README.md` con las 25 tablas 3FN (incluyendo promociones `RF-32`–`RF-34`), más nuevos requisitos `RF-35` (comisiones configurables `% + cuota fija + IVA`), `RF-36` (asistentes offline en caja: calculadora de cambio, datos/QR offline de transferencia y copiar monto), `RF-37` (fondo inicial de caja `opening_cash_float_cents` y arqueo al corte) y `RF-38` (Pago Mixto / *Split Payment* en `ticket_payments` desde Fase 1 MVP, sin pasarela de pago ni SoftPOS embebido).
- **Entorno Android y proyecto nativo de Fase 2 (`android/`, Capacitor `8.7.1`):** generado el proyecto nativo Android (`com.lectorpobre.pos`, `minSdk 24`, `targetSdk 36`), instalado `@capacitor/clipboard@8.0.0` para soporte nativo de `RF-36`, configurado `SystemBars` *edge-to-edge* en `capacitor.config.ts`, agregados scripts `android:sync`, `android:apk:debug`, `android:apk:release` y wrapper portable `scripts/android-gradle.mjs` (inyección aislada de JDK 21 sin ensuciar `android/gradle.properties`), ampliado `scripts/android-doctor.mjs` (API 36, `build-tools`, SDK CLI y portabilidad Gradle), y actualizadas `docs/LOCAL_ANDROID_SETUP.md`, `docs/stack_tecnologico.md` y `docs/planImplementacion_LectorPobre_POS.md`.

### Cambiado

- **CI/CD (`.github/workflows/ci.yml` y `.github/workflows/release.yml`):** retiradas las guardas de Fase 0 para ejecutar incondicionalmente `quality-and-tests` (incluyendo `pnpm run db:verify`), `security-scan` y `sonarcloud`; eliminado `version: 9` en `pnpm/action-setup` para leer `"packageManager": "pnpm@12.18.0"` desde `package.json`; actualizado Java a **Temurin JDK 21** para compilación Android con Capacitor 8.

### Corregido

- **Áreas seguras acumulativas en Android (`src/assets/css/main.css`, `tailwind.config.ts`, `src/App.vue`):** agregadas las utilidades `.pt-safe-header`, `.pt-safe-banner`, `.pb-safe-viewport` y `.px-safe-viewport` sumando padding base + `--app-safe-*` (con soporte `SystemBars` de Capacitor 8 y `env(safe-area-inset-*)` en vertical y horizontal) para evitar que el encabezado pierda aire superior cuando el inset vale `0px`.

### Seguridad

- Validación explícita en `setup-env.mjs` para rechazar claves privadas o tokens en `.env.example` (`SEC-01`), prohibición de `v-html` en ESLint (`RNF-05`) y aislamiento de `better-sqlite3` fuera del bundle cliente en `vite.config.ts`.
- **Endurecimiento nativo Android (`SEC-01` / SQLite WAL):** deshabilitado `allowBackup` y `fullBackupContent` en `AndroidManifest.xml` junto a `data_extraction_rules.xml` y `usesCleartextTraffic="false"` (protegiendo SQLite WAL, datos `transfer_*` y QR local), configurado `file_paths.xml` (`cache-path` + `files-path`), firma condicional en `android/app/build.gradle` (`android/keystore.properties` ignorado en Git) y reglas `LF`/`+x` en `android/gradlew` sin permisos invasivos (`NFC`, `READ_MEDIA_IMAGES` ni almacenamiento externo).

---

[Unreleased]: https://github.com/Jose-Pablo-Martinez/lectorPobre-pos/compare/main...develop
