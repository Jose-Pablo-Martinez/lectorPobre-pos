# Subplan de Implementación — Mejoras `v1.2.0` y Fase 4 (Modo Demo Web de Portafolio)

> **Versión:** 2.0 · **Fecha:** 2026-12-26  
> **Línea base:** `v1.1.0` (`versionCode 2`) · **Bloque I (release APK):** **`v1.2.0`** (`versionCode 3`) · **Bloque II (último hito):** **Fase 4 — Modo Demo Web de Portafolio (`sql.js`)**  
> **Documento padre:** [`planImplementacion_LectorPobre_POS.md`](../planImplementacion_LectorPobre_POS.md)  
> **Documentos complementarios obligatorios:** [`TRAMPAS_Y_RIESGOS_MEJORAS_V1_2.md`](../TRAMPAS_Y_RIESGOS_MEJORAS_V1_2.md) · [`GUIA_CSV_AGENTES_IA_SANITY_POS.md`](../GUIA_CSV_AGENTES_IA_SANITY_POS.md) · [`AGENTS.md`](../../AGENTS.md) · [`ERS_LectorPobre_POS.md`](../ERS_LectorPobre_POS.md) · [`Planificacion_BaseDatos_SQL_LectorPobre_POS.md`](../Planificacion_BaseDatos_SQL_LectorPobre_POS.md) · [`.agents/skills/pos-ui-ux-quality/SKILL.md`](../../.agents/skills/pos-ui-ux-quality/SKILL.md) · [`.agents/skills/unslop/SKILL.md`](../../.agents/skills/unslop/SKILL.md) · [`.agents/skills/phase-preview-qa/SKILL.md`](../../.agents/skills/phase-preview-qa/SKILL.md) · [`.agents/skills/check-pr/SKILL.md`](../../.agents/skills/check-pr/SKILL.md) · [`.agents/skills/pr-release-guide/SKILL.md`](../../.agents/skills/pr-release-guide/SKILL.md)

---

## 1. Objetivo y Alcance Estricto

Este subplan organiza paso a paso **dos bloques secuenciales**:
- **Bloque I (`v1.2.0` — Ramas `A` a `D`):** cierra brechas reales de sincronización `Sanity/Web → POS`, descarga local automática de miniaturas offline-first y guía rápida de primera apertura, consolidando el release Android **`v1.2.0`**.
- **Bloque II (`Fase 4` — Ramas `E` y `F`, último hito):** deja 100 % listo y publicable el **Modo Demo Web de Portafolio** (`sql.js` en navegador), con una semilla de prueba curada y realista que luce los 7 módulos llenos desde el primer segundo, reinicio de demo en 1 toque y despliegue estático.

### 1.1 Bloque I — Qué SÍ entra en `v1.2.0` (Ramas `A`–`D`)
1. **Actualización de imágenes desde Sanity vía CSV aunque no haya otro cambio** (detección en Dry-Run, normalización de URLs de `cdn.sanity.io`, limpieza de `pv.remote_image_url` al heredar del padre e invalidación de caché obsoleta).
2. **Actualización de categorías, subcategorías y palabras clave en modo `set`** (distinguiendo columna ausente vs. celda vacía, respetando triggers 3FN sin borrar categorías usadas por promociones, corrigiendo `products.is_active` multi-variante y validando consistencia por `sanity_id`).
3. **Descarga y caché local automática post-commit de miniaturas (`<= 240×240 px`)** (cola no bloqueante con concurrencia acotada, timeout, hash de URL en `cacheKey`, almacenamiento Web seguro sin inflar `sql.js`, `fallbackSrc` en `CachedThumbnail.vue` y botón manual *"Descargar miniaturas"*).
4. **Guía rápida inicial por pasos (Onboarding)** (modal autocontenido sobre `BottomSheet.vue`, navegación no lineal por pasos para saltar libremente, omitible, re-abrible y desactivable permanentemente en Ajustes mediante 2 claves persistentes en `IPreferencesAdapter`).

### 1.2 Bloque II — Qué SÍ entra en Fase 4: Modo Demo Web de Portafolio (Ramas `E`–`F`, último)
1. **Miniaturas SVG sintéticas 100 % offline** (`< 2 KB` c/u) con estética *Taller Urbano Neo-Pop* para que el selector visual (`RF-07`) muestre productos ilustrativos reales sin red ni íconos grises.
2. **Semilla curada híbrida (`web_sync` + `pos_only`)** sobre el catálogo demo existente (`src/database/demoSeed.ts`), habilitando filas exportables reales en **Exportar CSV `P6.5-C`**.
3. **Sembrador de sesiones, tickets, corte archivado, borrador activo y `sync_logs`** (`src/database/demoSessionSeed.ts`) para que los módulos **Punto de venta**, **Cortes** y **Archivos** estén poblados desde la primera visita.
4. **Sincronización de `scripts/seed-demo.mjs` a esquema `v3`** (`001` + `002` + `003`, `PRAGMA user_version = 3`, corrigiendo el desfase actual en `v1`).
5. **Auto-siembra automática con `VITE_FORCE_DEMO_MODE=true`** (sin depender de `?seed=demo`), botón **"Reiniciar datos demo"** con `ConfirmModal` y descarga de **"CSV de prueba"** en Modo Demo para probar el flujo Dry-Run en 2 clics.
6. **Configuración de despliegue estático** (`VITE_BASE_PATH` en `vite.config.ts`, `vercel.json` / opción GitHub Pages), suite E2E `ST-10`, auditoría `SEC-01`/`SEC-07` y actualización de `README.md`.

