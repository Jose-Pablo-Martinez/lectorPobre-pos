# Trampas Técnicas, Riesgos y Decisiones Descartadas — Mejoras `v1.2.0` (`lectorpobre-pos`)

> **Versión:** 1.0 · **Fecha:** 2026-12-26  
> **Línea base auditada:** `v1.1.0` (objetivo: `v1.2.0`, previo a Fase 4 — Demo Web de Portafolio)  
> **Documentos relacionados:** [`Subplan_v120_Mejoras_CSV_Imagenes_Onboarding.md`](implementationPlans/Subplan_v120_Mejoras_CSV_Imagenes_Onboarding.md) · [`GUIA_CSV_AGENTES_IA_SANITY_POS.md`](GUIA_CSV_AGENTES_IA_SANITY_POS.md) · [`Planificacion_BaseDatos_SQL_LectorPobre_POS.md`](Planificacion_BaseDatos_SQL_LectorPobre_POS.md) · [`AGENTS.md`](../AGENTS.md)  
> **Propósito:** Centralizar todas las trampas técnicas reales, bugs latentes detectados en el código actual, mitigaciones obligatorias y funcionalidades evaluadas que fueron descartadas con su justificación, para evitar regresiones durante la implementación de mejoras rumbo a `v1.2.0`.

---

## Tabla de Contenido

