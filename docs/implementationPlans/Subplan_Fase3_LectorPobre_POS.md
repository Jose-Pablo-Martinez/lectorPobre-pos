# Subplan de Implementación — Fase 3: Desarrollo Completo de la App POS Offline-First (`lectorpobre-pos`)

> **Versión:** 1.2 · **Fecha:** 2026-12-18  
> **Documento padre:** [`planImplementacion_LectorPobre_POS.md`](../planImplementacion_LectorPobre_POS.md) (`v1.5`, §5 — Fase 3)  
> **Documentos normativos aplicables:** [`AGENTS.md`](../../AGENTS.md) · [`ERS_LectorPobre_POS.md`](../ERS_LectorPobre_POS.md) (`v1.6` — `RF-01..RF-39`, `RNF-01..RNF-10`, `RC-01..RC-07`) · [`Planificacion_BaseDatos_SQL_LectorPobre_POS.md`](../Planificacion_BaseDatos_SQL_LectorPobre_POS.md) (`v2.5` — 25 tablas, 3 vistas, 3 triggers) · [`Arquitectura_Detallada_LectorPobre_POS.md`](../Arquitectura_Detallada_LectorPobre_POS.md) (`v2.6`) · [`VyV_LectorPobre_POS.md`](../VyV_LectorPobre_POS.md) (`v2.6`) · [`DEVELOPMENT_GUIDELINES.md`](../DEVELOPMENT_GUIDELINES.md) (`v1.4`) · [`stack_tecnologico.md`](../stack_tecnologico.md) · [`LOCAL_ANDROID_SETUP.md`](../LOCAL_ANDROID_SETUP.md) · [`.agents/rules/quality-security-sonarqube.md`](../../.agents/rules/quality-security-sonarqube.md) · [`.agents/rules/sqlite-testing.md`](../../.agents/rules/sqlite-testing.md) · [`.agents/skills/pos-ui-ux-quality/SKILL.md`](../../.agents/skills/pos-ui-ux-quality/SKILL.md) · [`.agents/skills/unslop/SKILL.md`](../../.agents/skills/unslop/SKILL.md) · [`.agents/skills/check-pr/SKILL.md`](../../.agents/skills/check-pr/SKILL.md) · [`.agents/skills/pr-release-guide/SKILL.md`](../../.agents/skills/pr-release-guide/SKILL.md) · [`.agents/skills/phase-preview-qa/SKILL.md`](../../.agents/skills/phase-preview-qa/SKILL.md)

---

## 1. Objetivo, Alcance Estricto y Línea Base Verificada

La **Fase 1** (scaffolding Vite 7 + Vue 3.5 + TypeScript 5.9 + Tailwind CSS 3 + ESLint 9 Flat Config + Vitest 4 + CI/CD + SonarCloud) y la **Fase 2** (entorno Windows Android SDK/JDK 21, proyecto nativo `android/` con Capacitor `8.7.1`, `@capacitor/clipboard@8.0.0`, endurecimiento `AndroidManifest.xml`, `SystemBars` *edge-to-edge* y `scripts/android-gradle.mjs`) están completadas e integradas en `develop`.

El objetivo de la **Fase 3** es construir, verificar e integrar de forma incremental **toda la aplicación POS offline-first operativa** para **Lector Pobre** (estudio independiente de arte y manualidades: llaveros, prints, stickers, pines y accesorios; **no es una librería**), hasta validar su `.apk` en hardware real (smartphone Android y tableta XPPen Magic Drawing/Note Pad) y publicar el primer release semántico desde `main`.

### 1.1 Qué SÍ entra en Fase 3
1. **Núcleo puro de dominio (`src/core/`):** 19 códigos cerrados `AppErrorCode`, entidades inmutables, los 5 contratos de puerto (`IDatabaseAdapter`, `IFileTransferAdapter`, `IDeviceFeedbackAdapter`, `IPreferencesAdapter`, `IClock`), aritmética exacta en centavos MXN (`INTEGER`) y `bps` (`money.ts`), reglas de stock y filtro `web_sync` (`stockRules.ts`), agregador de corte (`cutCalculator.ts`), motor determinista de promociones/descuentos (`promotionEngine.ts`), liquidador de consignación/firme (`partnerCalculator.ts`), búsqueda normalizada (`textNormalizer.ts`), codec CSV `P6.5-C` v2 `set`/`delta` (`csvCodec.ts`, `csvRowParsers.ts`, `csvSetImportPlanner.ts`, `csvDeltaImportPlanner.ts`) y builders PDF puros (`pdfPrimitives.ts`, `pdfDocumentLayout.ts`, `ticketPdfBuilder.ts`, `inventoryNotePdfBuilder.ts`, más `inventoryStockPdfBuilder.ts` construido en `3.9`).
2. **Persistencia SQLite 3FN (`src/database/`):** `001_initial_schema.sql` exacto (**25 tablas**, **3 vistas**, **3 triggers**, `CHECK`/`UNIQUE`), `migrationRunner.ts` (`auto_vacuum = INCREMENTAL` antes de `WAL` y fuera de transacción en BD nueva) y los **9 repositorios** 100 % parametrizados con `?` + helpers `sequenceHelper.ts` y `rowMappers.ts`.
3. **Adaptadores reales de plataforma (`src/platform/`):** implementación completa de `src/platform/capacitor/` para `.apk` Android/XPPen (`@capacitor-community/sqlite`, `@capacitor/filesystem`, `@capacitor/share`, `@capacitor/haptics`, `@capacitor/clipboard`, `@capacitor/preferences`, `@capacitor/app`), `nodeSqliteAdapter.ts` (`better-sqlite3` para pruebas Vitest Node), y adaptadores Web (`WebSqlJsDatabaseAdapter` con `sql.js`, `WebFileTransferAdapter`, `WebFeedbackAdapter`, `LocalStoragePreferencesAdapter`) necesarios para QA rápido en navegador y Playwright E2E (`ST-01..08`), además del contenedor `appServices.ts` y arranque `src/main.ts`.
4. **Identidad visual *Taller Urbano Neo-Pop* (Modo Claro + Modo Oscuro + Logotipo Oficial) + Shell adaptativo (`src/assets/css/`, `src/shared/`, `src/router/`, `android/app/src/main/res/`):** tokens centralizados en canales RGB (`:root` claro predeterminado + `html.dark` sin negros puros `#0f1217`/`#181e26`/`#222a36`/`#2d3746` heredado de `lectorPobre`) con contraste `>= 4.5:1`, composable `useTheme` (`IPreferencesAdapter` + transición `.theme-switching` + sincronización de `@capacitor/status-bar`), personalización de logotipo oficial en encabezado/favicon e iconos adaptativos Android (`ic_launcher` / *splash* vía `@capacitor/assets`), `tabular-nums`, cero emojis (solo `@lucide/vue`), `AppShellLayout.vue` (Bottom Tab Bar `< 768 px` ↔ Navigation Rail `768–1279 px`), `DemoBanner.vue`, primitivas táctiles `>= 48×48 px` / CTA `>= 56 px`, *focus trap* WCAG 2.2 AA y componentes compartidos del selector visual para evitar ciclos entre módulos.
5. **Los 6 módulos verticales (`src/modules/`):**
   - `pos`: selector visual (1 toque simple / 2 toques variantes), multi-ticket `'draft'` persistido al instante (`RNF-09`), cero buscador dentro del ticket (`RF-07`), promociones locales automáticas/manuales + descuentos de la casa/cortesías (`RF-32`..`RF-34`), Pago Mixto `ticket_payments` (`RF-38`) y asistentes offline en caja (`RF-36`: calculadora de cambio, tarjeta/QR offline de transferencia siempre sobre fondo blanco legible en ambos temas, copiar monto).
   - `inventory`: búsqueda difusa + filtros `AND`, alta manual `pos_only` (simple `is_default = 1` o multi-variante), ajuste Kardex por variante, Notas de Entrada (`ENT-`) con PDF, reporte PDF interno del inventario completo (`RF-39`) y sub-tabs móviles (*Catálogo | Promos | Entradas | Aliados*).
   - `partners`: catálogo de aliados comerciales (*Casa Esmeralda*), envíos/devoluciones de consignación (`v_partner_consignment_stock`), compras en firme (`pending` → `paid`), liquidaciones (`LIQ-`), reporte cronológico independiente y PDFs `REM-`/`LIQ-` totalmente aislados de `session_cuts` (`RF-28`..`RF-31`).
   - `sessions`: sesión activa con fondo inicial opcional (`opening_cash_float_cents`), historial en vivo, cancelación decidiendo devolución o no de stock (`RF-14`), Ticket PDF sencillo (`RF-16`), corte inmutable con arqueo opcional (`counted_physical_cash_cents`, `cash_discrepancy_cents`), memoria archivada de `60 días` y purga manual con doble confirmación si está vigente + `PRAGMA incremental_vacuum` (`RF-17`..`RF-23`, `RF-37`).
   - `csv-sync` y `settings`: importación CSV v2 *Dry-Run* (`set` + `delta` con opción de `ENT-`), exportación estricta `P6.5-C` v2 (`web_sync AND sanity_id IS NOT NULL`), tarifas configurables (`bps + cuota fija + IVA`), selector de tema (`Claro` predeterminado | `Oscuro` | `Sistema`), datos/QR offline de transferencia vía `pickImageFile`, respaldo 1 toque (`wal_checkpoint(TRUNCATE)`), restauración validada (`BACKUP_CORRUPTED`), conmutador de Modo Demo aislado (`lectorpobre_demo.db`) y diagnóstico local.
6. **Pruebas integrales (`tests/`), E2E Playwright (`ST-01..08`), UAT físico (`UAT-01..10`) y Release `.apk` (`v0.1.0` / `v1.0.0`).**

### 1.2 Qué NO entra en Fase 3 (Prohibiciones Estrictas)
- **Prohibido fuera de alcance (`AGENTS.md` §1):** login, contraseñas, tokens o roles (`RF-27`); impresión física térmica / ESC-POS / Bluetooth (`RF-15`); pasarelas bancarias, SDK *Tap to Pay* embebido o permiso `android.permission.NFC`; `quality_grade` o piezas defectuosas; SDK directo de Sanity desde el `.apk`; barra de búsqueda libre dentro del cuerpo del ticket activo (`RF-07`); compilación de escritorio Tauri v2 (Fase 2 futura).
- **Reservado a Fase 4 (`planImplementacion_LectorPobre_POS.md` §6):** dataset curado definitivo de portafolio en `scripts/seed-demo.mjs` / `src/database/seeds/`, bandera `VITE_FORCE_DEMO_MODE=true` de despliegue público y hosting estático en GitHub Pages o Vercel (en Fase 3 solo implementamos la mecánica de `lectorpobre_demo.db` + datos sintéticos mínimos de prueba/demo local y el adaptador `sql.js` necesario para QA web y Playwright `ST-01..08`).

---

## 2. Arquitectura, Decisiones Técnicas de Experto y Diseño Visual

### 2.1 Estrategia de Ramas Cortas y Squash Merge hacia `develop`

En lugar de una única rama gigante o exactamente 9 ramas pesadas, las **9 subfases del plan maestro (`3.1`–`3.9`)** se dividen en **13 ramas cortas, cohesivas y auditables** desde `develop`. Cada rama tiene un propósito único, pasa sus pruebas reales en verde, recibe una guía rápida de QA para el usuario (vía `phase-preview-qa`), pasa `/check-pr` y se integra con **Squash and merge** hacia `develop` antes de abrir la siguiente:

| Subfase | Plan Maestro | Nombre de rama Git | Alcance cohesivo | Pruebas clave | QA usuario (`phase-preview-qa`) | Labels `.github/release.yml` |
|---|---|---|---|---|---|---|
| **`3.1`** | `3.1` (Parte A) | `feat/phase3-core-domain-ports` | Dominio puro (19 errores), 5 puertos (incl. `setStatusBarTheme` en `IAppLifecycleAdapter`), dinero/stock/cortes/promos/terceros/búsqueda + fábricas | `UT-DOM-01..07,09,11`, `UT-PROMO-01..06` | Solo CLI (`vitest` + `typecheck` + `lint`) | `feat`, `testing` |
| **`3.2`** | `3.1` (Parte B) | `feat/phase3-core-csv-pdf` | Codec CSV `P6.5-C` v2 (`set`/`delta`, BOM, anti-injection) y builders PDF puros compartidos | `UT-DOM-08,10`, `UT-CSV-01..07`, `SEC-05` | Solo CLI (`vitest` + `typecheck` + `lint`) | `feat`, `security`, `testing` |
| **`3.3`** | `3.2` (Parte A) | `feat/phase3-sqlite-schema-core-repos` | `001_initial_schema.sql` (25 tablas, 3 vistas, 3 triggers), `migrationRunner`, `nodeSqliteAdapter` y 5 repos núcleo verificados vs `Planificacion_BaseDatos_SQL_LectorPobre_POS.md` | `db:verify -- --strict`, `IT-DB-01..08,14,15`, `SEC-03` | Solo CLI (`db:verify` + integración SQLite real) | `feat`, `testing` |
| **`3.4`** | `3.2` (Parte B) | `feat/phase3-sqlite-partners-sync-repos` | 4 repositorios (`inventoryNote`, `partner`, `sync`, `settings`) verificados vs `Planificacion_BaseDatos_SQL_LectorPobre_POS.md` y benchmark 2,000 variantes | `IT-DB-09..13`, `PT-01a..d` | Solo CLI (`vitest` + benchmark `<100ms`/`<50ms`/`<500ms`) | `feat`, `perf`, `testing` |
| **`3.5`** | `3.2` (Parte C) | `feat/phase3-platform-adapters-runtime` | Adaptadores Capacitor reales (incl. `setStatusBarTheme` vía `@capacitor/status-bar`), `sql.js` + adaptadores Web, `platform/index.ts`, `appServices.ts`, bootstrap `main.ts` | `tests/unit/platform/*.spec.ts` (`>= 90 %`) | **Web + Android real obligatorio** (`adb` SQLite + `SystemBars`) | `feat`, `chore` |
| **`3.6`** | `3.3` | `feat/phase3-adaptive-shell-ui` | Tokens *Taller Urbano Neo-Pop* (Claro + Oscuro `html.dark`), `darkMode: 'class'`, `useTheme`, logotipo oficial + iconos Android (`@capacitor/assets`), utilidades MXN/UTC, composables, 12 componentes compartidos y Router + chequeo previo `pos-ui-ux-quality` > `unslop` | `tests/unit/shared/*.spec.ts` (DOM + `Escape` + `useTheme` + unmount) | **Web rápida obligatoria** (`360×800` + `1024×768`, Claro/Oscuro) · Android recomendado (icono `.apk` + `SystemBars`) | `feat`, `ui/ux`, `a11y` |
| **`3.7`** | `3.4` (Parte A) | `feat/phase3-pos-catalog-multiticket` | `catalogStore` (`shallowRef`), `ticketsStore` (multi-ticket `'draft'` inmediato), `PosView`, `MultiTicketTabs`, `ActiveTicketPane` (0 buscadores) | `UT-UI-01`, `UT-UI-02` | **Web rápida obligatoria** (`360×800` BottomSheet + `1024×768` Split View, Claro/Oscuro) | `feat`, `ui/ux` |
| **`3.8`** | `3.4` (Parte B) | `feat/phase3-pos-promos-checkout-split` | `promotionsStore`, `promotionEngine` en `ticketsStore`, `PromotionsAdminView`, `DiscountQuickSheet`, `CheckoutSheet` (Pago Mixto + asistentes `RF-36` con QR sobre caja blanca fija en Modo Oscuro) | `UT-UI-04`, tests de promos/descuentos/pagos | **Web rápida obligatoria** · **Android real recomendado** (hápticos + `copyText` + `singleTask`) | `feat`, `ui/ux` |
| **`3.9`** | `3.5` | `feat/phase3-inventory-variants-entries` | `inventoryStockPdfBuilder` (`RF-39`), `InventoryView`, filtros `AND`, `ProductFormSheet` (`pos_only`, simple/variantes), `StockAdjustModal`, `KardexHistoryDrawer`, `InventoryEntrySheet`, `InventoryNotesReportView` (`ENT-` PDF), `"Exportar stock PDF"` | `UT-DOM-12`, tests de módulo + integración UI/store (`IT-DB-07,12`) | **Web rápida obligatoria** (`360×800` sub-tabs + `1024×768`, Claro/Oscuro) | `feat`, `ui/ux` |
| **`3.10`** | `3.6` | `feat/phase3-partners-consignment-wholesale` | `partnersStore`, `PartnersView`, `PartnerFormSheet`, `PartnerDispatchSheet`, `PartnerConsignmentBalanceCard`, `PartnerSettlementSheet` (`REM-`/`LIQ-` PDF) | Cobertura `>= 90 %` `partnersStore` + componentes (`IT-DB-13`) | **Web rápida obligatoria** (`360×800` + `1024×768`, Claro/Oscuro) | `feat`, `ui/ux` |
| **`3.11`** | `3.7` | `feat/phase3-sessions-cuts-archive-pdf` | `sessionStore`, `SessionsView`, `ActiveSessionTicketsList` (cancelación + PDF), `SessionCutSummaryCard` (fondo/arqueo/neto), `ArchivedSessionsView` (60d + doble confirmación) | Cobertura `>= 90 %` código nuevo (`IT-DB-06,08,15`) | **Web rápida obligatoria** · Android recomendado (Share PDF ticket) | `feat`, `ui/ux` |
| **`3.12`** | `3.8` | `feat/phase3-csv-sync-settings-backup` | `syncStore`, `CsvSyncView` (*Dry-Run* `set`/`delta` + export `P6.5-C`), `settingsStore`, `SettingsView` (tarifas, QR transferencia en caja blanca fija, selector tema Claro/Oscuro/Sistema, backup 1 toque, restore, Modo Demo, diagnóstico) | `UT-UI-03`, `SEC-04`, tests `syncStore`/`settingsStore` | **Web + Android real obligatorio** (Share CSV, Photo Picker QR, backup/restore `.db`, Tema + Modo Demo) | `feat`, `security`, `ui/ux` |
| **`3.13`** | `3.9` | `test/phase3-e2e-uat-release` | `playwright.config.ts`, Page Objects, `ST-01..ST-08`, CI `e2e-smoke`, UAT físico `UAT-01..UAT-10`, `CHANGELOG.md` y Release `v0.1.0`/`v1.0.0` | `ST-01..08`, `UAT-01..10`, Quality Gate completo | **Android + XPPen en Modo Avión real** + actualización `.apk` | `test`, `docs`, `ci` |

### 2.2 Alta Cohesión, Bajo Acoplamiento y Cero Dependencias Circulares

1. **Frontera Hexagonal (`eslint.config.mjs`, `RNF-10`):**
   - `src/core/` permanece 100 % TypeScript puro sin `vue`, `pinia`, `vue-router`, `@capacitor/*`, `@tauri-apps/*`, `src/database/`, `src/modules/`, `src/platform/` ni `src/shared/`. Única librería externa permitida en `src/core/`: `papaparse` dentro de `csvCodec.ts`. Los generadores PDF usan `Uint8Array` + `TextEncoder` puro (cero dependencias DOM ni `jspdf`/`pdfkit` pesados).
   - `src/database/`, `src/modules/`, `src/shared/`, `src/router/`, `src/App.vue` y `src/main.ts` **nunca** importan `@capacitor/*`, `@tauri-apps/*` ni `src/platform/capacitor/**`. Todo acceso al hardware/OS pasa por los puertos de `src/core/ports/` resueltos en `src/platform/index.ts`.