### 1.3 Qué NO entra (Descartado / Fuera de alcance)
- **QR para compartir tickets al cliente:** **Descartado** (se mantiene **Compartir PDF** vía hoja nativa `Share`, incluyendo Quick Share / WhatsApp; ver §1.1 de [`TRAMPAS_Y_RIESGOS_MEJORAS_V1_2.md`](../TRAMPAS_Y_RIESGOS_MEJORAS_V1_2.md)).
- **Exportación de imágenes `POS → Web` vía CSV `P6.5-C`:** **Descartado totalmente** (inviable por tope de `1 MiB`, sandbox privado Android y resolución `240×240 px`; ver §1.2 de [`TRAMPAS_Y_RIESGOS_MEJORAS_V1_2.md`](../TRAMPAS_Y_RIESGOS_MEJORAS_V1_2.md)).
- Todo lo prohibido en [`AGENTS.md`](../../AGENTS.md) §1 (login/roles, impresión térmica, pasarelas bancarias, `quality_grade`, SDK directo de Sanity, buscador libre en ticket, Tauri).

---

## 2. Mapa Completo de Ramas Cortas hacia `develop` (Squash Merge)

Todas las ramas deben crearse **desde `develop` actualizado** (nunca desde `main`) y fusionarse en orden con **Squash and merge**:

| Bloque | Subfase | Nombre sugerido de rama | Alcance cohesivo | Pruebas clave | QA usuario (`phase-preview-qa`) | Labels `.github/release.yml` |
|---|---|---|---|---|---|---|
| **I (`v1.2.0`)** | **`A`** | `feat/csv-set-taxonomy-images-sync` | Detección/actualización de imágenes, categorías, subcategorías, palabras clave e `is_active` multi-variante en modo `set` (núcleo puro + SQLite 3FN + Dry-Run UI) | `tests/unit/csv/*`, `tests/integration/sync*.spec.ts`, `tests/unit/modules/csv-sync*` (`>= 90 %`) | **Web rápida obligatoria** (`360×800` + `1024×768`, Claro/Oscuro) importando CSV real de prueba | `feat`, `testing` |
| **I (`v1.2.0`)** | **`B`** | `feat/csv-auto-thumbnail-cache` | Normalización Sanity CDN `?w=240`, hash de URL en `cacheKey`, cola post-commit no bloqueante, `fallbackSrc` en `CachedThumbnail.vue`, Web IndexedDB sin BLOBs y botón *"Descargar miniaturas"* | `tests/unit/platform/*`, `tests/unit/shared/CachedThumbnail.spec.ts`, `tests/unit/modules/csv-sync*` (`>= 90 %`) | **Web + Android real obligatorio** (descarga en red + verificación en **Modo Avión** + restauración `.db`) | `feat`, `perf`, `ui/ux` |
| **I (`v1.2.0`)** | **`C`** | `feat/onboarding-quick-guide` | Datos declarativos de 8 pasos, `useOnboardingGuide` (`onboarding_seen_version` + `onboarding_disabled`), `OnboardingGuideModal.vue` saltable, integración en `App.vue` y `GeneralAppearanceCard.vue` / `SettingsView.vue`, ajuste en `AppShellPage.ts` | `tests/unit/shared/*` (guía + preferencias + accesibilidad) (`>= 90 %`) | **Web rápida obligatoria** (`360×800` + `1024×768` + horizontal, Claro/Oscuro) · Android recomendado | `feat`, `ui/ux`, `a11y` |
| **I (`v1.2.0`)** | **`D`** | `test/v120-e2e-uat-release` | Ampliación `ST-04` + nuevo spec E2E `ST-09` de guía rápida (`360×800` y `1024×768`), docs normativos (`ERS`, `Planificacion_BaseDatos`, `CHANGELOG.md`), bump `1.2.0` + `versionCode 3`, UAT físico y release `.apk` **`v1.2.0`** | Playwright `ST-01..09` + Quality Gate completo | **Android + XPPen en Modo Avión real** + actualización sobre `v1.1.0` | `test`, `docs`, `ci` |
| **II (Fase 4)** | **`E`** | `feat/phase4-demo-seed-and-reset` | Miniaturas SVG offline, catálogo demo híbrido `web_sync`/`pos_only`, `demoSessionSeed.ts`, `sync_logs` demo, sync `scripts/seed-demo.mjs` a `v3`, auto-siembra con `VITE_FORCE_DEMO_MODE=true`, botón *"Reiniciar datos demo"* y descarga de CSV de prueba | `tests/integration/demoSeed.spec.ts`, `tests/unit/platform/*`, `tests/unit/modules/settings*` (`>= 90 %`) | **Web rápida obligatoria** (arranque limpio sin `?seed=demo`, recorrer los 7 módulos, reiniciar demo) | `feat`, `ui/ux`, `testing` |
| **II (Fase 4)** | **`F`** | `chore/phase4-web-demo-deploy` | `VITE_BASE_PATH` en `vite.config.ts`, `vercel.json` / workflow opcional GitHub Pages, `st10-web-demo-portfolio.spec.ts`, auditoría `SEC-01`/`SEC-07`, `README.md` y publicación web de portafolio | Playwright `ST-10` (`360×800` y `1024×768`) contra build `VITE_FORCE_DEMO_MODE=true` | **Web en URL desplegada** (desktop + móvil real + offline tras 1.ª carga) | `ci`, `chore`, `docs`, `test` |

> **Regla de commits:** Ningún agente ejecuta `git commit` ni `git push`. Al cerrar cada rama, se entregan los comandos exactos `git add` / `git commit` divididos en commits atómicos en español (Conventional Commits) para revisión y ejecución manual.

---

## 3. Bloque I — Detalle Paso a Paso para Consolidar `v1.2.0` (Ramas `A`–`D`)

### 3.1 Rama `A` — `feat/csv-set-taxonomy-images-sync`

**Trampas que mitiga:** §2.1, §2.2, §2.3 (invalidación SQL), §2.4, §2.5, §4.1–§4.7 de [`TRAMPAS_Y_RIESGOS_MEJORAS_V1_2.md`](../TRAMPAS_Y_RIESGOS_MEJORAS_V1_2.md).