1. [Decisiones Descartadas y su Fundamento Técnico](#1-decisiones-descartadas-y-su-fundamento-técnico)
2. [Trampas en Actualización de Imágenes vía CSV (`set`)](#2-trampas-en-actualización-de-imágenes-vía-csv-set)
3. [Trampas en Descarga Automática de Miniaturas a Local (`RNF-03`)](#3-trampas-en-descarga-automática-de-miniaturas-a-local-rnf-03)
4. [Trampas en Actualización de Categorías, Subcategorías y Metadatos en Modo `set`](#4-trampas-en-actualización-de-categorías-subcategorías-y-metadatos-en-modo-set)
5. [Trampas del Tutorial / Guía Rápida de Primera Apertura](#5-trampas-del-tutorial--guía-rápida-de-primera-apertura)
6. [Trampas de la Fase 4 — Modo Demo Web y Semilla de Portafolio](#6-trampas-de-la-fase-4--modo-demo-web-y-semilla-de-portafolio)
7. [Invariantes Transversales de Calidad y Seguridad](#7-invariantes-transversales-de-calidad-y-seguridad)

---

## 1. Decisiones Descartadas y su Fundamento Técnico

### 1.1 Generador de QR para compartir tickets al cliente — **DESCARTADO**

Aunque generar un QR SVG/PNG de forma local en el POS es técnicamente sencillo, **ninguna** opción de codificación resuelve bien la experiencia de usuario en un bazar sin introducir complejidad externa desproporcionada:

| Alternativa evaluada | Por qué NO conviene / Problema real |
|---|---|
| **QR con texto plano del ticket** | Las cámaras nativas de iOS ofrecen buscar el texto en la web o copiarlo crudo; Android (Google Lens) muestra un bloque de texto sin formato. No descarga ni guarda un comprobante presentable. Además, al superar ~350–450 caracteres el QR se vuelve muy denso y cuesta escanearlo con poca luz. |
| **QR con `data:text/html` o `data:application/pdf`** | Bloqueado por seguridad en los escáneres nativos de iOS y Android. No es viable. |
| **QR con URL a visor estático (`https://.../ticket#<payload>`)** | Aunque permite generación offline en el POS sin backend ni base de datos, **obliga a modificar `lectorPobre-catalog`** (o mantener un micrositio separado y versionar el formato del payload), **depende de que el cliente tenga datos móviles** (en eventos como Tsunami o FILEY la red suele saturarse), y limita el tamaño de tickets largos (10+ artículos con promociones). |

- **Decisión:** Se **descarta** del subplan `v1.2.0`. Se mantiene el flujo existente **Compartir PDF** en `CheckoutSheet.vue` y `TicketDetailModal.vue` vía hoja nativa `Share` (WhatsApp, **Google Quick Share**, correo o Telegram).
- **Nota operativa sobre Google Quick Share:** El uso de Quick Share (transferencia cercana / QR de Google) delega la compartición al sistema Android y puede requerir conectividad/servicios de Google en el dispositivo del POS según la configuración del equipo.

### 1.2 Exportación de imágenes `POS → Web` vía CSV `P6.5-C` — **DESCARTADO TOTALMENTE**

Se verificó si al exportar el CSV desde el POS (`P6.5-C`) hacia el futuro Panel Web sería factible incluir o enviar automáticamente las imágenes locales de los productos. **No es factible** por cuatro razones técnicas duras:

1. **Tope estricto del contrato CSV (`csvCodec.ts`):** El archivo `P6.5-C` es texto plano UTF-8 con límite `CSV_MAX_BYTES = 1_048_576` (1 MiB) y **9 columnas canónicas fijas** (`sanity_id,variant_key,sku,slug,stock,precio,activo,updated_at,motivo`).
2. **Rutas privadas inaccesibles desde la web:** Las fotos guardadas localmente en Android viven en el sandbox privado del `.apk` (`file:///data/user/0/com.lectorpobre.pos/files/images/...`). Un servidor o navegador web no puede leer esa ruta local.
3. **Incrustación Base64 inviable:** Una miniatura JPEG de `240×240 px` pesa ~15–20 KB (~20–27 KB en Base64). Con solo **~35–45 productos** se agotaría el límite de 1 MiB del CSV.
4. **Calidad insuficiente y violación de fuente única de verdad:** El POS reduce imágenes a `240×240 px` para ahorrar RAM/almacenamiento (`RNF-02`, `RNF-03`). La tienda web necesita fotografías en alta resolución, galería, *hotspot* y *crop*. **Sanity Production** sigue siendo la única fuente de verdad comercial de medios.

- **Decisión:** El flujo de imágenes es estrictamente **unidireccional: `Sanity/Web → POS`**. Las fotos subidas manualmente a productos `pos_only` permanecen exclusivamente en el dispositivo local.

---

## 2. Trampas en Actualización de Imágenes vía CSV (`set`)

Estos problemas existen actualmente en el código base `v1.1.0` y explican por qué cambiar una imagen en Sanity **no se refleja** en el POS al reimportar el CSV:

| # | Trampa / Bug latente | Dónde ocurre hoy | Mitigación obligatoria |
|---|---|---|---|
| **2.1** | **El Dry-Run ignora cambios de imagen.** `hasExistingVariantChanged()` solo compara `stock`, `priceCents`, `name`, `variantLabel` e `isActive`. Si solo cambió `imagen_url` o `imagen_variante_url`, la fila queda como `'unchanged'` y el ejecutor la omite. | `src/core/services/csvSetImportPlanner.ts` (`hasExistingVariantChanged`) y `src/database/repositories/syncSetExecutor.ts` | Comparar URLs normalizadas del padre y de la variante dentro de `hasExistingVariantChanged()`. Cuando solo cambie la imagen, marcar la fila como `'update'` con mensaje explícito (*"Se actualizará imagen."*). |
| **2.2** | **`COALESCE` impide limpiar `pv.remote_image_url`.** Al ejecutar `remote_image_url = COALESCE(?, remote_image_url)`, si una variante antes tenía foto propia y en Sanity se eliminó para volver a heredar la del padre (`imagen_variante_url` vacía), SQLite conserva para siempre la URL vieja de la variante. | `src/database/repositories/syncSetExecutor.ts` (`applyVariantUpdateRow`) | Distinguir **columna ausente** (no tocar) vs. **columna presente** (asignar explícitamente `NULL` cuando `variantRemoteUrl` viene vacía o coincide con la del padre, permitiendo heredar de `products`). |
| **2.3** | **`local_image_path` eclipsa la nueva `remote_image_url`.** La UI prioriza `localImagePath` sobre `remoteImageUrl`. Si cambia la URL remota pero `local_image_path` sigue apuntando a la miniatura vieja, el operador nunca ve la imagen actualizada. | `src/shared/components/ProductSelectorCard.vue`, `src/shared/components/VariantQuickPickerModal.vue`, `src/modules/inventory/components/InventoryProductCard.vue` y `syncSetExecutor.ts` | Cuando cambie `remote_image_url` (padre o variante) en el CSV, invalidar `local_image_path` a `NULL` si apuntaba a una miniatura cacheada (`thumbnails/`) y encolar la descarga de la nueva miniatura. |
| **2.4** | **Falsos positivos por parámetros de query.** Si un exportador envía `https://cdn.sanity.io/images/.../abc.png?w=400` y otro envía `...?w=240&h=240&fit=max&fm=jpg&q=82`, la comparación literal marca todo el catálogo como modificado aunque el asset sea idéntico. | `src/core/services/csvSetImportPlanner.ts` | Normalizar URLs de `cdn.sanity.io` (comparando la URL base sin query o imponiendo un query canónico único `?w=240&h=240&fit=max&fm=jpg&q=82`) en `src/core/services/` antes de comparar. |
| **2.5** | **Colisión con fotos manuales locales (`images/`).** Si el operador eligió una foto desde su galería en un producto `web_sync`, `CapacitorFileTransferAdapter.pickImageFile()` la guarda en `images/`, mientras que `cacheThumbnail()` usa `thumbnails/`. | `src/platform/capacitor/CapacitorFileTransferAdapter.ts` y `syncSetExecutor.ts` | Definir una regla clara en `syncSetExecutor.ts` / Dry-Run: al actualizar `remote_image_url`, **reemplazar únicamente** rutas cacheadas (`thumbnails/`) o `NULL`, y advertir/decidir explícitamente antes de sobrescribir una foto manual local en `images/`. |

---

## 3. Trampas en Descarga Automática de Miniaturas a Local (`RNF-03`)

`cacheThumbnail()` ya está declarado en `IFileTransferAdapter.ts` e implementado en `CapacitorFileTransferAdapter.ts` y `WebFileTransferAdapter.ts`, pero **ningún archivo de `src/` lo invoca todavía** en `v1.1.0`. Al conectarlo, se deben evitar estas 6 trampas:

1. **Nunca descargar imágenes dentro de la transacción SQLite (`BEGIN IMMEDIATE`):**
   - *Riesgo:* Bloquearía la BD durante segundos o minutos, rompería el rendimiento `PT-01` (`< 500 ms` por importación CSV) y haría fallar la importación en modo avión.
   - *Mitigación:* La fase de descarga corre **post-commit**, no bloqueante, con cola de concurrencia acotada (`3` descargas en paralelo), timeout por petición (`8 s`) y tolerancia total a fallos de red (reportando *"X descargadas, Y pendientes"*).
2. **Explosión de RAM y consumo de datos móviles (`RNF-02 <= 150 MB`):**
   - *Riesgo:* Si el CSV trae URLs originales de Sanity (3–5 MB por foto), descargar 300 imágenes consumirá >1 GB de datos y disparará picos de RAM al decodificar con `createImageBitmap` / `<canvas>`.
   - *Mitigación:* Para URLs `https://cdn.sanity.io/`, anexar o normalizar **siempre** `?w=240&h=240&fit=max&fm=jpg&q=82` antes de invocar `fetchBinaryBytes()`.
3. **Bug latente de caché obsoleta en `CapacitorFileTransferAdapter.cacheThumbnail()`:**
   - *Riesgo:* Actualmente ejecuta `stat()` sobre `thumbnails/<safeKey>.jpg` y, si el archivo existe, devuelve esa ruta **sin comprobar si cambió `remoteUrl`**.
   - *Mitigación:* Incluir un hash corto determinista de la URL normalizada en el `cacheKey` (p. ej. `parent_<productId>_<hash8>`) y eliminar el archivo anterior (`deleteLocalFile`) al actualizar `local_image_path` en SQLite.
4. **Trampa de Base64 en runtime Web (`WebFileTransferAdapter.cacheThumbnail()`):**
   - *Riesgo:* En Web, `cacheThumbnail()` devuelve `data:image/jpeg;base64,...` y solo lo guarda en un `Map` en memoria. Si se persistiera ese `data:` URI en `products.local_image_path` dentro de `sql.js`, inflaría la base de datos violando la regla de cero BLOBs en SQLite.
   - *Mitigación:* En Web, no persistir `data:` en SQLite; guardar blobs en `indexedDbBlobStore` (con clave `lp-thumb:<hash>`) o dejar `local_image_path = NULL` y usar `remote_image_url` cuando haya red.
5. **Rutas rotas tras restaurar un respaldo `.db` en otro dispositivo:**
   - *Riesgo:* El archivo `lectorpobre-pos-backup-YYYYMMDD-HHmm.db` respalda únicamente SQLite; **no incluye** la carpeta `thumbnails/`. Al restaurarlo en otro teléfono o tableta, `local_image_path` apunta a un archivo inexistente y `CachedThumbnail.vue` muestra el ícono `<Package>` aunque sí exista `remote_image_url` y conectividad.
   - *Mitigación:* Agregar soporte `fallbackSrc` (apuntando a `remoteImageUrl`) en `CachedThumbnail.vue` cuando falla la carga de `localImagePath`, y ofrecer una acción manual **"Sincronizar miniaturas pendientes"** en `CsvSyncView.vue` (útil también cuando el CSV se importó sin conexión).
6. **Protocolo HTTPS y CORS:**
   - *Restricción real:* `fetchBinaryBytes()` en `src/platform/browserMediaHelpers.ts` rechaza cualquier protocolo distinto de `https:` (y `AndroidManifest.xml` tiene `usesCleartextTraffic="false"`). `cdn.sanity.io` envía `Access-Control-Allow-Origin: *`, por lo que funciona en Web y Android WebView; si el CSV incluye otro dominio sin CORS, el fallo debe devolver `null` silenciosamente sin abortar la sincronización.

---

## 4. Trampas en Actualización de Categorías, Subcategorías y Metadatos en Modo `set`

En `v1.1.0`, `syncTaxonomyOps.ts` únicamente asigna `category_id`, `product_subcategories` y `product_keywords` al **crear un producto nuevo** (`create_web_sync`). Al habilitar la actualización de estos campos en productos existentes, deben cuidarse estas 7 trampas:

1. **Sobrescritura destructiva a `'General'`:**
   - Hoy `resolveOrCreateCategoryId()` usa `'General'` cuando `rawCategoryName` llega vacío. En un **`UPDATE`**, jamás se debe mover un producto existente a `'General'` por venir la celda vacía o sin columna.
2. **Distinguir estrictamente *columna ausente* vs. *celda vacía*:**
   - **Cabecera ausente en el CSV:** conservar intactos los valores locales de `category_id`, `product_subcategories` o `product_keywords`.
   - **Cabecera `categoria` presente pero celda vacía:** conservar la categoría actual del producto (o marcar advertencia/error en Dry-Run; nunca reemplazar con `'General'`).
   - **Cabecera `subcategorias` presente pero celda vacía (modo `set`):** interpretar como *"este producto ya no tiene subcategorías en Sanity"* y limpiar `product_subcategories` mostrándolo explícitamente en el Dry-Run. Mismo criterio para `palabras_clave`.
3. **Renombrar categorías en Sanity rompe silenciosamente Promociones locales (`RF-32`–`RF-34`):**
   - El CSV enlaza categorías por **nombre/slug**, no por `categories.sanity_id`. Si en Sanity se renombra `"Pines"` a `"Pines metálicos"`, la importación crea una categoría nueva y mueve los productos ahí.
   - `promotion_targets` tiene `FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE CASCADE` (y lo mismo para `subcategory_id`). **Prohibido auto-eliminar categorías o subcategorías vacías** durante la importación CSV: se perderían silenciosamente las reglas promocionales. El Dry-Run debe advertir si algún cambio de categoría involucra una categoría usada por promociones activas o simplemente conservar las categorías vacías.
4. **Orden obligatorio frente a los triggers 3FN (`001_initial_schema.sql` y `003_subcategory_unique_per_category.sql`):**
   - `trg_cleanup_subcategories_on_category_change` borra `product_subcategories` que ya no pertenecen a la nueva categoría al cambiar `products.category_id`.
   - `trg_validate_product_subcategory_parent` aborta con `SUBCATEGORY_CATEGORY_MISMATCH` si se intenta insertar una subcategoría cuya `category_id` no coincide con la del producto.
   - *Regla:* Ejecutar siempre **`UPDATE products SET category_id = ?`** **antes** de resolver/crear las subcategorías bajo esa nueva `category_id` e insertar en `product_subcategories`.
5. **Bug de `products.is_active` en productos multi-variante:**
   - En `syncSetExecutor.ts`, `updatedParents` actualiza `products.is_active` usando **solo la primera variante** evaluada del producto. Si la fila 1 tiene `activo = false` y la fila 2 tiene `activo = true`, el padre queda con `is_active = 0` ocultando la variante activa.
   - *Regla:* En modo `set`, el producto padre debe quedar `is_active = 1` si **al menos una** de sus variantes procesadas en el lote tiene `isActive = true` (o conservar coherencia con el conjunto completo del padre).
6. **Inconsistencias entre filas del mismo `sanity_id`:**
   - Un archivo editado a mano puede asignar `"Llaveros"` a la variante 1 y `"Stickers"` a la variante 2 del mismo `sanity_id` (o distinto `nombre` / `imagen_url`).
   - *Regla:* El planificador Dry-Run (`csvSetImportPlanner.ts`) debe detectar divergencias de metadatos a nivel de producto padre dentro del mismo CSV y reportar error claro en las filas conflictivas.
7. **Trampas del formato CSV heredadas de la consulta GROQ anterior (`Planificacion_BaseDatos_SQL_LectorPobre_POS.md` §7.1):**
   - La consulta GROQ documentada originalmente proyectaba **18 columnas** (`sanity_rev`, `sanity_updated_at`, `categoria_slug`), chocando con `CSV_MAX_COLUMNS = 15` (`CSV_LIMIT_EXCEEDED`).
   - Proyectaba `subcategorias[]->slug.current` en lugar de `->nombre`, generando nombres técnicos en minúsculas con guiones en la UI.
   - `parseBooleanCell()` (`csvRowParsers.ts`) solo reconoce `true`, `1`, `si`, `sí` (un `"yes"` se interpreta como `false`).
   - `parseMxnInputToCents()` (`money.ts`) elimina todas las comas antes de validar (una coma decimal `"45,50"` se convierte erróneamente en `455000` centavos = `\$4,550.00`).
   - Ver la referencia completa y la consulta GROQ corregida en [`GUIA_CSV_AGENTES_IA_SANITY_POS.md`](GUIA_CSV_AGENTES_IA_SANITY_POS.md).

---

## 5. Trampas del Tutorial / Guía Rápida de Primera Apertura

1. **Por qué NO usar tours tipo *spotlight / coachmarks* sobre el DOM (`driver.js`, `shepherd.js`):**
   - La app tiene **3 layouts adaptativos** distintos: celular vertical (`360×800 px`, donde Aliados, Archivos y Ajustes están ocultos tras el botón `Menú`), celular horizontal (`AppNavDrawer`) y tableta XPPen (`768–1279 px`, *Navigation Rail* + *Split View*).
   - Además, los modales usan `<dialog>` nativo con `useModalStack` y Android aplica safe areas `SystemBars`. Anclar globos flotantes a selectores DOM es frágil ante estados vacíos (sin productos o sin sesión) y se rompe en cada rediseño.
   - *Mitigación:* Usar un **modal/sheet autocontenido por pasos** reutilizando `BottomSheet.vue`, con navegación no lineal (chips/índice táctil `>= 48 px` para saltar libremente entre pasos).
2. **Por qué NO guardar el estado en SQLite (`app_settings`):**
   - El POS gestiona **dos bases físicas separadas** (`lectorpobre.db` y `lectorpobre_demo.db`) y permite restaurar respaldos `.db` externos. Si la preferencia viviera en SQLite, cambiar a Modo Demo o restaurar un respaldo volvería a mostrar el tutorial innecesariamente.
   - *Mitigación:* Persistir en **`IPreferencesAdapter`** (`@capacitor/preferences` en Android / `localStorage` en Web). Este almacenamiento sobrevive a cambios entre `prod` y `demo`, restauraciones `.db` y **actualizaciones del `.apk` firmadas con la misma `.keystore`**. (Solo se borra si el usuario desinstala la app o borra datos del sistema).
3. **Separar *"ya vista esta versión"* de *"desactivada permanentemente"*:**
   - Un único booleano impide distinguir ambos requisitos.
   - *Mitigación:* Usar **dos claves independientes** en `IPreferencesAdapter`:
     - `onboarding_seen_version` (string de versión, ej. `'1'`): registra la última versión de la guía vista/omitida. Permite reabrirla automáticamente **solo** en primera instalación o cuando una actualización incremente `CURRENT_ONBOARDING_GUIDE_VERSION`.
     - `onboarding_disabled` (`'true'` | `'false'`): preferencia explícita del usuario desde la guía o desde **Ajustes**. Si vale `'true'`, la guía **nunca** se abre sola, **ni siquiera tras futuras actualizaciones de la app**, aunque sigue disponible manualmente mediante el botón **"Abrir guía rápida"**.
4. **Bloqueo de pruebas E2E Playwright existentes (`ST-01`..`ST-08`):**
   - En Playwright, cada prueba arranca con almacenamiento limpio. Si el modal de bienvenida abre automáticamente cuando no hay claves en `localStorage`, interceptará y hará fallar los 8 specs existentes.
   - *Mitigación:* En `tests/e2e/pages/AppShellPage.ts` (`gotoSeededApp()`), pre-establecer `lectorpobre:onboarding_seen_version` mediante `page.addInitScript(...)` para los flujos operativos `ST-01`..`ST-08`, y crear un **spec E2E dedicado** sin esa pre-configuración para probar la apertura automática, salto entre pasos, omisión, desactivación y reapertura desde Ajustes.
5. **Guarda de navegación en `SettingsView.vue` (`onBeforeRouteLeave`):**
   - Ajustes bloquea salir si `dirtyBySection` tiene cambios sin guardar. Tanto el botón **"Abrir guía rápida"** como el switch **"Mostrar guía al actualizar o iniciar por primera vez"** en `GeneralAppearanceCard.vue` deben persistir de inmediato en `IPreferencesAdapter` **sin** ensuciar `dirtyBySection` (igual que el selector de tema Claro/Oscuro/Sistema).
6. **Fricción con la navegación a módulo desde la guía:**
   - Si un paso ofrece *"Ir a este módulo"*, debe cerrar el `<dialog>` de la guía antes de invocar `router.push(...)` para no dejar un overlay colgado en `useModalStack`.

---

## 6. Trampas de la Fase 4 — Modo Demo Web y Semilla de Portafolio

Estos problemas existen en el código actual (`v1.1.0`) y afectarían la primera impresión en portafolio si no se corrigen al ejecutar el Bloque II ([`Subplan_v120_Mejoras_CSV_Imagenes_Onboarding.md`](implementationPlans/Subplan_v120_Mejoras_CSV_Imagenes_Onboarding.md) §4):

1. **Auto-siembra ligada solo a `?seed=demo` (`src/platform/index.ts`):**
   - *Riesgo:* Hoy `shouldRunWebDemoSeed()` exige `?seed=demo` en la URL. Si se despliega con `VITE_FORCE_DEMO_MODE=true` sin ese parámetro, el visitante abre la app con la base `lectorpobre_demo.db` completamente vacía.
   - *Mitigación:* Ejecutar `seedDemoDatabase()` de forma idempotente en `bootstrapPlatformAppServices()` siempre que `dbMode === 'demo'`.
2. **Catálogo demo sin productos `web_sync` ni miniaturas (`src/database/demoSeed.ts`):**
   - *Riesgo:* Los 8 productos ficticios actuales son todos `pos_only` (por lo que **Exportar CSV `P6.5-C`** devuelve `0` filas) y tienen `local_image_path = NULL` (el selector visual se llena de íconos `<Package>` grises).
   - *Mitigación:* Marcar 5 productos como `web_sync` con `sanityId` ficticio (`demo-san-01`..`demo-san-05`), mantener 3 como `pos_only`, y asignar miniaturas SVG sintéticas 100 % offline (`< 2 KB` c/u).
3. **Módulos Cortes y Archivos vacíos en la demo (`src/database/demoSeed.ts`):**
   - *Riesgo:* El sembrador actual crea productos, promociones y aliados, pero **cero** sesiones, tickets, cortes archivados o registros `sync_logs`.
   - *Mitigación:* Agregar `demoSessionSeed.ts` (1 sesión archivada cerrada con corte/arqueo + 1 sesión activa con borrador abierto + 1 registro `sync_logs`), ejecutado secuencialmente para no anidar transacciones `BEGIN IMMEDIATE`.
4. **Desfase de `scripts/seed-demo.mjs` frente a las migraciones `002` y `003`:**
   - *Riesgo:* El script CLI solo ejecuta `001_initial_schema.sql` y fija `PRAGMA user_version = 1`, dejando fuera `002_session_types_and_ticket_seq.sql` y `003_subcategory_unique_per_category.sql`.
   - *Mitigación:* Aplicar las 3 migraciones en orden (`user_version = 3`) y replicar el dataset curado completo antes de correr `PRAGMA integrity_check`.
5. **Rewrites SPA interceptando `/wasm/sql-wasm.wasm` y CSP:**
   - *Riesgo:* Una regla genérica `/* -> /index.html` en Vercel o GitHub Pages devuelve HTML al pedir `/wasm/sql-wasm.wasm` y rompe el arranque de `sql.js`. Asimismo, quitar `'wasm-unsafe-eval'` de la CSP en `vite.config.ts` impide compilar WASM.
   - *Mitigación:* Excluir `/wasm/(.*)` y `/assets/(.*)` de los rewrites SPA, parametrizar `VITE_BASE_PATH` para subrutas de GitHub Pages y verificar MIME `application/wasm` + `0` errores CSP en `ST-10`.
6. **Datos alterados por visitantes y privacidad (`SEC-01`, `SEC-07`):**
   - *Riesgo:* Un visitante que borre todo o agote el stock deja su copia local de IndexedDB vacía; además, ninguna semilla ni captura de portafolio puede contener datos reales del estudio.
   - *Mitigación:* Incluir el botón **"Reiniciar datos demo"** (con `ConfirmModal`) en `DemoDiagnosticsCard.vue`, botón **"Descargar CSV de prueba"** en `/csv-sync` (solo Modo Demo) y auditar `dist/` para garantizar cero datos reales (`SEC-01`, `SEC-07`).

---

## 7. Invariantes Transversales de Calidad y Seguridad

Al implementar cualquier punto del subplan asociado, mantener intactos estos invariantes de [`AGENTS.md`](../AGENTS.md):

- **Frontera hexagonal (`RNF-10`):** `src/core/` sin imports de Vue, Pinia, DOM ni plugins nativos; `@capacitor/*` exclusivamente en `src/platform/`.
- **Seguridad CSV y XSS (`SEC-04`, `SEC-05`):** prohibido `v-html`; escapar/neutralizar celdas peligrosas (`=`, `+`, `-`, `@`, `\t`, `\r`) en exportación; `fetchBinaryBytes()` solo `https:`.
- **Calidad y cobertura:** `>= 90 %` de cobertura en todo archivo nuevo o modificado (`pnpm run test:coverage`), duplicación `< 1 %` (CPD), cero tests dentro de `src/` y cero mocks sobre partes críticas (`better-sqlite3` real sobre migraciones `001`..`003`).
- **Rendimiento (`PT-01`, `RNF-02`):** importación CSV ACID `< 500 ms` (descarga de imágenes siempre fuera de transacción), RAM `<= 150 MB`.
- **UI/UX Mobile-First + Tabletas XPPen (`RC-01`..`RC-03`):** targets `>= 48×48 px`, safe areas Android, cero emojis (solo `@lucide/vue`), contraste WCAG 2.2 AA Claro/Oscuro.