2. **Inyección de servicios reales (`src/platform/appServices.ts`):**
   - Un contenedor tipado `AppServices` agrupa las instancias reales de adaptadores (`db`, `fileTransfer`, `feedback`, `preferences`, `clock`, `appLifecycle`) y los **9 repositorios** construidos sobre `db` y `clock`.
   - En producción (`main.ts`), `createPlatformAppServices()` inicializa `IDatabaseAdapter` + `MigrationRunner` y registra el contenedor antes de montar Vue.
   - En tests de stores/componentes (`Vitest`), `setAppServices(createTestAppServices(nodeDb, fakeClock))` inyecta **SQLite real (`better-sqlite3` sobre `001_initial_schema.sql`) y repositorios reales**, cumpliendo estrictamente la política **Anti-Mocking (*Real Code First*)**. Solo se sustituyen las fronteras externas OS inevitables (`IFileTransferAdapter`, `IDeviceFeedbackAdapter`, `IPreferencesAdapter`).
3. **Grafo Acíclico (DAG) de Pinia Setup Stores (`defineStore('name', () => ...)`):**
   - **Nivel 0:** `getAppServices()` (`src/platform/appServices.ts`).
   - **Nivel 1 (sin dependencias entre stores):** `settingsStore`, `catalogStore`, `promotionsStore`, `partnersStore`.
   - **Nivel 2:** `sessionStore` (lee tarifas desde `settingsStore` solo si requiere refrescar método activo, o consulta directo a repositorios).
   - **Nivel 3:** `ticketsStore` (lee promociones desde `promotionsStore`, valida sesión desde `sessionStore`, y refresca `catalogStore` tras confirmar/cancelar), `syncStore` (tras aplicar CSV `set`/`delta`, dispara recarga en `catalogStore` y opcionalmente en `partnersStore` si generó `ENT-`).
   - **Regla estricta:** prohibido que dos stores se importen mutuamente y prohibido importar vistas/stores de un módulo en `src/modules/A` desde otro módulo en `src/modules/B`.
4. **Cero duplicación (`< 1 %` CPD SonarCloud) sin acoplar módulos:**
   - **Selector visual reutilizable en `src/shared/components/`:** `pos` (`PosView`), `inventory` (`InventoryEntrySheet`) y `partners` (`PartnerDispatchSheet`) necesitan el mismo selector visual con miniatura cacheada, búsqueda normalizada, filtros `AND` y selector rápido de variantes. Se extrae como componentes presentacionales *stateless* (`VisualCatalogPicker.vue`, `ProductSelectorCard.vue`, `VariantQuickPickerModal.vue`) en `src/shared/components/`, recibiendo productos/categorías por props y emitiendo `@select-variant(variantId)`. Así no existe acoplamiento cruzado entre `modules/`.
   - **Primitivas compartidas en `src/core/services/pdfPrimitives.ts`:** construcción de objetos `%PDF-1.4`, codificación WinAnsi/ASCII segura para texto español, flujo de líneas, paginación y pie legal *"Comprobante informativo sin validez fiscal"*, reutilizados por `ticketPdfBuilder.ts` e `inventoryNotePdfBuilder.ts`.
   - **Helpers compartidos en `src/database/repositories/`:** `sequenceHelper.ts` (incremento atómico de `last_ticket_seq`, `last_inventory_note_seq` y `last_settlement_seq` con formato `PREFIJO-YYYYMMDD-XXXX`) y `rowMappers.ts` (conversión segura `Record<string, unknown>` → DTOs tipados sin `any` ni duplicación de parsers SQLite).

### 2.3 Estrategia de Runtime Web (`sql.js`) en Fase `3.5` sin Invadir Fase 4

- Aunque el objetivo prioritario de Fase 3 es el **`.apk` Android**, el usuario probará las subfases UI (`3.6`–`3.12`) rápidamente en navegador (`pnpm dev`) y CI correrá Playwright (`ST-01..08`) en `3.13` contra `pnpm build && pnpm preview`.
- Por ello, en **Subfase `3.5`** se instala `sql.js` y se implementa `WebSqlJsDatabaseAdapter` (cargado por `import()` dinámico **solo** cuando `!Capacitor.isNativePlatform()`, para que Rollup/Vite lo mantenga en chunk separado sin pesar en el runtime nativo Android).
- **Aislamiento de bundles (`vite.config.ts`):** `nodeSqliteAdapter.ts` (`better-sqlite3`) nunca debe importarse desde `src/platform/index.ts`; solo lo importan los tests `tests/integration/**` y el helper de pruebas en Node.
- **Frontera con Fase 4:** En Fase 3 el navegador web usa `WebSqlJsDatabaseAdapter` con la BD vacía migrada (`001_initial_schema.sql` + categorías iniciales mínimas o fixtures E2E), reservando para **Fase 4** las semillas ricas de portafolio (`scripts/seed-demo.mjs`), el arranque forzado `VITE_FORCE_DEMO_MODE=true` y los workflows de hosting estático.

### 2.4 Cobertura `>= 90 %` en Código Nuevo, Vitest vs. SonarCloud y Política Anti-Mocking

- **Regla verificada en `vitest.config.ts` y `sonar-project.properties`:**
  - `vitest.config.ts` excluye únicamente `src/main.ts`, `src/env.d.ts`, `src/router/**`, `src/database/seeds/**`, `src/platform/web/**` y `**/*.d.ts`.
  - `sonar-project.properties` excluye además `src/modules/**/*.vue` y `src/shared/components/**` en `sonar.coverage.exclusions`, **pero NO excluye `src/platform/capacitor/**`**.
- **Acción obligatoria de diseño en `3.5`:** cada adaptador de `src/platform/capacitor/` aceptará en su constructor una dependencia opcional con la fachada mínima del plugin Capacitor (por defecto el plugin real). Así, en `tests/unit/platform/`, cada adaptador Capacitor se prueba al **`>= 90 %`** cubriendo errores de plataforma, cancelación de usuario (`FILE_TRANSFER_CANCELLED`), `PRAGMA integrity_check` en restauración y herencia de miniaturas sin tocar hardware real en Node.
- **Componentes `.vue`:** mantener lógica fuera del `<template>`, probar renderizado real con `mount` de `@vue/test-utils` (`happy-dom`), validar accesibilidad (`role`, `aria-*`, `Escape`, foco), verificar ausencia de buscador en ticket (`RF-07`), banner demo (`RC-07`) y limpieza en `wrapper.unmount()`.
- **Cero tests en `src/`:** todo `*.spec.ts`, fábrica y fixture reside exclusivamente en `tests/`.

### 2.5 Invariantes de Dominio y Precauciones Detectadas en Documentación

1. **Catálogo cerrado exacto de 19 códigos (`AppErrorCode`):** `DEVELOPMENT_GUIDELINES.md` §5.2 muestra un snippet ilustrativo con 17 códigos; la fuente normativa es **`ERS_LectorPobre_POS.md` §2.7.4** y **`AGENTS.md` §6** (**19 códigos** incluyendo `PROMOTION_NOT_FOUND` y `INVALID_PROMOTION_RULE`).
2. **Redondeo de comisiones (`money.ts` ↔ SQL `v_ticket_totals`):** en SQLite `ROUND(x)` redondea *half away from zero* para positivos; en `money.ts` usar aritmética entera determinista equivalente:
   - Si `amountCents <= 0`, comisión `= 0`.
   - Si `amountCents > 0`:
     - `percentCents = Math.floor((amountCents * commissionBps + 5_000) / 10_000)`
     - `baseCents = percentCents + fixedFeeCents`
     - `taxCents = Math.floor((baseCents * commissionTaxBps + 5_000) / 10_000)`
     - `totalCommissionCents = baseCents + taxCents`
   - Coincide exactamente al centavo con `CAST(ROUND(...) AS INTEGER)` de `v_ticket_totals` en `Planificacion_BaseDatos_SQL_LectorPobre_POS.md` v2.5.
3. **Pragmas SQLite al abrir BD (`migrationRunner.ts` / adaptadores):** si `PRAGMA user_version === 0`, ejecutar `PRAGMA auto_vacuum = INCREMENTAL;` **antes** de `PRAGMA journal_mode = WAL;` y **fuera de transacción**. Validar esto explícitamente sobre archivo `.db` temporal en disco en `IT-DB-01` (en `:memory:` `auto_vacuum` no refleja fallos de cabecera WAL de disco).
4. **Invariantes 3FN:** exactamente **25 tablas**, **3 vistas**, **3 triggers** y **10 valores** de `movement_type`; todo producto simple genera 1 variante implícita (`is_default = 1`, `label = 'Estándar'`); `ticket_items` usa `UNIQUE (ticket_id, variant_id)`; `ticket_payments` usa `UNIQUE (ticket_id, payment_method_code)`; fechas siempre ISO-8601 UTC vía `IClock`.

### 2.6 Identidad Visual *Taller Urbano Neo-Pop* (Coherente con `lectorPobre-catalog`), Modo Oscuro y Principios UI/UX + IHC

> **Chequeo obligatorio previo y jerarquía de skills UI (Anti-Diseño IA):** Antes de diseñar, crear o modificar **cualquier** componente `.vue`, vista, modal, *Bottom Sheet* o archivo de estilos en `3.6`–`3.13`, es obligatorio realizar un chequeo previo de [`.agents/skills/pos-ui-ux-quality/SKILL.md`](../../.agents/skills/pos-ui-ux-quality/SKILL.md) (**prioridad 1**) y [`.agents/skills/unslop/SKILL.md`](../../.agents/skills/unslop/SKILL.md) + `references/signs.md` (**prioridad 2**, Modo *Polish / Redline*) para evitar diseño genérico de IA ("AI slop": gradientes, glows, espaciados arbitrarios, emojis o plantillas genéricas), sin reducir nunca targets `< 48×48 px` ni debilitar el contraste solar.

1. **Estética Oficial de la Artista Adaptada a POS Operativo/Empresarial (`RC-02`, `RC-06`):**
   - **Dominio:** estudio independiente de arte y manualidades (llaveros, prints, stickers, pines y accesorios; jamás términos de librería).
   - **Base estructural:** hereda la limpieza de `variante-moderno` (*Neo-Pop Limpio y Amigable*) de `lectorPobre-catalog` con *quiet chrome* para largas jornadas operativas, sustituyendo los tokens placeholder de Fase 1 en `src/assets/css/main.css` y `tailwind.config.ts` por la paleta oficial verificada:
     - **Superficies claras (tema predeterminado):** fondo suave inspirado en Verde Pastel Mérida (`#edf8f1` / `#f4faf6`), tarjetas y paneles elevados en blanco (`#ffffff`), bordes nítidos (`>= 3:1` WCAG AA) y texto en Tinta (`#18181b`).
     - **Azul Maya (`#0073a8`, `5.29:1` con blanco):** color operativo principal (navegación activa, filtros, selección de variantes y foco).
     - **Rosa Mexicano (`#e4007c` en botón sólido con blanco bold; `#c4006a` si se usa como texto sobre claro):** reservado como el *"one bright element"* para el CTA protagonista de cobro (`"Cobrar $XX.XX"` / `"Confirmar venta"`) y el acento de marca.
     - **Amarillo Cempasúchil (`#ffd000` + `#18181b`, `12.5:1`):** `DemoBanner` (`"MODO DEMO — Datos ficticios"`) y badges de atención.
     - **Detalle firma sutil:** micro-sombra táctil `shadow-hard-sm` (`2px 2px 0px #18181b` en claro / `#090b0e` en oscuro) dosificada únicamente en el CTA principal o tarjeta seleccionada (sin saturar la pantalla con el estilo pesado de `variante-clasico`).
   - **Tipografía:** `Outfit` para encabezados, folios y totales grandes; `Inter` para etiquetas operativas y descripciones. **Cero `<link>` externos a Google Fonts CDN** (operación 100 % offline en Modo Avión).
   - **Cifras Tabulares (`tabular-nums`):** obligatoria en cada precio unitario, subtotal, descuento, comisión (`5 %`), efectivo esperado, arqueo y total en `$ MXN`.
   - **Cero emojis en toda la UI:** utilizar exclusivamente iconos SVG limpios de `@lucide/vue` combinados con texto explícito y color (codificación multimodal en semáforos de stock, métodos de pago y Modo Demo).
2. **Arquitectura de Modo Claro / Modo Oscuro sin Deuda Técnica (desde Subfase `3.6`):**
   - **Modo Claro como predeterminado:** en primer arranque la app inicia en Modo Claro (prioridad para bazares bajo luz solar directa). El **Modo Oscuro** responde a funciones nocturnas de lucha libre, eventos en interiores con iluminación tenue, cierres de caja nocturnos en taller y ahorro de batería OLED.
   - **100 % tokens semánticos CSS (cero deuda técnica):** activar `darkMode: 'class'` en `tailwind.config.ts` y definir ambos temas (`:root` y `html.dark`) exclusivamente mediante canales RGB en `src/assets/css/main.css` (`--color-surface`, `--color-surface-elevated`, `--color-surface-input`, `--color-ink`, `--color-ink-muted`, `--color-border`, `--color-brand-*`, `--color-status-*`, `--color-demo-*`). **Prohibido** hardcodear `bg-white`, `text-slate-900` o duplicar decenas de clases `dark:*` en los componentes Vue, salvo excepciones funcionales justificadas.
   - **Escala Dark Mode oficial sin negros puros (`lectorPobre`):** `#0f1217` (L0 fondo base), `#181e26` (L1 tarjetas/paneles), `#222a36` (L2 inputs/controles), `#2d3746` (L3 control activo), bordes `#2d3542` / `#475569`, texto `#f1f5f9` / `#94a3b8`, y variantes luminosas accesibles (`>= 4.5:1`) para Azul Maya (`#38bdf8` texto/iconos sobre oscuro), Rosa Mexicano (`#f43f97` texto sobre oscuro; `#e4007c` sólido con blanco en CTA), semáforos (`#4cc38a`, `#fbbf24`, `#f87171`) y `DemoBanner` (`#ffd000` + `#18181b`).
   - **Cambio sin *jank* y sincronización nativa:** aplicar temporalmente `.theme-switching` (heredado de `lectorPobre`) al cambiar de tema, persistir la preferencia `'light' | 'dark' | 'system'` en `IPreferencesAdapter` (`theme_mode`) mediante `useTheme.ts`, y sincronizar la barra de estado nativa (`@capacitor/status-bar`) vía `IAppLifecycleAdapter.setStatusBarTheme`.
   - **Excepción funcional obligatoria para QR bancario/CoDi (`RF-36`):** en `TransferPaymentInfoModal.vue` y su vista previa en `SettingsView.vue`, la imagen QR debe renderizarse **siempre sobre una caja blanca fija (`bg-white p-4 rounded-xl`)** incluso cuando `html.dark` esté activo, garantizando escaneo confiable con apps bancarias.
3. **Arquitectura Adaptativa Material Design 3 (`RC-01`):**
   - **Compact — Smartphone Android (`< 768 px`, base `360×800 px`, P1):** columna única, **Bottom Tab Bar** fija inferior con 5 destinos en la **Zona del Pulgar** (`POS`, `Inventario` [con sub-tabs *Catálogo | Promos | Entradas | Aliados*], `Sesiones`, `CSV`, `Ajustes`), selector multi-ticket arriba y carrito/ticket + cobro en **Bottom Sheet** con `0` scroll horizontal.
   - **Medium/Expanded — Tableta XPPen (`768–1279 px`, base `1024×768 px`, P1):** **Navigation Rail** lateral compacto (acceso directo a los 6 módulos incluyendo `/partners`) + **Split View** permanente (catálogo visual a la izquierda, pestañas multi-ticket y ticket activo a la derecha, patrón Square/Shopify POS) cómodo para **dedo y stylus** sin depender de `hover`.
   - **Safe Areas Android 15/16+ (`targetSdk 36`):** respetar `--app-safe-top` / `--app-safe-bottom` (Capacitor 8 `SystemBars` + fallback `env(safe-area-inset-*)`) en `DemoBanner`, encabezado, *Bottom Tab Bar* y *Bottom Sheets*.
4. **Ergonomía IHC, Ley de Fitts y Accesibilidad WAI-ARIA APG (`RC-01`..`RC-03`, WCAG 2.2 AA):**
   - Objetivos táctiles **`>= 48×48 px`** (`min-h-touch min-w-touch`); CTAs primarios de cobro/confirmación **`>= 56 px`** (`min-h-cta`).
   - Separación **`>= 8 px`** (`gap-2`) entre controles densos (`+`/`-`, chips de variantes, teclado numérico) y **`>= 12–16 px`** (`gap-3` / `gap-4`) frente a acciones destructivas (`"Vaciar ticket"`, `"Cancelar venta"`, `"Purgar sesión"`).
   - Activación en `click`/`touchend` (`WCAG 2.2 2.5.2`), botón de cierre accesible en todo *Bottom Sheet* (`2.5.7`), *focus trap* + `Escape` + restauración de foco en modales (`dialog` APG), `radiogroup` APG con `useId()` en variantes y métodos de pago, `tablist`/`tab` en multi-ticket, `aria-live="polite"` en totales/alertas y `scroll-margin-top`/`bottom` (`2.4.11`).
   - **Invariantes POS inquebrantables:** `0` buscadores dentro del cuerpo del ticket activo (`RF-07`), venta simple en **1 toque**, variantes en **`<= 3` toques**, confirmaciones modales explícitas (`RC-03`), banner `"MODO DEMO — Datos ficticios"` en todas las rutas (`RC-07`) y **cero `v-html`** (`RNF-05`).

---

## 3. Protocolo Estándar de Ejecución por Subfase

Cada una de las **13 subfases** sigue este ciclo estricto sin saltarse pasos:

1. **Crear rama corta desde `develop` actualizado (PowerShell 5.1):**
   ```powershell
   git checkout develop; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
   git pull origin develop; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
   git checkout -b <nombre-de-rama>
   ```
2. **Lectura y chequeo previo obligatorio antes de escribir código:**
   - Revisar las secciones aplicables de `ERS_LectorPobre_POS.md`, `Arquitectura_Detallada_LectorPobre_POS.md` y `VyV_LectorPobre_POS.md`.
   - **Compuerta SQL / Persistencia (obligatoria en `3.3`, `3.4` y `3.5`):** verificar punto por punto [`docs/Planificacion_BaseDatos_SQL_LectorPobre_POS.md`](../Planificacion_BaseDatos_SQL_LectorPobre_POS.md) (`v2.5`, §2–§8) antes de escribir una sola línea de DDL, migraciones, vistas, triggers o repositorios (prohibido inventar nombres o alterar constraints respecto a ese documento).
   - **Compuerta UI/UX y Anti-Diseño IA (obligatoria en `3.6`–`3.12`):** antes de diseñar o codificar cualquier componente `.vue`, vista, modal o estilo, revisar **primero** [`.agents/skills/pos-ui-ux-quality/SKILL.md`](../../.agents/skills/pos-ui-ux-quality/SKILL.md) (prioridad 1) y **segundo** [`.agents/skills/unslop/SKILL.md`](../../.agents/skills/unslop/SKILL.md) + `references/signs.md` (prioridad 2) para evitar diseño genérico de IA, asegurando compatibilidad automática con **Modo Claro y Modo Oscuro** vía tokens semánticos.
