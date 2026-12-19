---
name: check-pr
description: >-
  Ejecuta la auditoría integral pre-commit, pre-PR y pre-release de lectorpobre-pos (seguridad
  Git SEC-01, vue-tsc, ESLint Flat Config, test:coverage con umbrales diferenciados >=90%/85%/70%,
  build, auditoría SonarCloud/<1% duplicación/frontera hexagonal/SQLite 3FN/pos-ui-ux-quality
  Mobile-First + Tableta XPPen/Anti-Mocking, control de versiones en CHANGELOG.md, etiquetas
  según .github/release.yml y comandos manuales divididos en commits atómicos en Conventional
  Commits). Usar al invocar /check-pr, antes de preparar un commit o PR, o al preparar un
  release develop -> main.
---

# Skill `/check-pr` — Auditoría Integral Pre-Commit / Pre-PR (`lectorpobre-pos`)

Ejecuta estos pasos en orden estricto sobre los cambios actuales del repositorio (`git status` / `git diff HEAD`). Si cualquier verificación crítica falla o la cobertura está debajo del umbral de su capa, detente, reporta el archivo y línea exacta y corrige el problema antes de dar el visto bueno. **Nunca ejecutes `git commit` ni `git push` automáticamente.**

---

## Paso 1: Revisión de Seguridad, Privacidad Git y Secretos (`SEC-01`)
1. Ejecuta `git status --short` y `git diff --cached --name-only`.
2. Confirma que **no** exista ningún archivo ni dato prohibido para repositorio público:
   - `*.keystore`, `*.jks`, `keystore.properties`
   - `*.db`, `*.sqlite`, `*.sqlite3`, `*.wal`, `*.shm`
   - `*.csv` con datos reales del negocio (solo se permiten fixtures sintéticos en `tests/fixtures/`)
   - `.env`, `.env.local`, `.env.*` (excepto `.env.example`)
   - Artefactos generados o temporales que no deben versionarse (`coverage/`, `.scannerwork/`, `dist/`, `android/app/build/`, `playwright-report/`, `test-results/`)

---

## Paso 2: Validación Estática, Cobertura y Build de Producción
Ejecuta estos comandos en orden (en Windows PowerShell 5.1 separa con `;` y revisa `$LASTEXITCODE` tras cada comando; antepón `npx pnpm` si `pnpm` global no está disponible):

```bash
pnpm exec vue-tsc --noEmit
pnpm lint
pnpm run test:coverage
pnpm build
```

- **Umbrales obligatorios al terminar cualquier implementación (`pnpm run test:coverage`):**
  - **Todo archivo nuevo o modificado:** **`>= 90 %` de cobertura** (sentencias y ramas) y **`< 1 %` de duplicación (CPD)**.
  - **Pisos mínimos históricos por capa (`VyV_LectorPobre_POS.md`):**
    - `src/core/domain/` y `src/core/services/`: **`>= 90 %`** (ramas).
    - `src/database/`: **`>= 85 %`** (integración SQLite real).
    - `src/modules/*/store`: **`>= 70 %`**.
    - Global: `>= 75 %` MVP (`>= 80 %` `v1.0.0`).
- **Playwright E2E (si hubo cambios de UI/rutas/flujos):** ejecuta contra el build de producción (`pnpm build && pnpm preview`, `sql.js`) cubriendo **`360×800 px`** y **`1024×768 px`** sin `waitForTimeout`. Si no se ejecuta en esta sesión, decláralo explícitamente como no ejecutado en el reporte.

---

## Paso 3: Auditoría Rigurosa del Diff (`git diff HEAD`)
Inspecciona los cambios verificando cada puerta de calidad del proyecto (`docs/DEVELOPMENT_GUIDELINES.md`):

