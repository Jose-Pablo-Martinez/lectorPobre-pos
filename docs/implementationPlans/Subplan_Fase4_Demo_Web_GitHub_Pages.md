# Subplan de Implementación — Parche `v1.2.1` (Miniaturas de Variantes) y Fase 4: Demo Web en GitHub Pages

> **Versión:** 1.2 · **Fecha:** 2026-12-26  
> **Línea base:** **`v1.2.0`** (`versionCode 3`, liberado en `main`) · **Rama de trabajo:** **`feat/release-demo-web`**  
> **Entregables en secuencia:**  
> 1. **Parche `v1.2.1` (`versionCode 4`, Subfase 4.0 — PRIMER PENDIENTE):** detección/visualización de imágenes de variantes, reintentos/fallback de descarga y diagnóstico exacto por producto/variante.  
> 2. **Fase 4 (Subfases 4.1 y 4.2):** Modo Demo Web de Portafolio en **GitHub Pages** (`https://jose-pablo-martinez.github.io/lectorPobre-pos/`) — **Vercel descartado**.  
> **Alcance de sustitución:** Este documento **sustituye y detalla** el Bloque II (§4) de [`Subplan_v120_Mejoras_CSV_Imagenes_Onboarding.md`](Subplan_v120_Mejoras_CSV_Imagenes_Onboarding.md) priorizando simplicidad operativa en un único repositorio.  
> **Documentos relacionados:** [`planImplementacion_LectorPobre_POS.md`](../planImplementacion_LectorPobre_POS.md) · [`TRAMPAS_Y_RIESGOS_MEJORAS_V1_2.md`](../TRAMPAS_Y_RIESGOS_MEJORAS_V1_2.md) · [`AGENTS.md`](../../AGENTS.md) · [`ERS_LectorPobre_POS.md`](../ERS_LectorPobre_POS.md) · [`.agents/skills/pos-ui-ux-quality/SKILL.md`](../../.agents/skills/pos-ui-ux-quality/SKILL.md) · [`.agents/skills/pos-buttons-visual-system/SKILL.md`](../../.agents/skills/pos-buttons-visual-system/SKILL.md) · [`.agents/skills/unslop/SKILL.md`](../../.agents/skills/unslop/SKILL.md) · [`.agents/skills/phase-preview-qa/SKILL.md`](../../.agents/skills/phase-preview-qa/SKILL.md) · [`.agents/skills/pr-release-guide/SKILL.md`](../../.agents/skills/pr-release-guide/SKILL.md)

---

## 1. Análisis de Viabilidad de GitHub Pages (Verificado en Código Real)

### 1.1 Veredicto: **100 % factible, gratuito y más simple que Vercel**

La demo web de `lectorpobre-pos` es una **SPA 100 % estática** sin servidor, sin SSR y sin secretos de runtime: la base de datos SQLite corre íntegramente en el navegador mediante `sql.js` (WASM) y se persiste en IndexedDB.

| Criterio | GitHub Pages (elegido) | Vercel (descartado) |
|---|---|---|
| **Cuentas y dashboards externos** | Ninguno (todo vive en este repositorio) | Requiere cuenta, vinculación y variables en panel externo |
| **Soporte para `sql-wasm.wasm`** | Nativo (`application/wasm` y ruta relativa vía `BASE_URL`) | Nativo, pero requiere excluir `/wasm/` de los rewrites |
| **Despliegue automático desde `main`** | Workflow nativo `.github/workflows/deploy-demo.yml` | Integración externa |
| **Manejo de recarga `F5` en rutas SPA** | `VITE_ROUTER_MODE=hash` (`/#/inventory`) → siempre HTTP `200 OK` | Rewrite server-side `vercel.json` |
| **Costo y mantenimiento** | Gratis en repositorio público, cero configuración adicional | Gratis, pero innecesario para una demo de portafolio |

### 1.2 Puntos ya listos en el código actual (`v1.2.0`)
- **`WebSqlJsDatabaseAdapter.ts`:** `defaultLocateWasmFile()` ya calcula la ruta del binario usando `import.meta.env.BASE_URL` (`${normalizedBase}wasm/sql-wasm.wasm`), y el archivo ya existe en `public/wasm/sql-wasm.wasm`.
- **CSP estricta (`vite.config.ts`):** `script-src 'self' 'wasm-unsafe-eval'`, `img-src 'self' data: blob: https:`, `font-src 'self' data:` y `connect-src 'self' https:` ya permiten ejecutar `sql.js`, fuentes `@fontsource-variable/*` y miniaturas `data:image/svg+xml;utf8,...` **sin debilitar la política de seguridad**.
- **Sin backend ni secretos (`SEC-01`):** todo el bundle es cliente puro y los datos residen en el navegador de cada visitante.

### 1.3 Las 5 trampas técnicas reales de GitHub Pages y su mitigación