3. **Limpieza de `.gitkeep`:** eliminar los `.gitkeep` únicamente en las carpetas donde se cree el primer archivo real.
4. **Implementación y pruebas en paralelo (`tests/`):** escribir código limpio en `src/` y pruebas reales (sin mockear partes críticas) dentro de `tests/`.
5. **Puerta local obligatoria (PowerShell 5.1 — separar con `;`, nunca `&&`):**
   ```powershell
   pnpm run typecheck; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
   pnpm lint; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
   pnpm run test:coverage; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
   pnpm run db:verify -- --strict; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE } # Obligatorio desde Subfase 3.3
   pnpm build
   ```
6. **Auditoría `/check-pr` (`.agents/skills/check-pr/SKILL.md`):** verificar `>= 90 %` de cobertura en todo archivo nuevo o modificado, `< 1 %` duplicación, `0` tests en `src/`, frontera hexagonal, `SEC-01`, cumplimiento combinado de **`pos-ui-ux-quality` + pasada *Polish / Redline* de `unslop`**, y contraste en **Modo Claro y Modo Oscuro** (si toca UI).
7. **Guía rápida de QA (`phase-preview-qa`):** entregar al usuario los comandos exactos y el guion corto (< 3 min) para probar en Web y/o dispositivo físico Android antes de commitear.
8. **Commits atómicos manuales + PR Squash hacia `develop`:** entregar comandos `git add` / `git commit` listos para que el usuario los audite y ejecute manualmente; abrir PR con título en inglés Conventional Commits, cuerpo en español según `.github/PULL_REQUEST_TEMPLATE.md`, labels de `.github/release.yml` y fusionar con **Squash and merge** en `develop`.

---

## 4. Desglose Detallado por Subfase y Rama (`3.1` → `3.13`)

### Subfase `3.1` — Núcleo de Dominio Puro, Puertos, Lógica Financiera/Promos y Fábricas

- **Correspondencia Plan Maestro:** §5.3.1 (Parte A — Dominio puro y servicios matemáticos/reglas)
- **Rama Git:** `feat/phase3-core-domain-ports`
- **Comando de creación:** `git checkout develop; git pull origin develop; git checkout -b feat/phase3-core-domain-ports`
- **Dependencia previa:** Fase 2 integrada en `develop`.
- **Requisitos cubiertos:** `RF-05`, `RF-06`, `RF-09`..`RF-14`, `RF-19`, `RF-20`, `RF-28`..`RF-38`, `RNF-05`, `RNF-06`, `RNF-10`
- **Pruebas V&V cubiertas:** `UT-DOM-01`..`UT-DOM-07`, `UT-DOM-09`, `UT-DOM-11`, `UT-PROMO-01`..`UT-PROMO-06`

#### Archivos a crear (y `.gitkeep` a eliminar: `src/core/domain/.gitkeep`, `src/core/ports/.gitkeep`, `src/core/services/.gitkeep`, `tests/factories/.gitkeep`, `tests/unit/core/.gitkeep`)
1. **`src/core/domain/`:**
   - `errors.ts`: `APP_ERROR_CODES` (`as const` + tipo `AppErrorCode`) con los **19 códigos exactos** de `ERS v1.5` §2.7.4 (`INSUFFICIENT_STOCK`, `PRODUCT_NOT_FOUND`, `VARIANT_NOT_FOUND`, `PARTNER_NOT_FOUND`, `INSUFFICIENT_CONSIGNMENT_STOCK`, `SUBCATEGORY_CATEGORY_MISMATCH`, `TICKET_NOT_EDITABLE`, `EMPTY_TICKET`, `EMPTY_INVENTORY_NOTE`, `INVALID_AMOUNT`, `PROMOTION_NOT_FOUND`, `INVALID_PROMOTION_RULE`, `SESSION_ALREADY_CLOSED`, `INVALID_CSV_FORMAT`, `INVALID_CSV_HEADER`, `CSV_LIMIT_EXCEEDED`, `BACKUP_CORRUPTED`, `MIGRATION_FAILED`, `FILE_TRANSFER_CANCELLED`) y clase `AppError` (con `code`, `message` en español y `cause` opcional).
   - `product.ts`: `ProductScope`, `StockStatus`, `Category`, `Subcategory`, `VariantAttribute`, `ProductVariant`, `Product`, `ProductWithVariants`, `VariantStockAvailability`.
   - `ticket.ts`: `TicketStatus`, `PaymentMethodCode` (`'cash' | 'transfer' | 'terminal'`), `PaymentMethod`, `PaymentFeeConfig`, `DiscountSourceType`, `DiscountKind`, `TicketDiscount`, `TicketItem`, `TicketPayment`, `Ticket`, `TicketTotals`, `ConfirmTicketPaymentInput`, `ConfirmTicketInput`, `TicketDetail`.
   - `promotion.ts`: `PromoType` (`'bundle_price' | 'buy_x_get_y' | 'percent_off' | 'fixed_amount_off' | 'combo'`), `PromoScopeType`, `PromoTargetType`, `PromotionTarget`, `Promotion`, `PromotionWithTargets`, `EvaluatedPromoDiscount`, `ManualDiscountInput`.
   - `session.ts`: `WorkSessionType`, `WorkSessionStatus`, `WorkSession`, `SessionCutBreakdown`, `SessionCut`, `CloseSessionInput`, `TransferPaymentInfo`, `AppDiagnosticsSnapshot`.
   - `inventory.ts`: `MovementType` (unión exacta de 10 valores), `InventoryMovement`, `StockAdjustInput`.
   - `partner.ts`: `PartnerBusinessModel`, `PartnerLocation`, `InventoryNoteType`, `InventoryNoteSource`, `WholesalePaymentStatus`, `InventoryNote`, `InventoryNoteItem`, `PartnerSettlement`, `PartnerSettlementItem`, `PartnerConsignmentBalance`.
   - `csv.ts`: `CsvImportMode` (`'set' | 'delta'`), `CsvStockRow`, `CsvDeltaRow`, `CsvImportAction`, `CsvPreviewRow`, `CsvImportPlan`, `CsvExportVariantRow`.
   - `index.ts`: barril limpio usando exclusivamente `export type { ... }` y `export { AppError, APP_ERROR_CODES }`.
2. **`src/core/ports/`:**
   - `IDatabaseAdapter.ts` (`SqlRunResult`, `IDatabaseTransaction`, `IDatabaseAdapter`), `IFileTransferAdapter.ts` (`PickedTextFile`, `PickedBinaryFile`, `IFileTransferAdapter` incluyendo `pickImageFile` y `cacheThumbnail`), `IDeviceFeedbackAdapter.ts` (`HapticImpact`, `IDeviceFeedbackAdapter` incluyendo `copyText`), `IPreferencesAdapter.ts`, `IClock.ts` (`IClock`, `SystemClock`), `IAppLifecycleAdapter.ts` (puerto puro para registrar listener del botón físico *Atrás* y sincronizar `setStatusBarTheme('light' | 'dark')` con la barra de estado nativa sin acoplar UI a `@capacitor/app` ni `@capacitor/status-bar`), `index.ts`.
3. **`src/core/services/` (`<= 25` líneas por función, máx. `3` parámetros o DTO tipado):**
   - `money.ts`: `DEFAULT_TERMINAL_COMMISSION_BPS = 500`, `MAX_BPS = 10_000`, `calculateCommissionCents(amountCents, feeConfig)`, `calculateGrossProfitCents(grossCents, costCents)`, `calculateCashChangeCents(dueCents, tenderedCents)`, `validateSplitPayments(grossTotalCents, legs)`, `formatMxnCents(cents)` y `parseMxnInputToCents(raw)`.
   - `stockRules.ts`: `DEFAULT_LOW_STOCK_THRESHOLD = 5`, `evaluateVariantStockStatus(stock, threshold)`, `evaluateParentProductStockStatus(variants, defaultThreshold)`, `validateDraftReservation(availableStock, requestedQty)`, `validateConsignmentBalance(currentBalance, requestedQty)`, `isExportableToWeb(product)`.
   - `cutCalculator.ts`: `calculateSessionCutSummary(input)` agregando `ticket_payments` de tickets `'confirmed'` con `COUNT(DISTINCT ticket_id)` (sin duplicar pagos mixtos), separando estrictamente `physical_cash_gross_cents` (solo `'cash'`), `expected_physical_cash_cents`, `cash_discrepancy_cents`, `total_all_methods_gross_cents`, `total_discount_cents`, `total_commission_cents`, `total_production_cost_cents`, `gross_profit_before_fees_cents` y `net_profit_cents`, más `addRetentionDaysIso(closedAtIso, days)`.
   - `promotionEngine.ts`: `validatePromotionRule(promo, targets)` (`INVALID_PROMOTION_RULE`), `evaluateAutoPromotions(input)` (`bundle_price`, `buy_x_get_y` ordenando unidades elegibles por menor `unitPriceCents`, `percent_off`, `fixed_amount_off`, `combo` mixto, orden por `priority` ascendente y `isStackable`, respetando `startsAt`/`endsAt` contra `IClock`), `calculateManualDiscountCents(input)` y `assertDiscountsWithinSubtotal(subtotalCents, discounts)`.
   - `partnerCalculator.ts`: `calculateConsignmentSettlement(items, commissionBps)` y `calculateWholesaleNoteTotals(items)`.
   - `textNormalizer.ts`: `normalizeText(value)` (minúsculas, remoción de diacríticos Unicode sin regexes complejas anti-ReDoS `S5852`), `tokenizeQuery(query)`, `matchesSearchTokens(haystackTokens, queryTokens)` y tolerancia simple a typos (distancia Levenshtein acotada `<= 1` en tokens `>= 4` chars para cumplir `RF-06` `"yavero dragon"`).
4. **Fábricas y tests (`tests/factories/`, `tests/unit/core/`):**
   - `tests/factories/`: `fakeClock.ts` (`FakeClock`), `productFactory.ts` (`makeCategory`, `makeSubcategory`, `makeProduct`, `makeVariant`, `makeProductWithVariants`), `ticketFactory.ts` (`makeTicket`, `makeTicketItem`, `makeTicketPayment`, `makeTicketDiscount`), `promotionFactory.ts` (`makePromotion`, `makePromotionTarget`), `sessionFactory.ts` (`makeWorkSession`), `partnerFactory.ts` (`makePartnerLocation`, `makeInventoryNote`, `makePartnerSettlement`).
   - `tests/unit/core/`: `money.spec.ts` (`UT-DOM-01,02,11`), `stockRules.spec.ts` (`UT-DOM-04,05,06`), `cutCalculator.spec.ts` (`UT-DOM-03,11`), `promotionEngine.spec.ts` (`UT-PROMO-01..06`), `partnerCalculator.spec.ts` (`UT-DOM-09`), `textNormalizer.spec.ts` (`UT-DOM-07`).

#### Decisiones y precauciones técnicas
- Mantener cero imports de librerías de UI o BD en `src/core/` (verificado por `eslint.config.mjs`).
- Usar `it.each` para BVA (umbrales de stock `0/1/5/6`, comisiones `$0.00`, `500 bps`, `299 bps + $1 + 16% IVA`, pagos mixtos válidos e inválidos).

#### Pruebas y QA rápido (`phase-preview-qa`)
- **Nivel:** Solo CLI (`pnpm run typecheck; pnpm lint; pnpm run test:coverage; pnpm build`).
- **Criterio:** Cobertura `>= 90 %` en todos los archivos de `src/core/domain/` y `src/core/services/`.

#### Commits atómicos manuales, PR y DoD
1. `feat(core): definir modelos de dominio, 19 códigos de error y contratos de puertos [RNF-06, RNF-10]`
2. `feat(core): implementar servicios puros de dinero, stock, cortes, promociones, terceros y búsqueda [RF-05..RF-38]`
3. `test(core): agregar fábricas tipadas y pruebas unitarias UT-DOM y UT-PROMO [RC-05]`
- **Título PR:** `feat(core): implement pure domain models, ports, financial & promo services`
- **Labels:** `feat`, `testing`
- **DoD:** `>= 90 %` ramas/sentencias en `src/core/`, `0` imports prohibidos, `0` tests en `src/`.

---

### Subfase `3.2` — Codec CSV `P6.5-C` v2 (`set` / `delta`) y Constructores PDF Sencillos

- **Correspondencia Plan Maestro:** §5.3.1 (Parte B — CSV y PDF en `src/core/services/`)
- **Rama Git:** `feat/phase3-core-csv-pdf`
- **Comando de creación:** `git checkout develop; git pull origin develop; git checkout -b feat/phase3-core-csv-pdf`
- **Dependencia previa:** Subfase `3.1` fusionada en `develop`.
- **Requisitos cubiertos:** `RF-03`, `RF-04`, `RF-16`, `RF-28`, `RF-29`, `RF-30`, `RF-34`, `RNF-05`, `RNF-08`
- **Pruebas V&V cubiertas:** `UT-DOM-08`, `UT-DOM-10`, `UT-CSV-01`..`UT-CSV-07`, `SEC-05`

#### Archivos a crear (y `.gitkeep` a eliminar: `tests/unit/csv/.gitkeep`, `tests/fixtures/.gitkeep`)
1. **`src/core/services/csvCodec.ts`, `csvRowParsers.ts`, `csvSetImportPlanner.ts` y `csvDeltaImportPlanner.ts`:**
   - Constantes explícitas: `CSV_MAX_BYTES = 1_048_576`, `CSV_MAX_ROWS = 2_000`, `CSV_MAX_COLUMNS = 15`, `P65C_EXPORT_HEADERS = ['sanity_id', 'variant_key', 'sku', 'slug', 'stock', 'precio', 'activo', 'updated_at', 'motivo'] as const`.
   - `parseIncomingCsv(rawText, byteSize)`: detecta y rechaza binarios (`\x00`), valida `byteSize <= 1 MB`, remueve UTF-8 BOM `\uFEFF`, autodetección segura `,` vs `;` con `Papa.parse`, valida `<= 2,000` filas y `<= 15` columnas (`INVALID_CSV_FORMAT`, `INVALID_CSV_HEADER`, `CSV_LIMIT_EXCEEDED`).
   - `buildCsvSetImportPlan(parsed, existingCatalog)`: agrupa nuevas altas `'web_sync'` por `sanity_id`, empareja variantes existentes por `(sanity_id, variant_key)` o `sku` único, clasifica `create_web_sync` / `update` / `unchanged` / `error`, y marca herencia de miniatura (`shouldReuseParentImage`) para `RNF-03`.
   - `buildCsvDeltaImportPlan(parsed, existingVariants)`: valida modo `delta` (`(sku | sanity_id + variant_key), delta, motivo`), soporta `web_sync` y `pos_only` por `sku`, rechaza `delta === 0` o no enteros, valida `currentStock + delta >= 0`, y detecta `hasPositiveEntries` para ofrecer Nota de Entrada `ENT-`.
   - `sanitizeCsvCell(value)` y `serializeP65cExportCsv(rows, options)`: filtra con `isExportableToWeb` (exclusivo `web_sync` + `sanity_id`), formatea precio `%.2f`, prefija `'` ante `=`, `+`, `-`, `@`, `\t`, `\r` (anti-*CSV Formula Injection*, `SEC-05`), emite BOM opcional UTF-8 y verifica topes `<= 1 MB` / `<= 2,000` filas.
2. **`src/core/services/pdfPrimitives.ts` y `src/core/services/pdfDocumentLayout.ts`:**
   - Constructor minimalista 100 % puro en TS de documentos `%PDF-1.4` válidos (sin DOM ni librerías pesadas) con tabla de páginas, fuente estándar `Helvetica` / `Helvetica-Bold`, codificación segura de acentos españoles (WinAnsi), salto automático de página, cálculo determinista de `xref` y `startxref`, pie estándar *"Comprobante informativo sin validez fiscal"* y helpers compartidos de maquetación (`pdfDocumentLayout.ts`) listos para reutilizarse también en `3.9` (`inventoryStockPdfBuilder.ts`).
3. **`src/core/services/ticketPdfBuilder.ts`:**
   - `buildTicketPdf(ticketDetail)`: renderiza en PDF sencillo el encabezado *Lector Pobre*, folio `LP-...`, fecha/hora ISO local legible, cliente/referencia opcional, detalle de renglones (`cantidad × producto [variante]`, unitario y subtotal), desglose de promociones/descuentos/cortesías (`RF-34`), método de pago o desglose de Pago Mixto (`RF-38`) y leyenda sin validez fiscal (`RF-16`). Valida `EMPTY_TICKET` si no hay ítems.
4. **`src/core/services/inventoryNotePdfBuilder.ts`:**
   - `buildInventoryNotePdf(noteDetail)` (cubre `ENT-` entrada, `REM-` consignación salida/devolución y compra en firme con estado `pending`/`paid`) y `buildPartnerSettlementPdf(settlementDetail)` (`LIQ-` con bruto, comisión aliado `bps`, pago neto y detalle de piezas vendidas). Reutiliza 100 % `pdfPrimitives.ts` (`< 1 %` CPD). Valida `EMPTY_INVENTORY_NOTE`.
5. **Fixtures y pruebas (`tests/fixtures/`, `tests/unit/csv/`, `tests/unit/core/`):**
   - `tests/fixtures/`: `catalog_set_valid.csv` (con producto padre de 4 variantes + Excel Windows `\r\n` + BOM), `catalog_delta_valid.csv` (`+N`/`-N` con `web_sync` y `pos_only`), `catalog_malicious_formulas.csv` (`=CMD`, `+1`, `-1`, `@SUM`), `catalog_invalid_header.csv`.
   - `tests/unit/csv/csvCodec.spec.ts` (`UT-CSV-01`..`UT-CSV-07`, `SEC-05`).
   - `tests/unit/core/ticketPdfBuilder.spec.ts` (`UT-DOM-08`) e `inventoryNotePdfBuilder.spec.ts` (`UT-DOM-10`).

#### Decisiones y precauciones técnicas
- **Anti-ReDoS (`S5852`):** validar longitudes y prefijos peligrosos en `csvCodec.ts` con `charCodeAt` / `startsWith` en O(1), sin expresiones regulares con backtracking.
- **Validación binaria real en PDF tests:** comprobar firma `%PDF-`, estructura `xref`/`%%EOF` y presencia literal de folio, variante, descuentos, pagos y textos en el stream descomprimido o texto plano de objetos PDF.

#### Pruebas y QA rápido (`phase-preview-qa`)
- **Nivel:** Solo CLI (`pnpm run typecheck; pnpm lint; pnpm run test:coverage; pnpm build`).

#### Commits atómicos manuales, PR y DoD
1. `feat(core): implementar codec CSV P6.5-C v2 en modos set y delta con defensa anti-inyección [RF-03, RF-04, RNF-08]`
2. `feat(core): implementar primitivas y generadores PDF puros para tickets, entradas y terceros [RF-16, RF-28..RF-30]`
3. `test(core): agregar fixtures CSV y suites UT-CSV-01..07, SEC-05, UT-DOM-08 y UT-DOM-10 [RC-05]`
- **Título PR:** `feat(core): implement P6.5-C CSV codec and pure PDF builders`
- **Labels:** `feat`, `security`, `testing`
- **DoD:** `>= 90 %` cobertura en `csvCodec.ts`, `pdfPrimitives.ts`, `ticketPdfBuilder.ts`, `inventoryNotePdfBuilder.ts`; `< 1 %` CPD entre ambos builders PDF.

