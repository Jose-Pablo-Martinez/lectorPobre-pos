---
trigger: glob
description: "Reglas estrictas de SonarCloud (0 issues, <1% duplicación), seguridad local/CSV/SQLite, frontera hexagonal, principios SOLID/DRY/SRP y estándares UI/UX Mobile-First + Tableta XPPen de lectorpobre-pos."
globs: "src/**, eslint.config.*, tailwind.config.*, vite.config.*"
---

# Reglas Especializadas — Calidad SonarCloud, Seguridad y UI/UX (`lectorpobre-pos`)

Aplica estas reglas en cualquier creación, edición o refactorización de código productivo en `lectorpobre-pos`.

## 1. SonarCloud — `0` Issues y `< 1 %` Duplicación (CPD)
- **Calidad cero tolerancia (`RC-04`):** `0` Bugs, `0` Vulnerabilidades, `0` Security Hotspots sin justificación, `0` Code Smells y `< 1 %` de duplicación en código nuevo.
- **Complejidad cognitiva `<= 15` por función:** usa *guard clauses* con retorno temprano, mantén anidamiento máximo de `2–3` niveles y funciones cortas (`<= 25` líneas en `src/core/`, `<= 45` líneas en stores/repositorios, máximo `3` parámetros o DTO tipado).
- **DRY en lógica y UI:** nunca copies ni pegues bloques de lógica, validadores CSV o transformaciones; extrae helpers puros en `src/core/services/`. Si una combinación de clases Tailwind se repite en **`>= 3` lugares**, extráela a un componente reutilizable en `src/shared/components/`.
- **Prevención explícita de reglas frecuentes de SonarCloud / SonarLint:**
  - `S3776` (Complejidad cognitiva `<= 15`) y **anti-archivos/clases Dios** (`<= 300` líneas por módulo de servicio como techo blando): divide por SRP en módulos cohesivos cuando un archivo concentre flujos o estrategias independientes y sustituye cadenas largas de `if/else` por mapas de estrategias tipados (`Readonly<Record<Tipo, fn>>`).
  - `S4043` (Inmutabilidad de arreglos): usa `.toReversed()` y `.toSorted(...)` (ES2023) en lugar de mutar arreglos in-place con `.reverse()` o `.sort(...)`.
  - `S7763` (Re-exportaciones directas): usa `export { symbol } from './modulo'` cuando el archivo actual no consume internamente el símbolo re-exportado.
  - `S7758`, `S3358`, `S4624`, `S7778` (estilo moderno y legibilidad): prefiere `String#codePointAt()` sobre `charCodeAt()`, evita ternarios anidados (`S3358`) y *template literals* anidados (`S4624`) extrayendo helpers puros o guard clauses, y agrupa llamadas consecutivas a `Array#push()` en una sola invocación multiargumento (`S7778`).
  - `S5852` (ReDoS): prohibidos cuantificadores anidados o regexes con backtracking superlineal (especialmente en validación de SKU, slugs y parseo CSV); usa regexes lineales o operaciones simples de cadena.
  - `S6819` (HTML semántico): usa `<button>`, `<nav>`, `<main>`, `<fieldset>`/`<legend>` en lugar de `<div>` o `<span>` clickables con `role`.
  - Cero variables, parámetros, tipos o imports sin usar; cero promesas sin manejar (`void`/await + manejo explícito); cero `console.log` residuales; cero `catch {}` vacíos; cero supresiones (`NOSONAR`, `@ts-ignore`, `@ts-expect-error`, `eslint-disable`) sin justificación técnica documentada.
  - Usa `crypto.randomUUID()` / `crypto.getRandomValues()` (nunca `Math.random()`) para generar UUIDs, folios auxiliares o identificadores.

## 2. Arquitectura Hexagonal y Estándares Modernos (`RNF-10`)
- **Fronteras inmutables:**
  1. `src/core/` (dominio puro): prohibido importar `vue`, `pinia`, DOM, `@capacitor/*`, `@tauri-apps/*` o `src/database/`.
  2. `src/modules/`, `src/shared/` y `src/database/`: prohibido importar `@capacitor/*` o `@tauri-apps/*`. Todo acceso nativo entra por los 4 puertos en `src/core/ports/` (`IDatabaseAdapter`, `IFileTransferAdapter`, `IDeviceFeedbackAdapter`, `IPreferencesAdapter`).
  3. `src/platform/`: única capa autorizada para importar plugins nativos (`capacitor/`, `web/`, y futuro `tauri/`).
  4. Cero dependencias circulares entre slices de `src/modules/`; lo compartido vive en `src/shared/`.