1. **Idioma:** todo el código nuevo (archivos, símbolos, SQL, tablas/columnas, fábricas y helpers de tests) está en **inglés**; comentarios del *por qué*, JSDoc (`@file`, `@description`, `@satisfies RF-XX / RNF-XX / RC-XX`), encabezados SQL, textos UI y `describe`/`it` están en **español**.
2. **Frontera hexagonal (`RNF-10`):** ningún archivo fuera de `src/platform/` importa `@capacitor/*` ni `@tauri-apps/*`; `src/core/` no importa `vue`, `pinia`, DOM ni `src/database/`; todo acceso nativo pasa por los 4 puertos (`IDatabaseAdapter`, `IFileTransferAdapter`, `IDeviceFeedbackAdapter`, `IPreferencesAdapter`); cero dependencias circulares entre `src/modules/`.
3. **SonarCloud (`0` issues, `< 1 %` duplicación real):** complejidad cognitiva `<= 15` (`S3776`), **duplicación `< 1 %` (CPD)** verificada explícitamente sobre todo archivo nuevo/modificado, cero archivos/clases/funciones *Dios* (aplicar SRP y mapas `Record<Tipo, fn>`), funciones cortas (`<= 25` líneas `core/`, `<= 45` stores/repos), usar `.toReversed()`/`.toSorted()` (`S4043`), `export { x } from '...'` en re-exportaciones puras (`S7763`), regexes lineales anti-ReDoS (`S5852`), HTML semántico nativo (`S6819`), `crypto.randomUUID()` / `getRandomValues()` (nunca `Math.random()`), cero código muerto/imports sin usar y cero supresiones (`NOSONAR`, `@ts-ignore`, `eslint-disable`) sin justificación. Extraer a `src/shared/components/` cualquier grupo Tailwind repetido en `>= 3` sitios.
4. **Vue 3.5+ / TS 5 / Pinia:** `strict` + `noUncheckedIndexedAccess` + `verbatimModuleSyntax` (`import type`), cero `any`/`as any`, `as const`/`satisfies`; *Reactive Props Destructure* directo sin variable intermedia, `defineModel()`, `useTemplateRef()`, `useId()`, `shallowRef` en listados largos, limpieza de timers/listeners/`URL.revokeObjectURL` en `onBeforeUnmount`; persistencia inmediata de borradores `'draft'` en SQLite (`RNF-09`).
5. **SQLite 3FN, dinero, CSV y XSS:** `PRAGMA auto_vacuum = INCREMENTAL` antes de `WAL` y fuera de transacción en BD nueva (`user_version === 0`), `PRAGMA foreign_keys = ON`, SQL 100 % parametrizado (`?`), `ticket_items` con `UNIQUE (ticket_id, variant_id)`, variante implícita `is_default = 1`, cero `BLOB`s, dinero exclusivamente en centavos MXN (`INTEGER`) + comisiones en `bps`, `PapaParse` UTF-8 con Dry-Run y saneamiento anti-*CSV Formula Injection* (`P6.5-C` v2), respaldo con `wal_checkpoint(TRUNCATE)` y restauración con `integrity_check`, y **cero `v-html`**.
6. **Alcance estricto:** nada fuera de alcance (sin login/roles, sin impresión térmica, sin pasarela bancaria, sin `quality_grade`, sin SDK directo de Sanity, sin barra de búsqueda dentro del ticket `RF-07`, sin Tauri compilado en Fase 1).
7. **Testing, ubicación exclusiva en `tests/` y Política Anti-Mocking:**
   - **Cero tests en `src/`:** confirma que ningún archivo `*.spec.ts`, `*.test.ts`, fábrica o mock viva dentro de `src/`; toda prueba debe estar dentro de `tests/`.
   - **Cero tests Dios, cero cobertura vacía y cero falsos positivos (*Anti-Mocking*):** verifica SRP en `tests/` (una responsabilidad por archivo, un comportamiento real por `it`, prohibidos bloques catch-all), uso obligatorio de `expectAppError(fn, code)` (`tests/factories/assertAppError.ts`) para validar códigos exactos en rechazos (prohibido `.toThrowError(AppError)` genérico), aserciones de borde reales capaces de detectar fallos en producción, y que ninguna parte crítica del sistema (aritmética en centavos, comisiones `bps`, cortes, cálculo/reservas de stock y variantes, CSV `P6.5-C`, repositorios y SQLite real con `better-sqlite3` sobre `001_initial_schema.sql`, stores o renderizado Vue real) haya sido simulada o mockeada. Usa fábricas en `tests/factories/`, `FakeClock`, AAA + DAMP, `wrapper.unmount()` en Vitest y cero `waitForTimeout` en Playwright.
