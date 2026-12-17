# Instrucciones Base para Agentes de Codificación IA — `lectorpobre-pos`

Este archivo define las reglas operativas obligatorias para cualquier agente IA (Hydrogen, Neon, etc.) que lea, diseñe, genere, modifique o valide código en `lectorpobre-pos`. Antes de escribir código, respeta estrictamente el alcance, la arquitectura, las puertas de calidad y los invariantes descritos aquí, dejando siempre la auditoría final y el `git commit` al humano.

---

## 1. Contexto del Proyecto y Alcance Estricto

- **Dominio:** `lectorpobre-pos` es la aplicación **offline-first** de Punto de Venta (POS) e inventario local (`.apk` Android y tabletas XPPen Magic Drawing / Note Pad) para **Lector Pobre**, un estudio independiente de arte y manualidades (llaveros, prints, stickers, pines y accesorios; **NO es una librería**).
- **Sin backend remoto en Fase 1:** Toda la lógica de negocio y persistencia corre localmente en **TypeScript + SQLite 3 (3FN)**. La sincronización con el catálogo web (Sanity NoSQL + futuro Panel Web en Go) es 100 % desacoplada vía archivos **CSV UTF-8 (`P6.5-C`)**.
- **Fuera de alcance (PROHIBIDO implementar o sugerir):**
  - Inicio de sesión, contraseñas, tokens o sistema de roles (`RF-27`).
  - Impresión física térmica / ESC-POS / Bluetooth (`RF-15`).
  - Conexión a pasarelas bancarias o cobro electrónico real (ni SDK *Tap to Pay* embebido; los métodos de pago son solo contables y el cobro NFC externo se apoya únicamente con botón *Copiar monto*).
  - Gestión de piezas defectuosas o campo `quality_grade` (no existen en el inventario).
  - Conexión directa desde el `.apk` al SDK de Sanity.io.
  - Barra de búsqueda libre dentro de la vista del ticket activo (`RF-07`: los artículos se añaden solo desde el selector visual con miniatura cacheada).
  - Compilación de escritorio PC (Tauri v2 es Fase 2; en Fase 1 solo se protege la frontera de puertos).

---

## 2. Mapa de Documentación (Leer según la tarea)

| Si la tarea toca... | Documento fuente obligatorio |
|---|---|
| Requisitos, reglas de negocio, `RF`/`RNF`/`RC` o criterios de aceptación | `docs/ERS_LectorPobre_POS.md` (v1.5) |
| Tablas, vistas, triggers, migraciones, SQL o CSV `P6.5-C` | `docs/Planificacion_BaseDatos_SQL_LectorPobre_POS.md` (v2.5) |
| Capas, contratos de puertos (`src/core/ports/`), errores o ADRs | `docs/Arquitectura_Detallada_LectorPobre_POS.md` (v2.5) |
| Pruebas (`UT-*`, `IT-DB-*`, `ST-*`, `PT-01`, `SEC-*`), cobertura o CI | `docs/VyV_LectorPobre_POS.md` (v2.5) |
| Estándares de código, comentarios, Vue 3.5+, TS 5 y mantenibilidad | `docs/DEVELOPMENT_GUIDELINES.md` (v1.4) |
| Diseño UI/UX Mobile-First, Tabletas XPPen, WCAG 2.2 AA y flujos POS | `.agents/skills/pos-ui-ux-quality/SKILL.md` |
| Redacción de Pull Requests, limpieza de `develop` y activación de releases | `.agents/skills/pr-release-guide/SKILL.md` |
| Control de versiones, historial de cambios y notas de release | `CHANGELOG.md` y `.github/release.yml` |

---

## 3. Regla Inmutable de Idioma (`docs/DEVELOPMENT_GUIDELINES.md`)

- **100 % Inglés:** nombres de archivos, carpetas, variables, funciones, interfaces, tipos, stores, constantes, tablas/columnas SQL, fábricas, Page Objects y helpers de tests.
- **100 % Español:** comentarios de aclaración (explicando el *por qué*, nunca el *qué*), bloques JSDoc (`@file`, `@description`, `@param`, `@returns`, `@throws`, `@satisfies RF-XX`), encabezados SQL, textos de la interfaz de usuario (UI), mensajes de error al operador y descripciones de pruebas (`describe` / `it`).

---

## 4. Arquitectura Hexagonal Pragmática (Fronteras Inmutables — `RNF-10`)

Patrón: **Modular por Dominio (`src/modules/`) + Puertos y Adaptadores únicamente en fronteras (`src/core/ports/`)**.