| # | Trampa real detectada | Por qué ocurre | Mitigación exacta en este plan |
|---|---|---|---|
| **1** | **Subruta sensible a mayúsculas** | GitHub Pages sirve el proyecto bajo `/lectorPobre-pos/` (con `P` mayúscula) y `vite.config.ts` hoy usa `base: '/'` por defecto, además de `/favicon.ico` y `/favicon.png` en `index.html`. | **Sin tocar `vite.config.ts` ni `index.html`:** compilar en el workflow con **`pnpm exec vite build --base=/lectorPobre-pos/`**. Verificado con Vite: reescribe automáticamente `favicon.ico`, `favicon.png`, `assets/*` e `import.meta.env.BASE_URL` (usado por `sql-wasm.wasm`). |
| **2** | **Error `404` en recargas `F5` sin `<script>` inline** | GitHub Pages no tiene rewrites SPA. El clásico truco de redirección `404.html` usa `<script>` inline, **bloqueado por la CSP estricta** (`script-src 'self'`). | Añadir únicamente un condicional en `src/router/index.ts` para `VITE_ROUTER_MODE === 'hash'` (`createWebHashHistory(import.meta.env.BASE_URL)`) **solo en el build de GitHub Pages**, además de copiar `dist/index.html` → `dist/404.html` y crear `dist/.nojekyll`. Android (`.apk`), `pnpm dev` y `ST-01..ST-09` conservan `createWebHistory` intacto y GitHub Pages devuelve **HTTP `200 OK`** siempre. |
| **3** | **No romper `ST-01..ST-09` existentes** | `st04` exige que `STK-PERI-01` y `PIN-LUN-01` sean `pos_only`, y `st07` exige que **Cortes** arranque en `$0.00` bajo `/?seed=demo`. | Separar el parámetro `profile: 'base' \| 'portfolio'` en `seedDemoDatabase()`: cuando `envConfig.forceDemoMode === true` se usa `'portfolio'` (sesiones + cortes + `sync_logs` + `web_sync`); cuando se entra con `/?seed=demo` sin `forceDemoMode` se mantiene `'base'`. Incluso en `'portfolio'`, **`STK-PERI-01` y `PIN-LUN-01` permanecen `pos_only`**. |
| **4** | **Reinicio seguro de la BD demo (`SEC-07`)** | Un visitante puede vaciar tickets o agotar stock en su copia local de IndexedDB, y el reinicio jamás debe tocar `lectorpobre_prod.db` ni obligar a alterar el contrato `IDatabaseAdapter`. | Implementar `resetDemoDatabase()` directamente en `src/platform/index.ts` con **guarda estricta `dbMode === 'demo'`**: cierra `current.db`, elimina `DEMO_DB_NAME` usando `IndexedDbBlobStore.remove()` (ya existente en `indexedDbBlobStore.ts`, inyectable para tests), reabre `DEMO_DB_NAME`, ejecuta migraciones y re-siembra `'portfolio'`. **Cero cambios en `src/core/ports/IDatabaseAdapter.ts` ni en `CapacitorSqliteAdapter.ts`.** |
| **5** | **Aislamiento total de CI y APK** | Si se ponen las variables demo en `.env` o se mezclan con `ci.yml`/`release.yml`, el `.apk` Android saldría bloqueado en Modo Demo. | Definir `VITE_FORCE_DEMO_MODE=true`, `VITE_APP_ENV=demo`, `VITE_ROUTER_MODE=hash` y `--base=/lectorPobre-pos/` **exclusivamente** en `.github/workflows/deploy-demo.yml` (y en `playwright.demo.config.ts`). Usar acciones fijadas por commit SHA completo, permisos mínimos (`pages: write`, `id-token: write`, `contents: read`) y `concurrency: pages-demo`. |

---

## 2. Alcance Estricto

### 2.1 Qué SÍ entra en este subplan (`feat/release-demo-web`)
0. **Prioritario — Parche `v1.2.1` (Subfase 4.0):** corrección integral de detección, descarga con reintentos/fallback y visualización de **imágenes de variantes**, más diagnóstico detallado por producto/variante en `ThumbnailCacheCard.vue` (sin mensajes falsos de *"sin red"*), y bump a **`1.2.1`** (`versionCode 4`).
1. **Miniaturas SVG sintéticas 100 % offline** (`< 2 KB` c/u, estética *Taller Urbano Neo-Pop*, buen contraste Claro/Oscuro, cero URLs externas).
2. **Semilla curada híbrida (`web_sync` + `pos_only`)** en `demoSeed.ts` con perfil `'portfolio'` (5 productos `web_sync` con `sanityId` ficticio `demo-san-01..05` + 3 `pos_only` para demostrar la exclusión en `P6.5-C`).
3. **Sembrador modular `demoSessionSeed.ts`:** 1 sesión archivada cerrada con corte/arqueo exacto, 1 sesión activa con ticket borrador abierto y 1 registro inicial en `sync_logs` (los **7 módulos** se ven poblados desde la primera carga).
4. **Sincronización de `scripts/seed-demo.mjs` a esquema `v3`** (`001` + `002` + `003`, `PRAGMA user_version = 3`).
5. **Auto-siembra automática con `VITE_FORCE_DEMO_MODE=true`** (sin requerir `?seed=demo`), botón **"Reiniciar datos demo"** (con `ConfirmModal`) en `DemoDiagnosticsCard.vue` y botón **"Descargar CSV de prueba"** en `/csv-sync` (visible solo en Modo Demo).
6. **Condicional `VITE_ROUTER_MODE === 'hash'` en `src/router/index.ts`** y workflow **`.github/workflows/deploy-demo.yml`** usando `pnpm exec vite build --base=/lectorPobre-pos/`.
7. **Suite E2E `ST-10`** (`360×800` y `1024×768`) contra build de producción compilado con las variables exactas de GitHub Pages.
8. **Auditoría `SEC-01` / `SEC-07`** sobre `dist/`, actualización de `README.md` (enlace público y guía de recorrido de 2 minutos) y `CHANGELOG.md`.

### 2.2 Archivos core/chore de la app normal que **NO se tocan por la Demo Web** (aislamiento real)
Para garantizar que futuras actualizaciones de la aplicación se reflejen automáticamente en la demo sin romper ninguno de los dos entornos:
- **`index.html`**, **`vite.config.ts`** y **`.env.example`** → **0 cambios** (Vite reescribe favicons, assets y `BASE_URL` al pasar `--base=/lectorPobre-pos/` por CLI).
- **`src/core/ports/IDatabaseAdapter.ts`**, **`src/shared/utils/envConfig.ts`**, **`src/App.vue`**, **`src/main.ts`** → **0 cambios**. *(Los únicos ajustes en `src/core/` son los del parche `v1.2.1` en `stockRules.ts`, `csvSetImportPlanner.ts` e `IFileTransferAdapter.ts`, que benefician tanto a Android como a Web).*
- **`src/platform/capacitor/*`** *(solo el parche `v1.2.1` en `CapacitorFileTransferAdapter.ts`)*, **`WebSqlJsDatabaseAdapter.ts`** e **`indexedDbBlobStore.ts`** → **0 cambios por la Demo Web** (`IndexedDbBlobStore.remove()` ya existe).
- **`.github/workflows/ci.yml`**, **`.github/workflows/release.yml`**, **`playwright.config.ts`** y **`tests/e2e/st01..st09*.spec.ts`** → **0 cambios**.

