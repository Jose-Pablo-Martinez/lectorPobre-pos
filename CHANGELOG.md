# Registro de Cambios (`CHANGELOG.md`)

Todos los cambios relevantes de **`lectorpobre-pos`** se documentan en este archivo.

El formato se basa en [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/) y este proyecto sigue [Versionado Semántico (SemVer)](https://semver.org/lang/es/).

---

## [Unreleased]

### Agregado

- **Demo Web de portafolio en GitHub Pages (`RC-07`, `SEC-07`, `ST-10`):**
  - Semilla curada `portfolio` (`demoThumbnails.ts`, `demoSessionSeed.ts`, `demoSampleCsv.ts`) con 8 fotografías reales locales CC0/PDM (`public/demo-images/*.jpg`), catálogo híbrido (`web_sync` / `pos_only`), sesión archivada **`Bazar Tsunami Mérida · Demo`** con corte exacto (`$675.00`), sesión activa **`FILEY · Stand Demo`** con borrador **`Mesa 2 · Demo`** y registro inicial `catalogo_sanity_demo.csv` en `sync_logs`.
  - Banner de **Modo Demo** simplificado a `MODO DEMO` (`DemoBanner.vue`).
  - Auto-siembra `portfolio` en modo forzado (`VITE_FORCE_DEMO_MODE=true`), reinicio seguro **`Reiniciar datos demo`** protegido por guardia `dbMode === 'demo'` (`SEC-07`) y botón **`Descargar CSV de prueba`** (`catalogo_prueba_demo.csv`) en Archivos.
  - Selección opcional de historial hash (`VITE_ROUTER_MODE=hash` vía `createAppRouterHistory()` en `src/router/index.ts`), workflow automatizado **`.github/workflows/deploy-demo.yml`** (`--base=/lectorPobre-pos/`, `.nojekyll`, `404.html`), suite E2E aislada **`ST-10`** (`playwright.demo.config.ts`) en `360×800` y `1024×768`, y guía de recorrido de 2 minutos en `README.md`.

---

## [1.2.2] - 2026-12-26

### Corregido

- **Descarga nativa de miniaturas en Android sin bloqueos CORS (`capacitorHttpImageFetcher.ts`, `CapacitorFileTransferAdapter.ts`, `RF-03`, `RNF-03`):** ejecuta las descargas de miniaturas remotas vía `CapacitorHttp.get()` (`responseType: 'arraybuffer'`) fuera del WebView, evitando enviar `Origin: https://localhost` contra Sanity CDN u otros hosts `https://` sin modificar la configuración CORS de Sanity ni parchear `window.fetch` globalmente. Conserva códigos HTTP reales (`400`, `403`, `404`, `415`, `429`, `5xx`), timeout, reintento automático y fallback de Sanity.
- **Decodificación Base64 multilínea (`platformBinaryHelpers.ts`):** `base64ToUint8Array()` elimina saltos de línea `\r`/`\n` emitidos por `android.util.Base64.DEFAULT` antes de decodificar.

### Cambiado

- **Versionado Android y paquete (`package.json`, `android/app/build.gradle`):** sincronizados `version` / `versionName` en **`1.2.2`** y elevado `versionCode` a **`5`**.

---

## [1.2.1] - 2026-12-26

### Agregado

- **Diagnóstico individual y reintento inteligente de miniaturas (`RF-03`, `RNF-03`):**
  - Resultado tipado `ThumbnailCacheResult` y `ThumbnailFailureReason` en `IFileTransferAdapter` (`offline`, `timeout`, `http_error`, `invalid_url`, `invalid_content`, `storage_error`) junto con `localFileExists()` para detectar rutas huérfanas en Android e IndexedDB.
  - Nuevo componente paginado `ThumbnailFailureList.vue` (`5` por página) con insignia `Principal`/`Variante`, etiqueta `Error de red` vs. `Revisar CSV / imagen`, botón individual `Reintentar` únicamente en errores temporales y acción `Copiar detalle`.
  - Desglose de pendientes (*principales / variantes*) en `ThumbnailCacheCard.vue` y validación temprana de URLs `https://` en el Dry-Run CSV `set` (`csvSetImportPlanner.ts`).

### Cambiado

- **Pipeline compartido y robusto de descarga (`browserMediaHelpers.ts`):** timeout ampliado a `12 s`, `1` reintento automático tras `500 ms` en fallos temporales con red activa, fallback a URL original ante HTTP `400`/`415` de Sanity CDN, validación estricta de MIME/tamaño/decodificación de imagen y reutilización de `executeThumbnailCachePipeline()` en Capacitor y Web (`0 %` de duplicación).
- **Mensajes precisos en toasts (`toastMessages.ts`):** el texto `(sin red)` / `Sin conexión` aparece únicamente cuando todos los fallos corresponden a falta de conectividad real.
- **Versionado Android y paquete (`package.json`, `android/app/build.gradle`):** sincronizados `version` / `versionName` en **`1.2.1`** y elevado `versionCode` a **`4`**.

### Corregido

- **Detección y visualización de miniaturas propias de variantes (`stockRules.ts`, `VariantQuickPickerModal.vue`, `InventoryProductCard.vue`, `ProductSelectorCard.vue`):** `resolveVariantThumbnailSources()` impide que la foto local del padre oculte la URL remota propia de una variante; las tarjetas multi-variante muestran miniatura por renglón y `CollapsibleVariantItem.vue` / `ProductMetadataFields.vue` pasan `:fallback-src`.
- **Completado de `products.remote_image_url` y preservación en celdas vacías (`syncSetExecutor.ts`, `csvSetImportPlanner.ts`):** evita borrar por accidente la imagen remota padre ante celdas vacías en updates y completa la URL padre si se añaden variantes a un producto existente sin foto.

---

## [1.2.0] - 2026-12-26

### Agregado

- **Actualización de imágenes, categorías, subcategorías y palabras clave en CSV `set` (`RF-03`):**
  - Normalización pura de URLs de `cdn.sanity.io` (`?w=240&h=240&fit=max&fm=jpg&q=82`) y detección de cambios exclusivos de imagen sin requerir modificar `stock`/`precio`/`nombre`.
  - Actualización transaccional de taxonomía (`categoria`, `subcategorias`, `palabras_clave`) respetando triggers 3FN, distinguiendo *columna ausente* vs. *celda vacía*, protegiendo `promotion_targets` (sin auto-eliminar categorías vacías) y preservando fotos manuales locales en `images/`.
  - Aviso contextual en el panel Dry-Run (`CsvImportDryRunPanel.vue`) cuando existen cambios de categoría y detección de divergencias entre variantes del mismo `sanity_id`.
- **Caché local automática y manual de miniaturas offline (`RNF-03`, `RF-07`):**
  - Clave determinista con hash FNV-1a (`imageUrl.ts`), timeout de `8 s` con `AbortController` (`browserMediaHelpers.ts`) y almacén IndexedDB dedicado en Web (`webThumbnailStore.ts`) sin Base64 dentro de `sql.js`.
  - Cola post-commit no bloqueante (`thumbnailCacheRunner.ts`), tarjeta manual **`ThumbnailCacheCard.vue`** (`"Descargar miniaturas"`) con `<progress>` nativo y soporte `fallbackSrc` + hidratación asíncrona en frío en `CachedThumbnail.vue`.
- **Guía rápida inicial de 8 pasos (`RC-01`, `RC-02`, `RC-06`):**
  - Catálogo declarativo en lenguaje cotidiano (`onboardingGuideSteps.ts`), estado persistente en `IPreferencesAdapter` con claves independientes (`onboarding_seen_version` y `onboarding_disabled`), navegación no lineal (`OnboardingGuideStepNav.vue`), modal autocontenido (`OnboardingGuideModal.vue`) y controles en **Ajustes → General y apariencia** sin ensuciar `dirtyBySection`.
- **Documentación y pruebas E2E (`ST-04`, `ST-09`):**
  - Documentos [`docs/TRAMPAS_Y_RIESGOS_MEJORAS_V1_2.md`](docs/TRAMPAS_Y_RIESGOS_MEJORAS_V1_2.md), [`docs/GUIA_CSV_AGENTES_IA_SANITY_POS.md`](docs/GUIA_CSV_AGENTES_IA_SANITY_POS.md) y actualización de `ERS_LectorPobre_POS.md` (`v1.7`) y `Planificacion_BaseDatos_SQL_LectorPobre_POS.md` (`v2.6`, consulta GROQ oficial de 15 columnas).
  - Ampliación de `ST-04` (solo imagen, taxonomía, preservación de columnas vacías/ausentes y descarga de miniaturas) y nuevo flujo E2E **`ST-09`** en `360×800` y `1024×768` (`OnboardingGuidePage.ts`).

### Cambiado

- **Ergonomía de formularios, controles compartidos y dependencias:**
  - Límites de caracteres centralizados en `inputLimits.ts`, validaciones explícitas en TypeScript (longitudes y teléfono), errores inline con `aria-invalid`, voz impersonal/infinitivo, `<CharCounter>` en atributos y 5 `HelpTipButton` adicionales.
  - Extracción de `TouchOptionField.vue` / `touchOptionTypes.ts` eliminando duplicación CPD (`0.0 %`), exclusión de migraciones `.sql` en `sonar-project.properties`, ajuste de `.github/dependabot.yml` y actualización de dependencias seguras de Capacitor 8 / tooling / GitHub Actions.
- **Versionado Android y paquete (`package.json`, `android/app/build.gradle`):** sincronizados `version` / `versionName` en **`1.2.0`** y elevado `versionCode` a **`3`**.

### Corregido

- **`products.is_active` multi-variante y limpieza de `pv.remote_image_url` (`syncSetExecutor.ts`):** mantiene activo al producto padre si al menos una variante del lote está activa y permite limpiar `remote_image_url` a `NULL` cuando vuelve a heredar la imagen del padre.
- **Presentación móvil de catálogo (`InventoryProductCard.vue`):** ajuste de apilado en `360 px` para evitar truncamientos en nombre y etiquetas.
- **Calidad estática y accesibilidad SonarCloud:** correcciones `Web:S6819` (`<output>` en `CsvImportDryRunPanel.vue` y `<progress>` en `ThumbnailCacheCard.vue`), `typescript:S3358` (`resolveThumbnailToastTone` en `syncStore.ts`) y `typescript:S7763` (`export ... from`).

---

## [1.1.0] - 2026-12-24

### Corregido

- **Subcategorías homónimas entre distintas categorías (`003_subcategory_unique_per_category.sql`, `src/database/migrations/index.ts`, `RF-03`, `RNF-07`):** migración SQLite _forward-only_ `v2 -> v3` que reemplaza el `UNIQUE` global de `subcategories.slug` por `UNIQUE (category_id, slug)`, permitiendo importar y registrar subcategorías con el mismo nombre/slug en categorías distintas (por ejemplo, `Locales` en `Llaveros` y `Locales` en `Stickers`) sin perder datos ni romper llaves foráneas.
- **Deduplicación defensiva en importación CSV y atributos 3FN (`syncTaxonomyOps.ts`, `productHydrator.ts`):** deduplica subcategorías repetidas dentro
  de una misma fila (`product_subcategories`) y pares de atributos con clave duplicada insensible a mayúsculas (`variant_attributes`).
- **Validación de duplicados en Dry-Run CSV y mensajes de error legibles (`csvSetImportPlanner.ts`, `sqliteErrorMapper.ts`, `syncRepository.ts`):** detecta filas nuevas con `sku` o `(sanity_id, variant_key)` duplicados dentro del mismo archivo antes de escribir en SQLite y traduce conflictos `UNIQUE` conocidos de catálogo/CSV a errores claros en español (`INVALID_CSV_FORMAT`).

### Cambiado

- **Versionado Android y paquete (`package.json`, `android/app/build.gradle`):** sincronizados `version` / `versionName` en **`1.1.0`** y elevado `versionCode` a **`2`** para que el APK publicado por CI actualice correctamente sobre `v1.0.0`.

---

## [1.0.0] - 2026-12-24

### Agregado

- **Scaffolding técnico de Fase 1:** configuración base con `Vite 7`, `Vue 3.5`, `TypeScript 5.9` estricto (`tsconfig.json`, `tsconfig.node.json`, `tsconfig.sonar.json`), `Tailwind CSS 3` (_Taller Urbano Neo-Pop_ y tokens de ergonomía táctil), `Vitest 4` por proyectos (`unit` en `happy-dom` e `integration` en `node` con cobertura V8 `lcov`) y `Capacitor 8`.
- **Calidad y frontera hexagonal (`RNF-10`, `RNF-05`):** `ESLint 9` Flat Config (`eslint.config.mjs`) con `no-restricted-imports` protegiendo `src/core/` y aislando `@capacitor/*` en `src/platform/`, más formato uniforme con `Prettier` + `prettier-plugin-tailwindcss`.
- **Shell mínimo compilable y pruebas iniciales:** `index.html`, `src/env.d.ts`, `src/assets/css/main.css`, `src/shared/utils/envConfig.ts`, `src/router/index.ts`, `src/App.vue` (banner accesible con `<output>` para Modo Demo `RC-07`), `src/main.ts` y pruebas unitarias en `tests/unit/`.
- **Scripts de automatización (`scripts/`):** `setup-env.mjs`, `verify-sqlite-schema.mjs` (verificación de pragmas, 25 tablas incluyendo `ticket_payments`, 3 vistas y 3 triggers), `android-doctor.mjs` (diagnóstico con soporte para JDK 21 acotado por sesión) y esqueleto inicial `seed-demo.mjs`.
- **Documentación y normalización de entorno:** `.gitattributes`, `.editorconfig`, `pnpm-workspace.yaml` (`allowBuilds`), `.env.example` y guía operativa [`docs/LOCAL_ANDROID_SETUP.md`](docs/LOCAL_ANDROID_SETUP.md).
- **Especificación documental consolidada (`v1.5` / `v2.5`):** sincronización de `Arquitectura_Detallada`, `VyV`, `stack_tecnologico`, `DEVELOPMENT_GUIDELINES`, `Subplan_Fase2`, `AGENTS.md` y `README.md` con las 25 tablas 3FN (incluyendo promociones `RF-32`–`RF-34`), más nuevos requisitos `RF-35` (comisiones configurables `% + cuota fija + IVA`), `RF-36` (asistentes offline en caja: calculadora de cambio, datos/QR offline de transferencia y copiar monto), `RF-37` (fondo inicial de caja `opening_cash_float_cents` y arqueo al corte) y `RF-38` (Pago Mixto / _Split Payment_ en `ticket_payments` desde Fase 1 MVP, sin pasarela de pago ni SoftPOS embebido).
- **Entorno Android y proyecto nativo de Fase 2 (`android/`, Capacitor `8.7.1`):** generado el proyecto nativo Android (`com.lectorpobre.pos`, `minSdk 24`, `targetSdk 36`), instalado `@capacitor/clipboard@8.0.0` para soporte nativo de `RF-36`, configurado `SystemBars` _edge-to-edge_ en `capacitor.config.ts`, agregados scripts `android:sync`, `android:apk:debug`, `android:apk:release` y wrapper portable `scripts/android-gradle.mjs` (inyección aislada de JDK 21 sin ensuciar `android/gradle.properties`), ampliado `scripts/android-doctor.mjs` (API 36, `build-tools`, SDK CLI y portabilidad Gradle), y actualizadas `docs/LOCAL_ANDROID_SETUP.md`, `docs/stack_tecnologico.md` y `docs/planImplementacion_LectorPobre_POS.md`.

### Cambiado

- **CI/CD (`.github/workflows/ci.yml` y `.github/workflows/release.yml`):** retiradas las guardas de Fase 0 para ejecutar incondicionalmente `quality-and-tests` (incluyendo `pnpm run db:verify`), `security-scan` y `sonarcloud`; eliminado `version: 9` en `pnpm/action-setup` para leer `"packageManager": "pnpm@12.18.0"` desde `package.json`; actualizado Java a **Temurin JDK 21** para compilación Android con Capacitor 8.

### Corregido

- **Áreas seguras acumulativas en Android (`src/assets/css/main.css`, `tailwind.config.ts`, `src/App.vue`):** agregadas las utilidades `.pt-safe-header`, `.pt-safe-banner`, `.pb-safe-viewport` y `.px-safe-viewport` sumando padding base + `--app-safe-*` (con soporte `SystemBars` de Capacitor 8 y `env(safe-area-inset-*)` en vertical y horizontal) para evitar que el encabezado pierda aire superior cuando el inset vale `0px`.

### Seguridad

- Validación explícita en `setup-env.mjs` para rechazar claves privadas o tokens en `.env.example` (`SEC-01`), prohibición de `v-html` en ESLint (`RNF-05`) y aislamiento de `better-sqlite3` fuera del bundle cliente en `vite.config.ts`.
- **Endurecimiento nativo Android (`SEC-01` / SQLite WAL):** deshabilitado `allowBackup` y `fullBackupContent` en `AndroidManifest.xml` junto a `data_extraction_rules.xml` y `usesCleartextTraffic="false"` (protegiendo SQLite WAL, datos `transfer_*` y QR local), configurado `file_paths.xml` (`cache-path` + `files-path`), firma condicional en `android/app/build.gradle` (`android/keystore.properties` ignorado en Git) y reglas `LF`/`+x` en `android/gradlew` sin permisos invasivos (`NFC`, `READ_MEDIA_IMAGES` ni almacenamiento externo).

### Fase 3 — Cimientos Técnicos y Shell Adaptativo (Subfases 3.1–3.6)

#### Agregado

- **Subfase 3.1 — Dominio puro, puertos y motores financieros/promociones (`src/core/`):** entidades inmutables, 19 códigos cerrados `AppErrorCode`, 4 puertos hexagonales (`IDatabaseAdapter`, `IFileTransferAdapter`, `IDeviceFeedbackAdapter`, `IPreferencesAdapter`), aritmética entera en centavos MXN con comisiones `bps + cuota fija + IVA` y Pago Mixto (`RF-35`, `RF-38`), reglas de stock y reservas multi-ticket, calculadora de cortes/arqueo (`RF-19`, `RF-20`, `RF-37`), liquidaciones de aliados (`RF-28`–`RF-31`), normalización de búsqueda y motor local de promociones (`RF-32`–`RF-34`).
- **Subfase 3.2 — Codec CSV `P6.5-C` v2 y constructores PDF puros (`src/core/services/`):** importación CSV UTF-8 con modos `set` y `delta` + _Dry-Run_ obligatorio (`RF-03`), exportación `P6.5-C` v2 exclusiva de variantes `web_sync` con saneamiento anti-_CSV Formula Injection_ (`RF-04`), constructores PDF puros para tickets y notas de inventario/aliados sin librerías pesadas y especificación documental `RF-39` (exportación PDF de stock actual).
- **Subfase 3.3–3.4 — Persistencia SQLite 3FN, repositorios ACID y `PT-01` (`src/database/`):** migración `001_initial_schema.sql` (25 tablas 3FN, 3 vistas `v_variant_available_stock`, `v_ticket_totals`, `v_partner_consignment_stock` y 3 triggers), `migrationRunner.ts`, 9 repositorios parametrizados (catálogo/Kardex, tickets/promociones, sesiones/cortes, aliados/notas/liquidaciones, sincronización CSV, ajustes/diagnóstico/Modo Demo) y benchmark `PT-01` con `2,000` variantes.
- **Subfase 3.5 — Adaptadores nativos Capacitor 8 y Web `sql.js` (`src/platform/`):** implementaciones nativas (`CapacitorSqliteAdapter` validado en Android físico, `CapacitorFileTransferAdapter`, `CapacitorHapticsAdapter`, `CapacitorPreferencesAdapter`, `CapacitorAppLifecycleAdapter`), adaptadores Web offline (`WebSqlJsDatabaseAdapter` con `sql-wasm.wasm`, almacenamiento IndexedDB para archivos/QR), `appServices.ts` y arranque `top-level await` en `src/main.ts`.
- **Subfase 3.6 — Identidad _Taller Urbano Neo-Pop_, logotipo oficial y shell adaptativo MD3 (`src/shared/`, `src/router/`, `android/`):** tokens RGB semánticos con Modo Claro predeterminado y Modo Oscuro (`html.dark`), logotipo oficial en web/favicon e iconos adaptativos y splash claro/oscuro Android, `useTheme`, `useFocusTrap`, `useToast`, `useModalStack`, `useViewportLayout` (_Bottom Tab Bar_ de 5 destinos en vertical, `AppNavDrawer` con `Menu` en celular horizontal y _Navigation Rail_ colapsable en tableta XPPen), 12 componentes táctiles accesibles con HTML5 semántico (`<dialog>`, `<output>`, `<fieldset>`) y selector visual reutilizable (`RF-07`).

#### Cambiado

- **Navegación en español claro y umbral mínimo unificado (`RF-05`, `RC-01`):** icono `Store` para Punto de venta con etiqueta corta `Ventas`, `Catálogo` en lugar de `Stock`, `Archivos` / `Importar y exportar` en lugar de `CSV`, título `Menú` en el drawer horizontal, `Mínimo de piezas:` en encabezado y umbral predeterminado unificado en **`1` pieza** (`001_initial_schema.sql`, `stockRules.ts`, `envConfig.ts` y `.env.example`) para coincidir con el catálogo web.

#### Corregido

- **Contraste de velos modales en Modo Oscuro (`AppNavDrawer.vue`, `BottomSheet.vue`):** introducido el token semántico `--color-scrim` siempre oscuro (`15 23 42` claro / `2 6 23` oscuro) reemplazando `bg-ink/50` que se volvía blanquecino al invertirse `--color-ink` en `html.dark`, e incluido `overscroll-contain`.
- **Consistencia de iconografía MD3 (`AppShellLayout.vue`):** unificado el icono `Menu` (tres rayas) con `aria-expanded` tanto en celular horizontal como en tableta XPPen (eliminados `PanelLeftOpen`/`PanelLeftClose`).

### Fase 3 — Módulos Operativos, Sincronización, Ajustes y Suite E2E (Subfases 3.7–3.13)

#### Agregado

- **Subfase 3.7–3.8 — Punto de venta, promociones locales, Pago Mixto y asistentes offline (`src/modules/pos/`):** selector visual táctil sin buscador en ticket (`RF-07`), multi-ticket `'draft'` concurrente con límite de `24` caracteres y modales de confirmación, motor y módulo independiente de promociones (`RF-32`–`RF-34`), descuentos manuales/cortesías, calculadora de cambio con botón `Exacto` resaltado, QR/CLABE offline de transferencia en caja blanca fija, botón `Copiar monto`, Pago Mixto (`ticket_payments`, `RF-38`) y cobro con pulsación sostenida de `2 s` (`HoldConfirmButton.vue`).
- **Subfase 3.9 — Inventario, variantes plegables, Kardex, entradas y PDF de stock (`src/modules/inventory/`):** CRUD de productos y variantes (`pos_only` / `web_sync`), eliminación de producto con confirmación sostenida `2 s`, existencias iniciales obligatorias con placeholder `0`, placeholder `Global (N)` en mínimo de piezas, historial Kardex paginado, notas de entrada `ENT-` con PDF y exportación PDF de inventario completo (`RF-39`).
- **Subfase 3.10 — Puntos de venta terceros (`src/modules/partners/`):** gestión de aliados (nombre máx. `24` caracteres), envíos/devoluciones en consignación, `Confirmar compra`, liquidaciones `LIQ-` con cálculo descontado o recargo del aliado, reporte cronológico filtrable con paginación y PDFs `REM-`/`LIQ-` aislados de cortes de caja (`RF-28`–`RF-31`).
- **Subfase 3.11 — Cortes de caja, migración `v2`, historial 60 días y Ticket PDF (`src/modules/sessions/`, `src/database/migrations/002_session_types_and_ticket_seq.sql`):** tipos de evento `tsunami`/`filey`/`workshop` (_Tienda_), folio por sesión reiniciado al corte, cancelación con doble confirmación y decisión explícita de stock, arqueo contra fondo inicial, historial archivado con retención de `60 días` y purga con doble confirmación (`RF-14`, `RF-16`–`RF-23`, `RF-37`).
- **Subfase 3.12 — CSV `P6.5-C` v2, Ajustes, Respaldos, QR `512` px y Modo Demo reactivo (`src/modules/csv-sync/`, `src/modules/settings/`, `src/shared/components/HelpTipButton.vue`):** importación Dry-Run (`Catálogo web completo` / `Sumar o restar piezas (+N / -N)`), defensa XSS sin `v-html` (`SEC-04`), exportación `P6.5-C` exclusiva de `web_sync`, historial `sync_logs` diferenciado, acordeones en Ajustes (`General y apariencia` desplegada por defecto), desglose `base + IVA` sobre comisión, confirmación al quitar QR, respaldo/restauración `.db` con doble confirmación, guarda `onBeforeRouteLeave` contra cambios sin guardar, fix global de autofill en Modo Oscuro y componente `HelpTipButton.vue` con resaltado inicial de `1 s`.
- **Subfase 3.13 — Suite E2E Playwright (`playwright.config.ts`, `tests/e2e/`):** Page Objects cohesivos sin `waitForTimeout` y los 8 flujos críticos (`ST-01`..`ST-08`) en viewports `360×800` y `1024×768` sobre el build de producción (`pnpm preview` + `sql.js`), verificando descargas reales `%PDF-` y CSV `P6.5-C`.

---

[Unreleased]: https://github.com/Jose-Pablo-Martinez/lectorPobre-pos/compare/v1.2.2...HEAD
[1.2.2]: https://github.com/Jose-Pablo-Martinez/lectorPobre-pos/compare/v1.2.1...v1.2.2
[1.2.1]: https://github.com/Jose-Pablo-Martinez/lectorPobre-pos/compare/v1.2.0...v1.2.1
[1.2.0]: https://github.com/Jose-Pablo-Martinez/lectorPobre-pos/compare/v1.1.0...v1.2.0
[1.1.0]: https://github.com/Jose-Pablo-Martinez/lectorPobre-pos/compare/v1.0.0...v1.1.0
[1.0.0]: https://github.com/Jose-Pablo-Martinez/lectorPobre-pos/compare/v0.1.0-alpha.1...v1.0.0