#### Pasos de implementación
- **Paso A.1 — Normalización pura de URLs de imagen (`src/core/services/imageUrl.ts`, nuevo):**
  - Implementar `normalizeSanityImageUrl(rawUrl: string | null | undefined): string | null`: valida protocolo `https:`, elimina query params arbitrarios cuando el host es `cdn.sanity.io` y anexa `?w=240&h=240&fit=max&fm=jpg&q=82`.
  - Implementar `areImageUrlsEquivalent(left, right)` comparando URLs normalizadas (evita falsos positivos en Dry-Run por cambios de query params).
  - Respetar frontera hexagonal (`RNF-10`): cero imports de DOM, Vue o Capacitor.
- **Paso A.2 — Extensión de contratos y planificador Dry-Run (`src/core/`):**
  - `src/core/domain/csv.ts`: añadir banderas de presencia de columnas opcionales (`hasCategoryColumn`, `hasSubcategoriesColumn`, `hasKeywordsColumn`, `hasParentImageColumn`, `hasVariantImageColumn`) y lista legible `changedFields?: readonly string[]` en `CsvPreviewRow`.
  - `src/core/services/csvRowParsers.ts`: ampliar `ExistingCatalogVariantRef` con `categoryName`, `subcategoryNames` y `keywords` ordenados/normalizados.
  - `src/core/services/csvSetImportPlanner.ts`:
    - Detectar cambios reales aunque no cambie `stock`/`precio`/`nombre`: `imagen_url`, `imagen_variante_url` (incluyendo regreso a herencia `NULL`), `categoria`, `subcategorias` y `palabras_clave`.
    - Aplicar regla estricta **columna ausente vs. celda vacía**: si falta cabecera, no tocar SQLite; si `categoria` viene vacía en `UPDATE`, conservar la actual (nunca caer a `'General'`); si `subcategorias` o `palabras_clave` vienen presentes y vacías en modo `set`, marcar limpieza explícita.
    - Detectar inconsistencias de metadatos padre (`nombre`, `categoria`, `subcategorias`, `imagen_url`) entre variantes que comparten `sanity_id` y marcar `'error'` las filas conflictivas.
    - Construir mensaje claro en `CsvPreviewRow.message` (ej. *"Se actualizará: imagen, categoría (Stickers → Prints), subcategorías."*).
- **Paso A.3 — Ejecución transaccional 3FN (`src/database/repositories/`):**
  - `src/database/repositories/syncRepository.ts`: ampliar `listExistingCatalogForCsv()` para proyectar `category_name`, `subcategory_names` y `keywords` por lotes (sin consultas N+1).
  - `src/database/repositories/syncTaxonomyOps.ts`: exportar `resolveOrCreateCategoryId()` (sin fallback `'General'` en `UPDATE`), `resolveOrCreateSubcategoryIds()` y crear `updateParentTaxonomyInTx()`.
  - `src/database/repositories/syncSetExecutor.ts`:
    - Orden obligatorio frente a triggers 3FN: ejecutar **primero** `UPDATE products SET category_id = ?` (para que `trg_cleanup_subcategories_on_category_change` limpie primero) y **después** `updateParentTaxonomyInTx()`.
    - Corregir `products.is_active` multi-variante: calcular `is_active = 1` si al menos una variante del lote tiene `isActive = true`.
    - Reemplazar `COALESCE(?, remote_image_url)` cuando la columna esté presente en el CSV para permitir limpiar `pv.remote_image_url` a `NULL` si vuelve a heredar del padre.
    - Invalidar `local_image_path = NULL` **solo** si cambió la URL remota y la ruta actual corresponde a caché (`thumbnails/`) o `NULL`, respetando fotos manuales locales (`images/`).
    - **Prohibido** auto-eliminar categorías o subcategorías vacías (protege `promotion_targets` con `ON DELETE CASCADE`).
    - Devolver en `SetSyncExecutionStats` los IDs de padres/variantes cuya imagen cambió para que la Rama `B` los descargue post-commit.
- **Paso A.4 — Feedback claro en UI Dry-Run (`src/modules/csv-sync/`):**
  - `src/modules/csv-sync/components/CsvImportDryRunPanel.vue`: mostrar resumen de campos a actualizar (renderizado 100 % escapado, cero `v-html`) y aviso compacto cuando existan cambios de categoría (*"Si renombraste categorías en la web, revisa promociones por categoría."*).
- **Paso A.5 — Pruebas unitarias e integración reales (`tests/`):**
  - `tests/unit/csv/`: cambio solo de imagen, limpieza de `imagen_variante_url`, normalización Sanity query, columna ausente vs. celda vacía, conflictos por `sanity_id`, cambios de categoría/subcategoría/keywords.
  - `tests/integration/syncRepository.spec.ts` (`better-sqlite3` real sobre migraciones `001`..`003`): orden de triggers al cambiar categoría, preservación de `promotion_targets` en categorías vacías, `is_active` multi-variante (variante 1 inactiva + variante 2 activa → padre activo), subcategorías homónimas entre categorías distintas y preservación de foto manual en `images/`.

#### Definition of Done (`A`)
- Cobertura **`>= 90 %`** en todos los archivos nuevos/modificados, `< 1 %` CPD, cero mocks sobre lógica CSV/SQLite y `vue-tsc`, `lint`, `test:coverage`, `build` en verde.

#### Commits atómicos sugeridos (manuales)
1. `feat(core): normalizar URLs Sanity y detectar cambios de imagen y taxonomía en CSV set [RF-03]`
2. `feat(database): actualizar taxonomía, imágenes e is_active multi-variante en sync set [RF-03]`
3. `feat(csv-sync): mostrar detalle de cambios y aviso de promociones en Dry-Run [RF-03]`
4. `test(csv-sync): cubrir actualización de imágenes y taxonomía en SQLite real [RF-03]`