---

### Subfase `3.3` — Esquema SQLite 3FN (`25` tablas), Migraciones y Repositorios Núcleo

- **Correspondencia Plan Maestro:** §5.3.2 (Parte A — DDL 3FN, `migrationRunner` y 5 repositorios principales)
- **Rama Git:** `feat/phase3-sqlite-schema-core-repos`
- **Comando de creación:** `git checkout develop; git pull origin develop; git checkout -b feat/phase3-sqlite-schema-core-repos`
- **Dependencia previa:** Subfase `3.2` fusionada en `develop`.
- **Requisitos cubiertos:** `RF-01`, `RF-02`, `RF-05`..`RF-23`, `RF-32`..`RF-35`, `RF-37`, `RF-38`, `RNF-03`..`RNF-07`, `RNF-09`
- **Pruebas V&V cubiertas:** `IT-DB-01`..`IT-DB-08`, `IT-DB-14`, `IT-DB-15`, `SEC-03`

> **Verificación SQL obligatoria:** Antes de escribir una sola línea de SQL o repositorio en `3.3`, revisar y cotejar literalmente [`Planificacion_BaseDatos_SQL_LectorPobre_POS.md`](../Planificacion_BaseDatos_SQL_LectorPobre_POS.md) (`v2.5`): **§2–§5** (25 tablas 3FN, 3 vistas, 3 triggers, pragmas e índices exactos) y **§6.1–§6.4** (flujos ACID de catálogo, promociones, tickets, pagos mixtos y cortes). Prohibido inventar nombres de tablas, columnas o constraints distintos.

#### Archivos a crear (y `.gitkeep` a eliminar: `src/database/migrations/.gitkeep`, `src/database/repositories/.gitkeep`, `tests/integration/.gitkeep`)
1. **`src/database/migrations/001_initial_schema.sql`:**
   - Transcripción exacta del DDL de `Planificacion_BaseDatos_SQL_LectorPobre_POS.md` v2.5 §5.2: **25 tablas**, **3 vistas** (`v_variant_available_stock`, `v_ticket_totals` con CTEs sin producto cartesiano, `v_partner_consignment_stock`), **3 triggers** de jerarquía padre-hija en `product_subcategories` / `products`, índices únicos (`idx_unique_default_variant`, `idx_unique_active_work_session`, `UNIQUE (ticket_id, variant_id)`, `UNIQUE (ticket_id, payment_method_code)`, `UNIQUE (note_id, variant_id)`, `UNIQUE (settlement_id, variant_id)`), semillas `payment_methods` (`cash`, `transfer`, `terminal` 500 bps) y `app_settings` (incluyendo `last_ticket_seq`, `last_inventory_note_seq`, `last_settlement_seq`, `transfer_*`), y `PRAGMA user_version = 1`.
   - Importado como texto crudo (`?raw` en Vite/Vitest) en `src/database/migrations/index.ts`.
2. **`src/database/migrationRunner.ts`:**
   - `ensureDatabasePragmas(db)` y `runDatabaseMigrations(db, migrations)`: lee `getUserVersion()`; si es `0`, aplica `PRAGMA auto_vacuum = INCREMENTAL;` **antes** de `WAL` y **fuera de transacción**; aplica siempre `foreign_keys = ON`, `journal_mode = WAL`, `synchronous = NORMAL`, `busy_timeout = 5000`; corre migraciones pendientes en transacción actualizando `PRAGMA user_version`, o lanza `MIGRATION_FAILED` si alguna sentencia falla sin corromper datos.
3. **`src/platform/web/nodeSqliteAdapter.ts`:**
   - Adaptador real `IDatabaseAdapter` sobre `better-sqlite3` (`:memory:` o ruta temporal en disco para validar `auto_vacuum` y `backup/restore` reales en `IT-DB-01` / `IT-DB-11`), usado por los tests `integration` y `unit` de Vitest (nunca incluido en `dist/` gracias a `vite.config.ts`).
4. **Helpers y 5 repositorios en `src/database/repositories/` (100 % SQL parametrizado `?`, `<= 45` líneas/método):**
   - `sequenceHelper.ts`: `nextMonotonicFolio(tx, settingKey, prefix, nowIso)` (`LP-`, `ENT-`, `REM-`, `LIQ-`).
   - `rowMappers.ts`: mapeo seguro `unknown` → entidades tipadas.
   - `productRepository.ts`: CRUD de categorías/subcategorías, alta/edición `pos_only` (simple con `is_default = 1` o multi-variante con `variant_attributes`, `product_subcategories`, `product_keywords`), movimiento `initial_load` si `stock > 0`, listado con `v_variant_available_stock` y herencia de miniatura (`COALESCE(pv.local_image_path, p.local_image_path)`).
   - `inventoryRepository.ts`: `adjustVariantStock` (`restock` / `manual_adjust` con guardia `stock + delta >= 0`), consulta de `inventory_movements` por variante.
   - `promotionRepository.ts`: CRUD transaccional de `promotions` + `promotion_targets` validado con `validatePromotionRule`, listado de promociones activas/vigentes y actualización/eliminación (`PROMOTION_NOT_FOUND`).
   - `ticketRepository.ts`: `createDraftTicket` (folio monotónico), `upsertTicketItem` (`ON CONFLICT(ticket_id, variant_id)` validando `available_stock`), `removeTicketItem`, `clearDraftTicket`, `syncAutoPromotions`, `addManualDiscount`, `removeTicketDiscount`, `confirmTicket` dentro de `BEGIN IMMEDIATE` (valida `EMPTY_TICKET`, `SUM(applied_amount_cents) <= subtotal_cents`, `SUM(payments.amount_cents) = gross_total_cents`, congela tarifas de `payment_methods` en `ticket_payments`, congela snapshots en `ticket_items` y `ticket_discounts`, descuenta `product_variants.stock` con `WHERE stock >= ?`, inserta `ticket_sale` en Kardex), `cancelConfirmedTicket(ticketId, restoreStock, reason)` (`ticket_cancel_restore` vs `ticket_cancel_no_restore`), y consultas de detalle para PDF y UI.
   - `sessionRepository.ts`: `getOrCreateActiveSession`, `updateOpeningCashFloat`, `listSessionTickets`, `closeSessionWithCut` (cálculo usando `cutCalculator.ts` y snapshots reales, inserción en `session_cuts` + `session_cut_breakdowns`, `retention_expires_at = closed_at + 60d`, descarte de borradores pendientes, apertura automática de nueva sesión activa), `listArchivedSessions`, `getArchivedSessionDetail`, `purgeArchivedSession` + `PRAGMA incremental_vacuum;` fuera de transacción (dejando intactas `inventory_notes`, `partner_locations`, `partner_settlements` y `promotions`).
5. **Pruebas de integración reales (`tests/integration/database.integration.spec.ts`):**
   - Cubrir **`IT-DB-01`..`IT-DB-08`**, **`IT-DB-14`**, **`IT-DB-15`** y **`SEC-03`** (inyección SQL tratada como texto literal) usando `001_initial_schema.sql` real y `better-sqlite3` (incluyendo prueba en archivo temporal en disco para `IT-DB-01` validando `PRAGMA auto_vacuum = 2` tras `WAL`).

#### Decisiones y precauciones técnicas
- Nunca duplicar DDL dentro de strings en los tests (`sqlite-testing.md`): importar `001_initial_schema.sql`.
- En `ticketRepository.confirmTicket`, si `gross_total_cents === 0` (cortesía `100 %`), admitir un tramo de pago con `amount_cents = 0` generando `commission_cents = 0`.
- En `productRepository.updateProduct`, si cambia `category_id`, confiar en `trg_cleanup_subcategories_on_category_change` y evitar inserts de subcategorías ajenas (capturando el error SQLite `SUBCATEGORY_CATEGORY_MISMATCH` en `AppError`).

#### Pruebas y QA rápido (`phase-preview-qa`)
- **Nivel:** Solo CLI (`pnpm run db:verify -- --strict; pnpm run typecheck; pnpm lint; pnpm run test:coverage; pnpm build`).

#### Commits atómicos manuales, PR y DoD
1. `feat(database): crear migración 001 en 3FN (25 tablas, 3 vistas, 3 triggers) y migrationRunner [RNF-03, RNF-07]`
2. `feat(database): implementar nodeSqliteAdapter y repositorios núcleo de catálogo, inventario, promos, tickets y sesiones [RF-01..RF-38]`
3. `test(integration): agregar suite SQLite real IT-DB-01..08, IT-DB-14, IT-DB-15 y SEC-03 [RC-05]`
- **Título PR:** `feat(database): implement 3FN SQLite schema, migration runner and core repositories`
- **Labels:** `feat`, `testing`
- **DoD:** `pnpm run db:verify -- --strict` pasa (`25` tablas, `3` vistas, `3` triggers, `user_version = 1`, `integrity_check = ok`); `>= 90 %` cobertura en `migrationRunner.ts` y los 5 repositorios; `IT-DB-01..08,14,15` y `SEC-03` en verde.

---

### Subfase `3.4` — Repositorios de Entradas, Terceros, Sync CSV y Ajustes + Benchmark `PT-01`

- **Correspondencia Plan Maestro:** §5.3.2 (Parte B — repositorios restantes y benchmark `2,000` variantes)
- **Rama Git:** `feat/phase3-sqlite-partners-sync-repos`
- **Comando de creación:** `git checkout develop; git pull origin develop; git checkout -b feat/phase3-sqlite-partners-sync-repos`
- **Dependencia previa:** Subfase `3.3` fusionada en `develop`.
- **Requisitos cubiertos:** `RF-03`, `RF-04`, `RF-24`..`RF-26`, `RF-28`..`RF-31`, `RF-35`, `RF-36`, `RNF-02`..`RNF-06`, `RNF-08`
- **Pruebas V&V cubiertas:** `IT-DB-09`..`IT-DB-13`, `PT-01a`..`PT-01d`

> **Verificación SQL obligatoria:** Antes de implementar en `3.4`, verificar literalmente [`Planificacion_BaseDatos_SQL_LectorPobre_POS.md`](../Planificacion_BaseDatos_SQL_LectorPobre_POS.md) (`v2.5`): **§6.5** (flujos ACID de notas de entrada `ENT-`, terceros `REM-`/`LIQ-`, devoluciones y `v_partner_consignment_stock`), **§7** (puente CSV `P6.5-C` v2 en modos `set` y `delta`) y **§8** (respaldos `wal_checkpoint(TRUNCATE)` / `integrity_check` y aislamiento Demo).

#### Archivos a crear
1. **`src/database/repositories/inventoryNoteRepository.ts`:**
   - `createEntryNote(input)`: folio `ENT-...`, valida `EMPTY_INVENTORY_NOTE`, suma stock `product_variants`, inserta `inventory_notes` (`entry`) + `inventory_note_items` + `inventory_movements` (`restock`, `reference_type = 'inventory_note'`).
   - `createPartnerDispatchNote(input)` (`partner_consignment_out` o `partner_wholesale_out`): folio `REM-...`, valida aliado activo (`PARTNER_NOT_FOUND`), descuenta atómicamente `WHERE stock >= ?` (`INSUFFICIENT_STOCK`), registra Kardex.
   - `createPartnerReturnNote(input)` (`partner_consignment_return`): folio `REM-...`, valida `current_consignment_stock >= qty` en `v_partner_consignment_stock` (`INSUFFICIENT_CONSIGNMENT_STOCK`), suma stock y registra Kardex.
   - `markWholesaleNotePaid(noteId, paymentMethodCode)`: actualiza `'pending'` → `'paid'` sin tocar stock ni `session_cuts`.
   - `listInventoryNotes(filters)` y `getInventoryNoteDetail(noteId)`: reporte cronológico independiente filtrable por rango de fechas, tipo y `partnerId` (`RF-31`).
2. **`src/database/repositories/partnerRepository.ts`:**
   - `createPartner`, `updatePartner`, `listPartners`, `getPartnerConsignmentBalances(partnerId)` (consultando `v_partner_consignment_stock`), `settleConsignment(input)` (folio `LIQ-...`, valida `quantity_sold <= current_consignment_stock`, usa `partnerCalculator.ts`, inserta `partner_settlements` + `partner_settlement_items` sin tocar `product_variants.stock` ni `session_cuts`), `listPartnerSettlements(filters)` y `getPartnerSettlementDetail(settlementId)`.
3. **`src/database/repositories/syncRepository.ts`:**
   - `applyCsvSetPlan(plan, options)`: ejecuta en `BEGIN IMMEDIATE` creación de categorías/subcategorías/productos `'web_sync'` agrupados por `sanity_id`, nuevas variantes/atributos, updates opcionales de stock (`csv_import` en Kardex) y registro en `sync_logs`.
   - `applyCsvDeltaPlan(plan, options)`: valida atómicamente `(stock + delta) >= 0` (si falla hace `ROLLBACK` con `INSUFFICIENT_STOCK`), registra `csv_import`, `sync_logs.mode = 'delta'` y, si existen incrementos `+N` y `createEntryNote = true`, crea Nota de Entrada `ENT-` con `source = 'csv_delta'` y `sync_log_id`.
   - `findWebExportableVariants()`: ejecuta la consulta filtrada `WHERE p.product_scope = 'web_sync' AND p.sanity_id IS NOT NULL AND trim(p.sanity_id) != ''` y registra auditoría `direction = 'export'` en `sync_logs`.
4. **`src/database/repositories/settingsRepository.ts`:**
   - Lectura/escritura de `app_settings` (`low_stock_threshold`, `session_retention_days`, `demo_mode`, `transfer_bank_name`, `transfer_clabe` validando 18 dígitos numéricos, `transfer_beneficiary`, `transfer_qr_local_path`, `last_backup_at`), listado/edición de `payment_methods` validando rangos `0..10000` bps y `fixed_fee_cents >= 0` (`INVALID_AMOUNT`), y diagnóstico local (`countProducts`, `countVariants`, `countTickets`, `countArchivedSessions`).
5. **Pruebas (`tests/integration/`):**
   - Ampliar `database.integration.spec.ts` (o archivo dedicado `partnersSync.integration.spec.ts`) con **`IT-DB-09`..`IT-DB-13`** (aislamiento Prod vs Demo en archivos reales en disco, backup/restore corrupto `BACKUP_CORRUPTED`, CSV `set`/`delta` + `ENT-`, flujo completo *Casa Esmeralda* + liquidación + purga de sesión sin tocar terceros).
   - Crear `tests/integration/performance.spec.ts`: **`PT-01a`..`PT-01d`** sembrando **`2,000` variantes** reales y midiendo `< 100 ms` filtro `AND`, `< 100 ms` búsqueda difusa, `< 50 ms` confirmación ACID 5 ítems y `< 500 ms` generación CSV `P6.5-C` completo.

#### Pruebas y QA rápido (`phase-preview-qa`)
- **Nivel:** Solo CLI (`pnpm run typecheck; pnpm lint; pnpm run test:coverage; pnpm run db:verify -- --strict; pnpm build`).

#### Commits atómicos manuales, PR y DoD
1. `feat(database): implementar repositorios de notas de entrada, aliados terceros, sync CSV y ajustes [RF-03, RF-04, RF-28..RF-31, RF-35]`
2. `test(integration): agregar suites IT-DB-09..13 y benchmark PT-01 con 2000 variantes [RNF-04, RC-05]`
- **Título PR:** `feat(database): implement partners, inventory notes, CSV sync, settings repos and PT-01`
- **Labels:** `feat`, `perf`, `testing`
- **DoD:** `>= 90 %` cobertura en los 4 repositorios nuevos; `IT-DB-09..13` y `PT-01a..d` 100 % en verde dentro de umbrales.

---

### Subfase `3.5` — Adaptadores de Plataforma (Capacitor 8 + Web `sql.js`), `appServices` y Bootstrap

- **Correspondencia Plan Maestro:** §5.3.2 (Parte C — Capa `src/platform/` y arranque en `src/main.ts`)
- **Rama Git:** `feat/phase3-platform-adapters-runtime`
- **Comando de creación:** `git checkout develop; git pull origin develop; git checkout -b feat/phase3-platform-adapters-runtime`
- **Dependencia previa:** Subfase `3.4` fusionada en `develop`.
- **Requisitos cubiertos:** `RF-04`, `RF-16`, `RF-24`..`RF-26`, `RF-36`, `RNF-01`, `RNF-03`, `RNF-07`, `RNF-10`, `RC-03`, `RC-07`
- **Pruebas V&V cubiertas:** `SEC-06` (ESLint frontera hexagonal), `IT-DB-10` (aislamiento Prod/Demo), cobertura `>= 90 %` en `src/platform/capacitor/**` y `src/platform/*.ts`

> **Verificación SQL obligatoria:** Verificar **§5.1** (orden estricto de `PRAGMA auto_vacuum = INCREMENTAL;` antes de `WAL` y fuera de transacción) y **§8** (`wal_checkpoint(TRUNCATE)`, `integrity_check`, separación `lectorpobre_prod.db` / `lectorpobre_demo.db`) de [`Planificacion_BaseDatos_SQL_LectorPobre_POS.md`](../Planificacion_BaseDatos_SQL_LectorPobre_POS.md) (`v2.5`) antes de implementar `CapacitorSqliteAdapter` y `WebSqlJsDatabaseAdapter`.

#### Archivos a crear/modificar (y `.gitkeep` a eliminar: `src/platform/capacitor/.gitkeep`, `src/platform/web/.gitkeep`)
1. **Dependencia web para runtime navegador/Playwright:**
   - Instalar `sql.js` y `@types/sql.js` (`pnpm add sql.js; pnpm add -D @types/sql.js`), copiando o sirviendo `sql-wasm.wasm` de forma 100 % local en `public/wasm/sql-wasm.wasm` (vía script o copia en `public/` para funcionar 100 % offline sin CDN externo).
2. **Adaptadores nativos Android (`src/platform/capacitor/`):**
   - `CapacitorSqliteAdapter.ts`: implementa `IDatabaseAdapter` sobre `@capacitor-community/sqlite` (con inyección opcional de fachada para testabilidad al `>= 90 %`): ejecuta `PRAGMA auto_vacuum = INCREMENTAL;` antes de `WAL` si `user_version === 0`, maneja transacciones `BEGIN IMMEDIATE ... COMMIT / ROLLBACK`, `checkpointWalTruncate()`, `exportDatabaseFile('lectorpobre-pos-backup-YYYYMMDD-HHmm.db')` y `validateAndRestoreDatabase(sourcePath)` validando cabecera SQLite + `PRAGMA integrity_check` + `user_version` (`BACKUP_CORRUPTED`).
   - `CapacitorFileTransferAdapter.ts`: `@capacitor/filesystem` + `@capacitor/share` + `<input type="file">` / SAF para `pickCsvFile()`, `pickDatabaseBackupFile()`, `pickImageFile(targetCacheKey)` (copia a `Directory.Data` sin permisos `READ_MEDIA_IMAGES` ni BLOBs), `saveAndShareCsv`, `saveAndShareBinary`, `shareExistingFile` y `cacheThumbnail(cacheKey, remoteUrl)` respetando límite `<= 240×240 px` y sin duplicar cuando la variante hereda del padre.
   - `CapacitorHapticsAdapter.ts`: `@capacitor/haptics` (`ImpactStyle.Light/Medium/Heavy`, `NotificationType`) + `@capacitor/clipboard` (`Clipboard.write`) para `copyText(text)` (`RF-36`).
   - `CapacitorPreferencesAdapter.ts`: `@capacitor/preferences` (`demo_mode`, `theme_mode`, `active_route`).
   - `CapacitorAppLifecycleAdapter.ts`: `@capacitor/app` (`backButton` listener limpio para Vue Router y cierre de modales/sheets abiertos antes de salir) + `@capacitor/status-bar` (`setStatusBarTheme('light' | 'dark')` ajustando estilo de iconos y color de barra acorde al tema activo).
