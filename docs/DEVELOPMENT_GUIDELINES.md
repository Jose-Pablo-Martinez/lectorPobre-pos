# `lectorpobre-pos` — Guía de Buenas Prácticas de Desarrollo

> **Versión:** 1.4 (Actualizada a estándares 2026 · Alineada con ERS v1.6, BD SQL 3FN v2.5, Arquitectura v2.6 y Plan V&V v2.6)  
> **Stack:** Vue 3.5+ · TypeScript 5 (estricto) · Vite 6 · Tailwind CSS 3 · Pinia · Capacitor (Android / XPPen) · SQLite 3 · PapaParse · ESLint 9 (Flat Config) · Vitest · Playwright  
> **Estándares:** Clean Code · The Pragmatic Programmer · ISO/IEC 25010 · WCAG 2.2 AA · Conventional Commits · JSDoc  
> **Audiencia:** Desarrolladores humanos y agentes de codificación IA que trabajen en este repositorio.

---

## Tabla de Contenido

1. [Introducción y Regla de Idioma](#1-introducción-y-regla-de-idioma)
2. [Principios de Ingeniería (Clean Code & Pragmatic Programming)](#2-principios-de-ingeniería-clean-code--pragmatic-programming)
3. [Estándares de Comentarios y Documentación (JSDoc y SQL)](#3-estándares-de-comentarios-y-documentación-jsdoc-y-sql)
4. [Reglas de Arquitectura Hexagonal y ESLint 9 Flat Config](#4-reglas-de-arquitectura-hexagonal-y-eslint-9-flat-config)
5. [Buenas Prácticas — TypeScript 5 Estricto y Dominio Puro](#5-buenas-prácticas--typescript-5-estricto-y-dominio-puro)
6. [Buenas Prácticas — Vue 3.5+, Pinia y Ergonomía Touch-First (IHC)](#6-buenas-prácticas--vue-35-pinia-y-ergonomía-touch-first-ihc)
7. [Buenas Prácticas — Tailwind CSS, CSS y Safe Areas Android](#7-buenas-prácticas--tailwind-css-css-y-safe-areas-android)
8. [Buenas Prácticas — SQLite 3 (3FN, ACID y Migraciones)](#8-buenas-prácticas--sqlite-3-3fn-acid-y-migraciones)
9. [Contrato CSV `P6.5-C` y Manejo de Errores](#9-contrato-csv-p65-c-y-manejo-de-errores)
10. [Seguridad Local y Privacidad en Repositorio Público](#10-seguridad-local-y-privacidad-en-repositorio-público)
11. [Alta Mantenibilidad y Convenciones en Testing (Unitarias, Integración y E2E)](#11-alta-mantenibilidad-y-convenciones-en-testing-unitarias-integración-y-e2e)
12. [Estrategia de Ramas, Git y Conventional Commits](#12-estrategia-de-ramas-git-y-conventional-commits)
13. [Directivas para Agentes IA](#13-directivas-para-agentes-ia)
14. [Entorno Local y Troubleshooting (Windows / pnpm)](#14-entorno-local-y-troubleshooting-windows--pnpm)

---

## 1. Introducción y Regla de Idioma

Este documento es la **fuente única de verdad** para escribir, revisar y mantener tanto el código productivo como las suites de pruebas de `lectorpobre-pos`. Al tratarse de un proyecto desarrollado por un solo ingeniero y expuesto públicamente como portafolio, la disciplina técnica sustituye a la burocracia: cada regla existe para evitar pérdida de dinero en cortes, descuadres de stock en bazares o deuda técnica al escalar a PC (Fase 2).

### Regla Estricta de Idioma

| Elemento | Idioma Obligatorio | Ejemplo |
|---|---|---|
| **Código fuente y código de tests** (archivos, carpetas, clases, funciones, variables, tipos, tablas/columnas SQL, helpers, Page Objects) | **100 % Inglés** | `calculateSessionCut`, `physical_cash_gross_cents`, `ProductSelectorCard.vue`, `makeProduct()` |
| **Comentarios de aclaración, JSDoc y encabezados SQL** | **Español** | `// Se excluyen transferencia y terminal para no descuadrar el arqueo físico` |
| **Textos de interfaz de usuario (UI), mensajes al operador y descripciones de tests (`describe`/`it`)** | **Español** | `"Stock insuficiente"`, `it('descuenta stock atómicamente al confirmar [RF-13]')` |
| **Commits y Pull Requests** | **Español** (con prefijo Conventional Commits en inglés) | `feat(pos): soportar múltiples tickets simultáneos en borrador [RF-09]` |

> **Por qué esta separación:** Mantener el código 100 % en inglés evita mezclas artificiales (*Spanglish* como `getProductosPorCategoria`), se integra naturalmente con TypeScript/SQL/Vue y cumple el estándar internacional de portafolio; redactar la documentación y comentarios en español garantiza precisión semántica con el dominio de Lector Pobre y el ERS.

---

## 2. Principios de Ingeniería (Clean Code & Pragmatic Programming)

### 2.1 El Código Expresa el *Qué*; el Comentario Expresa el *Por Qué*

> Si necesitas un comentario para explicar qué hace un bloque de código, **refactoriza el código** extrayendo una función con nombre revelador de intención.

- **Nombres que revelan intención:** `isExportableToWebCatalog(product)` en lugar de `checkProduct(p)`.
- **Funciones cortas y cohesivas:**
  - Lógica pura en `src/core/`: **≤ 25 líneas**.
  - Orquestación en stores o repositorios: **≤ 45 líneas**.
  - Máximo **3 parámetros** por función; si requiere más, usar un objeto tipado (`ConfirmTicketInput`).
- **Principio de Responsabilidad Única (SRP):** Una función calcula comisiones; otra construye el corte; otra ejecuta el SQL. Nunca mezcles formateo de UI con lógica monetaria.

### 2.2 Falla Rápido, Falla Claro (*Fail Fast*)

- Valida invariantes al inicio de cada función usando **guard clauses** para mantener el *happy path* plano (máximo 2 niveles de indentación).
- Todo error esperado de negocio debe lanzarse usando `AppError` con un código cerrado de `AppErrorCode` (ERS §2.7.4). Nunca tragues excepciones con `catch {}` vacío.

### 2.3 Cero Números Mágicos y Cero Flotantes en Dinero

- Prohibido escribir `500`, `60`, `2000` o `1048576` sueltos en la lógica. Declara constantes con nombre (`DEFAULT_TERMINAL_COMMISSION_BPS`, `SESSION_RETENTION_DAYS`, `CSV_MAX_ROWS`, `CSV_MAX_BYTES`).
- **Regla monetaria inmutable (`RNF-06`):** Todo monto en MXN se almacena y opera en **centavos enteros (`INTEGER`)** y las comisiones en **basis points (`bps`, `500 = 5.00 %`)**. Prohibido hacer aritmética de precios con decimales flotantes.

### 2.4 Trazabilidad Directa al ERS

Todo archivo de dominio, repositorio, store o componente crítico debe referenciar los requisitos del ERS v1.6 que satisface (`@satisfies RF-XX, RNF-XX, RC-XX`).

---

## 3. Estándares de Comentarios y Documentación (JSDoc y SQL)

### 3.1 Matriz de Cuándo Comentar

| Escenario | Regla |
|---|---|
| Inicio de cada archivo `.ts` y `<script setup>` en `.vue` | Bloque `@file`, `@description` y `@satisfies` en español **obligatorio** |
| Funciones, interfaces, tipos y puertos exportados | JSDoc en español con `@param`, `@returns`, `@throws` (si aplica) y `@satisfies` **obligatorio** |
| Funciones privadas simples y autoexplicativas | **Sin comentario** — el nombre y tipos en inglés bastan |
| Regla de negocio no obvia, restricción SQLite o *workaround* | Comentario breve en español explicando el **por qué** |
| Migraciones `.sql` y triggers | Comentario de cabecera y razón de cada restricción/trigger en español |

### 3.2 Plantilla JSDoc — Dominio y Servicios (`src/core/`)

```typescript
/**
 * @file money.ts
 * @description Aritmética monetaria exacta en centavos MXN y cálculo de comisiones
 * en basis points (bps) sin pérdida de precisión por punto flotante.
 * @satisfies RF-13, RF-20, RNF-06
 */

/** Tasa de comisión por defecto para cobros con terminal bancaria (5.00 %). */
export const DEFAULT_TERMINAL_COMMISSION_BPS = 500;

/**
 * Calcula la comisión en centavos redondeada al entero más cercano para un monto dado.
 * Se redondea por ticket individual para garantizar cuadre exacto al centavo en el corte.
 *
 * @param grossAmountCents - Monto bruto del ticket en centavos MXN (>= 0).
 * @param commissionBps - Comisión en basis points (ej. 500 equivale a 5.00 %).
 * @returns Comisión calculada en centavos enteros.
 * @throws {AppError} Con código `INVALID_AMOUNT` si los parámetros son negativos o no enteros.
 * @satisfies RF-19, RF-20, RNF-06
 */
export function calculateCommissionCents(
  grossAmountCents: number,
  commissionBps: number
): number {
  if (!Number.isInteger(grossAmountCents) || grossAmountCents < 0) {
    throw new AppError('INVALID_AMOUNT', 'El monto bruto debe ser un entero no negativo.');
  }
  if (!Number.isInteger(commissionBps) || commissionBps < 0 || commissionBps > 10_000) {
    throw new AppError('INVALID_AMOUNT', 'La comisión en bps debe estar entre 0 y 10000.');
  }
  return Math.round((grossAmountCents * commissionBps) / 10_000);
}
```

### 3.3 Qué NO Comentar

```typescript
// ❌ Mal: comenta el "qué" evidente del código
// Suma 1 a la cantidad del producto
quantity += 1;

// ❌ Mal: código comentado muerto (usa el historial de Git en su lugar)
// const oldTotal = price * qty;

// ✅ Bien: explica el "por qué" de una restricción real de SQLite
// `auto_vacuum = INCREMENTAL` debe ejecutarse antes de activar WAL y fuera de transacción;
// de lo contrario, SQLite inicializa la cabecera con auto_vacuum = 0 e ignora el cambio.
if (userVersion === 0) {
  await this.execute('PRAGMA auto_vacuum = INCREMENTAL;');
}
```

### 3.4 Convención `TODO` / `FIXME`

```typescript
// TODO(RF-16): Agregar logotipo vectorial minimalista en el encabezado del PDF. Issue #14.
// FIXME(RNF-02): Revisar liberación de objectURLs al desmontar miniaturas cacheadas.
```

---

## 4. Reglas de Arquitectura Hexagonal y ESLint 9 Flat Config

La arquitectura es **Modular por Dominio (*Vertical Slices*) + Hexagonal Pragmática en fronteras** (`RNF-10`).

### 4.1 Regla de Dependencia Inmutable

1. **`src/core/`** (dominio puro): Solo importa TypeScript estándar y librerías puras sin DOM (`papaparse`, constructor PDF puro). **Nunca** importa `vue`, `pinia`, `@capacitor/*`, `@tauri-apps/*` ni `src/database/`.
2. **`src/modules/`, `src/shared/` y `src/database/`**: **Nunca** importan `@capacitor/*` ni `@tauri-apps/*`. Toda operación nativa pasa por los 4 puertos en `src/core/ports/`:
   - `IDatabaseAdapter`
   - `IFileTransferAdapter`
   - `IDeviceFeedbackAdapter`
   - `IPreferencesAdapter`
3. **`src/platform/`**: Único directorio autorizado a importar plugins nativos (`capacitor/`, `web/`, y futuro `tauri/`).
4. **Cero dependencias circulares** entre módulos de `src/modules/`. Si dos módulos comparten un componente o utilidad, muévelo a `src/shared/`.

### 4.2 Configuración Moderna de Linter (ESLint 9+ Flat Config)

- Usar exclusivamente **Flat Config** (`eslint.config.mjs` o `eslint.config.ts`) con `eslint-plugin-vue` (`flat/recommended`), `typescript-eslint` y `eslint-config-prettier`. Prohibido usar el formato obsoleto `.eslintrc.*`.
- La frontera hexagonal se verifica automáticamente con `no-restricted-imports` bloqueando `@capacitor/*` y `@tauri-apps/*` fuera de `src/platform/**`, y bloqueando `vue`/`pinia` dentro de `src/core/**`.

---

## 5. Buenas Prácticas — TypeScript 5 Estricto y Dominio Puro

### 5.1 Nomenclatura (100 % Inglés)

| Elemento | Convención | Ejemplo |
|---|---|---|
| Componente Vue | `PascalCase.vue` | `VisualProductSelector.vue`, `TicketSummarySheet.vue` |
| Servicio / Utilidad / Repo | `camelCase.ts` | `cutCalculator.ts`, `ticketRepository.ts` |
| Composable | `use` + `PascalCase` | `useFuzzyCatalogSearch.ts` |
| Pinia Store | `camelCase` + `Store` | `ticketsStore.ts` (`useTicketsStore`) |
| Interface / Type | `PascalCase` | `Product`, `SessionCutBreakdown`, `AppErrorCode` |
| Puerto (Interface) | Prefijo `I` + `PascalCase` | `IDatabaseAdapter`, `IFileTransferAdapter` |
| Constante global | `SCREAMING_SNAKE_CASE` | `SESSION_RETENTION_DAYS`, `CSV_MAX_ROWS` |
| Tabla / Columna SQLite | `snake_case` | `work_sessions`, `physical_cash_gross_cents` |

### 5.2 Reglas de Tipado Estricto (Estándares Modernos TS 5.x)

- `tsconfig.json` debe activar `"strict": true`, `"noImplicitAny": true`, `"noUncheckedIndexedAccess": true` y `"verbatimModuleSyntax": true` (obliga a usar `import type` para tipos, mejorando el *tree-shaking* de Vite).
- **Preferir objetos `as const` + tipos unión sobre `enum` de runtime:** Genera cero código JS adicional y es 100 % compatible con sintaxis borrable de TypeScript moderno.
- **Usar `satisfies`** cuando quieras validar la forma de un objeto constante sin perder inferencia literal.
- **Prohibido `any` y `as any`.** Para entradas externas (CSV, JSON, filas SQLite), usa `unknown` + *type guards*.
- Prefiere `readonly` en arreglos y DTOs de dominio para evitar mutaciones accidentales.

```typescript
/** Códigos cerrados de error de dominio (catálogo completo ERS §2.7.4). */
export const APP_ERROR_CODES = {
  INSUFFICIENT_STOCK: 'INSUFFICIENT_STOCK',
  PRODUCT_NOT_FOUND: 'PRODUCT_NOT_FOUND',
  VARIANT_NOT_FOUND: 'VARIANT_NOT_FOUND',
  PARTNER_NOT_FOUND: 'PARTNER_NOT_FOUND',
  INSUFFICIENT_CONSIGNMENT_STOCK: 'INSUFFICIENT_CONSIGNMENT_STOCK',
  SUBCATEGORY_CATEGORY_MISMATCH: 'SUBCATEGORY_CATEGORY_MISMATCH',
  TICKET_NOT_EDITABLE: 'TICKET_NOT_EDITABLE',
  EMPTY_TICKET: 'EMPTY_TICKET',
  EMPTY_INVENTORY_NOTE: 'EMPTY_INVENTORY_NOTE',
  INVALID_AMOUNT: 'INVALID_AMOUNT',
  SESSION_ALREADY_CLOSED: 'SESSION_ALREADY_CLOSED',
  INVALID_CSV_FORMAT: 'INVALID_CSV_FORMAT',
  INVALID_CSV_HEADER: 'INVALID_CSV_HEADER',
  CSV_LIMIT_EXCEEDED: 'CSV_LIMIT_EXCEEDED',
  BACKUP_CORRUPTED: 'BACKUP_CORRUPTED',
  MIGRATION_FAILED: 'MIGRATION_FAILED',
  FILE_TRANSFER_CANCELLED: 'FILE_TRANSFER_CANCELLED',
} as const;

export type AppErrorCode = (typeof APP_ERROR_CODES)[keyof typeof APP_ERROR_CODES];
```

---

## 6. Buenas Prácticas — Vue 3.5+, Pinia y Ergonomía Touch-First (IHC)

### 6.1 Patrones Modernos de Vue 3.5+ (`<script setup lang="ts">`)

- Usa exclusivamente Composition API con `<script setup lang="ts">`.
- **Reactive Props Destructure (estable en Vue 3.5+):** Destructura `defineProps<Props>()` directamente con valores por defecto nativos de JS en lugar de `withDefaults(...)` o `toRefs(props)` (**nunca** asignes `defineProps()` a una variable intermedia antes de desestructurar). *Nota:* al pasar una prop destructurada a `watch()` o a un composable, envuélvela en un getter `() => stock`.
- **`defineModel()`:** Úsalo para enlaces bidireccionales limpios en controles de formulario (ej. selector de cantidad o campo de descuento) en lugar de declarar manualmente `modelValue` + `update:modelValue`.
- **`useTemplateRef()` y `useId()`:** Usa `useTemplateRef()` para referencias tipadas a elementos del DOM o componentes hijos, y `useId()` para pares `<label :for>` / `aria-labelledby` deterministas.
- **Memoria y limpieza:** Usa `shallowRef` / `markRaw` en colecciones grandes del catálogo y limpia timers, listeners y `URL.revokeObjectURL(...)` en `onBeforeUnmount` / `onScopeDispose`.
- **Prohibido `v-html`** en toda la aplicación (`RNF-05`). Toda cadena importada o ingresada por el usuario se renderiza con interpolación `{{ ... }}`.

```vue
<script setup lang="ts">
/**
 * @file QuantityStepper.vue
 * @description Control táctil (>= 48x48 px) para ajustar cantidades en el selector visual.
 * @satisfies RF-10, RC-01
 */

interface Props {
  /** Stock disponible máximo permitido para este artículo. */
  maxAvailable: number;
  /** Deshabilita el control cuando el artículo está agotado. */
  disabled?: boolean;
}

const { maxAvailable, disabled = false } = defineProps<Props>();
const quantity = defineModel<number>({ default: 1 });
</script>
```

### 6.2 Reglas de Pinia Stores

- Un store por dominio vertical (`catalogStore`, `ticketsStore`, `partnersStore`, `sessionStore`, `syncStore`, `settingsStore`) usando **Setup Stores** (`defineStore('tickets', () => { ... })`) para máxima coherencia con Composition API.
- **Persistencia inmediata de borradores (`RNF-09`):** Toda mutación sobre un ticket `'draft'` debe persistirse en SQLite de inmediato antes de confirmar el estado en Pinia.
- No almacenes SQL directamente en Pinia; delega siempre a `src/database/repositories/`.

### 6.3 Ergonomía Táctil e IHC (`RC-01`, `RC-02`, `RC-03`, `RF-07`)

> **Skill obligatoria de UI/UX POS:** Aplica siempre la guía especializada en `.agents/skills/pos-ui-ux-quality/SKILL.md` (`pos-ui-ux-quality`) al diseñar, crear o auditar componentes Vue y estilos.

- **Mobile-First (`360×800 px`) → XPPen Split View (`768–1279 px`):** Navegación inferior en Zona del Pulgar y *Bottom Sheet* en smartphone; *Navigation Rail* y vista dividida (*Split View*) en tableta para dedo y lápiz óptico.
- **Área táctil mínima y espaciado:** Todo botón o control interactivo debe medir al menos **`48×48 px`** (`min-h-12 min-w-12`); los CTAs primarios de cobro (`"Cobrar"`, `"Confirmar venta"`) deben medir **`>= 56 px`** de altura, manteniendo `>= 8 px` entre controles densos y `>= 12 px` de separación frente a acciones destructivas.
- **Cifras tabulares y cero emojis:** Usa `tabular-nums` en todos los precios, cantidades, comisiones y totales en `$ MXN`. **Prohibido usar emojis de sistema en UI**; utiliza únicamente iconos vectoriales de `@lucide/vue`.
- **Selector visual dedicado (`RF-07`):** Nunca agregues un input de búsqueda dentro del cuerpo del ticket activo; la selección ocurre siempre desde el selector visual con miniatura cacheada (`<= 240×240 px`).
- **Accesibilidad multimodal (`RC-02`):** Comunica stock agotado, stock bajo, método de pago y Modo Demo con **texto explícito + icono Lucide + color** (contraste mínimo `4.5:1`, WCAG 2.2 AA).
- **Confirmación en acciones destructivas (`RC-03`):** Cancelar ticket confirmado (eligiendo si se recupera stock), ejecutar corte con borradores abiertos o purgar sesiones archivadas (doble confirmación si `< 60 días`) exigen modal explícito.

---

## 7. Buenas Prácticas — Tailwind CSS, CSS y Safe Areas Android

- **Orden consistente de utilidades:** `Layout → Tamaño → Espaciado → Tipografía → Visual → Interacción → Responsivo` (automatizable con `prettier-plugin-tailwindcss`).
- **Tokens del sistema *Taller Urbano Neo-Pop*:** Usa los tokens definidos en `tailwind.config.ts` y `src/assets/css/`. Evita estilos inline (`:style`), salvo valores dinámicos en tiempo de ejecución.
- **Extracción de componentes:** Si un grupo de clases se repite en **3 o más lugares**, extráelo a `src/shared/components/`.
- **Safe Areas y Edge-to-Edge en Android moderno (Android 15/16+):** Respeta `env(safe-area-inset-top)` en el banner de Modo Demo/encabezado y `env(safe-area-inset-bottom)` en la barra de navegación inferior para evitar solapamientos con la barra de estado o gestos del sistema en smartphones y XPPen.
- **CSS puro:** Prohibido `!important` y selectores de ID para estilos. Respeta siempre `@media (prefers-reduced-motion: reduce)`.

---

## 8. Buenas Prácticas — SQLite 3 (3FN, ACID y Migraciones)

1. **Orden de pragmas al abrir BD (`IDatabaseAdapter.open`):**
   - Si `PRAGMA user_version` es `0` (BD nueva), ejecutar **`PRAGMA auto_vacuum = INCREMENTAL;`** **antes** de `WAL` y **fuera de transacción**.
   - En cada apertura ejecutar: `PRAGMA foreign_keys = ON;`, `PRAGMA journal_mode = WAL;`, `PRAGMA synchronous = NORMAL;`, `PRAGMA busy_timeout = 5000;`.
2. **Consultas 100 % parametrizadas (`RNF-05`):** Usa siempre placeholders `?`. Prohibido interpolar variables en strings SQL.
3. **Transacciones ACID (`RNF-06`):** Confirmar ticket (`draft` → `confirmed`), cancelar ticket confirmado y ejecutar corte de sesión deben correr dentro de `runTransaction(...)` (`BEGIN IMMEDIATE ... COMMIT / ROLLBACK`).
4. **Invariantes protegidos por DDL (25 tablas, 3 vistas, 3 triggers, 3FN v2.5):**
   - `product_variants` concentra cada unidad vendible (`price_cents`, `cost_cents`, `stock`, `sku`, `sanity_variant_key`, `is_default`) y todo producto simple genera 1 variante implícita (`is_default = 1`).
   - `ticket_items` referencia `variant_id` y mantiene **`UNIQUE (ticket_id, variant_id)`** para habilitar `ON CONFLICT` en `upsertTicketItem`, además de calcular disponibilidad mediante `v_variant_available_stock` y Kardex mediante `inventory_movements.variant_id`.
   - `ticket_payments` normaliza `1..3` tramos de pago único o Pago Mixto (`UNIQUE (ticket_id, payment_method_code)`) congelando por tramo `applied_commission_bps`, `applied_fixed_fee_cents` y `applied_commission_tax_bps` al confirmar.
   - `products` exige `sanity_id` no nulo cuando `product_scope = 'web_sync'`; todo alta manual nace como `'pos_only'`.
   - Entradas y puntos de venta terceros (`partner_locations`, `inventory_notes`, `inventory_note_items`, `partner_settlements`, `partner_settlement_items`) operan totalmente aislados de `work_sessions` / `session_cuts`, calculan saldo vivo con `v_partner_consignment_stock` y nunca se eliminan al purgar sesiones archivadas.
   - Folios monotónicos mediante `last_ticket_seq`, `last_inventory_note_seq` y `last_settlement_seq` en `app_settings` (nunca `MAX(folio)` ni `COUNT(*)`).
5. **Fechas en ISO-8601 UTC (`YYYY-MM-DDTHH:MM:SS.sssZ`):** Calcula fechas (incluyendo `retention_expires_at = closed_at + 60 días`) desde un reloj inyectable (`IClock`) en TypeScript.
6. **Sin `BLOB`s en SQLite (`RNF-03`):** Las miniaturas se guardan en filesystem (`local_image_path`), nunca en la base de datos.
7. **Migraciones *forward-only*:** Nunca edites una migración ya aplicada; agrega un nuevo script secuencial (`002_...sql`) incrementando `PRAGMA user_version`.

---

## 9. Contrato CSV `P6.5-C` y Manejo de Errores

- **Motor único:** Usa **PapaParse** dentro de `src/core/services/csvCodec.ts`.
- **Importación (`RF-03`):** Remover UTF-8 BOM (`\xEF\xBB\xBF`), rechazar archivos binarios (`\x00`), > `1 MB`, > `2,000` filas o > `15` columnas; soportar modo `set` (altas `web_sync` + updates agrupando variantes bajo `sanity_id`) y modo `delta` (`+N`/`-N` en plantilla ligera compatible con `web_sync` y `pos_only` por `sku`), ejecutando siempre **Dry-Run** antes de escribir en SQLite.
- **Exportación (`RF-04`):** Incluir **exclusivamente** variantes cuyo producto padre tenga `product_scope = 'web_sync' AND sanity_id IS NOT NULL`, modo `set`, cabeceras canónicas `sanity_id,variant_key,sku,slug,stock,precio,activo,updated_at,motivo`, y prefijar `'` a cualquier texto que inicie con `=`, `+`, `-`, `@`, `\t` o `\r` (anti-*CSV Formula Injection*).
- **Terminología financiera unificada (`RF-20`):**
  - **Ingreso Bruto:** `total_all_methods_gross_cents`
  - **Utilidad Bruta (antes de comisión):** `Ingreso Bruto - total_production_cost_cents`
  - **Ganancia Neta:** `net_profit_cents = Ingreso Bruto - total_production_cost_cents - total_commission_cents`
  - **Caja Física:** `physical_cash_gross_cents` (únicamente `cash`, excluyendo `transfer` y `terminal`).

---

## 10. Seguridad Local y Privacidad en Repositorio Público

- **`.gitignore` blindado desde el primer commit:** Bloquea `*.keystore`, `*.jks`, `keystore.properties`, `*.db`, `*.sqlite*`, `*.csv`, `.env*` (excepto `.env.example`), `dist/`, `android/app/build/`.
- **Respaldo de firma `.keystore`:** Se resguarda cifrado fuera del repositorio. Perderlo impide actualizar el `.apk` sin borrar la base local del dispositivo.
- **Aislamiento de Modo Demo (`RF-26`, `RC-07`):** `lectorpobre_prod.db` y `lectorpobre_demo.db` son archivos físicamente independientes. Al activar Modo Demo, el banner superior `"MODO DEMO — Datos ficticios"` debe permanecer visible en todas las rutas.
- **Respaldo y restauración (`RF-24`, `RF-25`):** Antes de exportar `lectorpobre-pos-backup-YYYYMMDD-HHmm.db`, ejecutar `PRAGMA wal_checkpoint(TRUNCATE);`. Antes de restaurar, validar `PRAGMA integrity_check` y `user_version`; si falla, lanzar `BACKUP_CORRUPTED` sin tocar la BD activa.

---

## 11. Alta Mantenibilidad y Convenciones en Testing (Unitarias, Integración y E2E)

> **Regla fundamental de Clean Code:** El código de pruebas es **código de primera clase** y debe mantener el mismo nivel de calidad, tipado estricto y mantenibilidad que `src/`. Una suite de pruebas frágil o ilegible frena el desarrollo más que no tener pruebas.

### 11.1 Principios de Alta Mantenibilidad para TODOS los Tipos de Pruebas

1. **Probar comportamiento y contratos, nunca detalles de implementación:**
   - Verifica entradas, salidas, estado en SQLite y lo que el usuario ve/hace en pantalla.
   - Si refactorizas una función privada o cambias clases de Tailwind sin alterar el comportamiento, los tests **no deben romperse**.
2. **Aislamiento total y determinismo (cero estado compartido entre tests):**
   - Cada test debe poder correr solo o en paralelo sin depender del orden de ejecución.
   - En integración SQLite (`better-sqlite3`), crea una BD limpia por test en `beforeEach` y ciérrala en `afterEach`.
   - Usa un reloj inyectable (`FakeClock`) para fechas y retención de 60 días; nunca dependas de `Date.now()` real ni de zonas horarias del servidor CI.
3. **Test Data Builders / Factories centralizados (`tests/factories/`):**
   - Prohibido copiar y pegar objetos literales de 15 propiedades en cada archivo de test.
   - Usa fábricas tipadas con *overrides* parciales (`makeProduct({ stock: 3, productScope: 'pos_only' })`, `makeTicket()`). Si el dominio agrega un campo nuevo, solo actualizas la fábrica en **un solo archivo**.
4. **DAMP sobre DRY en casos de prueba (*Descriptive And Meaningful Phrases*):**
   - Cada test sigue estrictamente **AAA** (*Arrange → Act → Assert*) separado por líneas en blanco.
   - Se prefiere un bloque *Arrange* explícito y legible en el propio test antes que ocultar precondiciones críticas en `beforeEach` anidados de 3 niveles.
5. **Un concepto lógico por test y fallos autodescriptivos:**
   - El nombre del `it(...)` en español describe escenario + resultado esperado + ID del ERS (`it('revierte el stock del primer ítem si el segundo no tiene existencias [RF-13, RNF-06]')`).
   - Evita lógica condicional (`if`, `for` complejos) dentro de un test; si hay varios casos borde (BVA), usa `it.each(...)` con tabla legible.
6. **Cero esperas arbitrarias (*Anti-Flakiness* en E2E):**
   - Prohibido `page.waitForTimeout(...)` o `sleep()` en Playwright. Usa siempre *auto-waiting* y aserciones web-first (`await expect(locator).toBeVisible()`).

### 11.2 Estándares por Nivel de Prueba

| Nivel | Motor y Ubicación | Reglas Específicas de Mantenibilidad |
|---|---|---|
| **Unitarias (`UT-*`)** | Vitest (`tests/unit/**/*.spec.ts`) | Política Anti-Mocking (*Real Code First*): sin DOM ni BD cuando sea lógica de `src/core/`. Mockear únicamente puertos en fronteras; en tests Vue usar `mount` y validar limpieza tras `wrapper.unmount()`. |
| **Integración SQLite (`IT-DB-*`)** | Vitest + `better-sqlite3` (`tests/integration/**/*.spec.ts`) | Ejecutar el script real `001_initial_schema.sql` (nunca SQL duplicado en el test). Validar constraints reales (`FOREIGN KEY`, `UNIQUE`, `CHECK`, triggers) y transacciones `ROLLBACK`. |
| **Smoke E2E (`ST-*`)** | Playwright Chromium + `sql.js` (`tests/e2e/**/*.spec.ts`) | Usar **Page Objects ligeros** (`tests/e2e/pages/`) y locators accesibles por prioridad: `getByRole` → `getByLabel` → `getByText` → `data-testid` (nunca selectores CSS frágiles como `.btn-primary > div:nth-child(2)`). Correr siempre contra el **build de producción** (`pnpm build && pnpm preview`), no contra el dev server. |

### 11.3 Ejemplo de Fábrica y Test Mantenible

```typescript
// tests/factories/productFactory.ts
import type { Product, ProductVariant } from '@/core/domain/product';

/** Crea un producto padre válido por defecto permitiendo sobreescribir solo los campos relevantes del test. */
export function makeProduct(overrides: Partial<Product> = {}): Product {
  return {
    id: 'prod-test-1',
    sanityId: null,
    slug: 'llavero-bandido-acrilico',
    name: 'Llavero Bandido Acrílico',
    categoryId: 'cat-keychains',
    isActive: true,
    productScope: 'pos_only',
    ...overrides,
  };
}

/** Crea una variante vendible válida por defecto para pruebas de stock, tickets y CSV P6.5-C. */
export function makeVariant(overrides: Partial<ProductVariant> = {}): ProductVariant {
  return {
    id: 'var-test-1',
    productId: 'prod-test-1',
    sanityVariantKey: null,
    sku: 'LP-TEST-001',
    label: 'Estándar',
    isDefault: true,
    stock: 10,
    priceCents: 10_000,
    costCents: 4_000,
    isActive: true,
    ...overrides,
  };
}
```

### 11.4 Umbrales Mínimos de Cobertura (CI)

- `src/core/`: **≥ 90 %** (ramas)
- `src/database/`: **≥ 85 %** (integración SQLite real)
- `src/modules/*/store`: **≥ 70 %**
- Global del proyecto: **≥ 75 %** en MVP (**≥ 80 %** en v1.0)

---

## 12. Estrategia de Ramas, Git y Conventional Commits

### 12.1 Modelo de Ramas (Solo Dev + Portafolio Limpio)

- **`main`**: Siempre estable, compilable y con CI en verde. Solo recibe merges desde `develop` o `hotfix/*` y se etiqueta con versiones semánticas (`v0.1.0`, `v1.0.0`).
- **`develop`**: Rama de integración del MVP y nuevas iteraciones.
- **Ramas de trabajo cortas** (creadas desde `develop`, integradas vía Pull Request):
  - `feat/<id-o-modulo>-<descripcion>` (ej. `feat/RF-09-multi-ticket-drafts`)
  - `fix/<descripcion>` (ej. `fix/auto-vacuum-before-wal`)
  - `refactor/<descripcion>` · `test/<descripcion>` · `docs/<descripcion>` · `chore/<descripcion>`

### 12.2 Conventional Commits

Formato obligatorio: `<tipo>(<scope>): <descripción en español> [RF-XX / RNF-XX]`

```text
feat(pos): implementar selector visual con miniaturas cacheadas [RF-07]
feat(database): agregar migración 001 en 3FN con 3 triggers de subcategorías [RNF-07]
fix(sessions): excluir transferencia y terminal del balance de caja física [RF-19]
test(csv): agregar pruebas anti-CSV Formula Injection y UTF-8 BOM [UT-CSV-01, UT-CSV-06, RNF-08]
refactor(core): extraer cálculo de comisiones en basis points a money.ts [RNF-06]
docs(guidelines): actualizar estándares Vue 3.5+, ESLint 9 y mantenibilidad en tests
```

**Tipos permitidos:** `feat` · `fix` · `refactor` · `test` · `docs` · `chore` · `perf` · `style` · `ci`

- **Control de versiones:** actualiza `CHANGELOG.md` en español (formato **Keep a Changelog** + **SemVer**) ante cambios relevantes o releases `develop` → `main`, y etiqueta los PRs acorde a `.github/release.yml`.

---

## 13. Directivas para Agentes IA

Reglas obligatorias para cualquier agente de codificación IA que contribuya a `lectorpobre-pos`:

1. **Lee la línea base antes de programar:** Revisa `docs/ERS_LectorPobre_POS.md`, `docs/Planificacion_BaseDatos_SQL_LectorPobre_POS.md`, `docs/Arquitectura_Detallada_LectorPobre_POS.md`, `.agents/skills/pos-ui-ux-quality/SKILL.md` y `.agents/rules/quality-security-sonarqube.md`. No agregues funcionalidades fuera de alcance (sin login, sin roles, sin impresión térmica, sin piezas defectuosas, sin SDK directo de Sanity, sin buscador dentro del ticket).
2. **Respeta la regla de idioma:** 100 % código (y helpers de tests) en inglés; 100 % comentarios, JSDoc, textos UI y descripciones de tests en español.
3. **Usa APIs modernas y UI Mobile-First/Tableta:** Vue 3.5+ (Reactive Props Destructure sin variable intermedia, `defineModel`, `useTemplateRef`, `useId`), ESLint 9 Flat Config, `import type`, objetos `as const`, `tabular-nums` en montos MXN y cero emojis.
4. **Protege la frontera hexagonal y la integridad SQL:** Nunca importes `@capacitor/*` fuera de `src/platform/`, dinero siempre en centavos `INTEGER`, SQL parametrizado (`?`), prohibido `v-html` y `any`, `UNIQUE (ticket_id, variant_id)` en `ticket_items`, y `auto_vacuum = INCREMENTAL` antes de `WAL` en BD nueva.
5. **Escribe tests mantenibles (Anti-Mocking):** Usa `tests/factories/`, AAA limpio, `FakeClock`, `better-sqlite3` sobre el DDL real, `wrapper.unmount()` en Vue y locators accesibles en Playwright (sin `waitForTimeout`, viewports `360×800` y `1024×768`).
6. **Verifica antes de entregar:** Ejecuta `pnpm exec vue-tsc --noEmit`, `pnpm lint`, `pnpm run test:coverage` y `pnpm build` (y audita con `.agents/skills/check-pr/SKILL.md`).

---

## 14. Entorno Local y Troubleshooting (Windows / pnpm)

- **Error `"pnpm no se reconoce como un comando interno o externo"`:** Instala `pnpm` con el instalador oficial (`iwr https://get.pnpm.io/install.ps1 -useb | iex`) o antepón `npx pnpm <comando>`.
- **Error `ERR_PNPM_IGNORED_BUILDS` (ej. `esbuild` o `better-sqlite3`):** Ejecuta `npx pnpm approve-builds`, selecciona los paquetes requeridos con `<espacio>`, confirma con `<enter>` y vuelve a correr `pnpm install`.

---

*Última actualización: Diciembre 2026 · Aplica a `lectorpobre-pos` (ERS v1.6 / BD SQL 3FN v2.5 / Arquitectura v2.6).*