---

### 3.2 Rama `B` — `feat/csv-auto-thumbnail-cache`

**Trampas que mitiga:** §3.1–§3.6 de [`TRAMPAS_Y_RIESGOS_MEJORAS_V1_2.md`](../TRAMPAS_Y_RIESGOS_MEJORAS_V1_2.md).

#### Pasos de implementación
- **Paso B.1 — Timeout y clave de caché con hash (`src/platform/`):**
  - `src/platform/platformBinaryHelpers.ts`: crear helper puro `buildThumbnailCacheKey(scope: 'parent' | 'variant', entityId: string, normalizedUrl: string)` usando hash determinista corto (FNV-1a hex de 8 chars) para invalidar automáticamente archivos viejos cuando cambia la URL en Sanity.
  - `src/platform/browserMediaHelpers.ts`: agregar `AbortController` con timeout (`8_000 ms`) en `fetchBinaryBytes(url, timeoutMs)` manteniendo la restricción estricta `https:`.
- **Paso B.2 — Adaptadores Android y Web seguros (`src/platform/`):**
  - `src/platform/capacitor/CapacitorFileTransferAdapter.ts`: reutilizar `thumbnails/<safeKey>.jpg` solo cuando coincide el hash de `cacheKey`; descargar siempre la versión `?w=240&h=240&fit=max&fm=jpg&q=82` para `cdn.sanity.io`; asegurar que `deleteLocalFile()` borre correctamente archivos viejos en `Directory.Data/thumbnails/` al reemplazar una imagen.
  - `src/platform/web/WebFileTransferAdapter.ts` y `src/platform/web/indexedDbBlobStore.ts`: **no** guardar `data:image/jpeg;base64,...` dentro de `sql.js`; persistir miniaturas cacheadas en IndexedDB con clave `lp-thumb:<cacheKey>` resoluble vía `resolveDisplayUrl()` y revocar `blob:` al limpiar/desmontar.
- **Paso B.3 — Consultas de miniaturas pendientes (`src/database/repositories/`):**
  - `src/database/repositories/thumbnailSyncOps.ts` *(nuevo o integrado en `syncRepository.ts`)*:
    - `listPendingThumbnailTargets()`: lista padres (`remote_image_url IS NOT NULL AND local_image_path IS NULL`) y variantes con URL propia distinta al padre (`shouldReuseParentImage() === false`).
    - `updateEntityLocalImagePath(target, localPath)` y `clearOrphanThumbnailPath(target)` parametrizados.
- **Paso B.4 — Cola post-commit no bloqueante y UI de sincronización (`src/modules/csv-sync/`):**
  - `src/modules/csv-sync/utils/thumbnailCacheRunner.ts` *(nuevo)*: ejecutor **fuera de transacción SQLite** con concurrencia acotada (`3`), reporte `{ total, completed, downloaded, failed }`, cancelación limpia al cerrar/desmontar y borrado de la miniatura anterior si existía en `thumbnails/`.
  - `src/modules/csv-sync/store/syncStore.ts`: disparar descarga post-commit tras `applyCsvSetPlan()` sin bloquear el éxito ACID (`PT-01 < 500 ms`); exponer `pendingThumbnailsCount`, progreso y acción manual `syncPendingThumbnails()` (clave tras importar offline o restaurar `.db`).
  - `src/modules/csv-sync/components/CsvExportPanel.vue` (o tarjeta compacta en `CsvSyncView.vue`): mostrar *"X miniaturas pendientes de descarga"*, botón táctil **"Descargar miniaturas"** (`>= 48 px`) y barra de progreso sutil.
- **Paso B.5 — Fallback visual y pruebas (`src/shared/`, `tests/`):**
  - `src/shared/components/CachedThumbnail.vue`: añadir prop `fallbackSrc?: string | null` (secuencia: `localImagePath` → `remoteImageUrl` → ícono `<Package>`).
  - Actualizar `ProductSelectorCard.vue`, `VariantQuickPickerModal.vue` e `InventoryProductCard.vue` pasando `:fallback-src="remoteImageUrl"`.
  - Pruebas en `tests/unit/platform/*`, `tests/unit/shared/CachedThumbnail.spec.ts` y `tests/unit/modules/csv-sync*`: timeout, hash de invalidación, fallo offline silencioso, no persistencia Base64 en `sql.js`, concurrencia `3` y fallback visual.

#### Definition of Done (`B`)
- Importación CSV ACID sigue en `< 500 ms` (`PT-01`).
- En Android real con red se descargan miniaturas `<= 240×240 px`; al activar **Modo Avión** siguen visibles en `/pos` (`RF-07`).

#### Commits atómicos sugeridos (manuales)
1. `feat(platform): agregar timeout, hash de URL en miniaturas y caché Web en IndexedDB [RNF-03]`
2. `feat(database): consultar y actualizar miniaturas pendientes respetando herencia [RNF-03]`
3. `feat(shared): soportar fallbackSrc remoto en CachedThumbnail tras restaurar respaldos [RF-07]`
4. `feat(csv-sync): ejecutar descarga post-commit no bloqueante y botón manual de miniaturas [RF-03]`
5. `test(platform): cubrir caché de miniaturas, fallback y sincronización parcial [RNF-03]`

---

### 3.3 Rama `C` — `feat/onboarding-quick-guide`

**Trampas que mitiga:** §5.1–§5.6 de [`TRAMPAS_Y_RIESGOS_MEJORAS_V1_2.md`](../TRAMPAS_Y_RIESGOS_MEJORAS_V1_2.md).