1. **`src/core/`** (dominio puro): cero imports de `vue`, `pinia`, DOM, `@capacitor/*`, `@tauri-apps/*` o `src/database/`.
2. **`src/modules/`, `src/shared/` y `src/database/`**: prohibido importar `@capacitor/*` o `@tauri-apps/*`. Todo acceso nativo entra por los 4 puertos: `IDatabaseAdapter`, `IFileTransferAdapter` (incluye `pickImageFile` para QR local sin BLOBs), `IDeviceFeedbackAdapter` (incluye `copyText` para botón *Copiar monto*) e `IPreferencesAdapter`.
3. **`src/platform/`**: única capa autorizada para importar plugins nativos (`capacitor/`, `web/`, y futuro `tauri/`).
4. **Cero dependencias circulares** entre módulos de `src/modules/`; lo compartido vive en `src/shared/`.

---

## 5. Stack Moderno, Código Limpio y UI/UX Mobile-First

- **Diseño limpio obligatorio:** aplicar **DRY** (extraer helpers puros y mover a `src/shared/components/` grupos de clases Tailwind repetidos en `>= 3` lugares), **SRP**, *guard clauses* (máx. 2–3 niveles de anidamiento), funciones cortas (`<= 25` líneas en `src/core/`, `<= 45` líneas en stores/repositorios, máx. `3` parámetros) y cero *magic numbers* (ver regla detallada en `.agents/rules/quality-security-sonarqube.md`).
- **TypeScript 5 estricto:** `strict`, `noImplicitAny`, `noUncheckedIndexedAccess`, `verbatimModuleSyntax` (`import type` obligatorio). Prohibido `any` y `as any`; usar `unknown` + *type guards*, `as const` + tipos unión sobre `enum` de runtime, `satisfies` y `readonly` en DTOs/arreglos.
- **Vue 3.5+ (`<script setup lang="ts">`):** usar *Reactive Props Destructure* directamente en `defineProps<Props>()` con defaults nativos (**nunca** asignar `defineProps()` a una variable intermedia antes de desestructurar), `defineModel()`, `useTemplateRef()`, `useId()`, `shallowRef`/`markRaw` en colecciones grandes, y limpiar timers, listeners y `URL.revokeObjectURL(...)` en `onBeforeUnmount` / `onScopeDispose`. **Prohibido `v-html`** (`RNF-05`).
- **Pinia:** Setup Stores (`defineStore('name', () => { ... })`). Persistir borradores `'draft'` en SQLite de inmediato antes de confirmar en Pinia (`RNF-09`).
- **UI/UX Mobile-First + Tabletas XPPen + WCAG 2.2 AA (`RC-01`..`RC-07`):**
  - Diseña primero para smartphone (`360×800 px`, *Bottom Tab Bar* y *Bottom Sheet* en Zona del Pulgar) → Tableta XPPen (`768–1279 px`, *Navigation Rail* + *Split View* para dedo y lápiz óptico).
  - Objetivos táctiles mínimos `>= 48×48 px` (`min-h-12 min-w-12`), CTAs primarios de cobro `>= 56 px`, separación `>= 8 px` entre controles densos y `>= 12 px` frente a acciones destructivas (con confirmación modal explícita `RC-03`).
  - Tipografía numérica con **`tabular-nums`** en todo precio/importe `$ MXN`, contraste `>= 4.5:1`, safe areas Android (`env(safe-area-inset-*)`), estados multimodales (texto + icono Lucide + color) y **cero emojis en UI (solo `@lucide/vue`)** — aplicar obligatoriamente la skill `pos-ui-ux-quality` (`.agents/skills/pos-ui-ux-quality/SKILL.md`) en cualquier cambio de UI.
- **ESLint 9+ Flat Config:** usar `eslint.config.*` (nunca `.eslintrc.*`) manteniendo `no-restricted-imports` activo sobre la frontera hexagonal.

---

## 6. Invariantes Críticos de Dominio, Dinero y SQLite