### 2.3 Qué NO entra (Descartado / Fuera de alcance)
- **Vercel (`vercel.json`)** y cualquier proveedor externo de hosting.
- **Service Worker / PWA compleja** (no es necesario para portafolio; los datos e ilustraciones ya persisten en IndexedDB + `data:image/svg+xml`).
- Fotos reales del estudio, datos personales, CSVs reales o archivos `.db` en Git (`SEC-01`, `SEC-07`).
- Cualquier elemento fuera de alcance de [`AGENTS.md`](../../AGENTS.md) §1 (login/roles, impresión térmica, pasarelas bancarias, `quality_grade`, SDK directo de Sanity, buscador libre en ticket, Tauri).

---

## 3. Desglose Paso a Paso (3 Subfases Cohesivas: `4.0` → `4.1` → `4.2`)

### Subfase 4.0 — Parche `v1.2.1`: Detección de Imágenes de Variantes y Descarga Robusta de Miniaturas (**PRIMER PENDIENTE**)

> **Prioridad #1 antes de iniciar la Demo Web.** Corrige los fallos reales detectados en `v1.2.0` al importar y descargar miniaturas desde Sanity CDN con conexión activa.

#### Diagnóstico de causa raíz (auditado en código `v1.2.0`)
1. **`resolveVariantImagePath()` oculta imágenes propias de variante:** en [`stockRules.ts`](../../src/core/services/stockRules.ts) y [`VariantQuickPickerModal.vue`](../../src/shared/components/VariantQuickPickerModal.vue), cuando `variant.localImagePath` es `null` pero la variante sí tiene `variant.remoteImageUrl` distinta a la del padre, se devuelve **`product.localImagePath`**, tapando la imagen propia de la variante.
2. **Huecos de visualización en inventario y selector:**
   - [`InventoryProductCard.vue`](../../src/modules/inventory/components/InventoryProductCard.vue) no renderiza `<CachedThumbnail>` en las filas de cada variante (`isMultiVariant`).
   - [`CollapsibleVariantItem.vue`](../../src/modules/inventory/components/CollapsibleVariantItem.vue) y [`ProductMetadataFields.vue`](../../src/modules/inventory/components/ProductMetadataFields.vue) no pasan `:fallback-src` a `<CachedThumbnail>`.
   - [`ProductSelectorCard.vue`](../../src/shared/components/ProductSelectorCard.vue) solo consulta `activeVariants[0]` en lugar de buscar la primera variante activa con imagen.
3. **Sin diagnóstico ni detección de archivos huérfanos en cola:** [`thumbnailSyncOps.ts`](../../src/database/repositories/thumbnailSyncOps.ts) no incluye `displayName`/`sku` en `PendingThumbnailTarget` ni detecta rutas cacheadas (`thumbnails/` o `lp-thumb:`) cuyo archivo ya no exista; además conviene blindar casos borde de `imagen_variante_url` en `csvSetImportPlanner.ts` y `syncSetExecutor.ts` (alta bajo padre existente, cambio exclusivo de `imagen_variante_url` en variante `2..N`, producto con foto solo en variantes y preservación de `products.remote_image_url` cuando una fila trae `imagen_url` vacía).
4. **`fetchBinaryBytes()` oculta la causa real del fallo:** en [`browserMediaHelpers.ts`](../../src/platform/browserMediaHelpers.ts), cualquier fallo (`HTTP 404/403/500`, `timeout 8 s`, `CORS`, contenido no-imagen o error al escribir) retorna `null` sin reintento ni detalle.
5. **Toast engañoso `"(sin red)"`:** en [`thumbnailCacheRunner.ts`](../../src/modules/csv-sync/utils/thumbnailCacheRunner.ts), [`syncStore.ts`](../../src/modules/csv-sync/store/syncStore.ts) y [`toastMessages.ts`](../../src/shared/utils/toastMessages.ts), cuando `downloaded === 0` y `failed > 0`, el mensaje siempre dice **`"No fue posible descargar miniaturas (sin red)"`** incluso con internet activo.

#### Paso 4.0.1 — Diagnóstico estructurado de descarga, reintento y fallback
- **Archivos:** `src/core/ports/IFileTransferAdapter.ts`, `src/platform/browserMediaHelpers.ts`, `src/platform/capacitor/CapacitorFileTransferAdapter.ts`, `src/platform/web/WebFileTransferAdapter.ts`.
- Introducir tipo de resultado/error detallado sin romper compatibilidad:
  - `FetchBinaryFailureReason = 'offline' | 'timeout' | 'http_error' | 'invalid_url' | 'invalid_content' | 'storage_error'` (con `httpStatus?: number`, `retryable: boolean` y `message: string`).
  - Clasificación explícita de recuperabilidad (`retryable`):
    - **`retryable: true` (error temporal de red o dispositivo):** `offline`, `timeout`, `http_error` con código `5xx` (o `429`), error de red transitorio y `storage_error`.
    - **`retryable: false` (error en CSV, enlace roto o imagen corrupta):** `invalid_url`, `http_error` con código `400`/`403`/`404`, y `invalid_content` (MIME distinto de `image/*`, `0` bytes o imagen corrupta que falla al decodificarse).
  - Elevar timeout por descarga de `8_000 ms` a **`12_000 ms`** y aplicar **`1` reintento con espera breve (`500 ms`)** solo ante fallos transitorios (`retryable: true`).
  - Validar `content-type` `image/*`, tamaño `> 0` y decodificación válida (`createImageBitmap` cuando esté disponible).
  - Si la URL transformada de Sanity (`?w=240&h=240&fit=max&fm=jpg&q=82`) devuelve `HTTP 400` o `415`, reintentar automáticamente con la URL original `https:` antes de redimensionar localmente.
  - Mantener `cacheThumbnail()` intacto y exponer método opcional `cacheThumbnailDetailed?()` en `IFileTransferAdapter` (o lanzar error tipado capturable por `thumbnailCacheRunner.ts`) para no romper adaptadores ni pruebas previas.