#### Pasos de implementación
- **Paso C.1 — Datos declarativos de 8 pasos (`src/shared/utils/onboardingGuideSteps.ts`, nuevo):**
  - Definir `CURRENT_ONBOARDING_GUIDE_VERSION = '1'` y el arreglo tipado `ONBOARDING_GUIDE_STEPS` reutilizando iconos Lucide y rutas de `navDestinations.ts` (cero emojis):
    1. **Flujo del día** (*Preparar → Vender → Cortar → Sincronizar*)
    2. **Punto de venta** (`Store`)
    3. **Catálogo** (`Package`)
    4. **Promociones** (`Tag`)
    5. **Aliados** (`Handshake`)
    6. **Cortes** (`CalendarClock`)
    7. **Archivos CSV** (`FileSpreadsheet`)
    8. **Ajustes** (`Settings`)
- **Paso C.2 — Composable persistente (`src/shared/composables/useOnboardingGuide.ts`, nuevo):**
  - Persistir en **`IPreferencesAdapter`** (sobrevive a cambios `prod`/`demo`, restauraciones `.db` y updates `.apk` con la misma `.keystore`) usando **2 claves independientes**:
    - `onboarding_seen_version` (`'1'`): última versión vista u omitida.
    - `onboarding_disabled` (`'true' | 'false'`): decisión permanente del usuario.
  - Regla de auto-apertura: `disabled !== 'true' && seenVersion !== CURRENT_ONBOARDING_GUIDE_VERSION`.
  - Exponer `initOnboardingGuide(preferences)`, `openGuide()`, `completeOrSkipGuide()`, `setGuideDisabled(disabled)`, estado reactivo y helper de reseteo para tests.
- **Paso C.3 — Modal autocontenido no lineal (`src/shared/components/OnboardingGuideModal.vue`, nuevo):**
  - Construido sobre `BottomSheet.vue` (`placement="center"`, `max-width="xl"`, `<dialog>` nativo, `Escape` y `useModalStack`).
  - Navegación no lineal: barra superior de chips/pasos (`>= 48×48 px`) en móvil o lista lateral compacta en tableta (`>= 768 px`) para saltar libremente del paso 1 al 6 o al 8.
  - Pie fijo en Zona del Pulgar: `Omitir`, `Anterior`, `Siguiente` / `Empezar`, enlace secundario `"Ir a este módulo"` (cierra `<dialog>` antes de `router.push(...)`) y `TouchSwitch` **"No volver a mostrar automáticamente"**.
  - Cumplir estrictamente `pos-ui-ux-quality` + `unslop` (Claro/Oscuro WCAG 2.2 AA, cero gradientes/glows/emojis).
- **Paso C.4 — Integración en raíz y Ajustes:**
  - `src/App.vue`: inicializar `initOnboardingGuide(services.preferences)` en `onMounted` y montar `<OnboardingGuideModal />`.
  - `src/modules/settings/components/GeneralAppearanceCard.vue` y `src/modules/settings/views/SettingsView.vue`: añadir sección **"Guía rápida"** con botón **"Abrir guía rápida"** y `TouchSwitch` **"Mostrar guía al instalar o actualizar"** (guarda al instante en `IPreferencesAdapter` **sin** ensuciar `dirtyBySection` ni disparar `onBeforeRouteLeave`).
- **Paso C.5 — Compatibilidad E2E y pruebas unitarias:**
  - `tests/e2e/pages/AppShellPage.ts`: en `gotoSeededApp()`, añadir `addInitScript` fijando `localStorage.setItem('lectorpobre:onboarding_seen_version', '1')` para no bloquear `ST-01`..`ST-08`; añadir `gotoFirstRunApp()` sin esa clave para `ST-09` y `ST-10`.
  - `tests/unit/shared/useOnboardingGuide.spec.ts` y `tests/unit/shared/OnboardingGuideModal.spec.ts`: primera apertura, omisión, subida de versión, desactivación permanente (no reabre ni al subir versión), reapertura manual desde Ajustes, salto no lineal, `aria-current="step"`, `Escape` y cierre previo al navegar.

#### Commits atómicos sugeridos (manuales)
1. `feat(shared): definir pasos declarativos y estado persistente de guía rápida`
2. `feat(shared): crear modal accesible OnboardingGuideModal con navegación por pasos`
3. `feat(settings): integrar apertura manual y desactivación permanente de guía rápida`
4. `test(shared): cubrir persistencia de guía rápida y compatibilidad E2E`

---

### 3.4 Rama `D` — `test/v120-e2e-uat-release`

#### Pasos de implementación
- **Paso D.1 — Pruebas E2E Playwright (`tests/e2e/`):**
  - Ampliar `tests/e2e/st04-csv-import-export.spec.ts`: actualización **solo de imagen**, cambio de **categoría/subcategoría**, preservación ante columna ausente/vacía e indicador/botón de miniaturas.
  - Crear `tests/e2e/st09-onboarding-guide.spec.ts`: primera apertura automática, salto directo paso 1 → 6, omitir y recargar (no reabre), abrir manualmente y desactivar desde **Ajustes**, todo en **`360×800 px`** y **`1024×768 px`** sin `waitForTimeout`.
- **Paso D.2 — Documentación y versión `1.2.0`:**
  - Actualizar `docs/ERS_LectorPobre_POS.md` (`RF-03`, `RNF-03`, guía rápida inicial) y `docs/Planificacion_BaseDatos_SQL_LectorPobre_POS.md` §7.1 (consulta GROQ corregida de 15 columnas con `subcategorias[]->nombre`, enlazando [`GUIA_CSV_AGENTES_IA_SANITY_POS.md`](../GUIA_CSV_AGENTES_IA_SANITY_POS.md)).
  - Actualizar `CHANGELOG.md` (`[1.2.0]`, comparación `v1.1.0...v1.2.0`).
  - Elevar `package.json` (`version: "1.2.0"`) y `android/app/build.gradle` (`versionName "1.2.0"`, `versionCode 3`).