3. **Adaptadores Web (`src/platform/web/`):**
   - `WebSqlJsDatabaseAdapter.ts`: implementa `IDatabaseAdapter` sobre `sql.js` con persistencia opcional en IndexedDB (`lectorpobre_prod.db` vs `lectorpobre_demo.db` aislados por nombre) y soporte `exportDatabaseFile` / `validateAndRestoreDatabase`.
   - `WebFileTransferAdapter.ts`, `WebFeedbackAdapter.ts` (`navigator.clipboard` + `navigator.vibrate` opcional con fallback silencioso), `LocalStoragePreferencesAdapter.ts`, `WebAppLifecycleAdapter.ts` (incluye actualización de `<meta name="theme-color">` en `setStatusBarTheme`).
4. **Resolución e inyección (`src/platform/` y `src/main.ts`):**
   - `src/platform/index.ts`: detecta `Capacitor.isNativePlatform()`, usa `import()` dinámico para cargar `capacitor/*` o `web/*` evitando incluir código innecesario en el otro runtime, e inicializa el adaptador correcto.
   - `src/platform/appServices.ts`: define `AppServices`, `createAppServicesFromAdapters(...)`, `setAppServices(...)` y `getAppServices()`.
   - `src/main.ts`: lee `demo_mode` desde `IPreferencesAdapter` (respetando `readEnvConfig().forceDemoMode`), abre `lectorpobre_demo.db` o `lectorpobre_prod.db`, corre `runDatabaseMigrations()`, registra `appServices`, monta Pinia + Router + `App.vue` (y sincroniza `vite.config.ts` / `vitest.config.ts` si se requiere para el `.wasm` local).
5. **Pruebas (`tests/unit/platform/`):**
   - `capacitorSqliteAdapter.spec.ts`, `capacitorFileTransferAdapter.spec.ts`, `capacitorHapticsAdapter.spec.ts`, `capacitorPreferencesAdapter.spec.ts`, `appServices.spec.ts` cubriendo `>= 90 %` de `src/platform/capacitor/**` y `src/platform/*.ts`.

#### Decisiones y precauciones técnicas
- **Anti-Bundle Bloat y Vite:** nunca importar `nodeSqliteAdapter.ts` desde `src/platform/index.ts` ni `App.vue`. `better-sqlite3` debe seguir aislado para Node/Vitest.
- **Anti-CDN:** `sql-wasm.wasm` debe cargarse desde ruta local (`/wasm/sql-wasm.wasm` relativo al bundle de Vite), nunca desde `https://sql.js.org/...`, para mantener Modo Avión 100 % real en WebView/Playwright.
- **Seguridad `BACKUP_CORRUPTED`:** verificar antes de reemplazar la BD productiva que el archivo restaurado supere `PRAGMA integrity_check === 'ok'` y `PRAGMA user_version >= 1`.

#### Pruebas y QA rápido (`phase-preview-qa` — Nivel D Obligatorio)
- **Web + Android real obligatorio:** validar que el `.apk` Debug actualizado compila con `pnpm run android:sync; pnpm run android:apk:debug`, instala en dispositivo con `adb install -r`, abre SQLite nativo (`@capacitor-community/sqlite`), ejecuta `001_initial_schema.sql` (`user_version = 1`) sin errores en `adb logcat` (`Capacitor|SQLite|FATAL`) y mantiene `SystemBars` limpio.

#### Commits atómicos manuales, PR y DoD
1. `feat(platform): implementar adaptadores nativos Capacitor 8 para SQLite, archivos, hápticos, portapapeles y ciclo de vida [RF-36, RNF-10]`
2. `feat(platform): implementar adaptadores Web sql.js, contenedor appServices y bootstrap de main.ts [RNF-01, RNF-07]`
3. `test(platform): agregar pruebas unitarias con cobertura >= 90 % para adaptadores Capacitor y appServices [RC-05]`
- **Título PR:** `feat(platform): implement Capacitor 8 and Web sql.js adapters with app bootstrap`
- **Labels:** `feat`, `chore`, `testing`
- **DoD:** `>= 90 %` cobertura en `src/platform/capacitor/**` y `src/platform/{index,appServices}.ts`; `0` violaciones ESLint de frontera hexagonal; `.apk` debug arranca y migra `001_initial_schema.sql` en dispositivo físico o se registra verificación pendiente si no hay hardware conectado en el momento.

---

### Subfase `3.6` — Identidad *Taller Urbano Neo-Pop*, Shell Adaptativo, Router y Componentes Compartidos

- **Correspondencia Plan Maestro:** §5.3.3 (`src/assets/css/`, `src/shared/`, `src/router/`)
- **Rama Git:** `feat/phase3-adaptive-shell-ui`
- **Comando de creación:** `git checkout develop; git pull origin develop; git checkout -b feat/phase3-adaptive-shell-ui`
- **Dependencia previa:** Subfase `3.5` fusionada en `develop`.
- **Requisitos cubiertos:** `RF-05`, `RF-07`, `RF-26`, `RF-27`, `RC-01`, `RC-02`, `RC-03`, `RC-06`, `RC-07`, `RNF-02`, `RNF-05`
- **Pruebas V&V cubiertas:** `UT-UI-03` (base `DemoBanner`), accesibilidad WCAG 2.2 AA (`dialog`, `radiogroup`, `2.5.2`, `2.5.7`), tema Claro/Oscuro (`useTheme`), limpieza `wrapper.unmount()`

> **Chequeo previo obligatorio UI/UX y Anti-Diseño IA:** Antes de implementar tokens o componentes en `3.6`, revisar `.agents/skills/pos-ui-ux-quality/SKILL.md` (**prioridad 1**) y `.agents/skills/unslop/SKILL.md` + `references/signs.md` (**prioridad 2**, *Polish / Redline*), definiendo el 100 % de colores en variables semánticas para evitar deuda técnica entre Modo Claro y Modo Oscuro.

#### Archivos a crear/modificar (y `.gitkeep` a eliminar: `src/shared/components/.gitkeep`)
1. **Estilos, tokens y logotipo oficial (`src/assets/css/main.css`, `tailwind.config.ts`, `index.html`, `android/app/src/main/res/`):**
   - Habilitar `darkMode: 'class'` en `tailwind.config.ts` y registrar `--color-surface-input` / sombras `hard-sm` (`--shadow-hard-sm`) sobre canales RGB semánticos.
   - Definir en `src/assets/css/main.css` el bloque `:root` (**Modo Claro predeterminado** con paleta oficial `lectorPobre`: Verde Pastel Mérida suave, blanco, Azul Maya `#0073a8`, Rosa Mexicano `#e4007c`/`#c4006a`, Amarillo Cempasúchil `#ffd000`, Tinta `#18181b`) y el bloque **`html.dark`** (escala sin negros puros `#0f1217` → `#181e26` → `#222a36` → `#2d3746`, bordes `#2d3542`/`#475569`, texto `#f1f5f9`/`#94a3b8`, variantes luminosas `>= 4.5:1` para Azul Maya/Rosa Mexicano/semáforos), además de `.theme-switching` (transición instantánea sin *jank*), `tabular-nums`, separación `>= 8 px`/`>= 12 px` y `safe-area-inset-*`.
   - **Personalización del logotipo oficial de Lector Pobre (`RC-06`):** sustituir el icono genérico `Store` del encabezado en `App.vue`/`AppShellLayout.vue` por el logotipo oficial local (desde `src/assets/` / `public/`), configurar `favicon` propio en `index.html` y generar desde el asset maestro oficial (en carpeta `resources/` o temporal con `@capacitor/assets`, sin CDN) las densidades `mipmap-*` de `ic_launcher` / `ic_launcher_foreground` / `ic_launcher_round` y *splash screen* (Claro + Oscuro) dentro de `android/app/src/main/res/`.
2. **Utilidades y composables (`src/shared/utils/`, `src/shared/composables/`):**
   - `utils/formatMoney.ts`: wrapper limpio sobre `formatMxnCents` y formateo de `bps` (ej. `500` → `"5 %"` o `"2.99 %"`).
   - `utils/formatDate.ts`: formateo determinista de ISO-8601 UTC a fecha/hora local legible en español (`dd/mm/yyyy HH:mm`) para tickets, notas y sesiones.
   - `utils/errorMessages.ts`: catálogo centralizado de mensajes UI para el operador mediante `APP_ERROR_UI_MESSAGES satisfies Record<AppErrorCode, string>` (cobertura obligatoria en compilación de los 19 códigos) + helper puro `getUserErrorMessage(error: unknown): string` (usa mensaje contextual seguro de `AppError` o texto canónico en español sin filtrar errores técnicos crudos de SQLite a la UI).
   - `composables/useTheme.ts`: gestión de tema `'light' | 'dark' | 'system'` (default `'light'`), persistencia vía `IPreferencesAdapter` (`theme_mode`), aplicación de `html.dark` + `.theme-switching`, sincronización con `IAppLifecycleAdapter.setStatusBarTheme` y limpieza del listener `matchMedia` en `onScopeDispose`.
   - `composables/useFocusTrap.ts`: manejo de foco inicial, `Tab`/`Shift+Tab` circular, cierre por `Escape` y restauración exacta del foco al elemento disparador al cerrar.
   - `composables/useToast.ts`: cola ligera reactiva de notificaciones accesibles (`aria-live="polite"`) con limpieza de `setTimeout` en `onScopeDispose`.
   - `composables/useViewportLayout.ts`: clasificador *Material Design 3 Window Size Classes* por ancho **y** alto (`phone-portrait`, `compact-height` `<= 500 px`, `tablet-desktop` `>= 768 px`) para soportar celular horizontal sin bloquear orientación (`WCAG 2.2 AA 1.3.4`).
   - `utils/navDestinations.ts`: catálogo único de destinos compartido entre *Bottom Tab Bar*, *Navigation Rail* y *Navigation Drawer*.
3. **Componentes base (`src/shared/components/` — Vue 3.5 nativo: *Reactive Props Destructure* directo, `defineModel`, `useTemplateRef`, `useId`, cero `v-html`, cero emojis, solo `@lucide/vue`, usando exclusivamente tokens semánticos compatibles con ambos temas):**
   - `AppShellLayout.vue`: layout Material Design 3 Adaptive basado en `useViewportLayout()` — **Bottom Tab Bar** siempre fija en celular vertical (`phone-portrait`, 5 destinos, no ocultable para proteger la Zona del Pulgar), **Navigation Drawer** colapsable (`AppNavDrawer.vue`, `<dialog>` nativo con `overflow-y-auto` y `safe-area-inset-left`) desde botón `Menu` en celular horizontal (*compact height* `<= 500 px`), y **Navigation Rail** lateral en tableta XPPen (`>= 768 px` y `> 500 px` alto) con acceso directo a los 6 destinos (incluyendo `Aliados` `/partners`) y toggle opcional para colapsar/expandir; incluye micro-interacciones POS rápidas (`100–220 ms`, `transform`/`opacity`, `prefers-reduced-motion`, cero skeletons sobre SQLite local: hundimiento Neo-Pop en `TouchButton`, rotación de `Sun`/`Moon` con `.theme-switching`, `<Transition>` en `BottomSheet`/`AppNavDrawer`/`RouterView` y `<TransitionGroup>` en `ToastRegion`).
   - `DemoBanner.vue`: banner fijo de alto contraste `"MODO DEMO — Datos ficticios"` con icono Lucide `AlertTriangle` (`RC-07`).
   - `TouchButton.vue`: botón semántico `<button>` con variantes (`primary`, `secondary`, `danger`, `ghost`), tamaño mínimo **`>= 48×48 px`** (`min-h-touch min-w-touch`) y variante `cta` **`>= 56 px`** (`min-h-cta`).
   - `BottomSheet.vue`: panel deslizable inferior en smartphone / modal centrado compacto en tableta, `role="dialog"`, `aria-modal="true"`, `aria-labelledby`, `useFocusTrap`, cierre por `Escape`, botón explícito de cierre (`WCAG 2.2 2.5.7`) y safe area inferior.
   - `ConfirmModal.vue`: modal de confirmación para acciones destructivas (`RC-03`), soportando confirmación simple o doble confirmación explícita (ej. purga de sesión `< 60 días` con casilla/paso 2).
   - `StockBadge.vue`: semáforo multimodal (texto `"Disponible"` / `"Stock bajo"` / `"Agotado"` + icono Lucide + color contrastado).
   - `QuantityStepper.vue`: botones `-` / `+` de `>= 48×48 px` con separación `>= 8 px` (`gap-2`), cifra `tabular-nums` en el centro y `defineModel<number>()`.
   - `CachedThumbnail.vue`: contenedor `aspect-square` (`<= 240×240 px`), `loading="lazy"`, `decoding="async"`, fallback SVG limpio de `@lucide/vue` offline sin CLS, y `URL.revokeObjectURL` obligatorio en `onBeforeUnmount` cuando use blob local.
   - `ToastRegion.vue`: región `role="status"` / `aria-live="polite"` para confirmaciones rápidas (`"Monto copiado"`, `"Venta confirmada"`).
   - **Primitivas compartidas del selector visual (sin acoplamiento entre módulos):**
     - `ProductSelectorCard.vue`: 1 tarjeta por producto padre, `CachedThumbnail`, nombre (`line-clamp-2`), categoría, precio único o `"Desde $XX.XX"` en `tabular-nums`, `StockBadge` agregado; 1 toque emite `@select-simple` o `@open-variants`.
     - `VariantQuickPickerModal.vue`: `role="radiogroup"` (`useId()`), chips táctiles `>= 48×48 px` agrupados por atributo, miniatura propia o heredada, precio y stock disponible; variantes con stock `0` visibles pero atenuadas (`opacity-60`, `disabled`, `"Agotado"`).
     - `VisualCatalogPicker.vue`: barra de búsqueda normalizada + filtros combinables `AND` por categoría/subcategorías + grid responsive paginado/acotado de `ProductSelectorCard` (reutilizado por `pos`, `inventory` Entradas y `partners` Remisiones).
4. **Router (`src/router/index.ts`) y `src/App.vue`:**
   - Rutas: `/pos` (default `/`), `/inventory`, `/partners`, `/sessions`, `/csv-sync`, `/settings` con vistas placeholder limpias mientras llegan `3.7`–`3.12`.
   - Integración del botón físico/gesto *Atrás* de Android vía `IAppLifecycleAdapter` (cierra primero el `BottomSheet`/`ConfirmModal` activo antes de navegar atrás o salir).
5. **Pruebas unitarias (`tests/unit/shared/`):**
   - Specs con `@vue/test-utils` (`mount` real + `wrapper.unmount()`) para `formatMoney`, `formatDate`, `errorMessages` (`APP_ERROR_UI_MESSAGES` exhaustivo + `getUserErrorMessage`), `useTheme` (default `'light'`, conmutación `'dark'`/`'system'`, persistencia en preferencias y limpieza de listener), `useFocusTrap`, `AppShellLayout`, `BottomSheet`, `ConfirmModal`, `QuantityStepper`, `StockBadge`, `CachedThumbnail`, `ProductSelectorCard`, `VariantQuickPickerModal` y `VisualCatalogPicker`.

#### Pruebas y QA rápido (`phase-preview-qa` — Nivel B Obligatorio / Nivel C Recomendado)
- **Web rápida obligatoria:** `pnpm dev` → verificar en DevTools `360×800 px` (Bottom Tab Bar 5 tabs en pulgar, `0` scroll horizontal, logotipo y favicon propios, `DemoBanner` visible al simular `VITE_FORCE_DEMO_MODE=true`) y `1024×768 px` (Navigation Rail de 6 destinos), probando la visualización tanto en **Modo Claro** como activando `html.dark` (**Modo Oscuro**).
- **Android real recomendado:** compilar `.apk` Debug y validar en dispositivo el nuevo **icono adaptativo del launcher**, *splash screen*, safe areas (`SystemBars`), `StatusBar` acorde al tema y botón físico *Atrás*.

#### Commits atómicos manuales, PR y DoD
1. `style(ui): consolidar tokens Taller Urbano Neo-Pop (Claro y Oscuro), contraste >= 4.5:1 y safe-area [RC-02, RC-06]`
2. `feat(branding): integrar logotipo oficial, favicon e iconos adaptativos Android de Lector Pobre [RC-06]`
3. `feat(shared): agregar utilidades MXN/UTC, composables useTheme/foco/toast y componentes táctiles accesibles [RC-01..RC-03]`
4. `feat(shared): agregar selector visual reutilizable y configurar rutas con botón Atrás Android [RF-07, RNF-10]`
5. `test(shared): agregar pruebas unitarias de utilidades, composables y componentes compartidos [RC-05]`
- **Título PR:** `feat(ui): build Neo-Pop adaptive shell, official branding, router and shared touch components`
- **Labels:** `feat`, `ui/ux`, `a11y`, `testing`
- **DoD:** `>= 90 %` cobertura en `src/shared/**`; `0` `v-html`; `0` emojis; `0` scroll horizontal en `360×800 px`; logotipo oficial, favicon e `ic_launcher` adaptativo sincronizados en web y Android.

---

### Subfase `3.7` — Módulo POS (Parte 1): Catálogo en Memoria, Multi-Ticket y Selector Visual

- **Correspondencia Plan Maestro:** §5.3.4 (Parte A — `catalogStore`, `ticketsStore` base, `PosView`, `MultiTicketTabs`, `ActiveTicketPane`)
- **Rama Git:** `feat/phase3-pos-catalog-multiticket`
- **Comando de creación:** `git checkout develop; git pull origin develop; git checkout -b feat/phase3-pos-catalog-multiticket`
- **Dependencia previa:** Subfase `3.6` fusionada en `develop`.
- **Requisitos cubiertos:** `RF-05`..`RF-12`, `RF-27`, `RNF-02`, `RNF-04`, `RNF-09`, `RC-01`, `RC-02`
- **Pruebas V&V cubiertas:** `UT-UI-01`, `UT-UI-02`

> **Chequeo previo obligatorio UI/UX y Anti-Diseño IA:** Antes de implementar en `3.7`, auditar contra `.agents/skills/pos-ui-ux-quality/SKILL.md` (prioridad 1) y `.agents/skills/unslop/SKILL.md` / `references/signs.md` (prioridad 2), usando exclusivamente tokens semánticos compatibles con Modo Claro y Modo Oscuro (cero colores fijos).

#### Archivos a crear/modificar (y `.gitkeep` a eliminar: `src/modules/pos/.gitkeep`)
1. **`src/modules/pos/store/catalogStore.ts` (`Setup Store`):**
   - Usa `shallowRef` para productos, variantes y categorías (`<= 2,000` ítems, `<= 150 MB` RAM).
   - Búsqueda difusa con `textNormalizer.ts` sobre nombre padre, etiqueta/atributos de variante, SKU y palabras clave + filtros `AND` por `categoryId` y `subcategoryIds[]`.
   - Expone mapa reactivo de stock disponible en tiempo real (`v_variant_available_stock`) descontando reservas virtuales de borradores concurrentes.