#### Paso 4.0.2 — Detección completa de imágenes de variantes, validación temprana CSV y rutas huérfanas
- **Archivos:** `src/core/services/csvSetImportPlanner.ts`, `src/database/repositories/syncSetExecutor.ts`, `src/database/repositories/thumbnailSyncOps.ts`.
- Enriquecer `PendingThumbnailTarget` con `displayName` (`"Producto"` o `"Producto · Variante"`) y `sku: string | null`.
- **Validación temprana de URLs de imagen en Dry-Run (`csvSetImportPlanner.ts`):** cuando una celda `imagen_url` o `imagen_variante_url` venga **no vacía** pero no sea un enlace `https://` válido (ej. `http://`, ruta local o texto malformado), marcarla en la vista previa con advertencia o error explícito en español cotidiano antes de importar.
- Blindar todos los casos de `imagen_variante_url` en `set`:
  - Variante nueva bajo padre existente con imagen propia.
  - Actualización exclusiva de `imagen_variante_url` en variante secundaria (`2..N`).
  - Producto sin `imagen_url` padre pero con imágenes en variantes.
  - Preservación de `products.remote_image_url` cuando una fila de variante deja `imagen_url` vacía.
- Soportar detección y reencolado de rutas locales cacheadas (`thumbnails/` o `lp-thumb:`) que ya no existan en almacenamiento al ejecutar *"Descargar miniaturas"*.

#### Paso 4.0.3 — Visualización fiel de imágenes de variantes en toda la UI
- **Archivos:** `src/core/services/stockRules.ts`, `src/shared/components/VariantQuickPickerModal.vue`, `src/shared/components/ProductSelectorCard.vue`, `src/modules/inventory/components/InventoryProductCard.vue`, `src/modules/inventory/components/CollapsibleVariantItem.vue`, `src/modules/inventory/components/ProductMetadataFields.vue`.
- Crear helper puro `resolveVariantThumbnailSources(product, variant)` (o corregir `resolveVariantImagePath()`): cuando la variante posee `remoteImageUrl` propia distinta al padre, **jamás** mostrar `product.localImagePath` por encima de ella si `variant.localImagePath` aún está pendiente o falló.
- Pasar `:fallback-src` en `CollapsibleVariantItem.vue` y `ProductMetadataFields.vue`.
- Renderizar `<CachedThumbnail size="sm" />` en cada fila de variante de `InventoryProductCard.vue` cuando `isMultiVariant` sea `true`.
- Usar `.find(...)` en `ProductSelectorCard.vue` para localizar la primera variante activa con imagen local/remota.

#### Paso 4.0.4 — Cola con reporte por ítem y UX inteligente de errores y reintentos
- **Archivos:** `src/modules/csv-sync/utils/thumbnailCacheRunner.ts`, `src/modules/csv-sync/store/syncStore.ts`, `src/modules/csv-sync/components/ThumbnailCacheCard.vue`, `src/modules/csv-sync/components/ThumbnailFailureList.vue` *(nuevo opcional para SRP)*, `src/shared/utils/toastMessages.ts`.
- Extender `ThumbnailSyncProgress` con `failures: readonly ThumbnailDownloadFailure[]` (`scope`, `entityId`, `displayName`, `sku`, `remoteUrl`, `reason`, `httpStatus?`, `retryable`, `detail`).
- Corregir `TOAST_MESSAGES.thumbnailsSyncResult()`:
  - Solo indicar `"(sin red)"` cuando `navigator.onLine === false` o todos los fallos sean `'offline'`.
  - Con conexión activa, reportar con claridad (`"X descargadas · Y con error"` / `"No fue posible descargar N miniaturas"`).
- **Diseño UX en `ThumbnailCacheCard.vue` / `ThumbnailFailureList.vue` (cumpliendo `pos-ui-ux-quality`, `pos-buttons-visual-system` y `unslop`):**
  - **Resumen multimodal (`tabular-nums`, texto + icono Lucide + tono semántico, cero emojis):** desglose de `pendientes (principales / variantes)`, `descargadas`, `reintentables por red` y `por corregir en CSV o imagen`.
  - **Lista paginada de imágenes fallidas** (`usePagination` + `PaginationBar` cuando supere `5` ítems para evitar scroll largo en `360×800`), mostrando por cada fallo:
    - Nombre del producto / variante, SKU e insignia `Principal` vs `Variante`.
    - Insignia de causa: **`Error de red`** (ámbar, recuperable) vs. **`Revisar CSV / corrupta`** (rojo, permanente).
    - Motivo específico y accionable en español cotidiano (*"Sin conexión a internet"*, *"Tiempo de espera agotado"*, *"Imagen no encontrada (HTTP 404): revisar enlace en el CSV"*, *"Acceso denegado (HTTP 403): revisar permisos del enlace"*, *"Archivo dañado o no es una imagen válida"*, *"Enlace inválido: debe iniciar con https://"*).
    - **Botón de reintento individual (`>= 48×48 px`)** habilitado únicamente cuando `failure.retryable === true`.
  - **Reintento global inteligente:**
    - Si existen pendientes sin intentar o fallos con `retryable === true`, mantener habilitado el botón principal (`"Descargar miniaturas"` / `"Reintentar fallos de red (N)"`), reintentando **únicamente** los objetivos elegibles (sin desperdiciar datos repitiendo enlaces rotos `404`).
    - Si el `100 %` de los fallos restantes son `retryable === false`, **deshabilitar el botón de reintento** y mostrar una nota clara (*"Estos fallos requieren corregir la imagen o el enlace en el CSV o tienda web; reintentar no los resolverá."*).
  - **Botón secundario `"Copiar detalle de fallos"`** (vía `IDeviceFeedbackAdapter.copyText`) para copiar la lista compacta (`SKU · Producto/Variante · motivo`) y corregirla rápido en Sanity/CSV.