- **Paso D.3 — UAT físico Android + XPPen y liberación `v1.2.0`:**
  - Instalar APK `v1.2.0` **sobre** `v1.1.0` (`adb install -r`): comprobar que se conservan SQLite y preferencias, que la guía aparece una sola vez y respeta omisión/desactivación.
  - Importar CSV con cambio de imagen y categoría → verificar descarga de miniaturas → activar **Modo Avión** → confirmar visibilidad offline (`RF-07`) y `fallbackSrc` tras restaurar respaldo `.db`.

#### Commits atómicos sugeridos (manuales)
1. `test(e2e): ampliar ST-04 y agregar ST-09 para guía rápida en móvil y tableta`
2. `docs: sincronizar ERS, consulta GROQ de 15 columnas y CHANGELOG para v1.2.0`
3. `chore(release): preparar versión 1.2.0 y versionCode 3 Android`

---

## 4. Bloque II (Último) — Detalle Paso a Paso de la Fase 4: Modo Demo Web de Portafolio (Ramas `E`–`F`)

> **Orden obligatorio:** Iniciar este bloque **únicamente después** de liberar y etiquetar **`v1.2.0`** en `main` y sincronizar `develop`. Su propósito es que cualquier reclutador, cliente o evaluador abra una URL pública en navegador, recorra los **7 módulos con datos realistas 100 % ficticios** sin necesidad de configurar nada y pueda experimentar libremente (incluso reiniciando la demo).

### 4.1 Rama `E` — `feat/phase4-demo-seed-and-reset`

**Trampas que mitiga:** §6.1–§6.4 y §6.6 de [`TRAMPAS_Y_RIESGOS_MEJORAS_V1_2.md`](../TRAMPAS_Y_RIESGOS_MEJORAS_V1_2.md).

#### Pasos de implementación
- **Paso E.1 — Miniaturas sintéticas SVG 100 % offline (`src/database/seeds/demoThumbnails.ts`, nuevo):**
  - Crear 8 ilustraciones SVG minimalistas y limpias (`data:image/svg+xml;utf8,...`, `< 2 KB` c/u, paleta *Taller Urbano Neo-Pop*: Azul Maya, Rosa Mexicano, Amarillo Cempasúchil, Verde Pastel Mérida) para los 8 productos del catálogo demo (`Sticker Periquito Lector`, `Sticker Gato Café`, `Sticker Ajolote Nocturno`, `Llavero Dragón Acrílico`, `Llavero Fantasma Tornasol`, `Pin Zorro Astral`, `Pin Luna Mérida`, `Print Jardín Nocturno`).
  - Garantizar buen contraste tanto en **Modo Claro** como en **Modo Oscuro**, cero URLs externas y compatibilidad total con la CSP de producción (`img-src 'self' data: blob: https:`).
  - **Cero** imágenes reales del estudio (`SEC-01`, `SEC-07`).
- **Paso E.2 — Catálogo demo híbrido `web_sync` + `pos_only` (`src/database/demoSeed.ts`):**
  - Mantener las 4 categorías (`Stickers`, `Llaveros`, `Pines`, `Prints`), 4 subcategorías, 3 promociones locales y datos/QR de transferencia ficticios.
  - Asignar las miniaturas SVG de `E.1` a los 8 productos (`localImagePath`).
  - **Marcar 5 productos como `web_sync`** con `sanityId` ficticios (`demo-san-01`..`demo-san-05`) y `sanityVariantKey` en sus variantes (para que **Exportar CSV `P6.5-C`** en `/csv-sync` produzca **filas reales** en la demo) y conservar **3 productos como `pos_only`** (demostrando la exclusión estricta de `pos_only` al exportar).
  - Asegurar cobertura visual de los 3 estados del semáforo de stock (`RF-05`): `disponible`, `stock bajo` (`STK-AJOL-03` = `1` pza) y `agotado` (`LLA-FAN-01` = `0` pzas).
- **Paso E.3 — Sembrador modular de sesiones, tickets, corte archivado y `sync_logs` (`src/database/demoSessionSeed.ts`, nuevo):**
  - Ejecutar **estrictamente de forma secuencial** usando los repositorios reales (igual que `demoPartnerSeed.ts`, evitando `BEGIN IMMEDIATE` anidados) y con fechas relativas a `IClock.nowIso()` para que nunca expire la retención de 60 días:
    1. **1 sesión archivada cerrada** (*"Bazar Tsunami Mérida · Demo"*, `session_type = 'tsunami'`, 5 días atrás, fondo inicial `\$500.00`):
       - 4 tickets confirmados cubriendo **Efectivo**, **Transferencia**, **Terminal (5 %)** y **Pago Mixto (Efectivo + Terminal)** con promoción automática aplicada (`3 Stickers por $60`).
       - 1 ticket cancelado con devolución de stock y motivo legible.
       - Corte inmutable (`session_cuts` + `session_cut_breakdowns`) con arqueo exacto (`cash_discrepancy_cents = 0`).
    2. **1 sesión activa abierta** (*"FILEY · Stand Demo"*, `session_type = 'filey'`, hoy, fondo inicial `\$400.00`):
       - 2 tickets confirmados recientes (para ver movimiento inmediato en **Cortes**).
       - **1 ticket `'draft'` abierto** con 2 artículos pre-cargados listo para editar o cobrar al entrar a `/pos`.
    3. **1 registro inicial en `sync_logs`** (`direction = 'import'`, `mode = 'set'`, `file_name = 'catalogo_sanity_demo.csv'`, `rows_total = 7`, `rows_created = 5`, `rows_updated = 2`, `status = 'success'`) para poblar la bitácora de **Archivos**.
  - Guardar idempotencia verificando si ya existen sesiones antes de sembrar.
  - **Cuidado de stock:** ajustar/sembrar `inventoryNotes` o cantidades iniciales considerando el consumo de los tickets confirmados demo para que los saldos de aliados (`Casa Esmeralda`, `Galería Nube Papel`, `Café & Libreta Sur`) y los stocks visibles del catálogo cuadren al 100 %.
