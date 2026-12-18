# Plan de Verificación y Validación (V&V) — `lectorpobre-pos`

> **Versión:** 2.6 (Alineada con ERS v1.6, BD SQL 3FN v2.5 y Arquitectura v2.6)  
> **Proyecto:** `lectorpobre-pos` — App Offline-First de Punto de Venta e Inventario (`.apk` Android / XPPen) para **Lector Pobre**  
> **Basado en:** [`ERS_LectorPobre_POS.md`](ERS_LectorPobre_POS.md) · [`Planificacion_BaseDatos_SQL_LectorPobre_POS.md`](Planificacion_BaseDatos_SQL_LectorPobre_POS.md) · [`Arquitectura_Detallada_LectorPobre_POS.md`](Arquitectura_Detallada_LectorPobre_POS.md) · [`stack_tecnologico.md`](stack_tecnologico.md) · Referencia web: `docs/VyV_LectorPobre.md` en el repositorio `lectorpobre`  
> **Estándar de referencia:** IEEE 829 (documentación de pruebas) · ISO/IEC 25010 (calidad de software)  
> **Restricciones del proyecto:** **1 solo desarrollador** · **Ejecución 100 % local offline (`.apk` Android, sin login ni impresión térmica)** · **Entrega rápida de MVP funcional**

---

## Tabla de Contenido

