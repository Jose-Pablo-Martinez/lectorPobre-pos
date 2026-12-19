# Arquitectura Técnica Detallada — `lectorpobre-pos`

> **Versión:** 2.6 (Alineada con BD SQL 3FN v2.5 y ERS v1.6 — Productos Simples/Variantes, Motor de Promociones/Descuentos, Comisiones Configurables, Pago Mixto `ticket_payments`, Asistentes Offline en Caja, Fondo Inicial/Arqueo, CSV `set`/`delta`, Entradas, Puntos de Venta de Terceros y Reporte PDF de Inventario Completo `RF-39`)  
> **Proyecto:** `lectorpobre-pos` — App Interna Offline-First de Punto de Venta e Inventario para **Lector Pobre**  
> **Patrón arquitectónico:** Arquitectura Modular por Dominio (*Vertical Slices*) + Hexagonal Pragmática (*Ports & Adapters* en fronteras de plataforma)  
> **Documentos relacionados:** [`stack_tecnologico.md`](stack_tecnologico.md) · [`Planificacion_BaseDatos_SQL_LectorPobre_POS.md`](Planificacion_BaseDatos_SQL_LectorPobre_POS.md) · [`ERS_LectorPobre_POS.md`](ERS_LectorPobre_POS.md) · [`VyV_LectorPobre_POS.md`](VyV_LectorPobre_POS.md) · Contrato web `docs/panelControlImplementacion.md` (`P6.5-C`) en el repositorio `lectorpobre`

---

## Tabla de Contenido