#### Paso 4.0.5 — Pruebas unitarias e integración reales (`>= 90 %` cobertura)
- Cubrir en `tests/unit/` y `tests/integration/csvSync.integration.spec.ts`:
  - Actualización exclusiva de `imagen_variante_url` en variante secundaria y variante nueva bajo padre existente.
  - Aviso temprano en Dry-Run ante `imagen_url` / `imagen_variante_url` malformada o `http://`.
  - Variante con imagen propia no eclipsada por `product.localImagePath`.
  - Reintento ante `timeout`/`5xx`, fallback a URL original en `400`/`415`, rechazo de respuesta no-imagen o imagen corrupta.
  - Clasificación `retryable: true` (red/timeout/5xx) vs `retryable: false` (`invalid_url`/`400`/`403`/`404`/`invalid_content`).
  - Reporte exacto por producto/variante y ausencia del texto falso `"(sin red)"` cuando hubo respuesta HTTP.
  - Renderizado de miniaturas en `InventoryProductCard.vue`, `VariantQuickPickerModal.vue`, lista paginada de fallos, habilitación/deshabilitación inteligente del reintento global e individual y copia del reporte en `ThumbnailCacheCard.vue`.

#### Paso 4.0.6 — Bump de parche `v1.2.1` (`versionCode 4`)
- Actualizar `package.json` (`"version": "1.2.1"`), `android/app/build.gradle` (`versionCode 4`, `versionName "1.2.1"`) y `CHANGELOG.md` (`## [1.2.1]`).

---

### Subfase 4.1 — Semilla Curada de Portafolio, Auto-siembra, Reinicio Demo y CSV de Prueba

> **Principio rector:** SRP, alta cohesión y bajo acoplamiento. Ninguna lógica de siembra dentro de componentes Vue; reutilizar siempre los repositorios reales 3FN sin anidar transacciones `BEGIN IMMEDIATE`.

#### Paso 4.1.1 — Miniaturas SVG sintéticas offline (`src/database/seeds/demoThumbnails.ts`, nuevo)
- Crear 8 ilustraciones SVG minimalistas (`data:image/svg+xml;utf8,...`, `< 2 KB` c/u, sin scripts ni referencias externas) con la paleta oficial *Taller Urbano Neo-Pop* (Azul Maya `#0073a8`, Rosa Mexicano `#e4007c`, Amarillo Cempasúchil `#ffd000`, Verde Pastel Mérida `#edf8f1`, Tinta `#18181b`):
  - `Sticker Periquito Lector` (`STK-PERI-01`)
  - `Sticker Gato Café` (`STK-GATO-02`)
  - `Sticker Ajolote Nocturno` (`STK-AJOL-03`)
  - `Llavero Dragón Acrílico` (`LLA-DRG-*`)
  - `Llavero Fantasma Tornasol` (`LLA-FAN-01`)
  - `Pin Zorro Astral` (`PIN-ZOR-*`)
  - `Pin Luna Mérida` (`PIN-LUN-01`)
  - `Print Jardín Nocturno` (`PRT-JAR-*`)
- Verificar legibilidad y contraste tanto en **Modo Claro** como en **Modo Oscuro**.
- Exportar un mapa tipado `DEMO_PRODUCT_THUMBNAILS` indexado por clave de producto para reutilización limpia en `demoSeed.ts`.

#### Paso 4.1.2 — Catálogo demo híbrido con perfiles (`src/database/demoSeed.ts`)
- Extender `DemoSeedOptions` con `readonly profile?: 'base' | 'portfolio'` (default `'base'` para preservar intactos `ST-01..ST-09`).
- Asignar las miniaturas SVG de `demoThumbnails.ts` (`localImagePath`) a los 8 productos en ambos perfiles.
- En perfil **`'portfolio'`**, mantener exactamente **3 productos `pos_only`** y **5 productos `web_sync`** con `sanityId` ficticio (`demo-san-01..05`) y `sanityVariantKey` estable:
  - **`pos_only` (excluidos de exportación `P6.5-C` — mantiene compatibilidad con `st04`):** `Sticker Periquito Lector` (`STK-PERI-01`), `Pin Luna Mérida` (`PIN-LUN-01`) y `Llavero Fantasma Tornasol` (`LLA-FAN-01`, stock `0` → estado `Agotado`).
  - **`web_sync` (exportables en `P6.5-C`):** `Sticker Gato Café`, `Sticker Ajolote Nocturno` (stock `1` → `stock bajo`), `Llavero Dragón Acrílico` (2 variantes), `Pin Zorro Astral` (2 variantes) y `Print Jardín Nocturno` (2 variantes).
- Confirmar cobertura visual de los 3 estados del semáforo de existencias (`RF-05`): `disponible`, `stock bajo` y `agotado`.
- Cuando `profile === 'portfolio'`, invocar al final `seedDemoSessions(repos, products, clock)` de forma secuencial e idempotente.