2. **`src/modules/pos/store/ticketsStore.ts` (`Setup Store` — núcleo multi-ticket):**
   - Gestiona lista de tickets `'draft'` de la sesión activa y `activeTicketId`.
   - `createDraftTicket(customerLabel?)`, `selectDraftTicket(ticketId)`, `addVariantToActiveTicket(variantId, qty)` (1 toque en producto simple, 2 toques desde `VariantQuickPickerModal`), `updateItemQuantity(variantId, qty)`, `removeItem(variantId)`, `clearActiveTicket()`, `discardDraftTicket(ticketId)`.
   - **Persistencia inmediata (`RNF-09`):** toda mutación escribe primero en `ticketRepository` (SQLite real) antes de confirmar estado en Pinia, actualiza reservas en `catalogStore` y dispara hápticos vía `IDeviceFeedbackAdapter` (`light` al sumar, `heavy` ante `INSUFFICIENT_STOCK`).
3. **Vistas y componentes (`src/modules/pos/components/` y `views/`):**
   - `PosView.vue`: en `< 768 px` (smartphone), renderiza `MultiTicketTabs` arriba, `VisualCatalogPicker` al centro y una barra inferior fija encima de la *Bottom Tab Bar* con resumen `"Ver ticket (N) · $XX.XX"` + botón `"Cobrar"` (`>= 56 px`) que despliega `BottomSheet` con `ActiveTicketPane`; en `>= 768 px` (tableta XPPen), muestra **Split View** permanente (`VisualCatalogPicker` izquierda / `MultiTicketTabs` + `ActiveTicketPane` derecha). Añadir micro-pulso (`scale 1.12 -> 1`, `140 ms`, respetando `prefers-reduced-motion`) en el contador de piezas/badge del carrito sincronizado con háptico `light` (`RC-03`).
   - `MultiTicketTabs.vue`: `role="tablist"` / `role="tab"`, cambio instantáneo entre borradores mostrando folio/etiqueta y total `tabular-nums`, más botón `"+ Nuevo ticket"` (`>= 48×48 px`).
   - `ActiveTicketPane.vue`: muestra folio y fecha/hora local del borrador, lista de ítems con `QuantityStepper` en línea y botón eliminar por renglón; **estrictamente 0 inputs de búsqueda dentro del ticket (`RF-07`)**; separación `>= 12–16 px` entre CTA primario `"Cobrar"` (`>= 56 px`) y botón destructivo `"Vaciar ticket"` (protegido por `ConfirmModal`).
4. **Router (`src/router/index.ts`) y tests (`tests/unit/modules/pos/`):**
   - Conectar `/pos` a `PosView.vue`.
   - `catalogStore.spec.ts`, `ticketsStore.spec.ts` (**`UT-UI-01`** con SQLite `better-sqlite3` real), `PosView.spec.ts` (**`UT-UI-02`**: preview con miniatura, **0 inputs de búsqueda dentro del ticket**, badge `"Agotado"` deshabilitado, limpieza en `unmount`).
5. **Limpieza del encabezado para producción (`src/shared/components/AppShellLayout.vue`):**
   - Condicionar `· Entorno: {{ appEnv }}` con `v-if="appEnv !== 'production'"` para que nunca se muestre en el `.apk` final de producción (manteniéndolo únicamente en `development`/`demo`/`test`; los datos técnicos se reservan para **Ajustes → Diagnóstico local** en la Subfase `3.12`, junto con el retiro del indicador temporal `Mínimo de piezas:` del encabezado una vez conectado a Ajustes).
   - Cubrir el caso `appEnv: 'production'` en `tests/unit/shared/AppShellLayout.spec.ts`.

#### Pruebas y QA rápido (`phase-preview-qa` — Nivel B Obligatorio)
- **Web rápida obligatoria:** abrir `pnpm dev` → en `360×800` agregar artículo simple en 1 toque, abrir 2.º ticket tab, verificar descuento de stock disponible en tiempo real entre borradores y confirmar tras `F5` que ambos borradores siguen intactos (`RNF-09`); cambiar a `1024×768` y validar *Split View* en **Modo Claro** y **Modo Oscuro**.

#### Commits atómicos manuales, PR y DoD
1. `feat(pos): implementar catalogStore con shallowRef y ticketsStore multi-ticket persistido en SQLite [RF-06..RF-11, RNF-09]`
2. `feat(pos): construir PosView adaptativo, MultiTicketTabs y ActiveTicketPane sin buscador interno [RF-07, RC-01]`
3. `test(pos): agregar pruebas UT-UI-01 y UT-UI-02 contra SQLite real y DOM Vue [RC-05]`
- **Título PR:** `feat(pos): implement visual catalog selector and concurrent multi-ticket drafts`
- **Labels:** `feat`, `ui/ux`, `testing`
- **DoD:** `>= 90 %` cobertura en `catalogStore`, `ticketsStore`, `MultiTicketTabs`, `ActiveTicketPane`; `0` inputs de búsqueda dentro del ticket; `UT-UI-01` y `UT-UI-02` en verde.

---

### Subfase `3.8` — Módulo POS (Parte 2): Promociones Locales, Descuentos en Caja, Pago Mixto y Asistentes Offline

- **Correspondencia Plan Maestro:** §5.3.4 (Parte B — `promotionsStore`, `DiscountQuickSheet`, `CheckoutSheet`, `TransferPaymentInfoModal`, `PromotionsAdminView`)
- **Rama Git:** `feat/phase3-pos-promos-checkout-split`
- **Comando de creación:** `git checkout develop; git pull origin develop; git checkout -b feat/phase3-pos-promos-checkout-split`
- **Dependencia previa:** Subfase `3.7` fusionada en `develop`.
- **Requisitos cubiertos:** `RF-13`, `RF-32`, `RF-33`, `RF-34`, `RF-35`, `RF-36`, `RF-38`, `RNF-04`, `RNF-05`, `RNF-06`, `RC-01`, `RC-02`, `RC-03`
- **Pruebas V&V cubiertas:** `UT-UI-04` (`CheckoutSheet` con `cash`/`transfer`/`terminal` + Pago Mixto), integración `promotionEngine` + `ticketsStore`

> **Chequeo previo obligatorio UI/UX y Anti-Diseño IA:** Antes de implementar en `3.8`, auditar contra `.agents/skills/pos-ui-ux-quality/SKILL.md` (prioridad 1) y `.agents/skills/unslop/SKILL.md` / `references/signs.md` (prioridad 2), usando exclusivamente tokens semánticos compatibles con Modo Claro y Modo Oscuro (excepto la caja blanca obligatoria del QR), respetando las **4 clases responsivas de `useViewportLayout.ts`** (`phone-portrait`, `phone-landscape` con Side Sheet, `tablet-portrait` sin *Split View* aplastado y `tablet-landscape` `>= 1024 px` con `max-w-[1600px]`), `CloseButton.vue`, `BottomSheet.vue` (`placement="auto"`) y verbos claros en modales (nunca `"Aceptar"`).

#### Archivos a crear/modificar
1. **`src/modules/pos/store/promotionsStore.ts` (`Setup Store`):**
   - Carga/administra `promotions` + `promotion_targets` mediante `promotionRepository`, validando reglas con `validatePromotionRule` antes de persistir.
2. **Extensión de `ticketsStore.ts`:**
   - Recalcula promociones automáticas (`promotionEngine.ts`) y sincroniza `ticket_discounts` (`source_type = 'auto_promo'`) en SQLite tras cada cambio de ítems del borrador.
   - Acciones táctiles: `applyHouseDiscount(input)` (ticket completo o por `ticket_item_id`, `%` o `$` fijo), `applyManualPromotion(promotionId)`, `applyCourtesy(reason?)` (`100 %`), `removeDiscount(discountId)`.
   - `confirmActiveTicket(payments: ConfirmTicketPaymentInput[])`: valida tramos `1..3` con `validateSplitPayments`, ejecuta confirmación ACID (`< 50 ms`) en `ticketRepository`, dispara háptico `medium`, refresca `catalogStore` y devuelve el detalle confirmado para ofrecer nueva venta inmediata o PDF opcional.
3. **Componentes y vistas (`src/modules/pos/`):**
   - `DiscountQuickSheet.vue`: `BottomSheet` con chips `5 %`, `10 %`, `15 %`, `20 %`, campo `%` / `$ MXN` libre, promociones manuales activas, botón `"Cortesía 100 %"` y selector de alcance (ticket completo o renglón específico), mostrando vista previa en `tabular-nums`.
   - `CheckoutSheet.vue`: desglose subtotal − descuentos/promos = total neto (`tabular-nums`); `role="radiogroup"` (`useId()`) para pago único (`Efectivo`, `Transferencia`, `Terminal`) y conmutador táctil `"Dividir pago"` (`RF-38`) para repartir entre `2` o `3` métodos mostrando **saldo restante** en vivo y comisión estimada (`% + cuota fija + IVA` leída de `payment_methods`) por cada tramo.
   - **Asistentes offline integrados por tramo en `CheckoutSheet.vue` (`RF-36`):**
     - **Efectivo (`cash`):** chips rápidos `>= 48×48 px` (`Exacto`, `$50`, `$100`, `$200`, `$500`, `$1,000`) + campo manual y cálculo instantáneo de cambio / faltante en `tabular-nums`.
     - **Transferencia (`transfer`):** botón `"Mostrar datos / QR"` abriendo `TransferPaymentInfoModal.vue` (alto contraste `>= 4.5:1`, banco, beneficiario, CLABE 18 dígitos, **QR local siempre dentro de caja blanca fija `bg-white p-4 rounded-xl` incluso en Modo Oscuro** para lectura confiable por apps bancarias, o enlace directo a configurarlo en Ajustes).
     - **Terminal (`terminal`):** botón `"Copiar monto"` (`>= 48×48 px`) llamando a `IDeviceFeedbackAdapter.copyText` con el importe numérico exacto del tramo (ej. `"80.00"`) y toast `"Monto copiado"`.
   - Post-venta no bloqueante: pantalla de confirmación instantánea con botón primario `"Nuevo ticket"` (`>= 56 px`) y botón secundario opcional `"Compartir Ticket PDF"` (usando `ticketPdfBuilder.ts` + `saveAndShareBinary`).
   - `PromotionsAdminView.vue` + `PromotionFormSheet.vue`: administración offline de las 5 modalidades (`bundle_price`, `buy_x_get_y`, `percent_off`, `fixed_amount_off`, `combo`) con selector táctil de objetivos, vigencia, prioridad y `is_stackable` / `is_auto_apply`.
4. **Integración en `ActiveTicketPane.vue` + pruebas (`tests/unit/modules/pos/`):**
   - Botón `"+ Descuento / Promo"` (`>= 48×48 px`) y chips de descuentos aplicados en `ActiveTicketPane.vue`.
   - `promotionsStore.spec.ts`, `CheckoutSheet.spec.ts` (**`UT-UI-04`** cubriendo pago único, Pago Mixto, calculadora de cambio, modal QR transferencia sin `v-html`, `copyText("80.00")` y confirmación ACID), `DiscountQuickSheet.spec.ts`.

#### Pruebas y QA rápido (`phase-preview-qa` — Nivel B Obligatorio + Nivel C Recomendado)
- **Web rápida obligatoria:** probar regla automática `3x$50`, descuento manual `10 %`, cortesía `100 %`, Pago Mixto (`$100` Efectivo + `$80` Terminal), calculadora de cambio, QR sobre caja blanca en Modo Oscuro y botón `"Copiar monto"` en `360×800` y `1024×768` (Claro/Oscuro).
- **Android real recomendado (`adb`):** validar háptico `medium` al confirmar, teclado numérico sin tapar `"Confirmar venta"` (`adjustResize`), copiar `"80.00"` hacia app externa y regresar sin perder estado (`singleTask`).

#### Commits atómicos manuales, PR y DoD
1. `feat(pos): integrar motor de promociones, descuentos de la casa y Pago Mixto en stores [RF-32..RF-34, RF-38]`
2. `feat(pos): agregar DiscountQuickSheet, CheckoutSheet con asistentes offline y gestión de promociones [RF-35, RF-36, RC-01]`
3. `test(pos): agregar pruebas UT-UI-04 y flujos de promociones, cortesías y Pago Mixto [RC-05]`
- **Título PR:** `feat(pos): add local promotions, house discounts, split payments and checkout assistants`
- **Labels:** `feat`, `ui/ux`, `a11y`, `testing`
- **DoD:** `>= 90 %` cobertura en `promotionsStore`, `ticketsStore`, `CheckoutSheet`, `DiscountQuickSheet`; `UT-UI-04` en verde; cero referencias a pasarelas bancarias o `NFC`.

---

### Subfase `3.9` — Módulo Inventario: Catálogo, Alta `pos_only`, Variantes, Kardex, Notas de Entrada y Reporte PDF de Stock

- **Correspondencia Plan Maestro:** §5.3.5 (`src/modules/inventory/`)
- **Rama Git:** `feat/phase3-inventory-variants-entries`
- **Comando de creación:** `git checkout develop; git pull origin develop; git checkout -b feat/phase3-inventory-variants-entries`
- **Dependencia previa:** Subfase `3.8` fusionada en `develop`.
- **Requisitos cubiertos:** `RF-01`, `RF-02`, `RF-05`, `RF-06`, `RF-28`, `RF-31`, `RF-39`, `RNF-02`, `RNF-03`
- **Pruebas V&V cubiertas:** `UT-DOM-12`, `IT-DB-07` e `IT-DB-12` integrados con UI/stores

> **Chequeo previo obligatorio UI/UX y Anti-Diseño IA:** Antes de implementar en `3.9`, auditar contra `.agents/skills/pos-ui-ux-quality/SKILL.md` (prioridad 1) y `.agents/skills/unslop/SKILL.md` / `references/signs.md` (prioridad 2), usando exclusivamente tokens semánticos compatibles con Modo Claro y Modo Oscuro.

#### Archivos a crear/modificar (y `.gitkeep` a eliminar: `src/modules/inventory/.gitkeep`)
1. **Generador PDF de inventario completo en `src/core/services/`:**
   - `inventoryStockPdfBuilder.ts`: función pura `buildInventoryStockPdf(input)` reutilizando `pdfPrimitives.ts` y `pdfDocumentLayout.ts` (`< 1 %` CPD); emite reporte `%PDF-1.4` offline (`inventario-stock-YYYYMMDD-HHmm.pdf`) con todos los productos vigentes (`web_sync` y `pos_only`), filtros activos, etiqueta de variante, categoría, SKU, origen (`Web`/`Solo POS`), stock actual, semáforo (`Disponible`/`Stock bajo`/`Agotado`), precio unitario, resumen totalizador y opción privada de incluir costos de producción, sin alterar ni mezclar el contrato CSV `P6.5-C` (`RF-04`).
   - Test unitario puro en `tests/unit/core/inventoryStockPdfBuilder.spec.ts` (**`UT-DOM-12`**).
2. **`src/modules/inventory/components/` y `views/`:**
   - `InventoryView.vue`: en `< 768 px`, ofrece sub-tabs táctiles en la parte superior (**`Catálogo` | `Promos` | `Entradas` | `Aliados`**) para cumplir MD3 `<= 5` tabs en la barra inferior permitiendo acceso en 1 toque a Promos (`PromotionsAdminView`), Entradas (`InventoryNotesReportView`) y Aliados (`PartnersView` / enlace directo); en tableta mantiene barra contextual limpia. Incluye botón táctil **`"Exportar stock PDF"`** (`>= 48×48 px`) con hoja/modal ligero de opciones (*Todo el catálogo activo* vs *Filtros actuales*, conmutador opcional *"Incluir costos de producción"*) conectado a `buildInventoryStockPdf` + `IFileTransferAdapter.saveAndShareBinary` (`RF-39`).
   - `InventoryFiltersBar.vue`: búsqueda normalizada (nombre, etiqueta/atributos de variante, SKU, palabras clave) + categoría + multi-selección `AND` de subcategorías + filtro por semáforo (`available` / `low_stock` / `out_of_stock`) + filtro de origen (`all` / `web_sync` / `pos_only`).
   - `ProductFormSheet.vue`: alta manual 1 a 1 (`pos_only` por defecto; solo habilita `web_sync` si se ingresa `sanity_id` no vacío) y edición de producto padre; selector *Producto simple* (gestiona variante implícita `is_default = 1`) vs *Producto con variantes* (agregar/editar/desactivar variantes con `label`, pares `variant_attributes`, `price_cents`, `cost_cents`, `sku`, `low_stock_threshold` opcional e imagen local propia o heredada del padre sin duplicar archivos); al cambiar `category_id`, limpia subcategorías incompatibles en UI y BD. **Higiene de almacenamiento (`RNF-03`):** al reemplazar o eliminar la foto local de un producto o variante, borrar la miniatura huérfana anterior de `Directory.Data/images/` verificando antes que no sea referenciada/heredada por otra variante activa.
   - `StockAdjustModal.vue`: ajuste explícito por `variant_id` diferenciando `restock` (`+N`) vs `manual_adjust` (`+N`/`-N`) con motivo obligatorio y preview de stock resultante.
   - `KardexHistoryDrawer.vue`: línea de tiempo cronológica de `inventory_movements` por variante (`stock_before → stock_after`, `movement_type` legible en español, fecha local).
   - `InventoryEntrySheet.vue`: captura agrupada de **Nota de Entrada** (`ENT-`) reutilizando `VisualCatalogPicker` de `src/shared/components/` (cero acoplamiento circular con `pos`), cantidades `> 0`, notas y disparo opcional inmediato del PDF `ENT-`.
   - `InventoryNotesReportView.vue`: consulta cronológica de entradas (`ENT-`) filtrable por rango de fechas y origen (`manual` vs `csv_delta`), con botón táctil para generar/compartir PDF vía `inventoryNotePdfBuilder.ts` + `IFileTransferAdapter.saveAndShareBinary`.
3. **Router (`src/router/index.ts`) y pruebas (`tests/unit/modules/inventory/`):**
   - Conectar `/inventory` a `InventoryView.vue`.
   - Tests reales sobre `better-sqlite3`: `ProductFormSheet.spec.ts` (alta simple `is_default = 1` + `pos_only` + cambio de categoría limpiando subcategorías), `StockAdjustModal.spec.ts`, `InventoryEntrySheet.spec.ts` (creación `ENT-`, Kardex `restock` y PDF válido `%PDF-`).

#### Pruebas y QA rápido (`phase-preview-qa` — Nivel B Obligatorio)
- **Web rápida obligatoria:** crear producto simple y producto con 2 variantes `pos_only`, ajustar stock con Kardex, cambiar categoría comprobando limpieza de subcategorías, exportar el **reporte PDF de stock completo** (`web_sync + pos_only` con/sin filtros y con/sin costos), y registrar una Nota de Entrada `ENT-` descargando su PDF en `360×800` y `1024×768` (verificando Modo Claro y Modo Oscuro).