- **Dinero y comisiones (`RNF-06`, `RF-35`, `RF-38`):** todo importe en **centavos MXN (`INTEGER`)**; comisiones configurables en `payment_methods` como **basis points (`bps`) + cuota fija opcional (`fixed_fee_cents`) + IVA opcional (`commission_tax_bps`)**, congeladas por cada tramo de pago en `ticket_payments` (`0` si `amount_cents = 0`). Métodos de pago canónicos: `cash` (0 bps, caja física), `transfer` (0 bps, no caja física) y `terminal` (`500 bps` / 5 % plano por defecto, `0` fija, `0` IVA, no caja física). Todo ticket confirmado soporta pago único (`1` tramo = `100 %`) o **Pago Mixto (*Split Payment*)** con `2`–`3` tramos únicos cumpliendo `SUM(amount_cents) = gross_total_cents`.
- **Fórmulas exactas de corte (`RF-19`, `RF-20`, `RF-37`):**
  - `physical_cash_gross_cents` = suma de tramos `cash` en `ticket_payments` de tickets confirmados (sin incluir `opening_cash_float_cents`).
  - `expected_physical_cash_cents` = `opening_cash_float_cents + physical_cash_gross_cents` (con arqueo opcional `counted_physical_cash_cents` y `cash_discrepancy_cents`).
  - **Ingreso Bruto** = `total_all_methods_gross_cents`.
  - **Utilidad Bruta (antes de comisión)** = `Ingreso Bruto - total_production_cost_cents`.
  - `total_commission_cents` = suma de comisiones ya redondeadas por tramo/ticket confirmado.
  - **Ganancia Neta** (`net_profit_cents`) = `Ingreso Bruto - total_production_cost_cents - total_commission_cents`.
- **Asistentes offline en caja (`RF-36`):** calculadora rápida de cambio en Efectivo (UI pura), tarjeta/QR offline de Transferencia (`app_settings` `transfer_*` + archivo local en filesystem) y botón *Copiar monto* en Terminal vía `IDeviceFeedbackAdapter.copyText`.
- **SQLite 3FN (`RNF-03`, `RNF-07`):**
  - En BD nueva (`user_version === 0`), ejecutar `PRAGMA auto_vacuum = INCREMENTAL;` **antes** de `PRAGMA journal_mode = WAL;` y **fuera de transacción**.
  - En toda conexión: `PRAGMA foreign_keys = ON;`, `WAL`, `synchronous = NORMAL`, `busy_timeout = 5000`, consultas 100 % parametrizadas (`?`), transacciones `BEGIN IMMEDIATE ... COMMIT / ROLLBACK`.
  - Esquema de **25 tablas** y **3 vistas** (`v_variant_available_stock`, `v_ticket_totals`, `v_partner_consignment_stock`): `products` (entidad padre), `product_variants` (unidad vendible con `price_cents`, `cost_cents`, `stock`, `sku`, `sanity_variant_key`, `is_default`), `variant_attributes` (3FN) y `ticket_payments` (`UNIQUE (ticket_id, payment_method_code)` para pago único y mixto). Todo producto simple genera 1 variante implícita (`is_default = 1`) para unificar tickets (`ticket_items.variant_id`, `UNIQUE (ticket_id, variant_id)`), reservas (`v_variant_available_stock`), Kardex (`inventory_movements.variant_id`, 10 `movement_type`) y CSV. Incluye motor local de promociones (`promotions`, `promotion_targets`, `ticket_discounts`) excluido de CSV `P6.5-C`.
  - **Entradas y puntos de venta terceros (`RF-28`..`RF-31`):** `partner_locations` (consignación, compra en firme o ambos), `inventory_notes` (`entry`, `partner_consignment_out`, `partner_consignment_return`, `partner_wholesale_out`), `inventory_note_items`, `partner_settlements` y `partner_settlement_items` operan en libro independiente totalmente aislado de `work_sessions` / `session_cuts` (nunca alteran `physical_cash_gross_cents` ni se borran al purgar sesiones archivadas de 60 días).
  - Alta manual nace como `product_scope = 'pos_only'` (`sanity_id IS NULL`); `'web_sync'` exige `sanity_id` no nulo. La web/Sanity sigue siendo la fuente de verdad comercial; el POS facilita ajustes rápidos y salidas a terceros para exportar `P6.5-C`.
  - **Importación CSV v2 (`RF-03`):** UTF-8 sin BOM, rechazo de archivos binarios (`\x00`), `<= 1 MB`, `<= 2,000` filas, `<= 15` columnas; soporta modo `set` (altas `web_sync` + updates agrupando por `sanity_id`) y modo `delta` (`+N`/`-N` en plantilla ligera compatible con `web_sync` y `pos_only` por `sku`, validando `stock + delta >= 0`), con **Dry-Run** obligatorio antes de escribir en SQLite.
  - **Exportación CSV `P6.5-C` v2 (`RF-04`):** incluir **exclusivamente** variantes cuyo producto padre tenga `product_scope = 'web_sync' AND sanity_id IS NOT NULL`, modo `set`, UTF-8, cabeceras canónicas `sanity_id,variant_key,sku,slug,stock,precio,activo,updated_at,motivo`, y prefijar `'` ante `=`, `+`, `-`, `@`, `\t`, `\r` (anti-*CSV Formula Injection*).
  - Fechas en ISO-8601 UTC (`YYYY-MM-DDTHH:MM:SS.sssZ`) usando reloj inyectable (`IClock`). Retención de sesiones cerradas: `60 días` (doble confirmación si se purga antes + `PRAGMA incremental_vacuum`). Folios monotónicos vía `last_ticket_seq`, `last_inventory_note_seq` y `last_settlement_seq` en `app_settings`.
  - Cero `BLOB`s en SQLite; miniaturas cacheadas `<= 240×240 px` en filesystem, reutilizando `products.local_image_path` cuando una variante hereda la imagen del padre (sin duplicar descargas).
  - Respaldo único `lectorpobre-pos-backup-YYYYMMDD-HHmm.db` tras `PRAGMA wal_checkpoint(TRUNCATE);`; restauración validada con `PRAGMA integrity_check` y `user_version`.
  - Modo Demo en archivo físico separado `lectorpobre_demo.db` con banner persistente `"MODO DEMO — Datos ficticios"` (`RC-07`).