1. [Resumen Ejecutivo y Relación con el Ecosistema Lector Pobre](#1-resumen-ejecutivo-y-relación-con-el-ecosistema-lector-pobre)
2. [Patrón Arquitectónico y Regla de Dependencia](#2-patrón-arquitectónico-y-regla-de-dependencia)
3. [Diagramas de Arquitectura](#3-diagramas-de-arquitectura)
4. [Componentes del Sistema y Contratos de Puertos](#4-componentes-del-sistema-y-contratos-de-puertos)
5. [Trazabilidad con el ERS (`RF-01..39`, `RNF-01..10`, `RC-01..07`)](#5-trazabilidad-con-el-ers-rf-0139-rnf-0110-rc-0107)
6. [Flujos de Datos Críticos](#6-flujos-de-datos-críticos)
7. [Seguridad Local, Privacidad en Portafolio Público y Distribución `.apk`](#7-seguridad-local-privacidad-en-portafolio-público-y-distribución-apk)
8. [Manejo de Errores, Resiliencia y Observabilidad Local](#8-manejo-de-errores-resiliencia-y-observabilidad-local)
9. [Escalabilidad a Escritorio PC (Fase 2 con Tauri v2)](#9-escalabilidad-a-escritorio-pc-fase-2-con-tauri-v2)
10. [Registro de Decisiones Arquitectónicas (ADRs)](#10-registro-de-decisiones-arquitectónicas-adrs)
11. [Glosario](#11-glosario)

---

## 1. Resumen Ejecutivo y Relación con el Ecosistema Lector Pobre

**Lector Pobre** es un estudio independiente de arte y manualidades especializado en piezas hechas a mano y semiartesanales (llaveros de diseño propio, prints de ilustración, stickers, pines y accesorios; **no es una librería**). Su operación comercial combina:

1. **Catálogo Web Público (`lectorpobre`, v1.9.2):** Sitio estático (Nuxt 3 SSG + Sanity.io + Go serverless en Vercel) que funge como **única fuente de verdad comercial** de precios y productos web.
2. **Futuro Panel de Control Web (`v2.0.0` · `P6.5-C`):** Aplicación administrativa web en Go + Nuxt encargada de consumir el CSV exportado por el POS para actualizar Sanity y propagar existencias a Meta Commerce Manager (`P6.5-B`).
3. **App Móvil/Tableta POS e Inventario Offline (`lectorpobre-pos`, este proyecto):** Aplicación nativa compilada en `.apk` (Vue 3 + TypeScript + Capacitor + SQLite 3) optimizada para operar **de pie, con una sola mano o con lápiz óptico** en bazares y funciones de lucha libre **sin depender de internet**.

### Alcance y Decisiones Clave de Dominio (v2.5)

- **Fuente de verdad web + actualización ágil desde POS:** `lectorpobre` (Sanity) conserva la autoridad comercial de precios y catálogo web; `lectorpobre-pos` agiliza el control local de stock (ventas, entradas y envíos a terceros, además de importación CSV `set` y `delta`) para exportar rápidamente existencias reales vía `P6.5-C` v2.
- **Cero latencia de red durante ventas:** Todas las lecturas, multi-tickets en borrador y descuentos de inventario ocurren contra **SQLite 3 local** en tercera forma normal (**3FN**, **25 tablas**, **3 vistas**, **3 triggers**) con transacciones ACID.
- **Modelo híbrido Producto Padre + Variantes (`v2.2+`):** `products` concentra la identidad del diseño padre y `product_variants` (+ `variant_attributes` en 3FN) representa cada unidad vendible con su propio `price_cents`, `cost_cents`, `stock`, `sku` e imagen opcional (con herencia sin descarga duplicada si usa la foto del padre). Los productos simples crean 1 variante implícita (`is_default = 1`) para mantener un único flujo SQL (`variant_id`), operando en UI en **1 toque** (simples) o **2 toques** (selector táctil rápido de variantes).
- **Motor local de promociones, ofertas y descuentos en caja (`RF-32`–`RF-34`):** Reglas configurables en `promotions` y `promotion_targets` (`bundle_price`, `buy_x_get_y`, `percent_off`, `fixed_amount_off`, `combo`) evaluadas determinísticamente en `promotionEngine.ts`, más descuentos de la casa y cortesías `100 %` congelados en `ticket_discounts` (sin exportarse nunca en `P6.5-C`).
- **Sin piezas defectuosas ni grados de calidad:** Las piezas defectuosas se excluyen completamente del inventario tanto en web como en POS (no existe el campo `quality_grade`). La única distinción de sincronización es `product_scope`: `'web_sync'` (productos del catálogo web con `sanity_id` obligatorio) vs. `'pos_only'` (productos exclusivos de venta presencial y valor por defecto en alta manual).
- **Puente CSV bidireccional (`P6.5-C` v2, modos `set` y `delta`):**
  - **Importación CSV:** Soporta modo `set` (alta automática de productos/variantes `'web_sync'` agrupadas bajo `sanity_id` y actualización de catálogo/stock) y modo `delta` (`+N`/`-N` en plantilla ligera para entradas rápidas o salidas externas, compatible también con `pos_only` por `sku`, con opción de generar Nota de Entrada).
  - **Exportación CSV (`P6.5-C` v2):** Exporta a nivel de variante/unidad vendible en modo `set` **únicamente** registros cuyo producto padre tenga `product_scope = 'web_sync'` y `sanity_id IS NOT NULL`, reflejando los descuentos por envíos a terceros y evitando contaminar el catálogo web con artículos `'pos_only'`.
- **Entradas cronológicas, Puntos de Venta Terceros y Reporte PDF de Stock Completo (`RF-28`–`RF-31`, `RF-39`):** Registro independiente de entradas (`inventory_notes` `'entry'`), catálogo de aliados (`partner_locations`, ej. *Casa Esmeralda*), envíos/devoluciones de consignación (`v_partner_consignment_stock`), ventas en firme (`pending` → `paid`), liquidaciones con comisión pactada en `bps`, comprobantes PDF sencillos (`inventoryNotePdfBuilder.ts`), reporte cronológico fuera de `work_sessions` / `session_cuts` y exportación PDF offline de consulta interna con el inventario completo vigente (`web_sync` + `pos_only`, `inventoryStockPdfBuilder.ts`) sin alterar el CSV `P6.5-C`.
- **Multi-ticket, Pago Mixto, comisiones configurables, asistentes offline de caja, fondo inicial y retención de 2 meses:** Soporta múltiples tickets simultáneos en `'draft'`, cobro contable único o **Pago Mixto (*Split Payment* en `ticket_payments`)** combinando `'cash'` (*Efectivo*), `'transfer'` (*Transferencia*) y `'terminal'` (*Terminal (Tarjeta)*, configurable en `payment_methods` como `% bps + cuota fija + IVA`, con **5 % / 500 bps** plano por defecto y snapshots congelados por tramo), asistentes táctiles offline en cobro (calculadora de cambio, tarjeta/QR offline de transferencia y copiar monto para apps externas sin pasarela ni PCI), **fondo inicial de caja y arqueo opcional** al corte (`opening_cash_float_cents`, `expected_physical_cash_cents`, `counted_physical_cash_cents`, `cash_discrepancy_cents`) manteniendo `physical_cash_gross_cents` estrictamente para tramos de ventas en efectivo, cálculo de **Ingreso Bruto**, **Utilidad Bruta antes de comisión** *(opcional)* y **Ganancia Neta** (`net_profit_cents` usando `unit_cost_cents_snapshot`), retención histórica mínima de **2 meses** (`60 días`) y exportación de **ticket PDF sencillo** (sin impresión térmica).
- **Operación local sin roles ni login:** No existe autenticación ni control de roles; el respaldo de BD se ejecuta con **un solo botón**.

---

## 2. Patrón Arquitectónico y Regla de Dependencia

Se adopta una arquitectura **Modular por Dominio (*Vertical Slices*)** combinada con **Arquitectura Hexagonal Pragmática (*Ports & Adapters*) exclusivamente en las fronteras del sistema operativo**:

- **Módulos verticales (`src/modules/`):** Agrupan vistas, componentes específicos y stores por funcionalidad (`pos`, `inventory`, `partners`, `sessions`, `csv-sync`, `settings`). Un solo desarrollador puede ubicar y modificar cualquier flujo sin navegar decenas de capas artificiales.
- **Núcleo puro (`src/core/`):** Contiene reglas de negocio, validadores monetarios en centavos y porcentajes en *basis points* (`bps`), parsers/serializadores CSV, generador puro de PDF simple para tickets y definiciones de puertos (`interfaces`). Tiene **cero dependencias de Vue, DOM, Capacitor o Tauri**.
- **Adaptadores intercambiables (`src/platform/`):** Implementan los puertos para cada entorno (`capacitor` en Android/XPPen, `web` en navegador/Vitest, y `tauri` en Fase 2).

### Regla de Dependencia Inmutable

> [!IMPORTANT]
> 1. `src/core/` **solo** puede importar tipos estándar de TypeScript y librerías puras sin DOM (`papaparse`, generador PDF puro). Nunca importa `@capacitor/*`, `@tauri-apps/*`, `vue` ni `pinia`.
> 2. `src/modules/`, `src/shared/` y `src/database/repositories/` **nunca** importan `@capacitor/*` ni `@tauri-apps/*`. Todo acceso al sistema operativo pasa por `src/core/ports/` resuelto vía `src/platform/index.ts`.
> 3. Esta regla se verifica automáticamente en CI mediante ESLint (`no-restricted-imports`).

---

## 3. Diagramas de Arquitectura

### 3.1 Arquitectura Interna de Capas (`lectorpobre-pos`)

```mermaid
flowchart TB
    subgraph UI["Capa de Presentacion (Vue 3 + Tailwind CSS — Touch-First / IHC)"]
        M1["pos (Multi-ticket, selector visual, promos y asistentes de cobro)"]
        M2["inventory (Alta manual, Promos, Entradas, Kardex, Stock disponible y PDF de stock)"]
        M3["partners (Aliados: Consignacion, Compra en firme, Liquidaciones y PDFs)"]
        M4["sessions (Sesiones, Fondo inicial/Arqueo, Corte y Memoria 2 meses)"]
        M5["csv-sync (Importacion set/delta + Export P6.5-C)"]
        M6["settings (Comisiones, Datos/QR transferencia, Respaldo 1-clic y Demo)"]
    end

    subgraph State["Estado Reactivo (Pinia Stores)"]
        S1["catalogStore · promotionsStore · ticketsStore · partnersStore · sessionStore · syncStore · settingsStore"]
    end

    subgraph Data["Persistencia Relacional 3FN (src/database)"]
        Repo["Repositories SQL Parametrizados (25 tablas + 3 vistas + 3 triggers)"]
        Mig["MigrationRunner (PRAGMA user_version)"]
    end

    subgraph Core["Nucleo de Dominio Puro (src/core)"]
        Dom["domain/ (Product, ProductVariant, Promotion, WorkSession, Ticket, TicketPayment, SessionCut, Partner, InventoryNote, Kardex, ErrorCodes)"]
        Srv["services/ (MoneyCalculator, PromotionEngine, StockCalculator, CutCalculator, PartnerCalculator, CsvCodec, PdfBuilders)"]
        Ports["ports/ (IDatabaseAdapter, IFileTransferAdapter, IDeviceFeedbackAdapter, IPreferencesAdapter, IClock)"]
    end

    subgraph Platform["Adaptadores de Plataforma (src/platform)"]
        Cap["capacitor/ (Android Smartphone + XPPen)"]
        Web["web/ (Navegador/Demo/Playwright: sql.js · Vitest Node: better-sqlite3)"]
        Tauri["tauri/ (Fase 2 Escritorio PC)"]
    end

    UI --> State
    State --> Srv
    State --> Repo
    Repo --> Ports
    Mig --> Ports
    Srv --> Dom
    Repo --> Dom
    Platform -. implementa .-> Ports
    Cap -. runtime .-> AndroidOS["Android / SQLite / Filesystem / Share / Haptics"]
    Web -. runtime .-> BrowserMem["Browser / In-Memory SQLite / File Input"]
    Tauri -. Fase 2 .-> DesktopOS["Windows / macOS / Linux"]
```

### 3.2 Integración en el Ecosistema Lector Pobre

```mermaid
flowchart LR
    Sanity[("Sanity Content Lake<br/>(Fuente de verdad precios y web)")] -->|"1. Bootstrap GROQ o<br/>GET /api/admin/stock/export.csv"| CSV_In["catalogo_web.csv / ajustes_delta.csv"]
    CSV_In -->|"2. Importacion Dry-Run<br/>(set web_sync o delta +N/-N)"| POS["lectorpobre-pos (.apk)<br/>SQLite 3 Local 3FN"]
    POS -->|"3. Multi-tickets, cortes,<br/>entradas y envios a terceros"| SQLite[("lectorpobre_prod.db<br/>Kardex + Tickets + Terceros")]
    SQLite -->|"4. Filtro estricto: product_scope='web_sync'<br/>AND sanity_id IS NOT NULL"| Share["Android Share<br/>(CSV P6.5-C / Ticket PDF / Backup .db)"]
    Share -->|"5. Carga Preview -> Commit<br/>(P6.5-C)"| Panel["Panel Admin Web<br/>(admin/ + admin-api Go)"]
    Panel -->|"6. Patch por lotes con _rev"| Sanity
    Sanity -->|"7. Rebuild SSG + items_batch"| Store["Tienda Web + Meta Commerce"]
```

---

## 4. Componentes del Sistema y Contratos de Puertos

### 4.1 Capa de Presentación Mobile-First, Touch-First e IHC

- **Sistema visual:** Alineado con los tokens de *Taller Urbano Neo-Pop* de Lector Pobre (`Outfit` para títulos/totales, `Inter` para etiquetas/datos, alto contraste en exteriores de bazar, iconografía + texto sin depender solo de color).
- **Ergonomía y separación Selector vs. Ticket (`RF-07`):**
  - En la vista `pos`, la captura de artículos se realiza **exclusivamente mediante un selector visual de catálogo** con miniatura cacheada optimizada (`COALESCE(pv.local_image_path, p.local_image_path)` / fallback SVG local) para evitar confundir variantes artesanales similares. Si el producto es **simple** (`is_default = 1`), se añade al ticket en **1 toque**; si tiene **variantes/subproductos**, abre un selector táctil rápido (`>= 48×48 px`) mostrando la miniatura propia o heredada, precio y stock de cada opción (**2 toques**). **No existe barra de búsqueda dentro del cuerpo del ticket activo**; la búsqueda normalizada (nombre padre, etiquetas/atributos de variante, SKU) y filtros por categoría/subcategoría (`RF-06`, `RF-07`) viven en la vista de catálogo/selector reutilizando la lógica de normalización de texto (`normalizeText` / `normalize_token`) de la web.
  - **Smartphone Android (`< 768px`, diseño base `360×800 px`):** *Bottom Tab Bar* fija con **5 destinos principales** (`POS`, `Inventario` —con pestañas internas *Catálogo* | *Promos* | *Entradas* | *Aliados*—, `Sesiones`, `CSV`, `Ajustes`) para respetar la regla MD3 de `<= 5` tabs alcanzables con el pulgar, controles `>= 48×48 px`, selector multi-ticket en barra superior de pestañas y ticket activo en *Bottom Sheet* deslizable con calculadora de cambio, visor offline de datos/QR de transferencia y botón *Copiar monto*.
  - **Tableta XPPen (`768px – 1279px`):** *Navigation Rail* lateral compacto (acceso directo a `POS`, `Inventario`, `Entradas y Aliados`, `Sesiones`, `CSV`, `Ajustes`) + vista dividida (*Split View*): selector visual filtrable a la izquierda y pestañas multi-ticket + detalle del ticket activo a la derecha (dedo o lápiz óptico).
- **Cero `v-html`:** Toda cadena de texto ingresada por usuario o importada por CSV se interpola con `{{ ... }}` para prevenir XSS local.

### 4.2 Estado Reactivo (Pinia Stores)

| Store | Responsabilidad |
|---|---|
| `catalogStore` | Carga productos padre, variantes (`product_variants`), atributos (`variant_attributes`), categorías, subcategorías, palabras clave (`product_keywords`) y disponibilidad en tiempo real por variante (`v_variant_available_stock`) desde SQLite; búsqueda normalizada y filtros combinables (`AND`) en el selector visual y en Inventario. |
| `promotionsStore` | Administra el catálogo local de promociones (`promotions` + `promotion_targets`) para evaluación automática/manual en caja sin exportarlas a CSV `P6.5-C`. |
| `ticketsStore` | Gestiona múltiples tickets concurrentes en estado `'draft'` persistidos inmediatamente en SQLite (`tickets` + `ticket_items` + `ticket_discounts` por `variant_id`), re-evalúa promociones automáticas con `promotionEngine.ts`, permite descuentos manuales de la casa / cortesías, confirmación ACID (`confirmed` con pago único o Pago Mixto en `ticket_payments` congelando tarifa vigente por tramo de `payment_methods`), cancelación decidiendo devolución de stock (`cancelled`) y PDF sencillo (incluyendo `variant_label_snapshot`, desglose de descuentos y pagos). |
| `partnersStore` | Administra notas cronológicas de entrada (`entry`), catálogo de aliados comerciales (`partner_locations`), envíos y devoluciones en consignación (`v_partner_consignment_stock`), notas de compra en firme (`pending` → `paid`), liquidaciones de consignación (`partnerCalculator.ts`), reporte cronológico independiente y generación de PDFs (`inventoryNotePdfBuilder.ts`). |
| `sessionStore` | Administra la sesión de trabajo activa (`work_sessions`, incluyendo `opening_cash_float_cents` opcional), cálculo en vivo de totales brutos, comisiones (`% + cuota fija + IVA`), ingreso bruto, utilidad bruta y ganancia neta, separación estricta de efectivo físico para arqueo (`expected_physical_cash_cents` y conteo opcional `counted_physical_cash_cents`), emisión inmutable del corte (`session_cuts` + `session_cut_breakdowns`), consulta de sesiones históricas (retención mínima de 2 meses) y purga manual (sin afectar notas, terceros ni promociones). |
| `syncStore` | Orquesta el flujo `Preview → Commit` al importar CSV en modo `set` (altas `'web_sync'` + updates) o modo `delta` (`+N`/`-N` con opción de Nota de Entrada), y genera el archivo `P6.5-C` (`set`) filtrado a `web_sync` + `sanity_id`. |
| `settingsStore` | Gestiona umbral global `low_stock_threshold`, tarifas configurables de comisiones por método (`payment_methods`: `commission_bps`, `fixed_fee_cents`, `commission_tax_bps`), datos/QR local de transferencia (`app_settings` + filesystem), respaldo en 1 botón, restauración validada, bandera `demo_mode` y diagnóstico local. |

### 4.3 Núcleo de Dominio Puro (`src/core/`)

- **`domain/`**: Entidades y tipos inmutables (`Product`, `ProductVariant`, `VariantAttribute`, `ProductScope`, `Category`, `Subcategory`, `Promotion`, `PromotionTarget`, `TicketDiscount`, `PaymentMethod`, `TicketPayment`, `ConfirmTicketPaymentInput`, `WorkSession`, `Ticket`, `TicketItem`, `SessionCut`, `SessionCutBreakdown`, `InventoryMovement`, `PartnerLocation`, `InventoryNote`, `InventoryNoteItem`, `PartnerSettlement`, `PartnerSettlementItem`, `CsvStockRow`, `CsvImportPlan`, `AppErrorCode`).
- **`services/`**:
  - `money.ts`: Aritmética segura en enteros (`cents`), cálculo de comisiones configurables (`commission_bps` + `fixed_fee_cents` + `commission_tax_bps` redondeado al centavo más cercano por tramo, `0` cuando el monto es `$0.00`; `500 bps` / `0` / `0` por defecto en `terminal`), validación de tramos de Pago Mixto (`SUM(amount_cents) = gross_total_cents`), cálculo de cambio en efectivo (`calculateCashChangeCents`), utilidad bruta/neta por variante (`unit_price_cents - unit_cost_cents`) y formateo a MXN (`$120.00`).
  - `promotionEngine.ts`: Motor determinista (`< 100 ms`) que valida reglas (`INVALID_PROMOTION_RULE`), evalúa promociones activas (`bundle_price`, `buy_x_get_y`, `percent_off`, `fixed_amount_off`, `combo`) por prioridad y apilamiento, aplica descuentos de la casa / cortesías (`100 %`) e impide exceder el subtotal (`INVALID_AMOUNT`).
  - `stockRules.ts`: Evaluación de semáforo por variante usando `available_stock` (`out_of_stock`, `low_stock`, `available`) y estado agregado en tarjeta padre, validación de cupo en multi-ticket y filtro estricto `isExportableToWeb(product)` (`product_scope === 'web_sync' && sanity_id !== null`).
  - `cutCalculator.ts`: Agrega tramos de `ticket_payments` de tickets `'confirmed'` por método de pago (`COUNT(DISTINCT ticket_id)` sin duplicar tickets mixtos) calculando `physical_cash_gross_cents` (solo tramos `'cash'`, excluyendo `'transfer'`, `'terminal'` y fondo inicial), `expected_physical_cash_cents` (`opening_cash_float_cents + physical_cash_gross_cents`), `cash_discrepancy_cents`, `total_all_methods_gross_cents` (**Ingreso Bruto**), `total_discount_cents`, `gross_profit_before_fees_cents` (**Utilidad Bruta**, opcional), `total_commission_cents` (suma de comisiones redondeadas por tramo/ticket confirmado), `net_after_commission_cents` y `net_profit_cents` (**Ganancia Neta**).
  - `partnerCalculator.ts`: Calcula en centavos MXN el resumen de liquidaciones de consignación (`gross_sales_cents`, `partner_commission_cents` en `bps`, `net_payout_cents`, `total_production_cost_cents`, `net_profit_cents`), totales de compra en firme y validación de saldo restante (`current_consignment_stock`).
  - `csvCodec.ts`: Parser y serializador RFC 4180 sobre **PapaParse** con remoción de UTF-8 BOM (`\xEF\xBB\xBF`), soporte `,`/`;`, sanitización anti-*CSV Formula Injection*, detección de altas automáticas (`web_sync` en modo `set`) + modo `delta` (`+N`/`-N` en plantilla ligera) y validación de límites `P6.5-C` v2 (`<= 1 MB`, `<= 2,000` filas, `<= 15` columnas).
  - `pdfPrimitives.ts` + `pdfDocumentLayout.ts`: Primitivas puras `%PDF-1.4` y maquetación común compartidas por todos los generadores PDF (`< 1 %` CPD).
  - `ticketPdfBuilder.ts`: Constructor puro de documento **PDF sencillo** para tickets de venta (folio, fecha/hora ISO local, ítems, desglose de promociones/descuentos, total y método de pago) sin depender del DOM ni de impresión térmica.
  - `inventoryNotePdfBuilder.ts`: Constructor puro de documento **PDF sencillo** offline para Notas de Entrada (`ENT-`), Remisión/Consignación (`REM-`), Compra en Firme, Devolución de Tercero y Comprobante de Liquidación (`LIQ-`), reutilizando `pdfPrimitives.ts` y `pdfDocumentLayout.ts`.
  - `inventoryStockPdfBuilder.ts`: Constructor puro de **PDF sencillo** offline del inventario completo actual (`web_sync` + `pos_only`, con nombres legibles, variantes, categoría, SKU, semáforo de stock, totales y costos opcionales — `RF-39`), reutilizando `pdfPrimitives.ts` y `pdfDocumentLayout.ts` sin alterar `P6.5-C`.

### 4.4 Contratos Exactos de Puertos (`src/core/ports/`)

```typescript
// src/core/ports/IDatabaseAdapter.ts
export interface SqlRunResult {
  changes: number;
  lastInsertRowId?: number;
}

export interface IDatabaseTransaction {
  query<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T[]>;
  execute(sql: string, params?: unknown[]): Promise<SqlRunResult>;
}

export interface IDatabaseAdapter {
  open(dbName: string): Promise<void>;
  close(): Promise<void>;
  query<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T[]>;
  execute(sql: string, params?: unknown[]): Promise<SqlRunResult>;
  runTransaction<T>(work: (tx: IDatabaseTransaction) => Promise<T>): Promise<T>;
  getUserVersion(): Promise<number>;
  setUserVersion(version: number): Promise<void>;
  checkpointWalTruncate(): Promise<void>;
  exportDatabaseFile(targetFileName: string): Promise<string>;
  validateAndRestoreDatabase(sourcePath: string): Promise<void>;
}
```

```typescript
// src/core/ports/IFileTransferAdapter.ts
export interface PickedTextFile {
  name: string;
  content: string;
  sizeBytes: number;
}

export interface PickedBinaryFile {
  name: string;
  localUri: string;
  sizeBytes: number;
}

export interface IFileTransferAdapter {
  pickCsvFile(): Promise<PickedTextFile | null>;
  pickDatabaseBackupFile(): Promise<PickedBinaryFile | null>;
  pickImageFile(targetCacheKey: string): Promise<string | null>; // Copia imagen local (ej. QR transferencia) al almacenamiento privado sin BLOB en SQLite
  saveAndShareCsv(fileName: string, content: string): Promise<void>;
  saveAndShareBinary(fileName: string, bytes: Uint8Array, mimeType: string, title: string): Promise<void>;
  shareExistingFile(filePath: string, mimeType: string, title: string): Promise<void>;
  cacheThumbnail(cacheKey: string, remoteUrl: string): Promise<string | null>; // Usa productId o productId__variantId solo si la variante tiene imagen distinta al padre
}
```

```typescript
// src/core/ports/IDeviceFeedbackAdapter.ts
export type HapticImpact = 'light' | 'medium' | 'heavy';

export interface IDeviceFeedbackAdapter {
  impact(style?: HapticImpact): Promise<void>;
  notifySuccess(): Promise<void>;
  notifyWarning(): Promise<void>;
  notifyError(): Promise<void>;
  copyText(text: string): Promise<boolean>; // Copia monto numérico limpio (RF-36) vía Clipboard nativo/web
}
```

```typescript
// src/core/ports/IPreferencesAdapter.ts
export interface IPreferencesAdapter {
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<void>;
  remove(key: string): Promise<void>;
}
```

### 4.5 Adaptadores por Plataforma (`src/platform/`)

| Puerto | `src/platform/capacitor/` (Fase 1 `.apk`) | `src/platform/web/` (Dev & CI) | `src/platform/tauri/` (Fase 2 PC) |
|---|---|---|---|
| `IDatabaseAdapter` | `@capacitor-community/sqlite` | `better-sqlite3` (Vitest Node) · `sql.js` (navegador/Demo/Playwright) | `@tauri-apps/plugin-sql` |
| `IFileTransferAdapter` | `@capacitor/filesystem` + `@capacitor/share` + selector nativo | `<input type="file">` + descarga `Blob` | `@tauri-apps/plugin-dialog` + `plugin-fs` |
| `IDeviceFeedbackAdapter` | `@capacitor/haptics` | No-op / `navigator.vibrate` opcional | No-op silencioso |
| `IPreferencesAdapter` | `@capacitor/preferences` | `localStorage` | `@tauri-apps/plugin-store` |

---

## 5. Trazabilidad con el ERS (`RF-01..39`, `RNF-01..10`, `RC-01..07`)

La especificación formal y criterios de aceptación de cada identificador residen en [`ERS_LectorPobre_POS.md`](ERS_LectorPobre_POS.md) (y su edición PDF [`ERS_LectorPobre_POS.pdf`](ERS_LectorPobre_POS.pdf)). Esta tabla vincula cada grupo de requisitos con los componentes arquitectónicos que lo implementan:

| Rango ERS | Dominio Funcional / Técnico | Componentes / Tablas / Servicios Responsables |
|---|---|---|
| `RF-01` – `RF-02`, `RF-05` | Alta manual 1 a 1 (`pos_only` por defecto, simple o con variantes), edición con limpieza automática de subcategorías (3 triggers), ajuste kardex por variante, imagen optimizada con herencia y semáforo de stock | `inventory`, `ProductRepository`, `InventoryRepository`, `products`, `product_variants`, `variant_attributes`, `inventory_movements`, `stockRules.ts` |
| `RF-39` | Reporte PDF offline de inventario completo actual (`web_sync` + `pos_only`) para consulta interna con filtros activos y costos opcionales | `inventory`, `catalogStore`, `inventoryStockPdfBuilder.ts`, `pdfPrimitives.ts`, `pdfDocumentLayout.ts`, `IFileTransferAdapter` |
| `RF-03` – `RF-04` | Importación CSV v2 (`set` web y ajuste rápido `delta`) y exportación CSV `P6.5-C` v2 exclusiva de productos web | `csv-sync`, `SyncRepository`, `csvCodec.ts`, `products`, `product_variants`, `sync_logs` |
| `RF-28` – `RF-31` | Notas cronológicas de entrada, catálogo de terceros (consignación y compra en firme), saldo vivo, liquidaciones con comisión, PDFs y reporte independiente | `inventory`, `partners`, `partnersStore`, `InventoryNoteRepository`, `PartnerRepository`, `partnerCalculator.ts`, `inventoryNotePdfBuilder.ts`, `partner_locations`, `inventory_notes`, `partner_settlements`, `v_partner_consignment_stock` |
| `RF-32` – `RF-34` | Motor local de promociones/ofertas (`bundle_price`, `buy_x_get_y`, `percent_off`, `fixed_amount_off`, `combo`), descuentos de la casa y cortesías `100 %` congelados en ticket, PDF y corte | `pos`, `promotionsStore`, `promotionEngine.ts`, `PromotionRepository`, `promotions`, `promotion_targets`, `ticket_discounts` |
| `RF-35` – `RF-38` | Comisiones configurables (`% + cuota fija + IVA`), asistentes offline de caja (cambio, QR transferencia, copiar monto), fondo inicial + arqueo al corte y Pago Mixto (`ticket_payments`) | `pos`, `sessions`, `settings`, `money.ts`, `cutCalculator.ts`, `payment_methods`, `ticket_payments`, `work_sessions`, `session_cuts`, `app_settings`, `IDeviceFeedbackAdapter.copyText`, `IFileTransferAdapter.pickImageFile` |
| `RF-06` – `RF-07` | Buscador normalizado + filtros (`AND`) reutilizando lógica web, y selector visual con preview (1 toque simple / 2 toques variantes) | `catalogStore`, `categories`, `subcategories`, `product_subcategories`, `product_keywords`, `product_variants`, `variant_attributes`, `pos` |
| `RF-08` – `RF-14` | Creación de ticket con fecha/hora, multi-ticket `draft`, añadir/quitar/vaciar, rescate de precios por variante, confirmar con pago único/mixto o cancelar decidiendo devolver stock | `pos`, `ticketsStore`, `TicketRepository`, `tickets`, `ticket_items`, `ticket_payments`, `ticket_discounts`, `v_variant_available_stock`, `v_ticket_totals` |
| `RF-15` – `RF-16` | Exclusión de impresión física y exportación a **PDF sencillo** con fecha/hora | `ticketsStore`, `ticketPdfBuilder.ts`, `IFileTransferAdapter` |
| `RF-17` – `RF-20` | Historial de sesión activa, corte/cambio de sesión con fondo inicial/arqueo, balance por método (`cash`, `transfer`, `terminal`) excluyendo transferencia/terminal de venta física, e ingreso bruto / utilidad bruta / ganancia neta | `sessions`, `sessionStore`, `SessionRepository`, `payment_methods`, `work_sessions`, `session_cuts`, `session_cut_breakdowns`, `cutCalculator.ts` |
| `RF-21` – `RF-23` | Retención histórica mínima de 2 meses (`60 días`), consulta detallada de tickets previos y borrado manual (doble confirmación si < 60 días + compactación) | `sessions`, `SessionRepository`, `work_sessions` |
| `RF-24` – `RF-27` | Respaldo `.db` con 1 botón, restauración validada, Modo Demo aislado y acceso local sin login ni roles | `settings`, `settingsStore`, `IDatabaseAdapter`, `IFileTransferAdapter`, `app_settings` |
| `RNF-01` – `RNF-10` | RAM/almacenamiento, offline-first, ACID en centavos, 3FN + migraciones `user_version`, persistencia de borradores ante cierre abrupto, CSV `P6.5-C` y puertos hexagonales | `MigrationRunner`, `PRAGMA wal_checkpoint`, `CHECK` constraints, ESLint + Vitest + CI |
| `RC-01` – `RC-07` | Ergonomía IHC (`48×48 px` / Split View XPPen), WCAG AA, hápticos, mantenibilidad, cobertura CI y Modo Demo visible | Tailwind Neo-Pop, `IDeviceFeedbackAdapter`, GitHub Actions, SonarCloud |

---

## 6. Flujos de Datos Críticos

### 6.1 Arranque, Pragmas y Migraciones Seguras 3FN

```mermaid
sequenceDiagram
    participant App as main.ts
    participant Prefs as IPreferencesAdapter
    participant DB as IDatabaseAdapter
    participant Mig as MigrationRunner
    participant Store as Pinia Stores

    App->>Prefs: get("demo_mode")
    Prefs-->>App: "false" | "true"
    App->>DB: open("lectorpobre_prod.db" o "lectorpobre_demo.db")
    Note over DB: Si BD nueva (user_version === 0), fuera de transacción:<br/>PRAGMA auto_vacuum = INCREMENTAL; (ANTES de WAL)
    DB->>DB: PRAGMA foreign_keys = ON; journal_mode = WAL; synchronous = NORMAL;
    App->>Mig: migrate(DB)
    Mig->>DB: getUserVersion()
    DB-->>Mig: version = 0 (o N)
    loop Por cada script > version
        Mig->>DB: runTransaction(DDL 3FN 25 tablas + 3 vistas + 3 triggers + seed payment_methods + setUserVersion)
    end
    App->>Store: loadCatalogAndActiveWorkSession()
```

### 6.2 Multi-Ticket y Confirmación ACID de Ticket

```mermaid
sequenceDiagram
    actor User as Operador (Bazar)
    participant Sel as Selector Visual (pos)
    participant Tkt as ticketsStore
    participant Repo as TicketRepository
    participant DB as SQLite 3FN

    User->>Sel: Elige artículo/variante (1 toque si simple; selector táctil si tiene variantes)
    Sel->>Tkt: addItem(ticketId, variantId, qty)
    Tkt->>DB: Consulta v_variant_available_stock
    alt available_stock >= qty
        Tkt->>Repo: upsertTicketItem(ticketId, variantId, qty)
        Repo->>DB: INSERT/UPDATE ticket_items (ticket en 'draft', stock físico aún intacto)
    else available_stock < qty
        Tkt-->>Sel: Error INSUFFICIENT_STOCK (considerando otros drafts abiertos)
    end

    User->>Tkt: Toca "Confirmar ticket" (pago único o Pago Mixto)
    Tkt->>Repo: confirmTicket(ticketId, payments[])
    Repo->>DB: runTransaction(BEGIN IMMEDIATE)
    Note over Repo: Valida >= 1 ítem (EMPTY_TICKET), descuentos <= subtotal<br/>y SUM(payments.amount_cents) = gross_total_cents (INVALID_AMOUNT)
    loop Cada item de ticket_items
        Repo->>DB: UPDATE product_variants SET stock = stock - qty WHERE id=? AND stock >= qty
        alt rowsAffected === 0
            Repo-->>DB: ROLLBACK -> Error INSUFFICIENT_STOCK
        else rowsAffected === 1
            Repo->>DB: INSERT inventory_movements ('ticket_sale', variant_id, -qty)
        end
    end
    loop Cada tramo de payments[] (1..3 métodos únicos)
        Repo->>DB: INSERT ticket_payments (method, amount_cents, applied_bps, applied_fixed, applied_tax_bps)
    end
    Repo->>DB: UPDATE tickets SET status='confirmed', confirmed_at=now
    DB-->>Repo: COMMIT -> Stock descontado, pagos congelados y Kardex actualizado
```

> **Variante Cancelación (`RF-14`):** Si el operador cancela un ticket `'confirmed'`, la UI muestra un diálogo explícito: **«¿Deseas devolver las piezas al stock?»**. Si acepta, `cancelTicket(ticketId, true)` ejecuta `UPDATE product_variants SET stock = stock + qty` e inserta `movement_type = 'ticket_cancel_restore'` en `inventory_movements`; si declina (por merma o error contable sin reingreso físico), marca `status = 'cancelled'` e inserta auditoría `'ticket_cancel_no_restore'` sin alterar `product_variants.stock`.

### 6.3 Exportación CSV Filtrada (`P6.5-C` v2) y Respaldo en 1 Botón

```mermaid
sequenceDiagram
    actor User as Operador
    participant UI as CsvSyncView / SettingsView
    participant Repo as ProductRepository
    participant Codec as csvCodec.ts
    participant DB as IDatabaseAdapter
    participant Files as IFileTransferAdapter

    alt Exportar stock Web (P6.5-C v2)
        User->>UI: Toca "Exportar stock para Web"
        UI->>Repo: findWebExportableVariants()
        Note over Repo: JOIN products p ON p.id = pv.product_id<br/>WHERE p.product_scope='web_sync' AND p.sanity_id IS NOT NULL
        Repo-->>UI: Lista filtrada por unidad vendible (pos_only excluidos)
        UI->>Codec: serializeP65cCsv(variants, { includeBom: true })
        Codec->>Codec: Sanitiza =,+,-,@,\t,\r y verifica <= 2000 filas / <= 15 cols / <= 1 MB
        UI->>Files: saveAndShareCsv("stock_actualizado_YYYYMMDD.csv", csv)
        UI->>Repo: INSERT sync_logs (direction='export', status='success')
    else Respaldo en 1 botón
        User->>UI: Toca "Hacer respaldo"
        UI->>DB: checkpointWalTruncate()
        UI->>DB: exportDatabaseFile("lectorpobre-pos-backup-YYYYMMDD-HHmm.db")
        DB-->>UI: Ruta temporal segura
        UI->>Files: shareExistingFile(path, "application/vnd.sqlite3", "Respaldo Lector Pobre POS")
    end
```

### 6.4 Flujo Crítico de Entradas, Consignación, Compra en Firme y Liquidación (`RF-28`..`RF-31`)

```mermaid
sequenceDiagram
    actor User as Operador
    participant UI as PartnersView / InventoryNotes
    participant Store as partnersStore
    participant Repo as PartnerRepository / NoteRepo
    participant DB as SQLite 3FN

    alt Envio en Consignacion o Compra en Firme (ej. Casa Esmeralda)
        User->>UI: Selecciona aliado y variantes (selector tactil)
        UI->>Store: createDispatchNote(partnerId, type, items)
        Store->>Repo: runTransaction(BEGIN IMMEDIATE)
        Repo->>DB: UPDATE product_variants SET stock = stock - qty WHERE id=? AND stock >= qty
        Repo->>DB: INSERT inventory_notes (REM-...) + inventory_note_items + inventory_movements
        DB-->>Store: COMMIT -> Stock local descontado (listo para CSV P6.5-C)
    else Liquidacion de Consignacion
        User->>UI: Captura unidades vendidas por Casa Esmeralda y metodo pago
        UI->>Store: settleConsignment(partnerId, soldItems, commissionBps)
        Store->>Repo: Valida soldQty <= current_consignment_stock en v_partner_consignment_stock
        Repo->>DB: INSERT partner_settlements (LIQ-...) + partner_settlement_items
        Note over DB: No modifica product_variants.stock ni session_cuts de bazar
    end
```

---

## 7. Seguridad Local, Privacidad en Portafolio Público y Distribución `.apk`

Aunque es una app 100 % local sin login ni endpoints HTTP en Fase 1, presenta riesgos concretos mitigados desde la arquitectura:

| Vector de Riesgo | Mitigación Obligatoria en `lectorpobre-pos` |
|---|---|
| **Fuga de secretos o datos reales en GitHub público** | `.gitignore` bloquea `*.keystore`, `*.jks`, `keystore.properties`, `*.db`, `*.sqlite*`, `*.csv`, `.env*` (excepto `.env.example`). `gitleaks` corre en cada push/PR en GitHub Actions. |
| **Inyección SQL en consultas SQLite locales** | 100 % de consultas en `src/database/repositories/` usan placeholders parametrizados (`?`); prohibida la concatenación de strings en SQL. |
| **XSS en nombres/notas importadas** | Prohibición de `v-html` en componentes Vue; todo texto se renderiza mediante interpolación segura `{{ }}`. |
| **CSV Formula Injection** | `csvCodec.ts` antepone `'` a valores de texto exportados que inicien con `=`, `+`, `-`, `@`, `\t` o `\r`, protegiendo al usuario al abrir el CSV en Excel. |
| **Corrupción o pérdida de BD al actualizar / restaurar `.apk`** | Firma obligatoria con una única llave `.keystore` respaldada fuera del repo + migraciones forward-only con `PRAGMA user_version` + `PRAGMA wal_checkpoint(TRUNCATE)` antes de exportar respaldo + `PRAGMA integrity_check` antes de reemplazar la BD al restaurar. |
| **Exposición accidental de cifras reales en demos** | Aislamiento físico en dos archivos SQLite (`lectorpobre_prod.db` vs. `lectorpobre_demo.db`) con indicador visual permanente *"MODO DEMO"* en la barra superior cuando está activo. |

---

## 8. Manejo de Errores, Resiliencia y Observabilidad Local

### 8.1 Códigos de Error Tipados (`AppErrorCode`)

Los errores del dominio se tipan mediante un union/enum cerrado de **19 códigos** idéntico al definido en el ERS (`2.7.4`) para mostrar mensajes claros en español y facilitar pruebas deterministas:

- `INSUFFICIENT_STOCK`: El stock disponible (`available_stock`) es insuficiente al añadir, confirmar, enviar a terceros o aplicar delta negativo CSV.
- `PRODUCT_NOT_FOUND`: Producto padre inexistente o `sanity_id` inválido.
- `VARIANT_NOT_FOUND`: Variante/subproducto (`variant_id`, `sanity_variant_key` o `sku`) inexistente o inactiva en SQLite local.
- `PARTNER_NOT_FOUND`: Aliado comercial / punto de venta tercero inexistente o inactivo.
- `INSUFFICIENT_CONSIGNMENT_STOCK`: Devolución o liquidación supera el saldo vigente en consignación (`v_partner_consignment_stock`).
- `SUBCATEGORY_CATEGORY_MISMATCH`: La subcategoría no pertenece a la categoría padre elegida (`trg_validate_product_subcategory_parent`).
- `TICKET_NOT_EDITABLE`: Intento de modificar o vaciar ítems de un ticket ya `CONFIRMED` o `CANCELLED`.
- `EMPTY_TICKET`: Intento de confirmar o exportar a PDF un ticket sin renglones activos.
- `EMPTY_INVENTORY_NOTE`: Intento de registrar o exportar a PDF una nota de entrada, envío a tercero, devolución o liquidación sin renglones válidos (`quantity > 0`).
- `INVALID_AMOUNT`: Cantidad, costo, descuento, tarifa de comisión, fondo inicial, conteo de efectivo o tramos de pago mixto inválidos (incluye `SUM(ticket_discounts.applied_amount_cents) > subtotal_cents`, `SUM(ticket_payments.amount_cents) != gross_total_cents`, comisión/cuota fija negativa o CLABE distinta de 18 dígitos).
- `PROMOTION_NOT_FOUND`: Identificador de promoción/oferta (`promotion_id`) inexistente o inactivo al editar o aplicar manualmente.
- `INVALID_PROMOTION_RULE`: Regla de promoción inválida (p. ej. `pay_qty >= buy_qty`, vigencia invertida `ends_at < starts_at`, parámetros faltantes o `combo` sin objetivos válidos).
- `SESSION_ALREADY_CLOSED`: Intento de confirmar tickets o emitir corte en una sesión ya cerrada.
- `INVALID_CSV_FORMAT`: Archivo binario, bytes nulos `\x00`, no UTF-8 o columnas inconsistentes.
- `INVALID_CSV_HEADER`: Faltan columnas requeridas (`sanity_id`/`sku`, `stock` o `nombre` en alta nueva).
- `CSV_LIMIT_EXCEEDED`: Archivo > `1 MB` o > `2,000` filas (límite `P6.5-C`).
- `BACKUP_CORRUPTED`: El archivo seleccionado falla `PRAGMA integrity_check` o compatibilidad de esquema al restaurar.
- `MIGRATION_FAILED`: Fallo al aplicar una migración SQLite (`PRAGMA user_version`); detiene el arranque antes de corromper datos.
- `FILE_TRANSFER_CANCELLED`: El usuario canceló el selector o la hoja Share (no es error crítico).

### 8.2 Diagnóstico Local (Sin Telemetría Externa)

La app no envía analítica a terceros para preservar operación offline y consumo mínimo de memoria. Mantiene registros de sincronización en `sync_logs` y un buffer ligero en memoria de los últimos errores técnicos exportable desde `Ajustes → Diagnóstico`.

---

## 9. Escalabilidad a Escritorio PC (Fase 2 con Tauri v2)

El paso futuro a aplicación de escritorio (Windows/macOS/Linux) **no requiere reescribir vistas, stores, dominio ni repositorios SQL**:

| Capa | Fase 1 (Android / XPPen) | Fase 2 (PC Escritorio) | Impacto en `core/` y `modules/` |
|---|---|---|---|
| **Shell Nativo** | Capacitor (`android/`) | Tauri v2 (`src-tauri/`) | **0 líneas modificadas** |
| **Base de Datos** | `CapacitorSqliteAdapter` | `TauriSqliteAdapter` (`@tauri-apps/plugin-sql`) | **0 líneas modificadas** |
| **Archivos y PDF** | `CapacitorFileAdapter` | `TauriFileAdapter` (`plugin-dialog` + `plugin-fs`) | **0 líneas modificadas** |
| **Feedback** | `CapacitorHapticsAdapter` | `NoopFeedbackAdapter` | **0 líneas modificadas** |
| **UI Responsiva** | `< 768px` (Celular) / `768–1279px` (XPPen) | `>= 1280px` (Split View amplio + atajos de teclado opcionales) | Extensión aditiva vía Tailwind `xl:` |
| **Sync Web** | Exportación CSV manual (`P6.5-C`) | Mismo CSV + `sync_outbox` opcional hacia `POST /api/integrations/pos/stock-sync` | Nuevo servicio aditivo en `csv-sync` |

---

## 10. Registro de Decisiones Arquitectónicas (ADRs)

| ID | Decisión | Alternativa Descartada | Justificación |
|---|---|---|---|
| **ADR-01** | **SQLite 3 local en 3FN + puente CSV bidireccional (`P6.5-C`)** en lugar de SDK directo de Sanity | SDK de Sanity directo desde la app móvil | Garantiza operación 100 % offline, evita tokens privados en el `.apk`, separa productos web (`web_sync`) de exclusivos de bazar (`pos_only`) y elimina la redundancia de piezas defectuosas |
| **ADR-02** | **Arquitectura Modular + Hexagonal solo en fronteras (`src/core/ports/`)** | Hexagonal pura con DTOs/mappers entre cada capa interna | Maximiza velocidad de desarrollo para 1 solo programador manteniendo portabilidad total hacia Tauri v2 y testabilidad en Vitest |
| **ADR-03** | **Moneda en centavos (`INTEGER`) y comisiones en *basis points* (`INTEGER`)** | `REAL` / `number` decimal flotante | Evita errores de redondeo IEEE-754 en cálculo de tickets, comisión de terminal del 5 % (500 bps), ganancia neta y efectivo físico de corte |
| **ADR-04** | **Miniaturas cacheadas en Filesystem (`local_image_path`)** | Guardar imágenes como `BLOB` dentro de SQLite | Mantiene `.db` ligero en RAM/almacenamiento y rápido de respaldar con 1 clic |
| **ADR-05** | **Dos archivos SQLite separados (`prod` vs. `demo`)** | Bandera `is_demo` dentro de las mismas tablas | Elimina por diseño el riesgo de mezclar sesiones ficticias de portafolio con contabilidad real |
| **ADR-06** | **Persistencia inmediata de multi-tickets `'draft'` sin descontar stock físico hasta confirmar** | Guardar borradores solo en RAM (Pinia) o descontar stock al agregar | Protege contra pérdida de batería/cierre en bazar (`RNF-09`) sin ensuciar el Kardex por artículos añadidos y removidos antes de confirmar, usando `v_variant_available_stock` para evitar sobreventa entre borradores |
| **ADR-07** | **Migraciones secuenciales `PRAGMA user_version` + `wal_checkpoint(TRUNCATE)` en respaldos** | ORMs pesados (TypeORM / Prisma) o copia directa sin checkpoint | Cero sobrecarga de RAM en Android, control total de transacciones `BEGIN IMMEDIATE` y respaldos autocontenidos en un único archivo `.db` |
| **ADR-08** | **Producto padre (`products`) + `product_variants` (variante implícita para simples) + `variant_attributes` (3FN) + herencia de miniatura** | Duplicar productos completos por acabado/tamaño o guardar variantes como JSON dentro de `products` | Mantiene 3FN estricta, permite distinto precio/stock/costo (`cost_cents`) por variante, habilita 1 flujo único de tickets/Kardex/CSV (`variant_id`), evita duplicar miniaturas en disco cuando hereda la del padre y agiliza el selector visual en bazar (1 toque simple / 2 toques variantes) |
| **ADR-09** | **Libro independiente de Entradas y Terceros (`inventory_notes` + `partner_settlements` + `v_partner_consignment_stock`) separado de `work_sessions`** | Reutilizar `tickets` normales o `work_sessions` para envíos a consignación (ej. *Casa Esmeralda*) y reposiciones | Evita contaminar el arqueo de efectivo físico y ganancias de eventos con salidas sin cobro inmediato, preserva historial cronológico completo aunque se purguen sesiones archivadas de 60 días y mantiene al día el stock exportable `P6.5-C` hacia la web |
| **ADR-10** | **Motor determinista local de promociones (`promotions` + `promotion_targets` + `ticket_discounts`) excluido de CSV `P6.5-C`** | Reglas embebidas en JSON de Sanity o descuentos mutables en una sola columna de `tickets` | Permite ofertas offline (`bundle_price`, `buy_x_get_y`, `combo`), descuentos de la casa y cortesías al `100 %` con trazabilidad congelada al confirmar sin alterar los precios base del catálogo web |
| **ADR-11** | **Comisiones configurables (`% + cuota fija + IVA`), Pago Mixto (`ticket_payments` en v1) y asistentes offline de caja sin pasarela PCI** | Embeber SDK *Tap to Pay* (Stripe/Clip/MP) en el `.apk` o diferir `ticket_payments` a una migración `v2` | Embeber SoftPOS rompe el modo offline, excluye la tableta XPPen (sin NFC/SIM), exige backend y certificación PCI MPoC/leyes CNBV-Banxico; modelar `ticket_payments` + `payment_methods` configurable + calculadora de cambio + tarjeta/QR transferencia + botón *Copiar monto* + fondo/arqueo desde `001_initial_schema.sql` evita reescrituras futuras y resuelve el cobro real de bazar en una sola entrega |

---

## 11. Glosario

- **Offline-First:** Paradigma donde la fuente primaria de operación reside localmente en el dispositivo y la red es opcional o asíncrona.
- **3FN (Tercera Forma Normal):** Nivel de normalización relacional donde cada atributo no clave depende únicamente de la clave primaria, eliminando dependencias parciales y transitivas (salvo snapshots históricos inmutables en tickets, notas, liquidaciones y cortes).
- **Kardex (`inventory_movements`):** Registro histórico cronológico e inmutable de cada entrada, salida, confirmación de ticket, envío/devolución de terceros, devolución por cancelación o ajuste manual de existencias.
- **Consignación vs. Compra en Firme:** Modalidades de venta a puntos de venta terceros donde la consignación conserva saldo vivo liquidable periódicamente con devoluciones posibles, mientras la compra en firme registra venta directa al aliado con cobro pendiente o pagado.
- **`web_sync` / `pos_only`:** Clasificación operativa de productos según si pertenecen al catálogo web de Sanity (exportables vía `P6.5-C`) o son exclusivos de venta presencial en bazar.
- **Dry-Run:** Simulación previa de una importación CSV (`set` o `delta`) que muestra altas nuevas, actualizaciones y errores antes de modificar SQLite.
- **Basis Points (`bps`):** Centésimas de punto porcentual (`500 bps = 5.00 %` para comisión de terminal; `2000 bps = 20.00 %` para comisión de aliado).
- **CSV Formula Injection:** Vulnerabilidad al exportar texto que inicia con `=`, `+`, `-` o `@` y que Excel interpreta como fórmula ejecutable al abrir el archivo.

---

*Última actualización: Diciembre 2026 · Arquitectura Detallada v2.6 para `lectorpobre-pos` (alineada con BD 3FN v2.5 y ERS v1.6).*