- **Paso E.4 — Sincronización de `scripts/seed-demo.mjs` a esquema `v3`:**
  - Corregir el desfase actual (`user_version = 1` solo con `001_initial_schema.sql`): ejecutar en orden `001_initial_schema.sql`, `002_session_types_and_ticket_seq.sql` y `003_subcategory_unique_per_category.sql`, y fijar **`PRAGMA user_version = 3`**.
  - Replicar el dataset curado completo (`web_sync` + `pos_only` + miniaturas SVG + promociones + aliados + sesión archivada + sesión activa + borrador + `sync_logs`).
  - Mantener `--out=...`, `--push-android=demo`, `PRAGMA integrity_check` y `wal_checkpoint(TRUNCATE)`.
- **Paso E.5 — Auto-siembra con `VITE_FORCE_DEMO_MODE=true`, reinicio de demo y CSV de prueba:**
  - `src/platform/index.ts`:
    - Corregir `bootstrapPlatformAppServices()` para invocar `seedDemoDatabase()` de forma idempotente **siempre que `dbMode === 'demo'`** (no solo cuando exista `?seed=demo` en la URL). Así un visitante en portafolio nunca entra a una BD vacía.
    - Añadir `resetDemoDatabase()` (cierra la BD demo, elimina `lectorpobre_demo.db` de IndexedDB/almacenamiento local, reabre, migra a `v3`, re-siembra desde cero y notifica suscriptores).
  - `src/modules/settings/store/settingsStore.ts` + `src/modules/settings/components/DemoDiagnosticsCard.vue`:
    - Exponer botón táctil **"Reiniciar datos demo"** (visible cuando `dbMode === 'demo'` o `forceDemoMode === true`, protegido con `ConfirmModal`), ideal para que quien pruebe la demo pueda restaurar el estado original en 1 toque.
  - `src/modules/csv-sync/components/CsvImportDryRunPanel.vue` + `src/modules/csv-sync/utils/demoSampleCsv.ts` *(nuevo)*:
    - Cuando `isDemoMode` esté activo, mostrar un botón discreto **"Descargar CSV de prueba"** que genere en memoria un archivo UTF-8 válido de **15 columnas** (2 filas actualizando precio/categoría de un producto demo `web_sync` + 1 alta web nueva `demo-san-06`) para que cualquier visitante pruebe el Dry-Run sin redactar un CSV a mano.
- **Paso E.6 — Pruebas unitarias e integración reales (`tests/`):**
  - `tests/integration/demoSeed.spec.ts` (`better-sqlite3` real):
    - Idempotencia (ejecutar `seedDemoDatabase` dos veces no duplica filas).
    - Aislamiento `SEC-07`: `lectorpobre_demo.db` y `lectorpobre_prod.db` totalmente independientes.
    - `findWebExportableVariants()` devuelve `> 0` filas (y excluye los 3 productos `pos_only`).
    - Exactitud matemática de `session_cuts` y `session_cut_breakdowns` en la sesión archivada (incluyendo Pago Mixto y promoción).
    - Validez del CSV de prueba (`parseIncomingCsv` + `buildCsvSetImportPlan` con `0` errores).
  - `tests/unit/platform/`: `bootstrapPlatformAppServices()` auto-siembra cuando `envConfig.forceDemoMode === true` sin `?seed=demo`, y `resetDemoDatabase()` restaura datos alterados.
  - `tests/unit/modules/settings*`: botón **"Reiniciar datos demo"** con `ConfirmModal`.

#### Definition of Done (`E`)
- `pnpm run seed:demo` genera un `lectorpobre_demo.db` con `PRAGMA user_version = 3` e `integrity_check = ok`.
- Al abrir `pnpm dev` con `VITE_FORCE_DEMO_MODE=true` en navegador limpio (sin `?seed=demo`), los **7 módulos** muestran datos realistas y miniaturas nítidas, `Exportar P6.5-C` genera filas reales y **"Reiniciar datos demo"** revierte cualquier cambio.
- Cobertura **`>= 90 %`** en todo código nuevo/modificado, `< 1 %` CPD, `vue-tsc`, `lint`, `test:coverage`, `build` en verde.

#### Commits atómicos sugeridos (manuales)
1. `feat(database): agregar miniaturas SVG offline, productos web_sync y sesiones curadas en semilla demo [RC-07]`
2. `chore(scripts): sincronizar seed-demo.mjs a migraciones v1..v3 y dataset curado [RC-07]`
3. `feat(platform): auto-sembrar Modo Demo forzado y soportar reinicio de BD demo [RC-07]`
4. `feat(settings): agregar botón Reiniciar datos demo y descarga de CSV de prueba en Modo Demo [RC-07]`
5. `test(demo): cubrir idempotencia, aislamiento SEC-07, CSV demo y reinicio en SQLite real [RC-07]`

---

### 4.2 Rama `F` — `chore/phase4-web-demo-deploy`

**Trampas que mitiga:** §6.5 y §6.6 de [`TRAMPAS_Y_RIESGOS_MEJORAS_V1_2.md`](../TRAMPAS_Y_RIESGOS_MEJORAS_V1_2.md).