- **Códigos de error cerrados (`AppErrorCode` — 19 códigos en ERS §2.7.4):**
  `INSUFFICIENT_STOCK`, `PRODUCT_NOT_FOUND`, `VARIANT_NOT_FOUND`, `PARTNER_NOT_FOUND`, `INSUFFICIENT_CONSIGNMENT_STOCK`, `SUBCATEGORY_CATEGORY_MISMATCH`, `TICKET_NOT_EDITABLE`, `EMPTY_TICKET`, `EMPTY_INVENTORY_NOTE`, `INVALID_AMOUNT`, `PROMOTION_NOT_FOUND`, `INVALID_PROMOTION_RULE`, `SESSION_ALREADY_CLOSED`, `INVALID_CSV_FORMAT`, `INVALID_CSV_HEADER`, `CSV_LIMIT_EXCEEDED`, `BACKUP_CORRUPTED`, `MIGRATION_FAILED`, `FILE_TRANSFER_CANCELLED`.

---

## 7. Puertas de Calidad No Negociables (Quality Gates)

1. **0 issues en SonarCloud y `< 1 %` de duplicación (`RC-04`):** 0 Bugs, 0 Vulnerabilidades, 0 Security Hotspots sin justificación, 0 Code Smells, complejidad cognitiva `<= 15`, **duplicación `< 1 %` (CPD) verificada en todo código nuevo o modificado**, regexes lineales anti-ReDoS (`S5852`) y HTML semántico válido (`S6819`).
2. **Cobertura mínima `>= 90 %` en todo código nuevo o modificado (`coverage/lcov.info`):**
   - Al terminar cualquier implementación, verifica en el reporte V8 por archivo (`pnpm run test:coverage`) que **todo código nuevo o modificado alcance `>= 90 %` de cobertura** (sentencias y ramas), superando los pisos históricos por capa de `VyV_LectorPobre_POS.md` (`>= 90 %` `src/core/`, `>= 85 %` `src/database/` con SQLite real, `>= 70 %` `src/modules/*/store`, `>= 75 %`/`80 %` global) para garantizar el Quality Gate en verde.
3. **Ubicación estricta de pruebas (cero tests en `src/`):** todos los tests (`*.spec.ts`, `*.test.ts`), fábricas (`tests/factories/`), Page Objects (`tests/e2e/pages/`) y fixtures (`tests/fixtures/`) viven **exclusivamente dentro de `tests/`** (`tests/unit/`, `tests/integration/`, `tests/e2e/`). **PROHIBIDO co-localizar archivos de prueba o mocks dentro de `src/`** para mantener limpio el código productivo y alineado con `sonar.sources=src` / `sonar.tests=tests`.
4. **Política Anti-Mocking en Partes Críticas (*Real Code First* — cero falsos positivos):** **PROHIBIDO simular o mockear partes críticas del sistema bajo prueba** (aritmética monetaria en centavos, comisiones `bps`, fórmulas de corte, cálculo/reservas de stock y variantes, codec/saneamiento CSV `P6.5-C`, repositorios y consultas SQLite reales, triggers/constraints/rollback ACID, lógica de Pinia stores o renderizado real de componentes Vue) para **evitar *falsos pass* que oculten fallos reales en producción**. Ejecuta siempre código real y SQLite real (`better-sqlite3` sobre `001_initial_schema.sql`); mockea únicamente fronteras externas de OS/hardware inevitables (`IFileTransferAdapter`, `IDeviceFeedbackAdapter`, `IPreferencesAdapter`).
5. **Rendimiento y recursos móviles (`RNF-02`–`RNF-04`):** RAM `<= 150 MB` y SQLite `< 20 MB` con `2,000` variantes; búsqueda `< 100 ms`, confirmación ACID `< 50 ms`, CSV `< 500 ms` (`PT-01`).
6. **Seguridad y privacidad Git (`SEC-01`):** cero secretos, `.keystore`, `.jks`, `.db`, `.sqlite*` o `.csv` reales en Git (validado por Gitleaks en CI), cero interpolación SQL, cero `v-html`, cero fuga de datos reales en Modo Demo.