8. **UI/UX Mobile-First + Tableta XPPen (`pos-ui-ux-quality`):** validar contra `.agents/skills/pos-ui-ux-quality/SKILL.md` siempre que el diff toque `src/modules/`, `src/shared/components/`, layouts o estilos (`360×800 px` smartphone Zona del Pulgar + *Bottom Sheet*, `768–1279 px` XPPen *Navigation Rail* + *Split View*, targets `>= 48×48 px` / CTA `>= 56 px`, separación destructiva `>= 12 px`, `tabular-nums` en `$ MXN`, modales `RC-03`, hápticos `IDeviceFeedbackAdapter`, safe areas Android, contraste `>= 4.5:1`, banner `"MODO DEMO — Datos ficticios"` `RC-07` y **cero emojis**).
9. **Control de versiones (`CHANGELOG.md` y `.github/release.yml`):** verifica si los cambios requieren entrada en `CHANGELOG.md` (Keep a Changelog en español + SemVer), mapea etiquetas del PR según `.github/release.yml`, y si es release `develop` → `main`, verifica título `release(vX.Y.Z): <resumen en inglés>` y descripción en español acorde a `.github/PULL_REQUEST_TEMPLATE.md`.

---

## Paso 4: Reporte de Auditoría y Comandos Manuales de Commits Atómicos
**PROHIBIDO ejecutar `git commit` ni `git push`.** Entrega al usuario exactamente:

1. **Tabla resumen de verificaciones** (comando/criterio, estado real observado y coberturas por capa: `src/core/`, `src/database/`, `src/modules/*/store`, global).
2. **Checklist de `.github/PULL_REQUEST_TEMPLATE.md` prellenado** con lo validado en esta corrida.
3. **Etiquetas de GitHub (`.github/release.yml`), estado de `CHANGELOG.md` y Recordatorio Post-PR (`pr-release-guide`):** lista los labels sugeridos para el PR (`ignore-for-release` si es PR contenedor `develop` → `main`), confirma si `CHANGELOG.md` requiere actualización (o título `release(vX.Y.Z): ...`) e **incluye obligatoriamente** el bloque de `.agents/skills/pr-release-guide/SKILL.md` recordando sincronizar `develop` tras fusionar a `main` (`git fetch origin; git checkout develop; git merge --ff-only origin/main; git push origin develop`) y cómo disparar `.github/workflows/release.yml` con tag `vX.Y.Z` cuando aplique.
4. **Plan de commits atómicos y comandos listos para ejecución manual:**
   - Analiza todos los archivos de `git status --short` y **divide el trabajo en múltiples commits atómicos ordenados por dependencia** (nunca mezcles capas o propósitos distintos en un solo mega-commit).
   - Orden sugerido cuando aplique:
     1. Migraciones y capa SQLite (`src/database/`).
     2. Dominio puro y contratos de puertos (`src/core/`).
     3. Adaptadores de plataforma (`src/platform/`).
     4. Módulos UI, stores y componentes (`src/modules/`, `src/shared/`).
     5. Pruebas (`tests/` — prohibido ubicar tests dentro de `src/`) si van separadas del módulo.
     6. Documentación, versionado y configuración (`CHANGELOG.md`, `.github/`, `docs/`, `README.md`, `.agents/`, config).
   - Si todos los cambios pertenecen a una única unidad pequeña y cohesiva, propón 1 solo commit. Cada commit debe dejar el repositorio coherente y compilable.
   - Entrega los comandos numerados en **Conventional Commits** en español con trazabilidad al ERS listos para auditar y ejecutar manualmente:

```bash
# Commit 1: <propósito breve>
git add <ruta-1> <ruta-2>
git commit -m "<tipo>(<scope>): <descripción clara en español> [RF-XX]"

# Commit 2: <propósito breve>
git add <ruta-3> <ruta-4>
git commit -m "<tipo>(<scope>): <descripción clara en español> [RF-YY]"
```