#### Paso 4.1.3 — Sembrador de sesiones, cortes, borrador y `sync_logs` (`src/database/demoSessionSeed.ts`, nuevo)
- Aceptar los repositorios reales necesarios (`sessions`, `tickets`, `inventoryNotes`, `sync`) y un reloj `IClock` (sin `new Date()` acoplado) para generar **fechas relativas a `clock.nowIso()`** evitando que expire la retención de `60 días`.
- **Idempotencia:** verificar antes si ya existen sesiones o logs (`sync_logs`) antes de insertar; si existen, no duplicar.
- **Cuadre exacto de stock:** calcular las piezas consumidas por los tickets confirmados demo y garantizar que el stock inicial/nota `ENT-` cubra ese consumo sin romper los saldos de aliados (`Casa Esmeralda`, `Galería Nube Papel`, `Café & Libreta Sur`) ni dejar `STK-AJOL-03` (`1` pza) o `LLA-FAN-01` (`0` pzas) incoherentes.
- **Ejecución estrictamente secuencial** (una sola transacción activa a la vez):
  1. **1 sesión archivada cerrada** (*"Bazar Tsunami Mérida · Demo"*, `session_type = 'tsunami'`, 5 días atrás, fondo inicial `\$500.00 MXN`):
     - `4` tickets confirmados cubriendo **Efectivo**, **Transferencia**, **Terminal (`5 %`)** y **Pago Mixto (Efectivo + Terminal)** aplicando la promoción automática **`3 Stickers por $60`**.
     - `1` ticket cancelado con devolución de stock y motivo legible.
     - Corte inmutable (`session_cuts` + `session_cut_breakdowns`) con arqueo exacto (`cash_discrepancy_cents = 0`).
  2. **1 sesión activa abierta** (*"FILEY · Stand Demo"*, `session_type = 'filey'`, hoy, fondo inicial `\$400.00 MXN`):
     - `2` tickets confirmados recientes para mostrar actividad inmediata en **Cortes**.
     - **`1` ticket `'draft'` abierto** con `2` artículos pre-cargados listo para editar o cobrar al entrar a `/pos`.
  3. **1 registro inicial en `sync_logs`** (`direction = 'import'`, `mode = 'set'`, `file_name = 'catalogo_sanity_demo.csv'`, `rows_total = 7`, `rows_created = 5`, `rows_updated = 2`, `status = 'success'`) para poblar la bitácora en **Archivos**.

#### Paso 4.1.4 — Sincronizar `scripts/seed-demo.mjs` a esquema `v3`
- Aplicar en orden las 3 migraciones reales:
  1. `src/database/migrations/001_initial_schema.sql`
  2. `src/database/migrations/002_session_types_and_ticket_seq.sql`
  3. `src/database/migrations/003_subcategory_unique_per_category.sql`
- Fijar **`PRAGMA user_version = 3`**.
- Replicar el dataset curado completo (`web_sync` + `pos_only` + miniaturas SVG + promociones + aliados + sesión archivada + sesión activa + borrador + `sync_logs`).
- Conservar `--out=...`, `--push-android=demo`, `PRAGMA integrity_check` y `PRAGMA wal_checkpoint(TRUNCATE)`.

#### Paso 4.1.5 — Auto-siembra con `VITE_FORCE_DEMO_MODE=true` y `resetDemoDatabase()` (sin tocar `src/core/` ni `WebSqlJsDatabaseAdapter.ts`)
- **`src/platform/index.ts`** *(único archivo de plataforma que cambia)*:
  - En `bootstrapPlatformAppServices()`:
    - Si `dbMode === 'demo'` (incluyendo `envConfig.forceDemoMode === true`, **sin requerir `?seed=demo`**) o `shouldRunWebDemoSeed(isNative)`: invocar `seedDemoDatabase(services.repos, { profile: resolvedEnv.forceDemoMode ? 'portfolio' : 'base', clock: adapters.clock })` y retirar `?seed=demo` de la URL si estaba presente.
  - Exportar **`resetDemoDatabase(options?)`**:
    - Guarda estricta `SEC-07`: si `current.dbMode !== 'demo'`, lanzar error controlado y **no tocar** `lectorpobre_prod.db`.
    - Opciones inyectables para pruebas limpias: `runMigrations?`, `clearPersistedDb?: (dbName: string) => Promise<void>` (por defecto en Web instancia `IndexedDbBlobStore` y llama `remove(DEMO_DB_NAME)`).
    - Flujo exacto: cerrar `current.db` → ejecutar `clearPersistedDb(DEMO_DB_NAME)` → reabrir `DEMO_DB_NAME` → ejecutar migraciones → ejecutar `seedDemoDatabase(..., { profile, force: true, clock: current.clock })` → notificar suscriptores con `setAppServices(nextServices)`.
- **Resultado:** `IDatabaseAdapter.ts`, `CapacitorSqliteAdapter.ts`, `WebSqlJsDatabaseAdapter.ts` e `indexedDbBlobStore.ts` quedan **100 % intactos**.

#### Paso 4.1.6 — UI: Botón *"Reiniciar datos demo"* y *"Descargar CSV de prueba"*
- Seguir estrictamente `pos-ui-ux-quality` + `pos-buttons-visual-system` + `unslop` (voz en infinitivo para botones, impersonal para ayudas/toasts, `<TouchButton>` `>= 48 px`, radios `rounded-lg`, cero emojis).
- **Ajustes (`src/modules/settings/`):**
  - `toastMessages.ts`: añadir `demoResetSuccess: 'Datos demo restaurados'`.
  - `settingsStore.ts`: añadir acción `resetDemoData()` llamando a `resetDemoDatabase()`, recargando ajustes (`loadSettings()`) y emitiendo toast.
  - `DemoDiagnosticsCard.vue`: cuando `dbMode === 'demo' || forceDemoMode`, mostrar botón `secondary` **"Reiniciar datos demo"** (con icono `RotateCcw`) que abre un **`ConfirmModal`** centrado (`"¿Reiniciar datos demo?"`, botón confirm **`"Reiniciar"`** `variant="danger"`, `"Cancelar"`).
  - `SettingsView.vue`: conectar `@reset-demo="settingsStore.resetDemoData"`.
- **Archivos CSV (`src/modules/csv-sync/`):**
  - Crear `src/modules/csv-sync/utils/demoSampleCsv.ts` (puro): genera un archivo UTF-8 válido de **15 columnas** (`catalogo_prueba_demo.csv`) con 2 filas actualizando precio/categoría de un producto `web_sync` demo existente + 1 alta web nueva (`demo-san-06`, SKU `STK-DEMO-06`), **sin** fórmulas peligrosas ni datos reales.
  - En `CsvImportDryRunPanel.vue` + `CsvSyncView.vue`: añadir prop `isDemoMode?: boolean`; cuando sea `true`, mostrar botón discreto `secondary` **"Descargar CSV de prueba"** (usando `fileTransfer.saveAndShareCsv(...)`) para que cualquier visitante pruebe el Dry-Run en 2 clics.