#### Pasos de implementación
- **Paso F.1 — Configuración de build y hosting estático:**
  - `vite.config.ts`: leer `VITE_BASE_PATH` opcional vía `loadEnv(mode, process.cwd(), '')` (`base: env.VITE_BASE_PATH || '/'`), garantizando que `/wasm/sql-wasm.wasm` y `createWebHistory(import.meta.env.BASE_URL)` funcionen tanto en raíz (`/`) como en subruta (`/lectorPobre-pos/`).
  - `.env.example`: documentar `VITE_BASE_PATH` (opcional) junto a `VITE_APP_ENV=demo` y `VITE_FORCE_DEMO_MODE=true`.
  - `index.html`: añadir `<meta name="description" content="Demo interactiva offline-first de LectorPobre POS (Vue 3, TypeScript, SQLite WASM)." />`.
  - **Opción A recomendada — Vercel (`vercel.json` en raíz):**
    - Rewrite SPA a `/index.html` **excluyendo explícitamente `/wasm/(.*)` y `/assets/(.*)`** (para no devolver HTML cuando el navegador pide `sql-wasm.wasm`).
    - Headers de caché largos (`immutable`) para `/assets/(.*)` y `/wasm/(.*)`, y `no-cache` para `/index.html`.
    - Configurar en Vercel: *Framework Preset:* `Vite`, *Build Command:* `pnpm build`, *Output Directory:* `dist`, *Env:* `VITE_FORCE_DEMO_MODE=true`, `VITE_APP_ENV=demo`.
  - **Opción B alternativa — GitHub Pages (`.github/workflows/deploy-demo.yml`, solo si no se usa Vercel):**
    - Build con `VITE_BASE_PATH=/lectorPobre-pos/` y `VITE_FORCE_DEMO_MODE=true`.
    - Copiar `dist/index.html` → `dist/404.html` para rutas SPA en recarga directa (`F5`).
- **Paso F.2 — Suite E2E de portafolio (`tests/e2e/st10-web-demo-portfolio.spec.ts`):**
  - Ejecutar contra el build de producción compilado con `VITE_FORCE_DEMO_MODE=true` **y sin `?seed=demo`** en **`360×800 px`** y **`1024×768 px`** (sin `waitForTimeout`):
    1. En contexto limpio, la **Guía Rápida** se abre automáticamente la 1.ª vez; al omitirla y recargar, no reabre.
    2. El `DemoBanner` (`MODO DEMO — Datos ficticios`) permanece visible en las **7 rutas**.
    3. El selector visual de `/pos` muestra **miniaturas SVG cargadas** (no íconos `<Package>` por fallo) y un ticket borrador activo listo para cobrar.
    4. `/sessions` muestra la sesión activa y la sesión archivada cerrada con corte exacto.
    5. `/csv-sync` muestra `> 0` variantes exportables `P6.5-C`, permite descargar el CSV exportado y el **CSV de prueba**, y lista el registro previo en `sync_logs`.
    6. En `/settings`, el switch `Activar Modo Demo` está bloqueado (*"Forzado por configuración de entorno."*). Tras editar/vaciar un borrador y pulsar **"Reiniciar datos demo"** (confirmando en `ConfirmModal`), el estado original se restaura por completo.
    7. Verificar `0` errores de consola, `0` fallos al cargar `sql-wasm.wasm` y `0` violaciones de CSP.
- **Paso F.3 — Auditoría final de portafolio (`SEC-01`, `SEC-07`) y documentación:**
  - Comprobar que el bundle `dist/` no contiene secretos, `.db` reales, CSV reales ni datos personales del estudio.
  - Probar la URL desplegada en desktop y smartphone real (incluyendo recarga directa en `/inventory` o `/sessions` y navegación sin red tras la primera carga).
  - Actualizar `README.md` con enlace a la Demo Web pública, guía breve de qué explorar en 2 minutos y nota aclarando que los datos son ficticios y viven en el navegador (`sql.js` + IndexedDB).
  - Registrar la entrada correspondiente en `CHANGELOG.md`.

#### Definition of Done (`F`)
- Demo Web pública accesible en HTTPS, `sql-wasm.wasm` sirve `200 OK` con MIME `application/wasm`, cero errores CSP y `ST-10` en verde en ambos viewports.

#### Commits atómicos sugeridos (manuales)
1. `chore(web-demo): soportar VITE_BASE_PATH y configuración SPA excluyendo wasm/assets`
2. `test(e2e): agregar ST-10 para validar demo web de portafolio y reinicio de datos`
3. `docs: documentar enlace y uso de la Demo Web en README y CHANGELOG`

---

## 5. Flujo Completo de Integración Git (`v1.2.0` → Fase 4 Demo Web)

1. Crear cada rama (`A` → `B` → `C` → `D` → `E` → `F`) **desde `develop`** y correr antes de cada PR (PowerShell 5.1):
   ```powershell
   pnpm exec vue-tsc --noEmit; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
   pnpm lint; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
   pnpm run test:coverage; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
   pnpm build; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
   ```
   y `pnpm run test:e2e` en las ramas que toquen UI/rutas y obligatoriamente en `D` y `F`.
2. Fusionar cada PR hacia `develop` con **Squash and merge** usando las labels indicadas en §2.
3. **Cierre del Bloque I (Release Android `v1.2.0`):**
   - Al concluir la Rama `D`, abrir PR contenedor `develop` → `main` (`release(v1.2.0): CSV image/taxonomy sync, offline thumbnails, and onboarding guide`) con label `ignore-for-release`.
   - Fusionar con **Merge commit**, sincronizar `develop`:
     ```powershell
     git fetch origin; git checkout develop; git merge --ff-only origin/main; git push origin develop
     ```
   - Publicar tag `v1.2.0` desde `main` para que `.github/workflows/release.yml` genere el GitHub Release con el `.apk` firmado (`versionCode 3`).
4. **Cierre del Bloque II (Fase 4 — Demo Web de Portafolio):**
   - Ejecutar Ramas `E` y `F` desde `develop` actualizado tras `v1.2.0`.
   - Verificar `ST-10`, desplegar la Demo Web pública y (si se desea etiquetar en `main`) repetir PR `develop` → `main` + `--ff-only`.