#### Commits atómicos manuales, PR y DoD
1. `feat(core): implementar inventoryStockPdfBuilder para reporte interno de existencias [RF-39]`
2. `feat(inventory): implementar InventoryView, filtros AND, formulario simple/variantes, Kardex y exportar stock PDF [RF-01, RF-02, RF-05, RF-06, RF-39]`
3. `feat(inventory): implementar captura y reporte cronológico de Notas de Entrada con PDF ENT- [RF-28, RF-31]`
4. `test(inventory): agregar pruebas UT-DOM-12, catálogo manual, Kardex y Notas de Entrada sobre SQLite real [RC-05]`
- **Título PR:** `feat(inventory): add product/variant CRUD, Kardex, entry notes and stock report PDF`
- **Labels:** `feat`, `ui/ux`, `testing`
- **DoD:** `>= 90 %` cobertura en `inventoryStockPdfBuilder.ts` y archivos nuevos de `src/modules/inventory/`; `UT-DOM-12` en verde; `0` duplicación del selector visual; `IT-DB-07` e `IT-DB-12` reflejados en UI.

---

### Subfase `3.10` — Módulo Puntos de Venta de Terceros (Consignación y Compra en Firme)

- **Correspondencia Plan Maestro:** §5.3.6 (`src/modules/partners/`)
- **Rama Git:** `feat/phase3-partners-consignment-wholesale`
- **Comando de creación:** `git checkout develop; git pull origin develop; git checkout -b feat/phase3-partners-consignment-wholesale`
- **Dependencia previa:** Subfase `3.9` fusionada en `develop`.
- **Requisitos cubiertos:** `RF-28`, `RF-29`, `RF-30`, `RF-31`, `RNF-06`, `RC-01`..`RC-03`
- **Pruebas V&V cubiertas:** `UT-DOM-09`, `UT-DOM-10`, `IT-DB-13` integrados en store y UI

> **Chequeo previo obligatorio UI/UX y Anti-Diseño IA:** Antes de implementar en `3.10`, auditar contra `.agents/skills/pos-ui-ux-quality/SKILL.md` (prioridad 1) y `.agents/skills/unslop/SKILL.md` / `references/signs.md` (prioridad 2), usando exclusivamente tokens semánticos compatibles con Modo Claro y Modo Oscuro.

#### Archivos a crear/modificar (y `.gitkeep` a eliminar: `src/modules/partners/.gitkeep`)
1. **`src/modules/partners/store/partnersStore.ts` (`Setup Store`):**
   - Administra aliados (`partner_locations`), envío en consignación (`partner_consignment_out`), envío en firme (`partner_wholesale_out`), devolución (`partner_consignment_return` validado contra `v_partner_consignment_stock`), marcación de pago en firme (`pending` → `paid`), liquidación de consignación (`settleConsignment` con `LIQ-`), reporte cronológico unificado (`entries`, `consignment_out`, `consignment_return`, `wholesale_out`, `settlements`) filtrable por fechas, tipo y aliado (`RF-31`), y emisión de PDFs (`inventoryNotePdfBuilder.ts`).
   - Tras movimientos de stock (`out`/`return`), refresca `catalogStore` si corresponde o dispara notificación clara sin tocar jamás `work_sessions` / `session_cuts`.
2. **Vistas y componentes (`src/modules/partners/`):**
   - `PartnersView.vue`: vista adaptativa (tarjetas apiladas en smartphone / *Split View* en tableta XPPen) con listado de aliados (ej. *Casa Esmeralda*), saldo total en consignación, compras en firme pendientes de cobro y acceso directo a *Enviar*, *Devolver*, *Liquidar* y *Reporte Cronológico Independiente*.
   - `PartnerFormSheet.vue`: alta/edición de aliado (`name`, `business_model`: `'consignment' | 'wholesale' | 'both'`, `default_commission_bps` mostrado en `%` amigable, contacto, dirección y notas).
   - `PartnerDispatchSheet.vue`: formulario táctil reutilizando `VisualCatalogPicker` de `src/shared/components/` (cero acoplamiento con `pos`) para seleccionar variantes en envíos o devoluciones (mostrando en devoluciones el tope vigente `current_consignment_stock`) y generar PDF `REM-`.
   - `PartnerConsignmentBalanceCard.vue`: tabla/tarjetas legibles del saldo vivo por variante en consignación (`v_partner_consignment_stock`) y notas en firme `pending` con botón `"Marcar como pagado"` (`>= 48×48 px`).
   - `PartnerSettlementSheet.vue`: captura de `quantity_sold` por variante en consignación, selector de método de cobro (`cash`/`transfer`/`terminal`), edición opcional de comisión pactada (`bps`), vista previa `tabular-nums` (bruto, comisión aliado, pago neto, costo y ganancia neta) y emisión de liquidación `LIQ-` + PDF comprobante.
3. **Router (`src/router/index.ts`) y pruebas (`tests/unit/modules/partners/`):**
   - Conectar `/partners` a `PartnersView.vue` (y vincular tab *Aliados* en `InventoryView.vue` para móvil).
   - `partnersStore.spec.ts` (flujo completo *Casa Esmeralda*: envío `6` de `10`, devolución `2`, liquidación `3`, rechazo `INSUFFICIENT_CONSIGNMENT_STOCK`, compra en firme `pending` → `paid`, verificación de aislamiento frente a `session_cuts`), `PartnerSettlementSheet.spec.ts`.

#### Pruebas y QA rápido (`phase-preview-qa` — Nivel B Obligatorio)
- **Web rápida obligatoria:** dar de alta a *Casa Esmeralda* (`20 %`), enviar `6` unidades en consignación, validar en `/pos` que el stock disponible bajó en `6`, devolver `2`, liquidar `3`, verificar reporte cronológico filtrable y descargar PDFs `REM-` y `LIQ-` en `360×800` y `1024×768` (Modo Claro y Modo Oscuro).

#### Commits atómicos manuales, PR y DoD
1. `feat(partners): implementar partnersStore con consignación, compra en firme, liquidaciones y reporte independiente [RF-29..RF-31]`
2. `feat(partners): construir vistas adaptativas y modales táctiles de remisión, saldo y liquidación PDF [RF-29, RF-30, RC-01]`
3. `test(partners): agregar pruebas de partnersStore y componentes con SQLite real [RC-05]`
- **Título PR:** `feat(partners): add third-party consignment, wholesale dispatches, settlements and PDFs`
- **Labels:** `feat`, `ui/ux`, `testing`
- **DoD:** `>= 90 %` cobertura en `partnersStore` y archivos nuevos de `src/modules/partners/`; aislamiento absoluto frente a `session_cuts`.

---

### Subfase `3.11` — Módulo Sesiones, Cortes, Historial 2 Meses y Ticket PDF

- **Correspondencia Plan Maestro:** §5.3.7 (`src/modules/sessions/`)
- **Rama Git:** `feat/phase3-sessions-cuts-pdf`
- **Comando de creación:** `git checkout develop; git pull origin develop; git checkout -b feat/phase3-sessions-cuts-pdf`
- **Dependencia previa:** Subfase `3.10` fusionada en `develop`.
- **Requisitos cubiertos:** `RF-14`, `RF-15`, `RF-16`, `RF-17`, `RF-18`, `RF-19`, `RF-20`, `RF-21`, `RF-22`, `RF-23`, `RF-37`, `RC-03`
- **Pruebas V&V cubiertas:** `IT-DB-06`, `IT-DB-08`, `IT-DB-15`, `UT-DOM-08` integrados en store y UI

> **Chequeo previo obligatorio UI/UX y Anti-Diseño IA:** Antes de implementar en `3.11`, auditar contra `.agents/skills/pos-ui-ux-quality/SKILL.md` y `.agents/skills/pos-buttons-visual-system/SKILL.md` (prioridad 1) y `.agents/skills/unslop/SKILL.md` / `references/signs.md` (prioridad 2), usando exclusivamente tokens semánticos compatibles con Modo Claro y Modo Oscuro y reservando `TouchButton` `variant="danger"` sólido únicamente para la confirmación final irreversible dentro de `ConfirmModal`.

#### Archivos a crear/modificar (y `.gitkeep` a eliminar: `src/modules/sessions/.gitkeep`)
1. **`src/modules/sessions/store/sessionStore.ts` (`Setup Store`):**
   - `loadActiveSession()`, `updateSessionMetadata(name, type, location, openingCashFloatCents)`, `cancelConfirmedTicket(ticketId, restoreStock, reason)`, `exportTicketPdf(ticketId)` (`ticketPdfBuilder.ts` + `saveAndShareBinary`), `executeSessionCut(countedPhysicalCashCents?, nextSessionInput?)`, `loadArchivedSessions()`, `getArchivedSessionDetail(sessionId)` y `purgeArchivedSession(sessionId)` (ejecuta `PRAGMA incremental_vacuum` y conserva intactas las tablas de inventario, notas, aliados y promociones).
2. **Vistas y componentes (`src/modules/sessions/`):**
   - `SessionsView.vue`: conmutador adaptativo (tabs en móvil / paneles en tableta) entre **Sesión Activa** e **Historial Archivado (`>= 60 días`)**; cabecera editable con nombre del evento (*Bazar / Lucha Libre / Taller*) y **Fondo Inicial de Caja (`opening_cash_float_cents`)** (`RF-37`).
   - `ActiveSessionTicketsList.vue`: historial cronológico de tickets `'confirmed'` y `'cancelled'` mostrando folio, hora local, etiqueta de pago (incluyendo resumen de Pago Mixto), descuentos aplicados y total `tabular-nums`; detalle expandible/modal con acción **"Compartir Ticket PDF"** (`RF-16`) y **"Cancelar ticket"** abriendo `ConfirmModal` con **doble verificación (`requireDoubleConfirm`)** y elección obligatoria e inequívoca **`"Devolver piezas al stock"`** vs **`"No devolver al stock"`** (`RF-14`, `RC-03`).
   - `SessionCutSummaryCard.vue`: tarjeta financiera clara (`tabular-nums`) separando:
     - **Venta Bruta en Efectivo Físico (`physical_cash_gross_cents`)** *(sin Transferencia, sin Terminal y sin Fondo Inicial)*
     - **Fondo Inicial + Efectivo Esperado en Caja (`expected_physical_cash_cents`)** + campo opcional **Arqueo Contado (`counted_physical_cash_cents`)** mostrando diferencia en vivo (`Sobrante` / `Faltante` / `Cuadre exacto`)
     - Desglose por método (`cash`, `transfer`, `terminal` con comisión descontada)
     - **Ingreso Bruto**, **Descuentos / Cortesías otorgados (`total_discount_cents`)**, **Utilidad Bruta antes de comisión** y **Ganancia Neta**
     - Nota explícita aclarando que el corte excluye movimientos de terceros/consignación
     - CTA `"Cerrar sesión y hacer corte"` (`>= 56 px`, `variant="cta"`), exigiendo `ConfirmModal` explícito si existen tickets `'draft'` abiertos que se descartarán (`RC-03`).
   - `ArchivedSessionsView.vue`: listado de sesiones cerradas con `retention_expires_at` visible; vista detallada de corte y tickets históricos con regeneración de PDF (`RF-22`); botón destructivo **"Eliminar sesión"** (`variant="danger-subtle"`) exigiendo confirmación simple si venció `60 días`, o **doble verificación obligatoria (`ConfirmModal` con `requireDoubleConfirm` y `variant="danger"` sólido en el botón final)** si aún sigue dentro del periodo de retención vigente (`RF-23`, `RC-03`).
3. **Router (`src/router/index.ts`) y pruebas (`tests/unit/modules/sessions/`):**
   - Conectar `/sessions` a `SessionsView.vue`.
   - `sessionStore.spec.ts` (con `FakeClock` y `better-sqlite3` real: corte con fondo inicial + arqueo + Pago Mixto, cancelación con/sin devolución de stock, retención 60 días y purga manteniendo terceros intactos), `SessionCutSummaryCard.spec.ts`, `ArchivedSessionsView.spec.ts` (doble confirmación `< 60 días`).

#### Pruebas y QA rápido (`phase-preview-qa` — Nivel B Obligatorio + Nivel C Recomendado)
- **Web rápida obligatoria:** configurar fondo inicial `$500.00`, confirmar ventas previas, cancelar 1 ticket devolviendo stock, probar arqueo contado `$10.00` abajo mostrando diferencia `-$10.00`, cerrar sesión (validando alerta si hay `'draft'`) y consultar sesión en Historial Archivado en **Modo Claro** y **Modo Oscuro**.
- **Android real recomendado (`adb`):** probar botón `"Compartir Ticket PDF"` abriendo hoja nativa *Android Share*.

#### Commits atómicos manuales, PR y DoD
1. `feat(sessions): implementar sessionStore con fondo inicial, corte ACID, cancelación y retención 60 días [RF-14, RF-17..RF-23, RF-37]`
2. `feat(sessions): construir vistas de sesión activa, tarjeta de corte con arqueo, historial archivado y Ticket PDF [RF-16, RC-03]`
3. `test(sessions): agregar pruebas de sessionStore y componentes con FakeClock y SQLite real [RC-05]`
- **Título PR:** `feat(sessions): implement shift cuts, cash float reconciliation, 60-day archive and ticket PDF`
- **Labels:** `feat`, `ui/ux`, `testing`
- **DoD:** `>= 90 %` cobertura en `sessionStore` y nuevos componentes; `0` dependencias o referencias a impresión térmica/ESC-POS (`RF-15`).

---

### Subfase `3.12` — Módulo CSV `P6.5-C` v2 (`set` / `delta`) y Ajustes / Respaldos / Modo Demo

- **Correspondencia Plan Maestro:** §5.3.8 (`src/modules/csv-sync/`, `src/modules/settings/`)
- **Rama Git:** `feat/phase3-csv-sync-settings-backup`
- **Comando de creación:** `git checkout develop; git pull origin develop; git checkout -b feat/phase3-csv-sync-settings-backup`
- **Dependencia previa:** Subfase `3.11` fusionada en `develop`.
- **Requisitos cubiertos:** `RF-03`, `RF-04`, `RF-24`..`RF-27`, `RF-35`, `RF-36`, `RNF-03`, `RNF-05`, `RNF-08`, `RC-07`
- **Pruebas V&V cubiertas:** `UT-UI-03`, `SEC-04`, `IT-DB-09`, `IT-DB-10`, `IT-DB-11`, `IT-DB-12`, `UT-CSV-07`

> **Chequeo previo obligatorio UI/UX y Anti-Diseño IA:** Antes de implementar en `3.12`, auditar contra `.agents/skills/pos-ui-ux-quality/SKILL.md` y `.agents/skills/pos-buttons-visual-system/SKILL.md` (prioridad 1) y `.agents/skills/unslop/SKILL.md` / `references/signs.md` (prioridad 2), usando exclusivamente tokens semánticos compatibles con Modo Claro y Modo Oscuro (excepto la caja blanca fija del QR).

#### Archivos a crear/modificar (y `.gitkeep` a eliminar: `src/modules/csv-sync/.gitkeep`, `src/modules/settings/.gitkeep`)
1. **`src/modules/csv-sync/`:**
   - `syncStore.ts` (`Setup Store`): selecciona archivo CSV vía `IFileTransferAdapter.pickCsvFile`, detecta automáticamente o permite alternar modo `set` vs `delta`, ejecuta *Dry-Run* puro con `csvCodec.ts` sin tocar BD, aplica cambios en transacción (`syncRepository`) con opción de adoptar o conservar stock (`set`) o crear Nota de Entrada `ENT-` (`delta` con `+N`), dispara recarga de `catalogStore`, y exporta CSV `P6.5-C` v2 (`stock_actualizado_YYYYMMDD.csv`) vía `saveAndShareCsv`.
   - `CsvSyncView.vue`, `CsvImportDryRunPanel.vue` (resumen agrupado por padre/variantes nuevas `web_sync`, actualizaciones `set`, deltas `+N`/`-N` en `web_sync`/`pos_only`, errores detallados sin `v-html`, opción de Nota de Entrada y botón `"Aplicar cambios"`), `CsvExportPanel.vue` (muestra conteo exacto de variantes `web_sync AND sanity_id IS NOT NULL`, aclarando exclusión de `pos_only` y descuento previo de salidas a terceros, y botón `"Exportar CSV P6.5-C"`).
2. **`src/modules/settings/`:**
   - `settingsStore.ts` (`Setup Store`): administra `low_stock_threshold`, tarifas de comisiones en `payment_methods` (`commission_bps`, `fixed_fee_cents`, `commission_tax_bps`), datos y QR offline de transferencia (`transfer_bank_name`, `transfer_beneficiary`, `transfer_clabe` 18 dígitos, `transfer_qr_local_path` vía `pickImageFile('transfer_qr')` permitiendo tope de `<= 512×512 px` sin compresión JPEG agresiva para lectura confiable del QR — manteniendo `<= 240×240 px` en miniaturas de catálogo — y eliminando el archivo QR previo al sustituirlo), respaldo `.db` en 1 toque (`checkpointWalTruncate` + `exportDatabaseFile` + `shareExistingFile` + registro `last_backup_at`), restauración validada (`pickDatabaseBackupFile` + `ConfirmModal` + `validateAndRestoreDatabase` capturando `BACKUP_CORRUPTED`), limpieza automática/manual de archivos temporales antiguos en `Directory.Cache` (`exports/*.csv`, `exports/*.pdf`, `imports/*.db`) para mantener mínimo el peso en disco (`RNF-03`), conmutador Modo Demo (actualiza `IPreferencesAdapter` y cambia conexión de `IDatabaseAdapter` hacia `lectorpobre_demo.db` / `lectorpobre_prod.db`, sembrando datos mínimos demo si la BD demo está vacía) y métricas locales de diagnóstico.
   - `SettingsView.vue`: secciones claras táctiles (`>= 48×48 px`, `tabular-nums`):
     - Umbral global de stock bajo *(retirar en paralelo el indicador temporal `Mínimo de piezas:` del encabezado de `AppShellLayout.vue` una vez administrable aquí)*
     - **Apariencia / Tema (`Claro` predeterminado | `Oscuro` | `Sistema`):** selector táctil conectado a `useTheme.ts` (aplicación instantánea sin *jank* vía `.theme-switching`, persistido en `IPreferencesAdapter` y sincronizado con `StatusBar` nativo)
     - **Comisiones de pago (`RF-35`):** editor con ejemplos rápidos (*5 % plano*, *Clip Tap 2.99 % + $1 + IVA*, *Stripe 3.6 % + $3 + IVA*) y aviso de que solo aplica a ventas futuras
     - **Datos y QR de Transferencia offline (`RF-36`):** banco, beneficiario, CLABE (validación 18 dígitos) y botón `"Seleccionar imagen QR"` + vista previa segura **siempre sobre caja blanca fija (`bg-white p-4 rounded-xl`)** incluso en Modo Oscuro *(usando `<= 512×512 px` nítido y borrando el QR anterior al reemplazarlo)*
     - **Respaldo y Restauración (`RF-24`, `RF-25`):** botón de 1 toque `"Crear respaldo ahora"` (`>= 56 px`) y `"Restaurar respaldo .db"` (`variant="danger-subtle"`) protegido con `ConfirmModal` de **doble verificación obligatoria (`requireDoubleConfirm` y `variant="danger"` sólido en el botón final)** antes de sobrescribir la base productiva.
     - **Modo Demo (`RF-26`, `RC-07`):** switch accesible que activa inmediatamente el banner superior `"MODO DEMO — Datos ficticios"` en toda la app
     - **Diagnóstico local:** conteo de productos, variantes, tickets, sesiones, fecha del último respaldo (`last_backup_at`) y botón ligero `"Limpiar temporales"` para purgar `exports/` e `imports/` antiguos de `Directory.Cache` (`RNF-03`).