---

## 8. Verificación Obligatoria Antes de Entregar Cambios

Al terminar cualquier implementación, ejecuta siempre estos comandos (en Windows PowerShell 5.1 separa con `;`, nunca `&&`, y revisa `$LASTEXITCODE` tras cada paso; si `pnpm` global falla, antepón `npx pnpm`):

```bash
pnpm exec vue-tsc --noEmit
pnpm lint
pnpm run test:coverage
pnpm build
```

- Confirma explícitamente tras la ejecución: **`>= 90 %` de cobertura en todo archivo nuevo o modificado**, **duplicación `< 1 %` (CPD)**, **cero archivos de test dentro de `src/`** y **cero mocks sobre partes críticas del sistema**.
- Si modificaste rutas, flujos UI o el selector táctil, ejecuta también la suite E2E Playwright contra el build de producción (`pnpm build && pnpm preview`, `sql.js`) cubriendo viewports **`360×800 px`** y **`1024×768 px`** sin `waitForTimeout` (si no se ejecuta en la sesión, decláralo explícitamente).

---

## 9. Política Obligatoria de Commits Manuales y Atómicos (PROHIBIDO COMMIT AUTOMÁTICO)

- **NUNCA ejecutes `git commit` ni `git push` automáticamente.**
- **Divide siempre el trabajo en múltiples commits atómicos por capa/responsabilidad** ordenados por dependencia (migraciones/SQLite `src/database/` → dominio puro `src/core/` → adaptadores `src/platform/` → módulos/UI `src/modules/`, `src/shared/` → tests → docs/config; usa 1 solo commit únicamente si es un cambio pequeño cohesivo). Cada commit debe dejar el proyecto coherente y compilable.
- **Control de versiones (`CHANGELOG.md`) y GitHub Release Notes (`.github/release.yml`):**
  - Ante cambios relevantes (nuevas funcionalidades, correcciones, seguridad, rendimiento o refactorizaciones mayores) o al preparar un release `develop` → `main`, actualiza `CHANGELOG.md` en español siguiendo **Keep a Changelog** y **SemVer** (con enlaces de comparación al pie).
  - Al preparar o auditar un PR (vía `.agents/skills/check-pr/SKILL.md` y `.agents/skills/pr-release-guide/SKILL.md`), recomienda siempre las **etiquetas (labels) de GitHub definidas en `.github/release.yml`**, usa `ignore-for-release` en PRs contenedores `develop` → `main` y entrega al usuario el recordatorio obligatorio post-merge (`git fetch origin; git checkout develop; git merge --ff-only origin/main; git push origin develop` y, si publica versión, `git tag -a vX.Y.Z` desde `main`).
  - En PRs de release `develop` → `main`, utiliza título en inglés `release(vX.Y.Z): <resumen>` y descripción en español siguiendo `.github/PULL_REQUEST_TEMPLATE.md`.
- Al finalizar cualquier tarea o al ejecutar `/check-pr`, entrega siempre al usuario:
  1. Un resumen claro de los archivos tocados y resultados reales obtenidos (`vue-tsc`, `lint`, `test:coverage`, `pnpm build`).
  2. Las etiquetas sugeridas de `.github/release.yml` y la confirmación de si `CHANGELOG.md` requiere actualización.
  3. Los comandos exactos `git add <rutas>` y `git commit -m "<tipo>(<scope>): <descripción en español> [RF-XX]"` en formato **Conventional Commits** listos para auditar y ejecutar manualmente.

Tipos permitidos: `feat`, `fix`, `refactor`, `test`, `docs`, `chore`, `perf`, `style`, `ci`.