1. [Introducción, Alcance y Contexto (Solo Dev + Offline APK)](#1-introducción-alcance-y-contexto-solo-dev--offline-apk)
2. [Justificación de Herramientas Seleccionadas y Descartadas](#2-justificación-de-herramientas-seleccionadas-y-descartadas)
3. [Estrategia Pragmática de Testing](#3-estrategia-pragmática-de-testing)
4. [Pipeline Obligatorio en GitHub Actions (CI/CD)](#4-pipeline-obligatorio-en-github-actions-cicd)
5. [Pruebas Unitarias (`UT-*`)](#5-pruebas-unitarias-ut-)
6. [Pruebas de Integración con SQLite Real (`IT-DB-*`)](#6-pruebas-de-integración-con-sqlite-real-it-db-)
7. [Pruebas de Sistema / Smoke E2E (`ST-*`) y Rendimiento Local (`PT-01`)](#7-pruebas-de-sistema--smoke-e2e-st--y-rendimiento-local-pt-01)
8. [Pruebas de Seguridad Local y Privacidad de Portafolio (`SEC-*`)](#8-pruebas-de-seguridad-local-y-privacidad-de-portafolio-sec-)
9. [Pruebas de Aceptación en Hardware Real (UAT)](#9-pruebas-de-aceptación-en-hardware-real-uat)
10. [Criterios de Entrada/Salida y Cobertura Diferenciada](#10-criterios-de-entradasalida-y-cobertura-diferenciada)
11. [Matriz de Riesgos](#11-matriz-de-riesgos)
12. [Hoja de Ruta de V&V: MVP Rápido vs. Post-MVP](#12-hoja-de-ruta-de-vv-mvp-rápido-vs-post-mvp)
13. [Matriz de Trazabilidad Completa (`ERS v1.6` → Pruebas)](#13-matriz-de-trazabilidad-completa-ers-v16--pruebas)

---

## 1. Introducción, Alcance y Contexto (Solo Dev + Offline APK)

### 1.1 Propósito

Este documento define qué se verifica y valida en `lectorpobre-pos`, con qué herramientas exactas y en qué orden para lograr un **MVP funcional en poco tiempo sin sacrificar confiabilidad financiera ni integridad de inventario**.

- **Verificación:** ¿estamos construyendo la app *correctamente*? (reglas hexagonales, esquema SQLite en 3FN, aritmética en centavos MXN y *basis points*, transacciones ACID en multi-tickets y cortes, exportador PDF sencillo y parser/serializador CSV `P6.5-C`).
- **Validación:** ¿estamos construyendo la app *correcta*? (operación fluida con una mano en smartphone o stylus en XPPen sin internet en un bazar, selector visual de artículos con preview sin buscador dentro del ticket, cálculo exacto de efectivo físico excluyendo transferencia/terminal y respaldo en 1 botón).

### 1.2 Alcance (Fase 1 — MVP Mobile/Tablet `.apk`)

| Capa | Tecnología | Niveles de prueba aplicables |
|---|---|---|
| Núcleo de dominio, CSV y PDF (`src/core/`) | TypeScript puro + PapaParse + constructor PDF | Unitarias (Vitest) + Contratos CSV `P6.5-C` |
| Persistencia relacional 3FN (`src/database/`) | SQLite 3 (**25 tablas**, **3 vistas**, **3 triggers**) | Integración real en memoria (`better-sqlite3` en Vitest Node; `sql.js` en navegador/Playwright) + Benchmark |
| Estado reactivo (`src/modules/*/store`) | Pinia | Unitarias + Integración ligera |
| Interfaz Touch-First / IHC (`src/modules/`) | Vue 3 + Tailwind CSS | Smoke E2E (Playwright Chromium + `sql.js`) + UAT en Android/XPPen |
| Empaquetado nativo (`android/`) | Capacitor + Gradle | Build CI + UAT en dispositivo físico (Share, Haptics, Respaldo `.db`, Update `.apk`) |

### 1.3 Fuera de Alcance

- **Servicios en la nube y Web:** No se prueba Sanity Studio, Vercel ni el Panel Web `admin/` (cubiertos en `docs/VyV_LectorPobre.md` dentro del repositorio web `lectorpobre`); aquí se valida el **contrato CSV `P6.5-C`** (tanto importación con alta automática de nuevos productos web como exportación filtrada).
- **Roles, inicio de sesión e impresión térmica:** Excluidos explícitamente por el ERS (`RF-15`, `RF-27`).
- **Piezas defectuosas / segunda calidad:** Excluidas del inventario web y del POS por regla de negocio.
- **Compilación PC (Tauri v2):** Queda para Fase 2; en Fase 1 solo se verifica que la frontera `src/core/ports/` no se rompa.

---

## 2. Justificación de Herramientas Seleccionadas y Descartadas

Para evitar sobreingeniería incompatible con **1 desarrollador**, **ejecución 100 % offline en `.apk` Android** y **entrega rápida del MVP**, la siguiente matriz justifica qué prácticas de V&V se adoptan desde el día 1 y cuáles se descartan por pertenecer a backends web distribuidos:

| Herramienta / Práctica | Decisión para `lectorpobre-pos` | Justificación Técnica y Pragmática |
|---|---|---|
| **GitHub + GitHub Actions (CI)** | **OBLIGATORIO (Día 1)** | Automatiza lint, typecheck, tests, seguridad y build de `.apk` debug en cada PR/push sin consumir tiempo manual. |
| **Vitest + `@vue/test-utils` + cobertura V8** | **ADOPTADA (Día 1)** | Corre en segundos en CI; cubre centavos MXN, promociones, comisiones configurables (`% + cuota fija + IVA`, `terminal` 5 % por defecto), corte físico + fondo/arqueo vs. `transfer`/`terminal`, filtro `web_sync` vs. `pos_only` y CSV `P6.5-C`. |
| **SQLite real en Vitest (`better-sqlite3`) + Web (`sql.js`)** | **ADOPTADA (Día 1)** *(reemplaza Testcontainers)* | `better-sqlite3` ejecuta el DDL 3FN real (`001_initial_schema.sql`, `PRAGMA foreign_keys = ON`, vistas, 3 triggers y `ROLLBACK`) en milisegundos dentro de Node/Vitest; `sql.js` ejecuta el mismo SQL en navegador y Playwright. |
| **ESLint + `vue-tsc` + `no-restricted-imports`** | **ADOPTADA (Día 1)** | Bloquea errores de tipos y garantiza que UI/Pinia/dominio nunca importen `@capacitor/*`. |
| **`gitleaks` + `pnpm audit`** | **ADOPTADA (Día 1)** | Evita fugas de `.keystore`, `.db` reales o CSVs del negocio en GitHub público. |
| **SonarCloud** | **ADOPTADA (Ligera / Post-MVP inmediato)** | Gratuita para repositorios públicos; verifica Quality Gate sin infraestructura extra. |
| **Playwright E2E** | **ADOPTADA (Smoke Ligera — Iteración 2)** | **Solo Chromium** emulando `360×800` (celular) y `1024×768` (XPPen) sobre adaptador Web (`sql.js`) + Modo Demo. |
| **UAT Manual en Hardware Real** | **ADOPTADA (Antes de cada `.apk`)** | Insustituible para probar vibración háptica, hoja Android Share (CSV/PDF/Backup `.db`), stylus XPPen, modo avión y actualización de `.apk`. |
| **OWASP ZAP / Postman+Newman / k6 / Cucumber / Redis / Docker** | **DESCARTADAS** | Inaplicables en una app móvil offline local sin endpoints HTTP ni microservicios; reemplazadas por Vitest, `PT-01` (benchmark 2,000 productos) y SQLite en memoria. |

---

## 3. Estrategia Pragmática de Testing

### 3.1 Pirámide Adaptada para 1 Desarrollador

```text
              ┌───────────────────────────────────┐
              │   UAT Manual en Android / XPPen   │  ← Checklist pre-APK (hápticos, Share, PDFs, Backup 1-botón)
              ├───────────────────────────────────┤
              │   Smoke E2E (Playwright + sql.js) │  ← 8 flujos críticos (celular 360x800 + XPPen 1024x768)
              ├───────────────────────────────────┤
              │   Integración SQLite (better-sqlite3) │ ← 25 tablas, FKs, 3 vistas, 3 triggers, multi-ticket, split, promos, terceros
              ├───────────────────────────────────┤
              │   Unitarias + Contratos CSV/PDF   │  ← Centavos, bps+fija+IVA, promos, consignación, efectivo físico, PDFs y CSV set/delta
              └───────────────────────────────────┘
    Base continua (CI GitHub Actions): vue-tsc · ESLint · gitleaks · pnpm audit · SonarCloud
```

### 3.2 Principios Operativos

1. **Probar donde duele perder dinero, stock o historial:** Prioridad absoluta a multi-tickets en borrador por variante (`v_variant_available_stock`), motor de promociones y descuentos (`promotionEngine.ts`), confirmación ACID, cancelación decidiendo devolución o no de stock, balance de corte (efectivo físico sin transferencia/terminal ni fondo inicial, comisiones variables `% + fija + IVA`, arqueo opcional y utilidad neta con `cost_cents` por variante), filtrado `web_sync` vs. `pos_only` y respaldo `.db`.
2. **Cero pruebas frágiles o redundantes:** No escribir unit tests para utilidades visuales de Tailwind ni mocks complejos cuando SQLite en memoria valida el SQL real.
3. **Determinismo total:** Reloj inyectable para validar `created_at` y la retención mínima de **2 meses** (`closed_at + 60 días`), y semillas deterministas para Modo Demo.
4. **Trazabilidad directa al ERS:** Cada prueba referencia los identificadores `RF-*`, `RNF-*` y `RC-*` definidos en [`ERS_LectorPobre_POS.md`](ERS_LectorPobre_POS.md).

---

## 4. Pipeline Obligatorio en GitHub Actions (CI/CD)

### 4.1 Grafo del Pipeline (`.github/workflows/ci.yml`)

Diseñado para completar el feedback de PR en **menos de 4–5 minutos**:

```text
  push / PR ──► [quality-and-tests] (typecheck + lint + vitest + sqlite + build)
                        │
                        ├──► [security-scan] (gitleaks + pnpm audit)
                        ├──► [sonarcloud]    (Quality Gate en repo público)
                        ├──► [e2e-smoke]     (Playwright Chromium — Iteración 2 / main)
                        └──► [android-apk]   (solo en push a main o tags v*: assembleDebug)
```

### 4.2 Esqueleto de `.github/workflows/ci.yml`

```yaml
name: ci

on:
  push:
    branches: [main, develop]
    tags: ['v*']
  pull_request:
    branches: [main, develop]

concurrency:
  group: ci-${{ github.ref }}
  cancel-in-progress: true

permissions:
  contents: read

jobs:
  quality-and-tests:
    runs-on: ubuntu-24.04
    steps:
      - uses: actions/checkout@v4
      - uses: pnpm/action-setup@v6 # Lee packageManager desde package.json
      - uses: actions/setup-node@v7
        with:
          node-version: '22'
          cache: pnpm
      - run: pnpm install --frozen-lockfile
      - run: pnpm exec vue-tsc --noEmit
      - run: pnpm lint
      - run: pnpm test:coverage
      - run: pnpm build
      - uses: actions/upload-artifact@v4
        if: always()
        with:
          name: test-reports
          path: coverage/

  security-scan:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
        with:
          fetch-depth: 0
      - uses: gitleaks/gitleaks-action@v2
        env:
          GITHUB_TOKEN: ${{ secrets.GITHUB_TOKEN }}
      - uses: pnpm/action-setup@v6
      - uses: actions/setup-node@v7
        with:
          node-version: '22'
          cache: pnpm
      - run: pnpm install --frozen-lockfile
      - run: pnpm audit --audit-level=high

  sonarcloud:
    needs: quality-and-tests
    if: github.event_name == 'pull_request' || github.ref == 'refs/heads/main'
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
        with:
          fetch-depth: 0
      - uses: actions/download-artifact@v4
        with:
          name: test-reports
          path: coverage/
      - uses: SonarSource/sonarqube-scan-action@v5
        env:
          SONAR_TOKEN: ${{ secrets.SONAR_TOKEN }}

  e2e-smoke:
    needs: quality-and-tests
    runs-on: ubuntu-24.04
    timeout-minutes: 10
    steps:
      - uses: actions/checkout@v4
      - uses: pnpm/action-setup@v6
      - uses: actions/setup-node@v7
        with:
          node-version: '22'
          cache: pnpm
      - run: pnpm install --frozen-lockfile
      - name: Cache Playwright browsers
        id: playwright-cache
        uses: actions/cache@v4
        with:
          path: ~/.cache/ms-playwright
          key: playwright-chromium-ubuntu-24.04-${{ hashFiles('pnpm-lock.yaml') }}
      - name: Install Playwright browsers
        if: steps.playwright-cache.outputs.cache-hit != 'true'
        run: pnpm exec playwright install chromium
      - run: pnpm test:e2e
      - uses: actions/upload-artifact@v4
        if: always()
        with:
          name: playwright-report
          path: playwright-report/

  android-apk-build:
    needs: [quality-and-tests, security-scan]
    if: github.ref == 'refs/heads/main' || startsWith(github.ref, 'refs/tags/v')
    runs-on: ubuntu-24.04
    steps:
      - uses: actions/checkout@v4
      - uses: pnpm/action-setup@v6
      - uses: actions/setup-node@v7
        with:
          node-version: '22'
          cache: pnpm
      - uses: actions/setup-java@v5
        with:
          distribution: temurin
          java-version: '21'
      - run: pnpm install --frozen-lockfile
      - run: pnpm build
      - run: pnpm exec cap sync android
      - run: cd android && ./gradlew assembleDebug
      - uses: actions/upload-artifact@v4
        with:
          name: lectorpobre-pos-debug-apk
          path: android/app/build/outputs/apk/debug/app-debug.apk
```

> **Protección de ramas para 1 desarrollador:** En `main`, exigir que `quality-and-tests` y `security-scan` pasen en verde antes de hacer merge, **sin** exigir aprobación de un segundo revisor.  
> **Nota para `e2e-smoke`:** El archivo `playwright.config.ts` debe configurar `webServer` (`command: 'pnpm build && pnpm preview --port 4173'`, `url: 'http://localhost:4173'`) para levantar automáticamente la aplicación en Modo Demo (`sql.js`) antes de ejecutar `pnpm test:e2e` en CI.

---

## 5. Pruebas Unitarias (`UT-*`)

Ejecutadas con **Vitest + `@vue/test-utils`**, sin acceso a red ni a Capacitor nativo.

### 5.1 Dominio Monetario, Stock, Multi-Ticket y Cortes (`tests/unit/core/`)

| ID | Caso de Prueba | Escenario / BVA | Resultado Esperado | Req. ERS |
|---|---|---|---|---|
| `UT-DOM-01` | Aritmética exacta en centavos MXN | `$19.90 + $0.10` (`1990 + 10`) | `2000` (`"$20.00"`), cero errores flotantes | `RNF-06` |
| `UT-DOM-02` | Cálculo de comisión Terminal (5 %), Ingreso Bruto, Utilidad Bruta y Ganancia Neta (incl. variantes) | Venta `10000` ($100) de 2 variantes del mismo diseño con costos `1500` y `2500`, comisión `500 bps` | Ingreso Bruto = `10000` ($100.00), Utilidad Bruta antes de comisión = `6000` ($60.00), comisión = `500` ($5.00), neto tras comisión = `9500` ($95.00), Ganancia Neta = `5500` ($55.00) | `RF-13`, `RF-20` |
| `UT-DOM-03` | Desglose de Corte: Efectivo Físico vs. Transferencia y Terminal (Tarjeta) | Tickets: `$300` `cash` + `$200` `transfer` + `$100` `terminal` (5 %) | Bruto total = `$600`, `physical_cash_gross_cents` = **`30000` ($300)** (excluye `$300` de transferencia/terminal), neto terminal = `$95` | `RF-19`, `RF-20` |
| `UT-DOM-04` | Validación de cupo en Multi-Ticket (`v_variant_available_stock`) | Variante A stock `3` (Ticket 1 reserva `2`) y Variante B hermana stock `5` (Ticket 2 añade `1` de A, intenta `2` de A, y añade `4` de B) | Permite `1` de A (`3 - 2 = 1`) y `4` de B sin interferencia; rechaza `2` de A con `INSUFFICIENT_STOCK` | `RF-09`, `RF-10` |
| `UT-DOM-05` | Evaluación de semáforo de stock por variante y agregado padre | BVA umbral `5`: stock `0`, `1`, `5`, `6`; padre con 1 variante `0` y 1 variante `3` | Variante: `out_of_stock`, `low_stock`, `low_stock`, `available`; padre agregado: `low_stock` (solo `out_of_stock` si todas están en `0`) | `RF-05` |
| `UT-DOM-06` | Filtro estricto de exportación Web (`P6.5-C` v2) y herencia de imagen | Productos/variantes `web_sync` vs `pos_only` × `sanity_id` nulo/presente + variante sin `imagen_variante_url` | Solo pasan variantes cuyo padre tiene `product_scope === 'web_sync' && sanity_id !== null`; variante sin foto propia hereda miniatura del padre sin duplicar descarga | `RF-04`, `RNF-03` |
| `UT-DOM-07` | Búsqueda difusa (incl. variantes/SKU) y filtrado multi-subcategoría `AND` | Query con acentos/typos o SKU de variante + 2 subcategorías seleccionadas | Coincide insensible a acentos sobre nombre, etiqueta/atributos de variante y SKU, y cumple `AND` | `RF-06` |
| `UT-DOM-08` | Generación de PDF sencillo de ticket con etiqueta de variante | Ticket con 1 producto simple y 1 variante (`Grande · Holográfico`), fecha/hora ISO local y método de pago | Devuelve bytes PDF válidos (`%PDF-`) con folio, fecha/hora, nombre + etiqueta de variante y total | `RF-16` |
| `UT-DOM-09` | Cálculo contable de liquidación en consignación y compra en firme (`partnerCalculator.ts`) | 3 piezas vendidas a `$100.00`, costo `$35.00`, comisión aliado `20 %` (`2000 bps`) | Bruto `30000` ($300), comisión aliado `6000` ($60), pago neto `24000` ($240), costo `10500` ($105), ganancia neta `13500` ($135) | `RF-30` |
| `UT-DOM-10` | Generación de PDFs sencillos de Nota de Entrada, Remisión/Consignación y Liquidación (`inventoryNotePdfBuilder.ts`) | Notas con folio (`ENT-`/`REM-`/`LIQ-`), fecha/hora, aliado (*Casa Esmeralda*), variantes y montos | Devuelve bytes PDF válidos (`%PDF-`) con encabezado del documento, detalle congelado, estado/comisión y leyenda sin validez fiscal | `RF-28`, `RF-29`, `RF-30` |
| `UT-DOM-11` | Cálculo de comisiones variables (`% + cuota fija + IVA`), validación de Pago Mixto y cambio en efectivo (`money.ts` / `cutCalculator.ts`) | Ticket `$0.00` (cortesía) vs `$500.00` con `299 bps + $1.00 + 16 % IVA` (`1850` centavos); Pago Mixto `$180.00` (`$100` `cash` + `$80` `terminal 5 %` → comisión `$4.00`, 1 ticket en corte); cambio sobre `$135.00` pagando con `$200.00` vs `$100.00` | `$0.00` retorna comisión `0`; `$500.00` retorna `1850`; Pago Mixto rechaza suma distinta de `$180.00` o método duplicado y solo cobra comisión sobre `$80.00`; cambio `$65.00` o faltante `-$35.00` | `RF-35`, `RF-36`, `RF-38`, `RNF-06` |
| `UT-DOM-12` | Generación de PDF sencillo de inventario completo actual (`inventoryStockPdfBuilder.ts`) | Mezcla de variantes `web_sync` y `pos_only` (incl. agotado y stock bajo), filtros aplicados y conmutador de costos activado/desactivado | Devuelve bytes PDF válidos (`%PDF-1.4`) con nombres legibles, variantes, origen (`Web`/`Solo POS`), semáforo, resumen exacto en centavos y costos solo cuando se solicitan | `RF-39` |
| `UT-PROMO-01`..`UT-PROMO-06` | Motor puro de promociones y descuentos (`promotionEngine.ts`) | `bundle_price` (`3x$50`), `buy_x_get_y` (`3x2` bonificando menor precio), `percent_off`, `fixed_amount_off`, `combo` mixto, `priority`/`is_stackable`, cortesía `100 %` y exceso `SUM(discount) > subtotal` | Cálculo determinista `< 100 ms`, rechazo `INVALID_PROMOTION_RULE` e `INVALID_AMOUNT` si supera subtotal | `RF-32`, `RF-33` |

### 5.2 Contrato CSV `P6.5-C` v2 (`tests/unit/csv/`)

| ID | Caso de Prueba | Escenario | Resultado Esperado | Req. ERS |
|---|---|---|---|---|
| `UT-CSV-01` | Parseo RFC 4180 con UTF-8 BOM y `\r\n` | CSV v2 exportado desde Excel Windows | Remueve `\xEF\xBB\xBF`, parsea cabeceras exactas (`variant_key`, etc.) | `RF-03`, `RNF-08` |
| `UT-CSV-02` | Autodetección controlada de `;` y comillas | Nombres/variantes con comas (`"Llavero, edición"`) | Conserva texto íntegro sin partir columnas | `RF-03`, `RNF-08` |
| `UT-CSV-03` | Rechazo de archivo inválido o gigante | Sin `sanity_id`/`sku`, bytes nulos `\x00`, > 2,000 filas, > 15 columnas o > 1 MB | `INVALID_CSV_HEADER` / `INVALID_CSV_FORMAT` / `CSV_LIMIT_EXCEEDED` | `RF-03`, `RNF-08` |
| `UT-CSV-04` | Cálculo de plan *Dry-Run* (altas nuevas de producto + 4 variantes y updates) | CSV con 4 filas compartiendo `sanity_id` nuevo (`variant_key` distinto), fila modificada, sin cambios y con error | Agrupa el padre nuevo con 4 variantes (`create_web_sync`), clasifica `update`/`unchanged`/`error` sin escribir en BD | `RF-03`, `RF-12` |
| `UT-CSV-05` | Serialización `P6.5-C` v2 exacta | Lista filtrada de variantes `web_sync` | Cabecera `sanity_id,variant_key,sku,slug,stock,precio,activo,updated_at,motivo`, precio `%.2f` | `RF-04`, `RNF-08` |
| `UT-CSV-06` | Defensa anti-*CSV Formula Injection* | Motivo o nombre empezando con `=`, `+`, `-`, `@`, `\t`, `\r` | Antepone `'` de forma segura al serializar | `RNF-05`, `RNF-08` |
| `UT-CSV-07` | Parseo y validación de plantilla ligera CSV modo `delta` (`+N`/`-N`) | CSV `sku,delta,motivo` mezclando `+10` entrada, `-3` salida externa y `delta = 0` inválido para `web_sync` y `pos_only` | Clasifica deltas válidos e inválidos sin modificar BD en *Dry-Run*, soporta `pos_only` por `sku` y detecta si existen incrementos `+N` para Nota de Entrada | `RF-03`, `RF-28`, `RNF-08` |

### 5.3 Pinia Stores y Componentes Clave (`tests/unit/modules/`)

| ID | Caso de Prueba | Escenario | Resultado Esperado | Req. ERS |
|---|---|---|---|---|
| `UT-UI-01` | `ticketsStore` agrega, edita, elimina 1 ítem y vacía ticket borrador | Agregar 2 ítems, eliminar 1, vaciar completo | Recalcula `totalCents` con precios del catálogo y bloquea edición si `status !== 'draft'` | `RF-10`, `RF-11`, `RF-12` |
| `UT-UI-02` | Selector visual con preview y **sin buscador dentro del ticket** | Render de `PosView` / `ActiveTicketPane` + tarjeta stock `0` | Renderiza miniatura en selector; **0 inputs de búsqueda dentro del ticket**; badge `"Agotado"` visible y botón deshabilitado | `RF-05`, `RF-07`, `RC-02` |
| `UT-UI-03` | `settingsStore` muestra banner persistente en Modo Demo | `demoMode = true` | Bandera activa y banner `"MODO DEMO — Datos ficticios"` visible | `RF-26`, `RC-07` |
| `UT-UI-04` | Asistentes offline y Pago Mixto en `CheckoutSheet` (`cash`, `transfer`, `terminal`) | Elegir `Efectivo` y tocar `$200`; elegir `Transferencia` y abrir tarjeta/QR offline; elegir `Terminal` y pulsar `"Copiar monto"`; activar `"Dividir pago"` (`$100` `cash` + `$80` `terminal`) | Cambio calculado en `tabular-nums`, modal con banco/CLABE/QR local sin `v-html`, `copyText("80.00")` en tramo parcial con aviso `"Monto copiado"`, y restante `$0.00` habilitando confirmar | `RF-36`, `RF-38`, `RNF-05`, `RC-01` |

---

## 6. Pruebas de Integración con SQLite Real (`IT-DB-*`)

Ejecutadas en Vitest usando **SQLite real en memoria vía `better-sqlite3`** (Node.js) a través de `WebTestDatabaseAdapter` sobre el esquema 3FN real (`sql.js` se reserva para ejecución web/Playwright).

| ID | Caso de Prueba | Flujo SQL Real | Resultado Esperado | Req. ERS |
|---|---|---|---|---|
| `IT-DB-01` | Migración inicial 3FN en BD real en disco y `auto_vacuum` | Ejecutar `open()` (`auto_vacuum = INCREMENTAL` antes de `WAL` si `user_version = 0`) + `001_initial_schema.sql` | `PRAGMA auto_vacuum = 2` (`INCREMENTAL`) verificado en disco, **25 tablas**, **3 vistas** (`v_variant_available_stock`, `v_ticket_totals`, `v_partner_consignment_stock`), **3 triggers**, contadores monotónicos (`last_ticket_seq`, `last_inventory_note_seq`, `last_settlement_seq` = `'0'`) y semilla `payment_methods` / `app_settings`; `user_version = 1` | `RNF-03`, `RNF-07` |
| `IT-DB-02` | Migración incremental sin pérdida de datos | Insertar ticket y sesión en v1 → ejecutar migración v2 simulada | Tickets, sesiones y kardex previos intactos, `user_version = 2` | `RNF-07` |
| `IT-DB-03` | `PRAGMA foreign_keys = ON`, 3 triggers y restricciones `CHECK`/`UNIQUE` | Insertar `ticket_items` huérfano; duplicar `(ticket_id, variant_id)` vs permitir 2 `variant_id` del mismo `product_id`; duplicar `(ticket_id, payment_method_code)` en `ticket_payments`; intentar 2 filas `is_default = 1` para el mismo `product_id`; INSERT `ticket_payments` con `amount_cents < 0`; INSERT/UPDATE subcategoría ajena; cambiar `products.category_id`; `web_sync` sin `sanity_id` | Rechaza FK huérfana, `UNIQUE constraint failed` (incl. `idx_unique_default_variant` y `ticket_payments`), `CHECK constraint failed` y `SUBCATEGORY_CATEGORY_MISMATCH`; permite 2 variantes distintas del mismo diseño en un ticket y limpia subcategorías incompatibles al cambiar categoría padre | `RF-01`, `RF-02`, `RF-38`, `RNF-06`, `RNF-07` |
| `IT-DB-04` | Multi-ticket `'draft'`, precios en vivo y confirmación ACID | Crear Ticket 1 y Ticket 2 en `'draft'` verificando folio monotónico y `v_ticket_totals` tras cambio de precio de variante; validar `EMPTY_TICKET` / `INVALID_AMOUNT`; reabrir BD y confirmar Ticket 1 con `'terminal'` en `ticket_payments` | Borradores persisten en SQLite tras cierre; en `'draft'` lee precio vigente de `product_variants` y rechaza descuento > subtotal; al confirmar: `status='confirmed'`, `ticket_payments` con `applied_commission_bps=500`, `ticket_items` congelado (incl. `variant_label_snapshot`), `product_variants.stock` descontado, `inventory_movements` `'ticket_sale'` por `variant_id` | `RF-08`, `RF-09`, `RF-12`, `RF-13`, `RNF-06`, `RNF-09` |
| `IT-DB-05` | Rollback total ante stock insuficiente en 2.º ítem | Ítem 1 tiene stock; Ítem 2 pide más de su stock | `INSUFFICIENT_STOCK`; **Ítem 1 conserva su stock intacto**, ticket sigue en `'draft'`, 0 kardex | `RF-13`, `RNF-06` |
| `IT-DB-06` | Cancelación de ticket con decisión de recuperar o no stock | Cancelar Ticket A con `restoreStock = true`; cancelar Ticket B con `restoreStock = false` | A restaura `product_variants.stock` + kardex `ticket_cancel_restore`; B mantiene stock reducido + kardex `ticket_cancel_no_restore` (auditoría sin modificar stock) | `RF-14` |
| `IT-DB-07` | Alta manual (simple y con variantes, `pos_only` por defecto) y ajuste con Kardex | Crear producto simple (verifica `is_default = 1`) y producto con 2 variantes verificando `pos_only`, registrar `restock (+10)` y `manual_adjust (-2)` en una variante | Stock actualizado en `product_variants` y trazabilidad exacta por `variant_id` (`stock_before` → `stock_after`) en `inventory_movements` | `RF-01`, `RF-02` |
| `IT-DB-08` | Corte de sesión, `physical_cash_gross_cents`, memoria 2 meses y purga | Sesión 1 con `cash`, `transfer`, `terminal` (5 %) + 1 `cancelled`; cerrar corte; avanzar reloj `60 días`, purgar sesión (y probar purga < 60 días con doble confirmación), compactar y crear nuevo ticket | `session_cuts` guarda suma de comisiones redondeadas por ticket y `physical_cash_gross_cents` (solo `cash`); `retention_expires_at` en ISO-8601 UTC (`...T...Z`); tamaño BD compacto tras purga, stock intacto y `last_ticket_seq` sigue incrementando sin repetir folios | `RF-08`, `RF-17`..`RF-23`, `RNF-03` |
| `IT-DB-09` | Importación CSV v2 (crear producto con 4 variantes `web_sync` + update) y Exportación `P6.5-C` v2 | Importar CSV v2 con 1 producto nuevo de 4 variantes `web_sync` + 1 update de variante; crear 1 producto manual `pos_only`; exportar CSV | Nuevo producto padre + 4 filas `product_variants` + `variant_attributes` creados automáticamente; exportación `P6.5-C` v2 incluye **solo** variantes `web_sync` con `sanity_id` y excluye el `pos_only` | `RF-03`, `RF-04`, `RNF-08` |
| `IT-DB-10` | Aislamiento físico Prod vs Demo | Escribir producto y ticket en `demo.db`, cambiar a `prod.db` | `prod.db` no contiene datos demo | `RF-26`, `RNF-05` |
| `IT-DB-11` | Respaldo con checkpoint WAL y restauración validada | Confirmar ticket, ejecutar `checkpointWalTruncate` + export `.db`, probar restaurar archivo válido vs archivo corrupto | Copia exportada supera `PRAGMA integrity_check`; archivo corrupto es rechazado (`BACKUP_CORRUPTED`) sin tocar BD productiva | `RF-24`, `RF-25`, `RNF-03` |
| `IT-DB-12` | Notas de entrada cronológicas y aplicación CSV modo `delta` (`+N`/`-N`) | Importar CSV `delta` (`+5` en `web_sync`, `-2` en `pos_only` por `sku`, intento que deje `< 0`) generando Nota de Entrada `ENT-` + entrada manual de 2 variantes | `sync_logs.mode = 'delta'`, rollback/error `INSUFFICIENT_STOCK` si `stock + delta < 0`, `inventory_notes` con `source = 'csv_delta'`, `restock` en Kardex y cero impacto en `session_cuts` | `RF-03`, `RF-28`, `RF-31`, `RNF-06` |
| `IT-DB-13` | Flujo completo de terceros: Consignación (*Casa Esmeralda*), Compra en firme, Saldo vivo, Liquidación y aislamiento de cortes | Alta *Casa Esmeralda* (`consignment`, `2000 bps`); enviar `6` de stock `10`; devolver `2`; liquidar `3` (intentando devolver `2` tras liquidar → error); registrar compra en firme (`pending` → `paid`); exportar CSV `P6.5-C` y purgar sesión cerrada | Stock local refleja `6` y luego `6` tras liquidar (export `P6.5-C` coincide), `v_partner_consignment_stock` = `1`, `INSUFFICIENT_CONSIGNMENT_STOCK` al exceder saldo, `session_cuts` intactos y purga de sesión no borra notas ni liquidaciones | `RF-29`, `RF-30`, `RF-31`, `RF-04`, `RF-23` |
| `IT-DB-14` | Promociones locales, descuentos de la casa y cortesías sin producto cartesiano en `v_ticket_totals` | Crear promo `bundle_price` y `combo`; confirmar ticket con promo + descuento manual de la casa; editar/eliminar promoción en `promotions`; ejecutar corte | `v_ticket_totals` calcula subtotal/descuentos exactos; confirmación congela `ticket_discounts`; editar/eliminar promoción mantiene intacto el historial, PDF y `session_cuts.total_discount_cents`; `P6.5-C` las excluye | `RF-32`, `RF-33`, `RF-34`, `RNF-07` |
| `IT-DB-15` | Comisiones variables congeladas (`% + fija + IVA`), Pago Mixto (`ticket_payments`), fondo inicial de caja y arqueo al corte | Configurar `terminal` a `299 bps + 100 cents + 1600 bps`; abrir sesión con `opening_cash_float_cents = 50000`; confirmar venta `$500` `terminal` y venta mixta `$180` (`$100` `cash` + `$80` `terminal` al `5 %` tras restaurar `500 bps` / `0` / `0`, o validar suma != total → rollback); cerrar corte con conteo físico `59000` | Ticket previo conserva `commission_cents = 1850`; ticket mixto calcula `$4.00` solo sobre `$80.00` y cuenta como `1` ticket (`confirmed_tickets_count = 2`); `physical_cash_gross_cents = 10000`, `expected_physical_cash_cents = 60000`, `cash_discrepancy_cents = -1000` y `CHECK` rechaza discrepancias inconsistentes | `RF-13`, `RF-18`..`RF-20`, `RF-35`, `RF-37`, `RF-38` |

---

## 7. Pruebas de Sistema / Smoke E2E (`ST-*`) y Rendimiento Local (`PT-01`)

### 7.1 Smoke E2E con Playwright (Solo Chromium, Web Adapter + Modo Demo)

Se ejecutan en viewport móvil **`360×800`** (smartphone) y **`1024×768`** (tableta XPPen) usando selectores `getByRole` / `data-testid`.

| ID | Flujo E2E | Viewport | Resultado Esperado | Req. ERS |
|---|---|---|---|---|
| `ST-01` | Flujo multi-ticket y selector visual (1 toque simple / 2 toques variantes) | `360×800` | Abrir 2 tickets (`Cliente A` / `Cliente B`), añadir producto simple en 1 toque y 2 variantes del mismo diseño desde selector táctil (sin buscador en ticket), eliminar 1 ítem, confirmar con Efectivo → stock de variante disminuye y fecha/hora visible | `RF-07`..`RF-13`, `RF-27`, `RC-01` |
| `ST-02` | Split View en tableta XPPen | `1024×768` | Selector visual a la izquierda y pestañas multi-ticket + detalle a la derecha sin solapamientos; objetivos ≥ 48 px | `RF-07`, `RF-09`, `RC-01` |
| `ST-03` | Buscador + filtros combinados (`AND`) en catálogo | `360×800` | Categoría + 2 subcategorías + búsqueda con acentos/SKU muestran exactamente las piezas esperadas | `RF-06` |
| `ST-04` | Importación CSV v2 Dry-Run (alta nueva + variantes + update) y Exportación `P6.5-C` v2 | `1024×768` | Cargar fixture CSV v2 → ver preview agrupado por producto y variante → confirmar → exportar CSV solo `web_sync` | `RF-03`, `RF-04` |
| `ST-05` | Cancelación con decisión de stock + corte físico vs terminal + banner Modo Demo | `360×800` | Cancelar ticket decidiendo devolver stock; cerrar sesión verificando efectivo físico excluyendo terminal 5 %; banner `MODO DEMO` visible en todas las rutas | `RF-14`, `RF-17`..`RF-20`, `RF-26`, `RC-07` |
| `ST-06` | Consulta de memoria de sesiones (2 meses) + descarga PDF de ticket | `1024×768` | Ver detalle de ticket en sesión cerrada, generar PDF sencillo y purgar manualmente sesión archivada | `RF-16`, `RF-21`..`RF-23` |
| `ST-07` | Notas de entrada, envío/liquidación a tercero (*Casa Esmeralda*), reporte cronológico y PDF de stock completo | `1024×768` | Crear nota de entrada, exportar PDF de inventario completo actual (`web_sync + pos_only`), enviar stock en consignación a aliado, liquidar piezas vendidas y generar PDFs sin alterar cortes de caja | `RF-28`..`RF-31`, `RF-39` |
| `ST-08` | Promoción automática (`3x$50` / `2x1`), descuento de la casa / cortesía, Pago Mixto y asistentes en caja | `360×800` | Aplicar promo automática + descuento manual, usar Pago Mixto (`Efectivo` + `Transferencia`) y calculadora de cambio, y verificar PDF y corte exacto | `RF-32`..`RF-34`, `RF-36`, `RF-38` |

### 7.2 Benchmark de Rendimiento Local (`PT-01`)

Sustituye a k6 mediante prueba automatizada en Vitest sobre SQLite en memoria sembrada con **2,000 variantes/SKUs vendibles**:

| ID | Operación Medida (2,000 variantes) | Umbral Máximo | Req. ERS |
|---|---|---|---|
| `PT-01a` | Carga inicial + filtrado por categoría y subcategorías `AND` | `< 100 ms` | `RNF-04` |
| `PT-01b` | Búsqueda difusa por texto + `product_keywords` | `< 100 ms` | `RNF-04` |
| `PT-01c` | Confirmación ACID de ticket con 5 ítems + kardex | `< 50 ms` | `RNF-04` |
| `PT-01d` | Generación de CSV `P6.5-C` completo (2,000 filas) | `< 500 ms` | `RNF-04`, `RNF-08` |

---

## 8. Pruebas de Seguridad Local y Privacidad de Portafolio (`SEC-*`)

| ID | Verificación | Método | Resultado Esperado | Req. ERS |
|---|---|---|---|---|
| `SEC-01` | Cero secretos, `.keystore`, `.db` o `.csv` reales en Git | `gitleaks` en CI + revisión de `.gitignore` | 0 hallazgos | `RNF-05` |
| `SEC-02` | Vulnerabilidades en dependencias | `pnpm audit --audit-level=high` | 0 vulnerabilidades altas/críticas | `RNF-05`, `RC-05` |
| `SEC-03` | Inyección SQL en búsqueda y formularios locales | Pasar `' OR 1=1 --` y `'; DROP TABLE products; --` en `IT-DB` | Tratado como texto literal por placeholders `?`; tablas intactas | `RNF-05` |
| `SEC-04` | XSS en nombres/notas importadas por CSV | Producto con `<img src=x onerror=alert(1)>` en `ST` / `UT` | Renderizado como texto plano (`{{ }}`); cero `v-html` en repo | `RNF-05` |
| `SEC-05` | CSV Formula Injection | Exportar producto/motivo iniciando con `=CMD(...)`, `+1`, `-1`, `@SUM` | Prefijado con `'` en el CSV resultante (`UT-CSV-06`) | `RNF-05`, `RNF-08` |
| `SEC-06` | Frontera hexagonal intacta | `pnpm lint` con `no-restricted-imports` | Error inmediato si un `.vue`, store o `core/` importa `@capacitor/*` | `RNF-10`, `RC-04` |
| `SEC-07` | Aislamiento del Modo Demo | `IT-DB-10` | Operaciones demo nunca modifican `lectorpobre_prod.db` | `RF-26`, `RNF-05` |

---

## 9. Pruebas de Aceptación en Hardware Real (UAT)

Se ejecutan manualmente antes de etiquetar una versión `.apk` para bazares o funciones de lucha libre:

| ID | Criterio de Aceptación | Dispositivo / Condición | Resultado Esperado | Req. ERS |
|---|---|---|---|---|
| `UAT-01` | Venta rápida multi-ticket con **una sola mano** de pie | Smartphone Android en vertical | Seleccionar artículo con preview y confirmar ticket en ≤ 3 toques sin login ni estirar el pulgar | `RF-07`, `RF-27`, `RC-01` |
| `UAT-02` | Operación con **lápiz óptico y dedo** en tableta | XPPen Magic Drawing/Note Pad (horizontal) | Split View fluido, sin toques fantasma ni textos recortados | `RC-01` |
| `UAT-03` | Operación real en **Modo Avión** y consumo ligero | Smartphone y XPPen sin Wi-Fi ni datos móviles | Arranque instantáneo, catálogo con miniaturas cacheadas (`< 30 KB`), multi-ticket y corte 100 % funcionales | `RNF-01`, `RNF-02`, `RNF-03` |
| `UAT-04` | Retroalimentación háptica | Smartphone Android | Vibración diferenciada al añadir ítem, confirmar ticket y alertar stock insuficiente | `RC-03` |
| `UAT-05` | Persistencia ante cierre abrupto y botón *Atrás* | Smartphone / XPPen | Cerrar modal con *Atrás* sin salir; matar app con 2 tickets `'draft'` abiertos y recuperar ambos intactos al reabrir | `RNF-09`, `RC-01` |
| `UAT-06` | Compartir CSV `P6.5-C` y Ticket PDF sencillo | Smartphone Android | Hoja nativa Share envía `stock_actualizado.csv` legible en Excel y PDF sencillo con fecha/hora legible por el cliente | `RF-04`, `RF-16` |
| `UAT-07` | **Actualización de `.apk` sin pérdida de datos** | Instalar `v0.2.0.apk` firmado con la misma `.keystore` sobre `v0.1.0.apk` | Tickets, sesiones archivadas (2 meses) y stock permanecen intactos | `RNF-07` |
| `UAT-08` | Respaldo con **1 botón**, restauración y Modo Demo | Smartphone Android | Tocar "Hacer respaldo" genera `.db` válido en 1 paso; restaurar archivo funciona; Modo Demo limpio para portafolio | `RF-24`..`RF-26` |
| `UAT-09` | Compartir Nota de Remisión / Entrada / Stock PDF y probar CSV `delta` en Android real | Smartphone y XPPen | Enviar PDF de Nota de Remisión (*Casa Esmeralda*) y reporte de stock completo (`RF-39`) vía Android Share, e importar CSV `delta` verificando actualización rápida y exportación `P6.5-C` | `RF-03`, `RF-28`..`RF-30`, `RF-39` |
| `UAT-10` | Operación real de cobro con Pago Mixto, asistentes offline, comisiones variables y fondo inicial / arqueo | Smartphone Android + app externa (*Point Tap* / *Clip Tap*) | Capturar fondo inicial al abrir sesión, cobrar un ticket con Pago Mixto (`Efectivo` + `Terminal`), usar calculadora de cambio, exhibir QR/CLABE offline en Transferencia, copiar monto exacto del tramo Terminal hacia app externa y verificar arqueo al corte | `RF-35`..`RF-38` |

---

## 10. Criterios de Entrada/Salida y Cobertura Diferenciada

### 10.1 Criterios de Salida por Hito

| Hito | Criterios Obligatorios para Liberar |
|---|---|
| **Cada PR / Commit a `main`** | `vue-tsc --noEmit` = 0 errores · `eslint` = 0 errores · `vitest` 100 % verde · `gitleaks` = 0 hallazgos · `pnpm build` exitoso |
| **MVP Funcional (`v0.1.0`)** | 100 % de `UT-DOM-01..12`, `UT-PROMO-01..06`, `UT-CSV-*`, `IT-DB-01..15`, `PT-01` y `SEC-*` en verde + `UAT-01..10` verificados en físico |
| **Versión Consolidada (`v1.0.0`)** | Todo lo anterior + `ST-01..08` (Playwright) en verde + Quality Gate de SonarCloud en verde |

### 10.2 Cobertura Diferenciada Realista (1 Desarrollador)

| Módulo / Carpeta | Riesgo | Objetivo | Por qué |
|---|---|---|---|
| `src/core/domain/` y `src/core/services/` | **Crítico** | **≥ 90 %** (ramas) | Centavos MXN, comisión 5 %, efectivo físico, PDF, filtro `web_sync` y CSV |
| `src/database/` (repositorios y migraciones 3FN) | **Crítico** | **≥ 85 %** (integración SQLite real) | Transacciones ACID, FKs, triggers, retención 2 meses y backup/restore |
| `src/modules/*/store` (Pinia) | **Alto** | **≥ 70 %** | Estado de multi-tickets, selector, sesiones y sincronización |
| `src/modules/**/*.vue` y `src/shared/` | **Medio/Bajo** | Smoke (`UT-UI-*` + `ST-01..06`) | Evita perder tiempo testeando maquetación Tailwind estática |
| **Global del proyecto** | — | **≥ 75 %** en MVP (meta ≥ 80 % en v1.0) | Balance óptimo velocidad vs. confianza |

---

## 11. Matriz de Riesgos

`Prioridad = Probabilidad (1–5) × Impacto (1–5)`

| ID | Riesgo | P | I | Prio. | Mitigación / Pruebas |
|---|---|---|---|:-:|:-:|
| `R-POS-01` | Descuento parcial de stock o sobreventa entre múltiples tickets en borrador | 3 | 5 | **15** | `v_variant_available_stock` + `BEGIN IMMEDIATE` + `WHERE stock >= ?`; `UT-DOM-04`, `IT-DB-04`, `IT-DB-05` |
| `R-POS-02` | Enviar piezas exclusivas de bazar (`pos_only`) al catálogo web en el CSV | 3 | 5 | **15** | Filtro invariante `product_scope === 'web_sync' && sanity_id !== null`; `UT-DOM-06`, `IT-DB-09` |
| `R-POS-03` | Descuadre del conteo de efectivo físico por incluir pagos con Transferencia, Terminal o fondo inicial de caja | 4 | 5 | **20** | Campo separado `physical_cash_gross_cents` (solo ventas `cash`) + `opening_cash_float_cents` / `expected_physical_cash_cents` / arqueo + tarifas congeladas (`bps + fija + IVA`); `UT-DOM-02`, `UT-DOM-03`, `UT-DOM-11`, `IT-DB-08`, `IT-DB-15` |
| `R-POS-04` | Archivo CSV rechazado por el Panel Web (`P6.5-C`) o roto por BOM/acentos en Excel | 4 | 4 | **16** | PapaParse UTF-8 + manejo BOM + sanitización fórmulas; `UT-CSV-01..06` |
| `R-POS-05` | Corrupción o pérdida de base de datos al actualizar el `.apk` o respaldar con WAL abierto | 2 | 5 | **10** | Misma `.keystore` + `user_version` + `PRAGMA wal_checkpoint(TRUNCATE)` + `integrity_check`; `IT-DB-02`, `IT-DB-11`, `UAT-07`, `UAT-08` |
| `R-POS-06` | Subir `.keystore`, `.db` real o datos reales a GitHub público | 2 | 5 | **10** | `.gitignore` blindado + `gitleaks` en CI + Modo Demo aislado; `SEC-01`, `IT-DB-10` |
| `R-POS-07` | Dependencia accidental de `@capacitor/*` en UI/dominio bloqueando Fase 2 PC | 3 | 3 | **9** | Puertos en `src/core/ports/` + ESLint `no-restricted-imports`; `SEC-06` |
| `R-POS-08` | Mezclar mercancía en consignación (ej. *Casa Esmeralda*) con caja física de bazar o sobrevender en web piezas enviadas a terceros | 4 | 5 | **20** | Libro independiente (`inventory_notes` + `partner_settlements`), descuento atómico al enviar (`IT-DB-13`), vista `v_partner_consignment_stock` y separación estricta de `session_cuts` |

---

## 12. Hoja de Ruta de V&V: MVP Rápido vs. Post-MVP

Para que V&V **acelere** la entrega en lugar de frenarla:

### Fase A — En paralelo con el MVP (Obligatorio desde Semana 1)
1. Configurar `.gitignore` blindado, `eslint` (`no-restricted-imports`), `vue-tsc` y **`.github/workflows/ci.yml`** (`quality-and-tests` + `security-scan`).
2. Escribir las pruebas **unitarias críticas** (`UT-DOM-01..12`, `UT-PROMO-01..06`, `UT-CSV-01..07`) y las de **integración SQLite 3FN real** (`IT-DB-01..15`) conforme construyes `core/` y `database/`.
3. Ejecutar **UAT-01..10** en smartphone Android y tableta XPPen antes del primer bazar real.

### Fase B — Consolidación Post-MVP (Semana de pulido / Portafolio)
1. Agregar los 8 **Smoke E2E de Playwright** (`ST-01..08`) y `PT-01` (benchmark 2,000 productos).
2. Conectar **SonarCloud** al repositorio público para mostrar badge de Quality Gate en verde.
3. Activar el job **`android-apk-build`** en GitHub Actions para generar `.apk` de prueba automáticamente en cada release tag.

---

## 13. Matriz de Trazabilidad Completa (`ERS v1.6` → Pruebas)

| Req. ERS | Descripción Corta | Unitarias (`UT-*`) | Integración (`IT-DB-*`) | E2E / Perf (`ST-*` / `PT-*`) | Seg. / UAT / Inspección |
|---|---|---|---|---|---|
| `RF-01` | Alta manual individual de productos | — | `IT-DB-07` | — | — |
| `RF-02` | Edición y ajuste manual con kardex | — | `IT-DB-07` | — | — |
| `RF-03` | Importación CSV (`set` web y ajuste rápido `delta`) | `UT-CSV-01`..`UT-CSV-04`, `UT-CSV-07` | `IT-DB-09`, `IT-DB-12` | `ST-04` | `UAT-09` |
| `RF-04` | Exportación CSV `P6.5-C` solo `web_sync` | `UT-DOM-06`, `UT-CSV-05` | `IT-DB-09` | `ST-04` | `UAT-06` |
| `RF-05` | Indicadores disponibilidad y stock bajo | `UT-DOM-05`, `UT-UI-02` | — | — | — |
| `RF-06` | Buscador difuso + categorías/subcategorías `AND` | `UT-DOM-07` | — | `ST-03`, `PT-01a/b` | — |
| `RF-07` | Selector visual con preview (sin buscador en ticket) | `UT-UI-02` | — | `ST-01`, `ST-02` | `UAT-01`, `UAT-03` |
| `RF-08` | Ticket con folio y fecha/hora automática | — | `IT-DB-04` | `ST-01` | — |
| `RF-09` | Múltiples tickets simultáneos en borrador | `UT-DOM-04` | `IT-DB-04` | `ST-01`, `ST-02` | — |
| `RF-10` | Añadir artículos (1 o varios) vs stock | `UT-DOM-04`, `UT-UI-01` | `IT-DB-04` | `ST-01` | — |
| `RF-11` | Quitar artículo / vaciar ticket no confirmado | `UT-UI-01` | — | `ST-01` | — |
| `RF-12` | Rescate de precios web, cálculo y snapshot | `UT-UI-01` | `IT-DB-04` | — | — |
| `RF-13` | Confirmar ticket con método de pago y tarifa congelada | `UT-DOM-02`, `UT-DOM-11` | `IT-DB-04`, `IT-DB-05`, `IT-DB-15` | `PT-01c` | `UAT-01` |
| `RF-14` | Cancelar decidiendo recuperar o no stock | — | `IT-DB-06` | `ST-05` | — |
| `RF-15` | Exclusión de impresión física | — | — | — | Revisión arquitectura/deps |
| `RF-16` | Exportar ticket a PDF sencillo con fecha/hora | `UT-DOM-08` | — | `ST-06` | `UAT-06` |
| `RF-17` | Historial de tickets de sesión activa | — | `IT-DB-08` | `ST-05` | — |
| `RF-18` | Corte y cambio de sesión (limpieza activa + arqueo) | — | `IT-DB-08`, `IT-DB-15` | `ST-05` | — |
| `RF-19` | Balance por método (efectivo físico sin transferencia/terminal/fondo) | `UT-DOM-03` | `IT-DB-08`, `IT-DB-15` | `ST-05` | — |
| `RF-20` | Ingreso bruto, utilidad bruta y ganancia neta (costo + comisiones) | `UT-DOM-02`, `UT-DOM-03`, `UT-DOM-11` | `IT-DB-08`, `IT-DB-15` | `ST-05` | — |
| `RF-21` | Salvaguarda de sesiones ≥ 2 meses (`60 días`) | — | `IT-DB-08` | `ST-06` | `UAT-07` |
| `RF-22` | Detalle de tickets de sesiones anteriores | — | `IT-DB-08` | `ST-06` | — |
| `RF-23` | Borrado manual de sesiones archivadas (doble confirmación < 60 días) | — | `IT-DB-08` | `ST-06` | — |
| `RF-24` | Respaldo completo `.db` con 1 botón | — | `IT-DB-11` | — | `UAT-08` |
| `RF-25` | Restauración validada de respaldo `.db` | — | `IT-DB-11` | — | `UAT-08` |
| `RF-26` | Modo Demo aislado para portafolio | `UT-UI-03` | `IT-DB-10` | `ST-05` | `SEC-07`, `UAT-08` |
| `RF-27` | Acceso inmediato sin login ni roles | — | — | `ST-01` | `UAT-01` |
| `RF-28` | Notas cronológicas de entrada de mercancía con PDF | `UT-DOM-10` | `IT-DB-12` | `ST-07` | `UAT-09` |
| `RF-29` | Terceros, envíos/devoluciones y remisión PDF | `UT-DOM-10` | `IT-DB-13` | `ST-07` | `UAT-09` |
| `RF-30` | Saldo en consignación, liquidación y pago firme | `UT-DOM-09`, `UT-DOM-10` | `IT-DB-13` | `ST-07` | — |
| `RF-31` | Reporte cronológico independiente de entradas/terceros | — | `IT-DB-12`, `IT-DB-13` | `ST-07` | — |
| `RF-32` | Catálogo local de promociones y ofertas configurables | `UT-PROMO-01`..`UT-PROMO-06` | `IT-DB-14` | `ST-08` | — |
| `RF-33` | Evaluación automática de ofertas y descuentos de la casa/cortesías | `UT-PROMO-01`..`UT-PROMO-06` | `IT-DB-14` | `ST-08` | — |
| `RF-34` | Trazabilidad congelada de descuentos en ticket, PDF y corte | `UT-DOM-08` | `IT-DB-14` | `ST-08` | — |
| `RF-35` | Configuración variable de comisiones (`% + cuota fija + IVA`) | `UT-DOM-11` | `IT-DB-15` | — | `UAT-10` |
| `RF-36` | Asistentes offline en caja (cambio, QR transferencia, copiar monto) | `UT-DOM-11`, `UT-UI-04` | — | `ST-08` | `UAT-10` |
| `RF-37` | Fondo inicial de caja (`opening_cash_float_cents`) y arqueo al corte | — | `IT-DB-15` | — | `UAT-10` |
| `RF-38` | Pago mixto (*Split Payment*) por tramos en `ticket_payments` | `UT-DOM-11`, `UT-UI-04` | `IT-DB-03`, `IT-DB-15` | `ST-08` | `UAT-10` |
| `RF-39` | Reporte PDF de inventario completo actual (`web_sync` + `pos_only`) | `UT-DOM-12` | — | `ST-07` | `UAT-09` |
| `RNF-01` | Operación 100 % Offline-First | — | `IT-DB-01`..`IT-DB-11` | — | `UAT-03` |
| `RNF-02` | Optimización de memoria RAM (`<= 150 MB`) | — | — | — | Perfilado `2,000` prod. + `UAT-03` |
| `RNF-03` | Optimización de almacenamiento (`auto_vacuum`, sin BLOBs) | — | `IT-DB-01`, `IT-DB-08`, `IT-DB-11` | — | Revisión DDL + `UAT-03` |
| `RNF-04` | Desempeño local (`< 100 ms` / `< 50 ms`) | — | — | `PT-01a`..`PT-01d` | — |
| `RNF-05` | Seguridad local, saneamiento y privacidad Git | `UT-CSV-06` | `IT-DB-10` | — | `SEC-01`..`SEC-05`, `SEC-07` |
| `RNF-06` | Precisión en centavos MXN y atomicidad ACID | `UT-DOM-01`..`UT-DOM-03` | `IT-DB-03`..`IT-DB-05` | — | — |
| `RNF-07` | Integridad 3FN y migraciones `user_version` | — | `IT-DB-01`..`IT-DB-03` | — | `UAT-07` |
| `RNF-08` | Interoperabilidad CSV `P6.5-C` (`set` y `delta`) | `UT-CSV-01`..`UT-CSV-07` | `IT-DB-09`, `IT-DB-12` | `ST-04`, `PT-01d` | `SEC-05` |
| `RNF-09` | Tolerancia a cierre abrupto (borradores SQLite) | — | `IT-DB-04` | — | `UAT-05` |
| `RNF-10` | Desacoplamiento hexagonal para Fase 2 PC | — | — | — | `SEC-06` |
| `RC-01` | Usabilidad, ergonomía táctil e IHC | — | — | `ST-01`, `ST-02` | `UAT-01`, `UAT-02`, `UAT-05` |
| `RC-02` | Accesibilidad visual WCAG 2.2 AA | `UT-UI-02` | — | — | Inspección contraste + UAT |
| `RC-03` | Hápticos y confirmación acciones destructivas | — | — | `ST-05` | `UAT-04` |
| `RC-04` | Mantenibilidad, tipado estricto y modularidad | — | — | CI (`quality-and-tests`) | `SEC-06`, SonarCloud |
| `RC-05` | Verificabilidad y cobertura en CI | — | — | CI + Vitest V8 | `SEC-02` |
| `RC-06` | Aprendibilidad y consistencia Neo-Pop | — | — | — | Sesión UAT cronometrada |
| `RC-07` | Aislamiento visual permanente Modo Demo | `UT-UI-03` | — | `ST-05` | — |

---

*Última actualización: Diciembre 2026 · Plan de V&V v2.6 para `lectorpobre-pos` (1 desarrollador, offline Android `.apk`, variantes, promociones, comisiones configurables, pago mixto, asistentes offline en caja, fondo/arqueo, CSV `set`/`delta`, entradas, terceros y reporte PDF de stock completo).*