#### Paso 4.1.7 — Pruebas unitarias e integración reales (Subfase 4.1)
- **`tests/integration/demoSeed.spec.ts` (nuevo, `better-sqlite3` real sobre `001..003`):**
  - Idempotencia de `profile: 'base'` y `profile: 'portfolio'` (ejecutar 2 veces no duplica filas).
  - Aislamiento `SEC-07`: `lectorpobre_demo.db` y `lectorpobre_prod.db` totalmente independientes; `resetDemoDatabase()` falla si `dbMode === 'prod'`.
  - `findWebExportableVariants()` devuelve `> 0` filas en `'portfolio'` y excluye `STK-PERI-01`, `PIN-LUN-01` y `LLA-FAN-01`.
  - Exactitud matemática de `session_cuts` y `session_cut_breakdowns` en la sesión archivada (incluyendo Pago Mixto y promoción `3x$60`).
  - Validez de `buildDemoSampleCsv()` pasando por `parseIncomingCsv()` + `buildCsvSetImportPlan()` con **`0` errores**.
- **`tests/unit/platform/`:** cubrir auto-siembra con `forceDemoMode: true` sin `?seed=demo`, selección de perfil `'portfolio'` vs `'base'` y `resetDemoDatabase()` restaurando datos alterados.
- **`tests/unit/modules/settings/` y `tests/unit/modules/csv-sync/`:** cubrir botón **"Reiniciar datos demo"** con `ConfirmModal` y botón **"Descargar CSV de prueba"** visible solo en Modo Demo.
- **Meta de cobertura:** **`>= 90 %`** en todo archivo nuevo o modificado (`< 1 %` CPD, cero tests en `src/`).

---

### Subfase 4.2 — Configuración GitHub Pages, Workflow `deploy-demo.yml`, `ST-10` y Documentación

#### Paso 4.2.1 — Modo hash opcional en router (`src/router/index.ts`, único cambio de configuración de app)
- **`src/router/index.ts`:**
  - Importar `createWebHashHistory` junto a `createWebHistory` de `'vue-router'`.
  - Cambiar la línea `history:` a:
    ```ts
    const useHashHistory = import.meta.env.VITE_ROUTER_MODE === 'hash';
    const router = createRouter({
      history: useHashHistory
        ? createWebHashHistory(import.meta.env.BASE_URL)
        : createWebHistory(import.meta.env.BASE_URL),
      routes,
    });
    ```
- **Confirmado: `vite.config.ts`, `index.html`, `.env.example` y `src/shared/utils/envConfig.ts` NO se modifican.** El build de GitHub Pages pasa `--base=/lectorPobre-pos/` directamente por CLI.

#### Paso 4.2.2 — Workflow `.github/workflows/deploy-demo.yml` (nuevo)
- Disparadores: `push` en `main` (con `paths-ignore: ['docs/**', '**.md']` opcional o sin filtro para mantenerlo siempre al día) y `workflow_dispatch` para republicación manual.
- Permisos mínimos explícitos:
  ```yaml
  permissions:
    contents: read
    pages: write
    id-token: write
  concurrency:
    group: pages-demo
    cancel-in-progress: true
  ```
- Pasos (reutilizando los mismos SHA fijados en `ci.yml` + SHA verificado de `actions/configure-pages`, `actions/upload-pages-artifact` y `actions/deploy-pages`):
  1. Checkout (`actions/checkout`).
  2. Setup pnpm (`pnpm/action-setup`) + Node 22 (`actions/setup-node`, cache `pnpm`).
  3. `pnpm install --frozen-lockfile`.
  4. Build aislado para GitHub Pages con `env` acotado **únicamente a este step**:
     ```yaml
     - name: Build Web Demo for GitHub Pages
       env:
         VITE_APP_ENV: demo
         VITE_FORCE_DEMO_MODE: 'true'
         VITE_ROUTER_MODE: hash
       run: pnpm exec vite build --base=/lectorPobre-pos/
     ```
  5. Preparar archivos estáticos de GitHub Pages:
     ```bash
     touch dist/.nojekyll
     cp dist/index.html dist/404.html
     ```
  6. `actions/configure-pages` → `actions/upload-pages-artifact` (`path: dist`) → `actions/deploy-pages`.
- **Acción manual única del dueño del repo en GitHub:** ir a **Settings → Pages → Build and deployment → Source: `GitHub Actions`**.

#### Paso 4.2.3 — Suite E2E de Portafolio (`ST-10`)
- Crear **`playwright.demo.config.ts`** (nuevo) y script **`"test:e2e:demo": "playwright test --config=playwright.demo.config.ts"`** en `package.json` (no mezclar con `playwright.config.ts` para que `ST-01..ST-09` sigan probando el build normal con `createWebHistory`).
- `webServer` compila con `VITE_APP_ENV=demo`, `VITE_FORCE_DEMO_MODE=true`, `VITE_ROUTER_MODE=hash` y `pnpm exec vite build --base=/lectorPobre-pos/`, y sirve `dist/` simulando la subruta `/lectorPobre-pos/` (p. ej. `vite preview --base=/lectorPobre-pos/` o servidor Node mínimo estático sin rewrites SPA para validar realmente el entorno GitHub Pages).
- Crear **`tests/e2e/st10-web-demo-portfolio.spec.ts`** ejecutando en **`360×800 px`** y **`1024×768 px`** sin `waitForTimeout`:
  1. Abrir **`/lectorPobre-pos/` sin `?seed=demo`** en contexto limpio → se abre la **Guía rápida** automáticamente; omitir y recargar → no reabre.
  2. El `DemoBanner` (`MODO DEMO — Datos ficticios`) permanece visible en las **7 rutas** (`/#/pos`, `/#/inventory`, `/#/promotions`, `/#/partners`, `/#/sessions`, `/#/csv-sync`, `/#/settings`).
  3. `/#/pos` muestra **miniaturas SVG cargadas** (comprobando `<img>` reales con `naturalWidth > 0`, no íconos `<Package>`) y `1` ticket borrador activo listo para cobrar.
  4. `/#/sessions` muestra la sesión activa (*"FILEY · Stand Demo"*) y la sesión archivada (*"Bazar Tsunami Mérida · Demo"*) con corte exacto.
  5. `/#/csv-sync` muestra `> 0` variantes exportables `P6.5-C`, permite descargar el CSV exportado y el **CSV de prueba**, y lista el registro previo en `sync_logs`.
  6. `/#/settings` tiene el switch `Activar Modo Demo` deshabilitado (*"Forzado por configuración de entorno."*). Tras alterar un borrador y confirmar **"Reiniciar datos demo"** en `ConfirmModal`, se restaura el estado original completo.
  7. Recarga directa (`F5`) en `/#/inventory` y `/#/sessions` responde HTTP `200 OK`.
  8. Verificar `0` errores de consola, `0` respuestas `>= 400` (confirmando `sql-wasm.wasm` `200 OK` con `application/wasm`) y `0` violaciones de CSP.