- **ESLint 9+ Flat Config:** usa exclusivamente `eslint.config.*` (nunca `.eslintrc.*`) manteniendo activas las reglas `no-restricted-imports` sobre la frontera hexagonal.
- **TypeScript 5 estricto:** `strict: true`, `noImplicitAny: true`, `noUncheckedIndexedAccess: true`, `verbatimModuleSyntax: true` (`import type` obligatorio). Prohibido `any` y `as any`; usa `unknown` + *type guards*, `as const` + tipos unión en lugar de `enum` de runtime, `satisfies` para validar mapas/contratos preservando inferencia literal y `readonly` en arreglos/DTOs de dominio.
- **Vue 3.5+ nativo (`<script setup lang="ts">`):**
  - Solo presentación y eventos en `.vue`; lógica de negocio/monetaria en `src/core/`, estado en Pinia Setup Stores (`defineStore('name', () => { ... })`) y SQL en `src/database/repositories/`.
  - Usa *Reactive Props Destructure* directamente en `defineProps<Props>()` con defaults nativos de JS (**nunca** asignes `defineProps()` a una variable intermedia antes de desestructurar), `defineModel<T>()`, `useTemplateRef<HTMLElement>('key')` y `useId()`.
  - Usa `shallowRef` para catálogos/listados largos (`<= 2,000` ítems), `markRaw` para instancias externas pesadas, y limpia siempre `setTimeout`, `setInterval`, listeners y `URL.revokeObjectURL(...)` en `onBeforeUnmount` / `onScopeDispose`.
  - **Persistencia inmediata (`RNF-09`):** toda mutación en un ticket `'draft'` debe persistirse en SQLite de inmediato antes de confirmar el estado en Pinia.
- **Idioma y trazabilidad:** código, archivos, tablas SQL y símbolos 100 % en **inglés**; comentarios del *por qué*, JSDoc (`@file`, `@description`, `@param`, `@returns`, `@throws`, `@satisfies RF-XX, RNF-XX, RC-XX`) y textos UI en **español**.

## 3. Seguridad Local, Dinero, CSV y Privacidad (`RNF-05`, `RNF-06`, `SEC-01`)
- **SQL 100 % parametrizado:** usa siempre placeholders `?`; prohibida la interpolación o concatenación de variables en strings SQL.
- **Cero `v-html`:** renderiza toda cadena (nombres de productos, notas, CSV importado) mediante interpolación declarativa `{{ ... }}` para prevenir XSS.
- **Aritmética monetaria exacta:** dinero exclusivamente en **centavos enteros MXN (`INTEGER`)** y comisiones en **basis points (`bps`, `500 = 5.00 %`)**; prohibido operar precios con flotantes. Redondea comisiones por ticket confirmado y distingue `physical_cash_gross_cents` (solo `cash`) de `transfer` y `terminal`.
- **Contrato CSV `P6.5-C` v2 (`RF-03`, `RF-04`, `RNF-08`):** usa `PapaParse` en `src/core/services/csvCodec.ts`. En importación: remueve BOM UTF-8, rechaza binarios (`\x00`), archivos `> 1 MB`, `> 2,000` filas o `> 15` columnas y exige **Dry-Run** previo. En exportación: incluye exclusivamente `product_scope = 'web_sync' AND sanity_id IS NOT NULL`, modo `set` y neutraliza celdas que inicien con `=`, `+`, `-`, `@`, `\t`, `\r` prefijando `'` (anti-*CSV Formula Injection*).
- **Respaldo, aislamiento y secretos (`SEC-01`):** ejecuta `PRAGMA wal_checkpoint(TRUNCATE);` antes de exportar backup y valida `PRAGMA integrity_check` + `user_version` antes de restaurar (`BACKUP_CORRUPTED`). Mantén separados `lectorpobre_prod.db` y `lectorpobre_demo.db`. Cero secretos, `.keystore`, `.jks`, `.db`, `.sqlite*` o `.csv` reales en Git (verificado con Gitleaks).

## 4. Eficiencia en Dispositivo Móvil (`RNF-02`, `RNF-03`, `RNF-04`)
- Mantén consumo de RAM `<= 150 MB` con hasta `2,000` productos/variantes paginando o virtualizando listas largas y cargando miniaturas optimizadas (`<= 240×240 px`, sin duplicar descargas cuando una variante hereda `products.local_image_path`).
- Cero `BLOB`s en SQLite; base local `< 20 MB` mediante `auto_vacuum = INCREMENTAL` y purga controlada.
- Latencias objetivo en dispositivo: búsqueda/filtro `< 100 ms`, confirmación ACID de ticket `< 50 ms`, exportación CSV `< 500 ms`.

## 5. UI/UX Mobile-First + Tableta XPPen (`RC-01`..`RC-07`)
> **Skill obligatoria de UI/UX POS:** Antes de diseñar, crear, modificar o auditar cualquier vista, componente Vue, *Bottom Sheet*, modal o estilo Tailwind/CSS, carga y aplica `.agents/skills/pos-ui-ux-quality/SKILL.md` (skill `pos-ui-ux-quality`).

- **Adaptabilidad:** Mobile-First (`360×800 px`, *Bottom Tab Bar* + *Bottom Sheet* en Zona del Pulgar) → Tableta XPPen (`768–1279 px`, *Navigation Rail* + *Split View* para dedo y stylus).
- **Ergonomía e IHC:** targets `>= 48×48 px` (`min-h-12 min-w-12`), CTAs primarios de cobro `>= 56 px`, separación `>= 8 px` entre botones densos y `>= 12 px` frente a acciones destructivas, `tabular-nums` en todo importe `$ MXN`, confirmaciones modales (`RC-03`) y hápticos (`IDeviceFeedbackAdapter`).
- **Invariantes de interfaz:** **cero emojis** (solo `@lucide/vue`), contraste `>= 4.5:1`, estados multimodales (texto + icono + color), `env(safe-area-inset-*)`, prohibido buscador dentro del ticket activo (`RF-07`) y banner `"MODO DEMO — Datos ficticios"` persistente en todas las rutas (`RC-07`).