3. **Router (`src/router/index.ts`) + `App.vue` + pruebas (`tests/unit/modules/`):**
   - Conectar `/csv-sync` y `/settings`, y enlazar `DemoBanner` de `AppShellLayout` / `App.vue` al estado reactivo de `settingsStore.isDemoMode` (combinado con `envConfig.forceDemoMode`).
   - `syncStore.spec.ts`, `CsvImportDryRunPanel.spec.ts` (**`SEC-04`** verificando payload `<img src=x onerror=alert(1)>` renderizado como texto plano sin `v-html`), `settingsStore.spec.ts` (**`UT-UI-03`** Modo Demo, tema Claro/Oscuro en `SettingsView`, tarifas, CLABE, QR en caja blanca, backup/restore rechazando corrupto `BACKUP_CORRUPTED`).

#### Pruebas y QA rápido (`phase-preview-qa` — Nivel D Obligatorio)
- **Web rápida + Android real obligatorio (`adb`):**
  1. Importar CSV `set` y CSV `delta` en Dry-Run, aplicar y exportar `P6.5-C` vía *Android Share*.
  2. Configurar CLABE + imagen QR local usando **Android Photo Picker** (sin diálogo de permisos invasivos), activar **Modo Oscuro** comprobando `StatusBar` nativo y verificar en `CheckoutSheet` → *Transferencia* que el QR se exhibe sobre caja blanca legible.
  3. Pulsar `"Crear respaldo ahora"` compartiendo `.db`, probar restaurar un archivo inválido verificando rechazo seguro, y conmutar Modo Demo comprobando que `lectorpobre_prod.db` queda intacta.

#### Commits atómicos manuales, PR y DoD
1. `feat(csv-sync): implementar syncStore y paneles Dry-Run (set/delta) y exportación P6.5-C [RF-03, RF-04, RNF-08]`
2. `feat(settings): implementar settingsStore y vista de comisiones, QR offline, backup 1-toque, restore y Modo Demo [RF-24..RF-26, RF-35, RF-36, RC-07]`
3. `test(csv-sync,settings): agregar pruebas UT-UI-03, SEC-04 y flujos de sincronización/respaldo [RC-05]`
- **Título PR:** `feat(csv-sync,settings): implement CSV P6.5-C set/delta sync, fees, QR, backup and Demo mode`
- **Labels:** `feat`, `security`, `ui/ux`, `testing`
- **DoD:** `>= 90 %` cobertura en `syncStore`, `settingsStore` y componentes nuevos; `0` `v-html`; `SEC-04` y `UT-UI-03` en verde.

---

### Subfase `3.13` — Suite E2E Playwright (`ST-01`..`ST-08`), UAT en Hardware Real y Release `.apk`

- **Correspondencia Plan Maestro:** §5.3.9 (`tests/e2e/`, `playwright.config.ts`, UAT y Release)
- **Rama Git:** `test/phase3-e2e-uat-release`
- **Comando de creación:** `git checkout develop; git pull origin develop; git checkout -b test/phase3-e2e-uat-release`
- **Dependencia previa:** Subfase `3.12` fusionada en `develop`.
- **Requisitos cubiertos:** `ST-01`..`ST-08`, `UAT-01`..`UAT-10`, `PT-01`, `SEC-01`..`SEC-07`, `RNF-01`..`RNF-04`

#### Actividades detalladas paso a paso
1. **Configuración Playwright y Page Objects (eliminar `tests/e2e/pages/.gitkeep`):**
   - `playwright.config.ts`: `webServer: { command: 'pnpm build && pnpm preview --port 4173', url: 'http://localhost:4173', reuseExistingServer: !process.env.CI }`, solo Chromium con dos proyectos:
     - `mobile-360x800` (`viewport: { width: 360, height: 800 }`, `hasTouch: true`)
     - `tablet-1024x768` (`viewport: { width: 1024, height: 768 }`, `hasTouch: true`)
   - Page Objects en `tests/e2e/pages/`: `PosPage.ts`, `InventoryPage.ts`, `PartnersPage.ts`, `SessionsPage.ts`, `CsvSyncPage.ts`, `SettingsPage.ts` usando exclusivamente locators accesibles (`getByRole`, `getByLabel`, `getByText`, `data-testid`) y **cero `waitForTimeout`**.
2. **Automatización de los 8 flujos críticos (`tests/e2e/*.spec.ts`):**
   - `st01-pos-multiticket.spec.ts` (**`ST-01`**, `360×800`): 2 borradores concurrentes, 1 toque simple / 2 toques variantes, 0 buscador en ticket, stock actualizado y fecha/hora visible.
   - `st02-tablet-split-view.spec.ts` (**`ST-02`**, `1024×768`): *Split View* estable sin solapamientos y cajas táctiles `>= 48×48 px`.
   - `st03-catalog-search-filters.spec.ts` (**`ST-03`**, `360×800`): búsqueda con acentos/typos + categoría + 2 subcategorías `AND`.
   - `st04-csv-import-export.spec.ts` (**`ST-04`**, `1024×768`): importación CSV v2 *Dry-Run* (`set` + `delta`) y exportación `P6.5-C` excluyendo `pos_only`.
   - `st05-cancel-cut-demo-banner.spec.ts` (**`ST-05`**, `360×800`): cancelación restaurando stock, corte excluyendo Terminal 5 % del efectivo físico y `DemoBanner` visible en todas las rutas.
   - `st06-sessions-archive-pdf.spec.ts` (**`ST-06`**, `1024×768`): consulta de sesión archivada (60 días), descarga de PDF sencillo y purga manual (validando doble confirmación).
   - `st07-partners-entries-pdf.spec.ts` (**`ST-07`**, `1024×768`): Nota de Entrada `ENT-`, reporte PDF de inventario completo (`RF-39`), envío y liquidación a *Casa Esmeralda*, reporte cronológico filtrable y PDFs sin afectar cortes.
   - `st08-promos-split-payment.spec.ts` (**`ST-08`**, `360×800` & `1024×768`): promo automática (`3x$50`/`2x1`), descuento manual / cortesía, Pago Mixto + calculadora de cambio + PDF y corte exacto.
3. **Verificación en CI (`.github/workflows/ci.yml`):**
   - Confirmar que el job `e2e-smoke` detecta `tests/e2e/*.spec.ts` y ejecuta `ST-01..ST-08` en `ubuntu-24.04` en `< 10 min` (opcionalmente retirar la guarda condicional una vez integrados los specs).
4. **Protocolo de Validación Física UAT (`UAT-01`..`UAT-10`) en Hardware Real (Modo Avión):**
   - Compilar `.apk` (con `.keystore` externa o debug para pruebas internas) e instalar con `adb install -r` en **smartphone Android** y **tableta XPPen Magic Drawing / Note Pad**.
   - Verificar físicamente:
     - `UAT-01` / `UAT-02`: venta a una mano en vertical y *Split View* con stylus + dedo en XPPen.
     - `UAT-03`: **Modo Avión real**, miniaturas cacheadas (`< 30 KB`), RAM `<= 150 MB` y SQLite `< 20 MB`.
     - `UAT-04`: hápticos diferenciados (`light`, `medium`, `heavy`).
     - `UAT-05`: cierre forzado (*force stop*) con 2 tickets `'draft'` abiertos conservando ambos íntegros al reabrir (`RNF-09`) + botón físico *Atrás*.
     - `UAT-06` / `UAT-09`: *Android Share* de CSV `P6.5-C` (abierto en hoja de cálculo), Ticket PDF, reporte PDF de stock completo (`RF-39`), Nota `ENT-` y Remisión `REM-`.
     - `UAT-10`: fondo inicial, Pago Mixto, calculadora de cambio, QR offline de transferencia, `"Copiar monto"` hacia *Point Tap* / *Clip Tap* y retorno `singleTask` sin recarga WebView.
     - `UAT-07` / `UAT-08`: respaldo 1 toque `.db`, restauración validada, Modo Demo y actualización instalando nueva versión de `.apk` firmada con la **misma `.keystore`** conservando intacta la SQLite.
     - **Apariencia e identidad en campo:** verificar legibilidad bajo luz solar directa en **Modo Claro (predeterminado)** y en ambiente oscuro/taller en **Modo Oscuro** (incluyendo `StatusBar` acorde y escaneo de QR de transferencia sobre caja blanca), así como el **icono adaptativo del launcher** y *splash screen* oficial de Lector Pobre en el `.apk` instalado.
5. **Preparación de Release Oficial (`develop` → `main`):**
   - Actualizar `CHANGELOG.md` moviendo cambios de `[Unreleased]` a `## [0.1.0] - YYYY-MM-DD` (o `## [1.0.0] - YYYY-MM-DD` tras completar `ST-01..08` + `UAT-01..10`) con enlaces de comparación al pie.
   - Integrar rama `test/phase3-e2e-uat-release` vía **Squash** a `develop`.
   - Abrir PR de release **`develop` → `main`** con título `release(vX.Y.Z): offline Android POS MVP` (o `consolidated offline Android POS`), plantilla `.github/PULL_REQUEST_TEMPLATE.md` en español y label **`ignore-for-release`** (`pr-release-guide`).
   - Tras verificar `quality-and-tests`, `security-scan`, `sonarcloud` y `e2e-smoke` en verde, fusionar a `main` con **Create a merge commit**.
   - Sincronizar `develop` sin commits basura:
     `git fetch origin; git checkout develop; git merge --ff-only origin/main; git push origin develop`
   - Agregar **`e2e-smoke`** como *required status check* en el Ruleset de `main`.
   - Publicar tag en `main` (`git checkout main; git pull origin main; git tag -a vX.Y.Z -m "Release vX.Y.Z"; git push origin vX.Y.Z`) disparando `.github/workflows/release.yml` para generar el GitHub Release con el `.apk` y `SHA256SUMS.txt`.

#### Commits atómicos manuales, PR y DoD
1. `test(e2e): configurar Playwright y Page Objects accesibles para 360x800 y 1024x768 [ST-01..ST-08, RC-01]`
2. `test(e2e): implementar flujos críticos ST-01 a ST-08 sin esperas arbitrarias [RC-05]`
3. `docs(release): actualizar CHANGELOG.md con historial de versión para release APK [RC-04]`
- **Título PR:** `test(e2e): add Playwright ST-01..08 suite and release preparation`
- **Labels:** `test`, `docs`, `ci`
- **DoD:** `ST-01..08` en verde en CI; `UAT-01..10` validados en hardware real; tag release publicado con `.apk` descargable y verificado con `SHA256SUMS.txt`.

---

## 5. Matriz de Trazabilidad Completa de Fase 3 (`ERS v1.6` + `VyV v2.6` → Subfase)

| Requisitos / Casos | Cobertura en Subfase(s) | Verificación Principal |
|---|---|---|
| `RF-01`, `RF-02`, `RF-05` | `3.1`, `3.3`, `3.6`, `3.9` | `UT-DOM-05`, `IT-DB-03`, `IT-DB-07`, `ProductFormSheet.spec.ts` |
| `RF-03`, `RF-04`, `RNF-08` | `3.1`, `3.2`, `3.4`, `3.12`, `3.13` | `UT-DOM-06`, `UT-CSV-01..07`, `IT-DB-09`, `IT-DB-12`, `ST-04`, `SEC-05`, `UAT-06`, `UAT-09` |
| `RF-06`, `RF-07`, `RF-27` | `3.1`, `3.6`, `3.7`, `3.9`, `3.13` | `UT-DOM-07`, `UT-UI-02`, `PT-01a/b`, `ST-01`, `ST-02`, `ST-03`, `UAT-01` |
| `RF-08`..`RF-14`, `RNF-06`, `RNF-09` | `3.1`, `3.3`, `3.7`, `3.8`, `3.11`, `3.13` | `UT-DOM-04`, `UT-UI-01`, `IT-DB-04..06`, `PT-01c`, `ST-01`, `ST-05`, `UAT-05` |
| `RF-15`, `RF-16` | `3.2`, `3.8`, `3.11`, `3.13` | `UT-DOM-08`, `ST-06`, `UAT-06`, inspección cero ESC-POS/Bluetooth |
| `RF-17`..`RF-23`, `RF-37` | `3.1`, `3.3`, `3.11`, `3.13` | `UT-DOM-02`, `UT-DOM-03`, `IT-DB-08`, `IT-DB-15`, `ST-05`, `ST-06`, `UAT-10` |
| `RF-24`, `RF-25`, `RF-26`, `RC-07` | `3.4`, `3.5`, `3.6`, `3.12`, `3.13` | `UT-UI-03`, `IT-DB-10`, `IT-DB-11`, `ST-05`, `UAT-07`, `UAT-08`, `SEC-07` |
| `RF-28`..`RF-31` | `3.1`, `3.2`, `3.4`, `3.9`, `3.10`, `3.13` | `UT-DOM-09`, `UT-DOM-10`, `IT-DB-12`, `IT-DB-13`, `ST-07`, `UAT-09` |
| `RF-32`..`RF-34` | `3.1`, `3.3`, `3.8`, `3.13` | `UT-PROMO-01..06`, `IT-DB-14`, `ST-08` |
| `RF-35`, `RF-36`, `RF-38` | `3.1`, `3.3`, `3.5`, `3.8`, `3.12`, `3.13` | `UT-DOM-11`, `UT-UI-04`, `IT-DB-15`, `ST-08`, `UAT-10` |
| `RF-39` | `3.2`, `3.9`, `3.13` | `UT-DOM-12`, `InventoryView` `"Exportar stock PDF"`, `ST-07`, `UAT-09` |
| `RNF-01`..`RNF-05`, `RNF-07`, `RNF-10` | `3.1`..`3.13` | `PT-01`, `SEC-01..06`, `IT-DB-01..03`, `UAT-03`, `UAT-04` |
| `RC-01`..`RC-06` | `3.1`..`3.13` | `pos-ui-ux-quality`, `vue-tsc`, `eslint`, `vitest --coverage`, SonarCloud, `ST-01..08` |

---

## 6. Matriz de Riesgos Técnicos de Fase 3 y Mitigaciones

| Riesgo | Impacto | Mitigación obligatoria en el subplan |
|---|---|---|
| **Dependencias circulares entre `pos`, `inventory` y `partners` por compartir el selector visual** | Alto (`RNF-10` / acoplamiento) | Extraer `VisualCatalogPicker`, `ProductSelectorCard` y `VariantQuickPickerModal` como componentes presentacionales puros en `src/shared/components/` (`3.6`). |
| **`sql.js` o `better-sqlite3` contaminando el bundle `.apk` Android o fallando offline** | Alto (`RNF-01`, `RNF-03`) | `better-sqlite3` aislado solo en `tests/`; `WebSqlJsDatabaseAdapter` cargado por `import()` dinámico exclusivamente en Web usando `/wasm/sql-wasm.wasm` local sin CDN (`3.5`). |
| **Cobertura insuficiente en `src/platform/capacitor/**` dentro de SonarCloud** | Alto (`RC-04`, `RC-05`) | Inyección opcional de fachadas de plugins nativos en constructores de `src/platform/capacitor/` para testear `>= 90 %` en `tests/unit/platform/` (`3.5`). |
| **Duplicación CPD `>= 1 %` en builders PDF y repositorios SQLite** | Medio (`RC-04`) | Extraer `pdfPrimitives.ts` + `pdfDocumentLayout.ts` (`3.2`), `sequenceHelper.ts` y `rowMappers.ts` (`3.3`), además de componentes reutilizables en `src/shared/components/` (`3.6`). |
| **Falsos positivos por mockear cálculos financieros, SQLite o tiendas Pinia** | Crítico (pérdida de dinero/stock) | Política Anti-Mocking estricta: dominio puro real, `001_initial_schema.sql` real sobre `better-sqlite3`, stores reales conectados vía `appServices` (`3.1`–`3.12`). |
| **Descuadre de `auto_vacuum` o pérdida de datos al actualizar `.apk`** | Alto (`RNF-03`, `RNF-07`) | `PRAGMA auto_vacuum = INCREMENTAL` antes de `WAL` y fuera de transacción verificado en disco (`IT-DB-01`), migraciones *forward-only* y única `.keystore` externa (`UAT-07`). |
| **Fugas de memoria en WebView Android con 2,000 ítems o miniaturas** | Medio (`RNF-02`) | `shallowRef` en `catalogStore`, paginación/límite visual en catálogo y Kardex, y `URL.revokeObjectURL` en `onBeforeUnmount` de `CachedThumbnail` (`3.6`, `3.7`). |
| **Solapamientos en Android 15/16 (`targetSdk 36`) o teclado tapando botones de cobro** | Alto (`RC-01`) | `--app-safe-top/bottom` (`SystemBars`), `adjustResize` y validación temprana en `3.5`, `3.6`, `3.8` y `3.12` vía `phase-preview-qa`. |
| **Deuda técnica en Modo Oscuro o QR ilegible en temas oscuros** | Medio/Alto (`RC-02`, `RF-36`) | Tokens RGB semánticos (`:root` + `html.dark`) desde `3.6`, prohibición de colores fijos en `.vue` y caja blanca obligatoria (`bg-white`) en contenedores de QR (`3.8`, `3.12`). |
| **Deriva hacia diseño genérico de IA (*AI slop*) o incoherencia con `lectorPobre`** | Medio (`RC-06`, `RC-01`) | Chequeo previo obligatorio de `pos-ui-ux-quality` (**prioridad 1**) + auditoría *Polish / Redline* de `unslop` (**prioridad 2**) antes y después de cada subfase UI (`3.6`–`3.12`). |

---

## 7. Criterios Globales de Aceptación (Definition of Done de Fase 3)

- [ ] Las **13 ramas** (`3.1` → `3.13`) fueron revisadas con `/check-pr`, validadas con `phase-preview-qa` e integradas vía **Squash and merge** en `develop`.
- [ ] Todas las subfases SQL (`3.3`–`3.5`) fueron verificadas contra `Planificacion_BaseDatos_SQL_LectorPobre_POS.md`, y todas las subfases UI (`3.6`–`3.12`) pasaron el chequeo previo y auditoría de `pos-ui-ux-quality` + `unslop` con **Modo Claro (default) y Modo Oscuro** funcionales (QR siempre sobre fondo blanco) y logotipo/iconos oficiales de Lector Pobre aplicados en web y Android.
- [ ] `pnpm run typecheck`, `pnpm lint`, `pnpm run test:coverage`, `pnpm run db:verify -- --strict`, `pnpm build` y `pnpm run test:e2e` (`360×800` y `1024×768`, `0` `waitForTimeout`) pasan en verde.
- [ ] Cobertura verificada **`>= 90 %`** en todo archivo nuevo o modificado, **`0` tests en `src/`**, **`< 1 %` duplicación** y Quality Gate de **SonarCloud** en verde.
- [ ] **100 % de `RF-01..RF-39`**, `RNF-01..RNF-10`, `RC-01..RC-07`, `UT-*`, `IT-DB-01..15`, `PT-01a..d`, `ST-01..08` y `SEC-01..07` verificados sin mocks sobre partes críticas.
- [ ] Validación física **`UAT-01..UAT-10`** completada en smartphone Android y tableta XPPen en **Modo Avión real**, incluyendo actualización de `.apk` con la misma `.keystore`.
- [ ] `CHANGELOG.md` actualizado, PR `develop` → `main` fusionado con **Merge commit**, `develop` sincronizada con `git merge --ff-only origin/main`, `e2e-smoke` activado en Ruleset de `main` y tag `v0.1.0` / `v1.0.0` publicado con su `.apk` + `SHA256SUMS.txt` en GitHub Releases.