#### Paso 4.2.4 — Auditoría `SEC-01` / `SEC-07`, `README.md` y `CHANGELOG.md`
- Verificar que `dist/` no contiene secretos, `.db`, `.csv` reales ni datos personales del estudio.
- Actualizar **`README.md`** con:
  - Enlace directo a la **Demo Web interactiva**: `https://jose-pablo-martinez.github.io/lectorPobre-pos/`
  - Guía de recorrido rápido de 2 minutos (7 módulos, descarga de CSV de prueba, reinicio de demo).
  - Nota clara indicando que todos los datos son ficticios y viven localmente en el navegador (`sql.js` + IndexedDB).
- Actualizar **`CHANGELOG.md`** (sección `## [Unreleased]` o `## [1.3.0]` si se desea etiquetar versión web/repo).

---

## 4. Verificación Obligatoria, Commits Manuales y Despliegue

### 4.1 Comandos de verificación local (PowerShell 5.1)
```powershell
pnpm exec vue-tsc --noEmit; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
pnpm lint; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
pnpm run db:verify; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
pnpm run seed:demo; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
pnpm run test:coverage; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
pnpm build; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
pnpm run test:e2e; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
pnpm run test:e2e:demo
```
- Confirmar explícitamente: **`>= 90 %`** de cobertura en todo código nuevo/modificado, **`< 1 %` CPD**, **`0` tests en `src/`**, **`12/12`** en `test:e2e` y **`2/2`** (`360×800` y `1024×768`) en `test:e2e:demo`.

### 4.2 Commits atómicos manuales sugeridos (dentro de `feat/release-demo-web`)
*(Ningún agente ejecuta `git commit` ni `git push` automáticamente. Opcionalmente, la Subfase 4.0 puede aislarse antes en una rama corta `fix/v121-variant-thumbnails` si se prefiere publicar `v1.2.1` por separado.)*

**Parche `v1.2.1` (Subfase 4.0 — primero):**
1. `fix(core): preservar y resolver imágenes propias de variantes sin heredar foto del padre [RF-03, RF-07]`
2. `fix(platform): agregar reintento, fallback Sanity y diagnóstico detallado en descarga de miniaturas [RNF-03]`
3. `fix(csv-sync): reportar producto/variante y motivo exacto de fallos en ThumbnailCacheCard [RF-03, RC-02]`
4. `fix(ui): mostrar miniaturas por variante y fallback remoto en inventario y formularios [RF-07]`
5. `test(thumbnails): cubrir imágenes de variantes, reintentos y diagnóstico de fallos [RNF-03]`
6. `chore(release): preparar parche v1.2.1 y versionCode 4 Android`

**Fase 4 Demo Web (Subfases 4.1 y 4.2 — después):**
7. `feat(database): agregar miniaturas SVG offline, catálogo híbrido web_sync y sesiones demo [RC-07]`
8. `chore(scripts): sincronizar seed-demo.mjs a migraciones v1..v3 y dataset curado [RC-07]`
9. `feat(platform): auto-sembrar perfil portafolio y agregar reinicio seguro de BD demo [RC-07, SEC-07]`
10. `feat(ui): agregar Reiniciar datos demo en Ajustes y CSV de prueba en Archivos [RC-07]`
11. `ci(pages): habilitar router hash opcional y workflow deploy-demo.yml para GitHub Pages`
12. `test(demo): cubrir semilla portafolio, reinicio demo y E2E ST-10 en GitHub Pages`
13. `docs: documentar enlace y recorrido de la Demo Web en README y CHANGELOG`

### 4.3 Flujo Git, tag `v1.2.1` y QA manual final en URL publicada
1. PR `feat/release-demo-web` → `develop` (**Squash and merge**; labels `.github/release.yml`: `fix`, `feat`, `ui/ux`, `ci`, `test`, `docs`).
2. PR `develop` → `main` (**Create a merge commit**; label `ignore-for-release`). Al fusionarse en `main`, **GitHub Actions dispara `deploy-demo.yml` automáticamente**.
3. Sincronizar `develop` y publicar el tag **`v1.2.1`** desde `main` (genera el `.apk` parcheado en `release.yml`):
   ```powershell
   git fetch origin; git checkout develop; git merge --ff-only origin/main; git push origin develop
   git checkout main; git pull origin main
   git tag -a v1.2.1 -m "Release v1.2.1"
   git push origin v1.2.1
   ```
4. **QA manual en `https://jose-pablo-martinez.github.io/lectorPobre-pos/`** (desktop + smartphone real):
   - Ventana de incógnito: aparece la guía rápida una sola vez y los **7 módulos** lucen poblados con miniaturas SVG nítidas.
   - Recarga `F5` estando en `/#/inventory`, `/#/sessions` y `/#/csv-sync` → siempre `200 OK`.
   - Descargar CSV de prueba → importarlo en Dry-Run → verificar cambios → **Ajustes → Reiniciar datos demo** → todo vuelve al estado inicial.
   - Verificar en DevTools: `sql-wasm.wasm` (`200 OK`, `application/wasm`), `0` errores de consola y `0` violaciones de CSP.
