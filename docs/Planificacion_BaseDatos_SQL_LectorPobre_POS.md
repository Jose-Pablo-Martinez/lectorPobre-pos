# Planificación de Base de Datos SQL (SQLite 3 — 3FN) — `lectorpobre-pos`

> **Versión:** 2.6 (3FN estricta · **25 tablas**, **3 vistas**, **3 triggers** · productos simples y variantes · motor de promociones/ofertas y descuentos en caja · comisiones configurables `% + cuota fija + IVA` · pago mixto `ticket_payments` · fondo inicial de caja y arqueo al corte · datos/QR offline de transferencia · entradas de mercancía + puntos de venta terceros en consignación/compra en firme · CSV `set`/`delta` con actualización de imágenes/taxonomía y caché post-commit de miniaturas · multi-ticket · `cash` / `transfer` / `terminal` · cortes/sesiones 2 meses · respaldo en 1 botón)  
> **Fecha de última actualización:** 26 de diciembre de 2026  
> **Proyecto:** `lectorpobre-pos` — App Interna Offline-First de Punto de Venta e Inventario para **Lector Pobre**  
> **Documentos relacionados:** [`stack_tecnologico.md`](stack_tecnologico.md) · [`ERS_LectorPobre_POS.md`](ERS_LectorPobre_POS.md) · [`Arquitectura_Detallada_LectorPobre_POS.md`](Arquitectura_Detallada_LectorPobre_POS.md) · Referencias del repositorio web `lectorpobre`: `docs/Explicacion_BaseDatos_NoSQL_Esquemas_LectorPobre.md`, `docs/planImplementacion_v1.9.0_variantes.md`, `docs/panelControlImplementacion.md` (`P6.5-C` v2) y esquemas Sanity (`product.ts`, `productVariant.ts`, `variantAttribute.ts`, `category.ts`, `subcategory.ts`, `globalConfig.ts`)  
> **Motor objetivo:** SQLite 3 (`@capacitor-community/sqlite` en Android/XPPen · `better-sqlite3` en Vitest/Node · `sql.js` en navegador/Modo Demo/Playwright · `@tauri-apps/plugin-sql` en Fase 2 PC)  
> **Propósito:** Explicar paso a paso cómo diseñar, normalizar a **Tercera Forma Normal (3FN)**, migrar y operar la base de datos relacional local (SQLite 3) tomando como base los documentos NoSQL de **Sanity.io** (incluyendo `variantes[]`), manteniendo ambos sistemas desacoplados mediante el contrato **CSV UTF-8 (`P6.5-C` v2)**.

---

## Tabla de Contenido

1. [Contexto y Principio de Persistencia Políglota](#1-contexto-y-principio-de-persistencia-políglota)
2. [Paso 1 — Auditoría del Modelo NoSQL en Sanity y Mapeo Campo por Campo](#2-paso-1--auditoría-del-modelo-nosql-en-sanity-y-mapeo-campo-por-campo)
3. [Paso 2 — Diseño del Modelo Entidad-Relación en 3FN (SQLite 3)](#3-paso-2--diseño-del-modelo-entidad-relación-en-3fn-sqlite-3)
4. [Paso 3 — Auditoría de Normalización (1FN, 2FN y 3FN)](#4-paso-3--auditoría-de-normalización-1fn-2fn-y-3fn)
5. [Paso 4 — Script DDL Inicial Completo (`001_initial_schema.sql`), Vistas y Triggers](#5-paso-4--script-ddl-inicial-completo-001_initial_schemasql-vistas-y-triggers)
6. [Paso 5 — Flujos Transaccionales ACID (SQL de Referencia)](#6-paso-5--flujos-transaccionales-acid-sql-de-referencia)
7. [Paso 6 — Puente Bidireccional Sanity ↔ SQLite (Contrato CSV `P6.5-C`)](#7-paso-6--puente-bidireccional-sanity--sqlite-contrato-csv-p65-c)
8. [Paso 7 — Respaldo en Un Solo Botón, Modo Demo y Evolución Fase 2](#8-paso-7--respaldo-en-un-solo-botón-modo-demo-y-evolución-fase-2)

---

## 1. Contexto y Principio de Persistencia Políglota

**Lector Pobre** es un estudio independiente de arte y manualidades (llaveros de diseño propio, prints de ilustración, stickers, pines y accesorios; **no es una librería**) que vende por catálogo web y de forma presencial en **bazares y funciones de lucha libre**.

El ecosistema combina dos motores complementarios (*Polyglot Persistence*):

| Dimensión | Catálogo Web (`lectorpobre`) — Sanity.io (NoSQL) | App POS Offline (`lectorpobre-pos`) — SQLite 3 (SQL) |
|---|---|---|
| **Rol** | **Única fuente de verdad comercial** del catálogo público web, precios publicados, stock web, SEO, reseñas, galería e imágenes CDN | Operación presencial y control ágil de existencias locales: venta multi-ticket, entradas de mercancía, envíos/liquidaciones a terceros, sesiones/cortes, ganancias netas, kardex y generación de CSV `set` hacia la web |
| **Conectividad** | Nube (`Sanity Content Lake` + Vercel CDN) | **100 % Offline-First** en smartphone Android o tableta XPPen |
| **Modelo de datos** | Documentos JSON flexibles con referencias (`->`) y arrays embebidos (`variantes[]`, `subcategorias[]`, `palabrasClave[]`) | **25 tablas** normalizadas en **3FN** (incluyendo catálogo padre `products`, unidades vendibles `product_variants`, pagos únicos/mixtos `ticket_payments`, motor de promociones/descuentos `promotions` / `promotion_targets` / `ticket_discounts` y gestión independiente de entradas/terceros), **3 vistas** calculadas, **3 triggers** e integridad ACID |
| **Alcance de piezas** | Solo productos publicados o administrados en el catálogo web (`web_sync`) | Productos de catálogo web (`web_sync`) **+** productos exclusivos locales del POS (`pos_only`). **Nota:** las piezas defectuosas NO se registran en inventario ni en web ni en POS |
| **Puente de datos** | Nunca recibe conexiones directas desde el `.apk` | Intercambio bidireccional desacoplado en **CSV UTF-8 (`P6.5-C` v2)** (`set` y actualización rápida `delta`) a nivel de variante/unidad vendible |

---

## 2. Paso 1 — Auditoría del Modelo NoSQL en Sanity y Mapeo Campo por Campo

Se auditan los esquemas reales en `sanity/schemaTypes/` (`categoria`, `subcategoria`, `producto`, `comentario`, `calificacion`, `configuracionGlobal`) para definir qué migra, cómo se normaliza y qué se descarta.

### 2.1 Esquema `categoria` (`category.ts`) → Tabla `categories`

| Campo en Sanity (`categoria`) | Tipo Sanity | Columna en SQLite (`categories`) | Tipo SQLite | Regla de Transformación |
|---|---|---|---|---|
| `_id` | `string` (sistema) | `sanity_id` | `TEXT UNIQUE` | Vínculo estable con Sanity; `NULL` solo si es categoría creada localmente |
| *(autogenerado)* | — | `id` | `TEXT PRIMARY KEY` | UUID v4 local |
| `nombre` | `string` (req.) | `name` | `TEXT NOT NULL` | Nombre legible (ej. `"Llaveros"`, `"Stickers"`) |
| `slug.current` | `slug` | `slug` | `TEXT NOT NULL UNIQUE` | Identificador URL-safe |
| `descripcion` | `text` | *(omitido)* | — | No se necesita en el selector rápido POS |
| `orden` | `number` | `sort_order` | `INTEGER NOT NULL DEFAULT 0` | Orden determinista de categorías |
| `_updatedAt` | `datetime` | `updated_at` | `TEXT NOT NULL` | ISO 8601 UTC |

---

### 2.2 Esquema `subcategoria` (`subcategory.ts`) → Tabla `subcategories`

| Campo en Sanity (`subcategoria`) | Tipo Sanity | Columna en SQLite (`subcategories`) | Tipo SQLite | Regla de Transformación |
|---|---|---|---|---|
| `_id` | `string` (sistema) | `sanity_id` | `TEXT UNIQUE` | Vínculo estable con Sanity |
| *(autogenerado)* | — | `id` | `TEXT PRIMARY KEY` | UUID v4 local |
| `categoriaPadre._ref` | `reference` (req.) | `category_id` | `TEXT NOT NULL` | `FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE RESTRICT` |
| `nombre` | `string` (req.) | `name` | `TEXT NOT NULL` | Ej. `"Locales"`, `"Grandes"`, `"Acrílico"` |
| `slug.current` | `slug` (req.) | `slug` | `TEXT NOT NULL UNIQUE` | Validado con `^[a-z0-9]+(?:-[a-z0-9]+)*$` |
| `descripcion` | `text` | *(omitido)* | — | Innecesaria para operación POS |
| `orden` | `number` | `sort_order` | `INTEGER NOT NULL DEFAULT 0` | Orden de chips contextuales |
| `_updatedAt` | `datetime` | `updated_at` | `TEXT NOT NULL` | ISO 8601 UTC |

---

### 2.3 Esquema `producto` (`product.ts` + `productVariant.ts` + `variantAttribute.ts`) → `products` + `product_variants` + `variant_attributes` + `product_subcategories` + `product_keywords`

En Sanity (`v1.9.0`), `producto` actúa como **diseño o entidad comercial padre** con arreglos embebidos (`subcategorias[]`, `palabrasClave[]` y `variantes[]`, cada una con `atributos[]` e `imagen` opcional). Para cumplir **1FN/3FN** y evitar duplicar lógica entre productos simples y productos con subproductos:
- `products` almacena los atributos compartidos del diseño (nombre base, categoría, descripción, imagen principal del padre, `product_scope`).
- `product_variants` almacena **toda unidad vendible e inventariable** (`sku`, `label`, `stock`, `price_cents`, `cost_cents`, `is_default`, imagen propia opcional).
- **Regla de variante default implícita:** todo producto simple (sin `variantes[]` en Sanity o alta simple en POS) crea automáticamente **1 fila implícita** en `product_variants` con `is_default = 1`, `label = 'Estándar'` y `sanity_variant_key = NULL`. Así `ticket_items`, `v_variant_available_stock`, `inventory_movements` y el CSV `P6.5-C` operan siempre sobre `variant_id` sin ramas nulas.
- **Regla de herencia de miniatura:** `COALESCE(pv.local_image_path, p.local_image_path)`. Si `pv.remote_image_url` es `NULL` o coincide exactamente con `p.remote_image_url`, el POS **no descarga ni almacena copias duplicadas** en filesystem; solo cachea una miniatura propia en `pv.local_image_path` cuando la variante tiene foto distinta.

#### A. Campos que SÍ migran desde Sanity hacia `products` (Producto Padre)

| Campo en Sanity (`producto`) | Tipo Sanity | Columna en SQLite (`products`) | Tipo SQLite | Transformación y Justificación |
|---|---|---|---|---|
| `_id` | `string` (sistema) | `sanity_id` | `TEXT UNIQUE` | Clave de enlace padre con `P6.5-C`. `NULL` solo si `product_scope = 'pos_only'` |
| *(autogenerado)* | — | `id` | `TEXT PRIMARY KEY` | UUID v4 local estable |
| `nombre` | `string` (req.) | `name` | `TEXT NOT NULL` | 2–120 caracteres; nunca usar como clave de sync |
| `slug.current` | `slug` (req.) | `slug` | `TEXT` | Respaldo informativo en exportación CSV `P6.5-C` |
| `descripcion` | `text` | `description` | `TEXT` | Opcional |
| `categoria._ref` | `reference` (req.) | `category_id` | `TEXT NOT NULL` | `FOREIGN KEY (category_id) REFERENCES categories(id)` |
| `subcategorias[]` | `array<reference>` | **Tabla `product_subcategories`** | *(N:M)* | Normalización 1FN/3FN para filtrado `AND` temático igual que la web (`P6.5-A`) |
| `palabrasClave[]` | `array<string>` | **Tabla `product_keywords`** | *(1:N)* | Normalización 1FN/3FN (reemplaza cadenas concatenadas para potenciar el buscador) |
| `activo` | `boolean` | `is_active` | `INTEGER NOT NULL DEFAULT 1` | `CHECK (is_active IN (0, 1))` (visibilidad global del producto padre) |
| `imagenPrincipal` | `image` | `remote_image_url` + `local_image_path` | `TEXT` | URL optimizada de Sanity CDN (`?w=240&h=240&fit=crop&auto=format`) y ruta local en filesystem (sin BLOBs) |
| `_rev` | `string` (sistema) | `sanity_rev` | `TEXT` | Revisión Sanity al importar |
| `_updatedAt` | `datetime` | `sanity_updated_at` | `TEXT` | Fecha ISO 8601 UTC en Sanity |

#### B. Campos que migran desde `variantes[]` (o raíz en producto simple) hacia `product_variants` y `variant_attributes`

| Origen en Sanity | Columna / Tabla en SQLite | Tipo SQLite | Transformación y Justificación |
|---|---|---|---|
| *(autogenerado)* | `product_variants.id` | `TEXT PRIMARY KEY` | UUID v4 local estable de la unidad vendible |
| *(FK al padre)* | `product_variants.product_id` | `TEXT NOT NULL` | `FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE` |
| `variante._key` | `product_variants.sanity_variant_key` | `TEXT` | Clave inmutable de variante en Sanity (`UNIQUE (product_id, sanity_variant_key)`); `NULL` en variante default de producto simple |
| `variante.sku` / `producto.sku` | `product_variants.sku` | `TEXT UNIQUE` | Código corto opcional único global (`^[A-Z0-9_-]{3,40}$`) |
| `variante.nombre` | `product_variants.label` | `TEXT NOT NULL` | Etiqueta legible (`"Grande · Holográfico"` o `"Estándar"` en simple) |
| *(indicador)* | `product_variants.is_default` | `INTEGER NOT NULL DEFAULT 0` | `1` en variante implícita de producto simple (máximo 1 por `product_id` vía índice único parcial) |
| `variante.stock` / `producto.stock` | `product_variants.stock` | `INTEGER NOT NULL DEFAULT 0` | `CHECK (stock >= 0 AND stock <= 99999)` |
| `variante.precio` / `producto.precio` | `product_variants.price_cents` | `INTEGER NOT NULL DEFAULT 0` | Enteros en centavos MXN (`Math.round(precio * 100)`), rescatado del catálogo web |
| `variante.activo` | `product_variants.is_active` | `INTEGER NOT NULL DEFAULT 1` | `CHECK (is_active IN (0, 1))` |
| `variante.imagen` *(opcional)* | `product_variants.remote_image_url` + `local_image_path` | `TEXT` | `NULL` si hereda la `imagenPrincipal` del padre (cero duplicación en disco); si tiene foto propia, cachea `?w=240&h=240&fit=crop&auto=format` |
| *(posición)* | `product_variants.sort_order` | `INTEGER NOT NULL DEFAULT 0` | Preserva el orden definido en Sanity/POS |
| `variante.atributos[]` (`{nombre, valor}`) | **Tabla `variant_attributes`** | *(1:N, PK `(variant_id, attr_name)`)* | Normalización 1FN/3FN estricta (ej. `('Tamaño', 'Grande')`, `('Acabado', 'Holográfico')`) |

#### C. Campos exclusivos del POS en `products` y `product_variants`

| Tabla / Columna | Tipo SQLite | Regla / Restricción | Propósito de Negocio |
|---|---|---|---|
| `products.product_scope` | `TEXT NOT NULL DEFAULT 'pos_only'` | `CHECK ((product_scope = 'pos_only' AND sanity_id IS NULL) OR (product_scope = 'web_sync' AND sanity_id IS NOT NULL AND length(trim(sanity_id)) > 0))` | Todo alta manual nace como `'pos_only'` por defecto; solo pasa a `'web_sync'` al vincularse con un `sanity_id` válido vía CSV del catálogo web (evitando artículos en limbo no exportables en `P6.5-C`). **No existe `quality_grade`**: las piezas defectuosas quedan fuera del inventario |
| `product_variants.cost_cents` | `INTEGER NOT NULL DEFAULT 0` | `CHECK (cost_cents >= 0)` | Costo de producción unitario **por variante** en centavos MXN (p. ej. un sticker grande holográfico tiene distinto costo que uno chico normal) para calcular **ganancias netas** exactas en cortes (nunca se exporta a web) |
| `product_variants.low_stock_threshold` | `INTEGER` | `CHECK (low_stock_threshold IS NULL OR low_stock_threshold >= 0)` | Umbral personalizado opcional por variante; si es `NULL` hereda `app_settings.low_stock_threshold` |
| `products` / `product_variants` `created_at`, `updated_at` | `TEXT NOT NULL` | ISO 8601 UTC | Auditoría y campo `updated_at` del CSV `P6.5-C` v2 |

#### D. Campos y documentos de Sanity que NO se migran

- `comentario`, `calificacion`, `ratingSum`, `ratingCount`, `rating1Count..rating5Count`: interacción social pública web sin uso en POS.
- `imagenes[]` (galería), `hotspot`, `crop`: el selector visual POS solo requiere una miniatura optimizada ligera (`local_image_path`).
- `configuracionGlobal`: se toma únicamente `umbralStockBajo` (valor `5` por defecto) hacia `app_settings`.

---

### 2.4 Entidades Operativas del POS (Soporte de Tickets, Sesiones, Pagos y Cortes)

1. **`payment_methods` (Catálogo normalizado de métodos de pago):** Separa la configuración de tarifas de cada método para cumplir 3FN (`commission_bps` porcentual, `fixed_fee_cents` cuota fija opcional, `commission_tax_bps` IVA opcional sobre la comisión y `counts_as_physical_cash`):
   - `cash` (*Efectivo*): `commission_bps = 0`, `fixed_fee_cents = 0`, `commission_tax_bps = 0`, `counts_as_physical_cash = 1`.
   - `transfer` (*Transferencia*): `commission_bps = 0`, `fixed_fee_cents = 0`, `commission_tax_bps = 0`, `counts_as_physical_cash = 0`.
   - `terminal` (*Terminal (Tarjeta)*): por defecto `commission_bps = 500` (5.00 % plano), `fixed_fee_cents = 0`, `commission_tax_bps = 0`, `counts_as_physical_cash = 0` — editable en `Ajustes` (p. ej. `299 bps + 100 cents + 1600 bps` IVA para Clip Tap o `360 bps + 300 cents + 1600 bps` IVA para Stripe).
2. **`work_sessions` (Sesiones de trabajo / Eventos):** Agrupa los tickets activos de la jornada e incluye `opening_cash_float_cents` opcional (fondo inicial de caja / *caja chica*). Al realizar un corte, la sesión pasa a `'closed'` con fecha de retención ISO-8601 UTC `retention_expires_at = closed_at + 60 días` (2 meses por defecto) en memoria archivada consultable y borrable manualmente.
3. **`tickets` y `ticket_payments` (Notas de clientes y Pago Mixto en 3FN):** Permite tener **múltiples tickets en estado `'draft'` activos simultáneamente** (para el mismo o distintos clientes), más estados `'confirmed'` y `'cancelled'`, conservando fecha/hora (`created_at`, `confirmed_at`) y folio monotónico único. Todo pago registrado al confirmar (pago único por el `100 %` o **Pago Mixto** dividido entre `2` o `3` métodos sin repetir código) se normaliza en `ticket_payments` (`amount_cents` + snapshots congelados `applied_commission_bps`, `applied_fixed_fee_cents`, `applied_commission_tax_bps`), mientras sus descuentos y promociones se normalizan en `ticket_discounts` (sin columnas redundantes de pago o descuento en `tickets`).
4. **`ticket_items` (Renglones de ticket):** Referencia a `product_variants(id)` (`variant_id`, con `UNIQUE (ticket_id, variant_id)` para permitir agregar varias variantes distintas del mismo diseño en el mismo ticket) y guarda `product_name_snapshot`, `variant_label_snapshot`, `unit_price_cents_snapshot` y `unit_cost_cents_snapshot` congelados al confirmar (sin columna derivada mutable `line_total_cents`). Mientras el ticket siga en `'draft'`, `v_ticket_totals` lee los precios/costos vigentes de `product_variants`.
5. **`session_cuts` y `session_cut_breakdowns`:** Almacenan el corte final de una sesión cerrada:
   - Venta total bruta de **caja física** (`physical_cash_gross_cents`: únicamente Efectivo vendido, excluyendo Transferencia, Terminal y el fondo inicial para evitar descuadres).
   - **Fondo Inicial y Arqueo (`RF-37`):** `opening_cash_float_cents`, `expected_physical_cash_cents = opening_cash_float_cents + physical_cash_gross_cents` y conteo opcional `counted_physical_cash_cents` con su diferencia `cash_discrepancy_cents`.
   - **Ingreso Bruto** (`total_all_methods_gross_cents`), **Total de Descuentos / Cortesías otorgados** (`total_discount_cents`, informativo), **Utilidad Bruta antes de comisión** (`total_all_methods_gross_cents - total_production_cost_cents`, opcional en UI) y **Ganancia Neta** (`net_profit_cents = Ingreso Bruto - Costo de Producción - suma de comisiones redondeadas por ticket confirmado`).
   - Desglose bruto por tipo de pago en `session_cut_breakdowns` (cumpliendo 3FN sin columnas repetidas como `cash_total`, `transfer_total`, `terminal_total`).
6. **`inventory_movements` (Kardex):** Registro histórico de cada descuento, reposición, ajuste, importación CSV, envío/devolución de terceros o cancelación con/sin recuperación de stock.
7. **`sync_logs` y `app_settings`:** Bitácora de importaciones/exportaciones CSV (`set` y `delta`) y parámetros de configuración local (`session_retention_days`, `low_stock_threshold`, `last_ticket_seq`, `last_inventory_note_seq`, `last_settlement_seq`, `demo_mode`, `currency`, `transfer_bank_name`, `transfer_clabe`, `transfer_beneficiary`, `transfer_qr_local_path`, `last_backup_at`; la configuración de tarifas por método reside en `payment_methods`).

---

### 2.5 Entidades de Entradas de Mercancía y Puntos de Venta de Terceros (`RF-28` a `RF-31`)

Para soportar control cronológico de entradas, entregas a terceros por **consignación** (ej. *Casa Esmeralda*) y ventas por **compra en firme** sin ensuciar los cortes de caja de bazar (`work_sessions` / `session_cuts`) ni borrar historial al purgar sesiones archivadas de 60 días, se agregan 5 tablas normalizadas en 3FN y 1 vista calculada:

1. **`partner_locations` (Puntos de venta terceros / aliados):** Catálogo de colaboradores externos (`name` único, `business_model` `'consignment' | 'wholesale' | 'both'`, comisión pactada por defecto en `bps` —ej. `2000` = 20 %—, contacto, dirección, estado activo).
2. **`inventory_notes` (Notas agrupadas cronológicas):** Cabecera de documento con folio monotónico (`ENT-YYYYMMDD-XXXX` o `REM-YYYYMMDD-XXXX`), `note_type`:
   - `'entry'`: entrada agrupada de mercancía (manual o vinculada a importación CSV `delta` vía `sync_log_id`), `partner_id = NULL`.
   - `'partner_consignment_out'`: envío en consignación (`-N` de `product_variants.stock`).
   - `'partner_consignment_return'`: devolución de piezas no vendidas desde consignación (`+N` a `product_variants.stock`, validado contra `v_partner_consignment_stock`).
   - `'partner_wholesale_out'`: venta por compra en firme al aliado (`-N` de `product_variants.stock`), con estado de cobro (`'pending'` → `'paid'`, `payment_method_code`, `paid_at`).
3. **`inventory_note_items` (Renglones de nota con snapshot inmutable):** Referencia a `variant_id` con `UNIQUE (note_id, variant_id)` y snapshots históricos (`product_name_snapshot`, `variant_label_snapshot`, `sku_snapshot`, `unit_price_cents_snapshot`, `unit_cost_cents_snapshot`) para preservar remisiones y entradas en PDF aunque cambien precios futuros en Sanity/POS.
4. **`partner_settlements` y `partner_settlement_items` (Liquidaciones de consignación):** Folio monotónico `LIQ-YYYYMMDD-XXXX`, método de cobro (`cash`/`transfer`/`terminal`), comisión pactada (`applied_partner_commission_bps`), monto bruto vendido, comisión retenida por el aliado, pago neto recibido, costo total de producción y ganancia neta real (`net_profit_cents`), más el detalle por variante (`quantity_sold`) con snapshots congelados.
5. **Vista `v_partner_consignment_stock`:** Calcula en vivo `current_consignment_stock = enviado_consignación - devuelto_consignación - liquidado` por `(partner_id, variant_id)` sin almacenar saldos redundantes en tabla.

---

### 2.6 Entidades de Promociones, Ofertas y Descuentos en Caja (`RF-32` a `RF-34`)

Para soportar promociones locales automáticas (`3x$50`, `2x1`, `3x2`, combos mixtos, porcentajes, montos fijos) y descuentos manuales de la casa / cortesías sin romper 3FN ni exportar reglas promocionales en CSV `P6.5-C`, se añaden **3 tablas normalizadas**:

1. **`promotions` (Reglas locales de ofertas):** Define `promo_type` (`bundle_price`, `buy_x_get_y`, `percent_off`, `fixed_amount_off`, `combo`), alcance (`scope_type`), parámetros en centavos MXN / `bps`, prioridad, `is_stackable`, `is_auto_apply` y vigencia opcional (`starts_at`/`ends_at`).
2. **`promotion_targets` (Objetivos de aplicación en 3FN):** Relaciona cada promoción mediante llaves foráneas explícitas (`category_id`, `subcategory_id`, `product_id` o `variant_id`, excluyentes entre sí vía `CHECK`) con `ON DELETE CASCADE` y `required_qty` para combos mixtos, evitando referencias polimórficas huérfanas.
3. **`ticket_discounts` (Descuentos y promociones aplicados al ticket):** Registra cada aplicación automática o manual (`source_type`: `'auto_promo' | 'manual_promo' | 'house_discount' | 'courtesy'`) sobre el ticket completo o un renglón (`ticket_item_id` opcional), congelando `label_snapshot`, `discount_bps`, `applied_amount_cents` y `reason`, y conservando trazabilidad aunque la regla en `promotions` se edite o elimine en el futuro (`ON DELETE SET NULL`).

---

## 3. Paso 2 — Diseño del Modelo Entidad-Relación en 3FN (SQLite 3)

```mermaid
erDiagram
    categories ||--o{ subcategories : contains
    categories ||--o{ products : classifies
    products ||--|{ product_variants : has_variants
    product_variants ||--o{ variant_attributes : describes
    products ||--o{ product_subcategories : has
    subcategories ||--o{ product_subcategories : belongs_to
    products ||--o{ product_keywords : indexed_by
    work_sessions ||--o{ tickets : owns
    tickets ||--|{ ticket_items : contains
    tickets ||--o{ ticket_payments : paid_with
    payment_methods ||--o{ ticket_payments : settles
    product_variants ||--o{ ticket_items : referenced_in
    work_sessions ||--o| session_cuts : closes_with
    session_cuts ||--|{ session_cut_breakdowns : details
    payment_methods ||--o{ session_cut_breakdowns : breaks_down
    product_variants ||--o{ inventory_movements : audits
    partner_locations ||--o{ inventory_notes : receives_or_returns
    sync_logs ||--o{ inventory_notes : originates_entry
    payment_methods ||--o{ inventory_notes : settles_wholesale
    inventory_notes ||--|{ inventory_note_items : contains
    product_variants ||--o{ inventory_note_items : referenced_in_note
    partner_locations ||--o{ partner_settlements : settles_consignment
    payment_methods ||--o{ partner_settlements : paid_via
    partner_settlements ||--|{ partner_settlement_items : details
    product_variants ||--o{ partner_settlement_items : sold_in_consignment
    promotions ||--o{ promotion_targets : targets
    categories ||--o{ promotion_targets : targeted_category
    subcategories ||--o{ promotion_targets : targeted_subcategory
    products ||--o{ promotion_targets : targeted_product
    product_variants ||--o{ promotion_targets : targeted_variant
    tickets ||--o{ ticket_discounts : applies_discounts
    ticket_items ||--o{ ticket_discounts : item_discounts
    promotions ||--o{ ticket_discounts : originates_discount

    categories {
        TEXT id PK
        TEXT sanity_id UK
        TEXT name
        TEXT slug UK
        INTEGER sort_order
        TEXT updated_at
    }

    subcategories {
        TEXT id PK
        TEXT sanity_id UK
        TEXT category_id FK
        TEXT name
        TEXT slug UK
        INTEGER sort_order
        TEXT updated_at
    }

    products {
        TEXT id PK
        TEXT sanity_id UK
        TEXT name
        TEXT slug
        TEXT description
        TEXT category_id FK
        INTEGER is_active
        TEXT product_scope
        TEXT remote_image_url
        TEXT local_image_path
        TEXT sanity_rev
        TEXT sanity_updated_at
        TEXT created_at
        TEXT updated_at
    }

    product_variants {
        TEXT id PK
        TEXT product_id FK
        TEXT sanity_variant_key
        TEXT sku UK
        TEXT label
        INTEGER is_default
        INTEGER stock
        INTEGER price_cents
        INTEGER cost_cents
        INTEGER is_active
        INTEGER low_stock_threshold
        TEXT remote_image_url
        TEXT local_image_path
        INTEGER sort_order
        TEXT created_at
        TEXT updated_at
    }

    variant_attributes {
        TEXT variant_id PK,FK
        TEXT attr_name PK
        TEXT attr_value
    }

    product_subcategories {
        TEXT product_id PK,FK
        TEXT subcategory_id PK,FK
    }

    product_keywords {
        TEXT product_id PK,FK
        TEXT keyword PK
    }

    payment_methods {
        TEXT code PK
        TEXT display_name
        INTEGER commission_bps
        INTEGER fixed_fee_cents
        INTEGER commission_tax_bps
        INTEGER counts_as_physical_cash
        INTEGER is_active
    }

    work_sessions {
        TEXT id PK
        TEXT name
        TEXT session_type
        TEXT location
        INTEGER opening_cash_float_cents
        TEXT status
        TEXT started_at
        TEXT closed_at
        TEXT retention_expires_at
        TEXT notes
    }

    tickets {
        TEXT id PK
        TEXT folio UK
        TEXT session_id FK
        TEXT customer_label
        TEXT status
        TEXT notes
        TEXT created_at
        TEXT updated_at
        TEXT confirmed_at
        TEXT cancelled_at
        INTEGER stock_restored_on_cancel
        TEXT cancel_reason
    }

    ticket_payments {
        TEXT id PK
        TEXT ticket_id FK
        TEXT payment_method_code FK
        INTEGER amount_cents
        INTEGER applied_commission_bps
        INTEGER applied_fixed_fee_cents
        INTEGER applied_commission_tax_bps
        TEXT created_at
    }

    ticket_items {
        TEXT id PK
        TEXT ticket_id FK
        TEXT variant_id FK
        TEXT product_name_snapshot
        TEXT variant_label_snapshot
        INTEGER unit_price_cents_snapshot
        INTEGER unit_cost_cents_snapshot
        INTEGER quantity
    }

    session_cuts {
        TEXT id PK
        TEXT session_id UK,FK
        INTEGER opening_cash_float_cents
        INTEGER physical_cash_gross_cents
        INTEGER expected_physical_cash_cents
        INTEGER counted_physical_cash_cents
        INTEGER cash_discrepancy_cents
        INTEGER total_all_methods_gross_cents
        INTEGER total_discount_cents
        INTEGER total_commission_cents
        INTEGER total_production_cost_cents
        INTEGER net_profit_cents
        INTEGER confirmed_tickets_count
        INTEGER cancelled_tickets_count
        TEXT created_at
    }

    session_cut_breakdowns {
        TEXT cut_id PK,FK
        TEXT payment_method_code PK,FK
        INTEGER gross_cents
        INTEGER commission_cents
        INTEGER net_cents
        INTEGER tickets_count
    }

    inventory_movements {
        TEXT id PK
        TEXT variant_id FK
        TEXT movement_type
        INTEGER quantity_delta
        INTEGER stock_before
        INTEGER stock_after
        TEXT reference_type
        TEXT reference_id
        TEXT reason
        TEXT created_at
    }

    partner_locations {
        TEXT id PK
        TEXT name UK
        TEXT business_model
        INTEGER default_commission_bps
        TEXT contact_name
        TEXT contact_phone
        INTEGER is_active
        TEXT created_at
    }

    inventory_notes {
        TEXT id PK
        TEXT folio UK
        TEXT note_type
        TEXT partner_id FK
        TEXT source
        TEXT sync_log_id FK
        TEXT payment_method_code FK
        TEXT payment_status
        TEXT paid_at
        TEXT created_at
    }

    inventory_note_items {
        TEXT id PK
        TEXT note_id FK
        TEXT variant_id FK
        TEXT product_name_snapshot
        TEXT variant_label_snapshot
        TEXT sku_snapshot
        INTEGER quantity
        INTEGER unit_price_cents_snapshot
        INTEGER unit_cost_cents_snapshot
    }

    partner_settlements {
        TEXT id PK
        TEXT folio UK
        TEXT partner_id FK
        TEXT payment_method_code FK
        INTEGER applied_partner_commission_bps
        INTEGER gross_sales_cents
        INTEGER partner_commission_cents
        INTEGER net_payout_cents
        INTEGER total_production_cost_cents
        INTEGER net_profit_cents
        TEXT settled_at
    }

    partner_settlement_items {
        TEXT id PK
        TEXT settlement_id FK
        TEXT variant_id FK
        TEXT product_name_snapshot
        TEXT variant_label_snapshot
        INTEGER quantity_sold
        INTEGER unit_price_cents_snapshot
        INTEGER unit_cost_cents_snapshot
    }

    promotions {
        TEXT id PK
        TEXT name
        TEXT promo_type
        TEXT scope_type
        INTEGER min_qty
        INTEGER buy_qty
        INTEGER pay_qty
        INTEGER bundle_price_cents
        INTEGER discount_bps
        INTEGER discount_cents
        INTEGER min_subtotal_cents
        INTEGER priority
        INTEGER is_stackable
        INTEGER is_auto_apply
        TEXT starts_at
        TEXT ends_at
        INTEGER is_active
    }

    promotion_targets {
        TEXT id PK
        TEXT promotion_id FK
        TEXT target_type
        TEXT category_id FK
        TEXT subcategory_id FK
        TEXT product_id FK
        TEXT variant_id FK
        INTEGER required_qty
    }

    ticket_discounts {
        TEXT id PK
        TEXT ticket_id FK
        TEXT ticket_item_id FK
        TEXT promotion_id FK
        TEXT source_type
        TEXT discount_kind
        TEXT label_snapshot
        INTEGER discount_bps
        INTEGER applied_amount_cents
        TEXT reason
        TEXT created_at
    }
```

*(Complementado por `sync_logs` y `app_settings` como tablas auxiliares de bitácora y configuración.)*

---

## 4. Paso 3 — Auditoría de Normalización (1FN, 2FN y 3FN)

| Tabla | Cumplimiento 1FN (Atributos atómicos, sin grupos repetidos) | Cumplimiento 2FN (Dependencia funcional total de la PK) | Cumplimiento 3FN (Sin dependencias transitivas entre atributos no clave) | Justificación de Excepciones Controladas |
|---|---|---|---|---|
| `categories` / `subcategories` | Sí (un valor por celda) | Sí (PK simple `id`) | Sí (`category_id` apunta directo a `categories`) | Ninguna |
| `products` | Sí (`subcategorias[]` → `product_subcategories`; `palabrasClave[]` → `product_keywords`; `variantes[]` → `product_variants`) | Sí (PK simple `id`) | Sí (sin nombre de categoría, subcategorías ni precios/stocks embebidos) | Opcionalmente se añade índice virtual `products_fts` (FTS5) sincronizado para búsquedas rápidas sin duplicar el esquema relacional |
| `product_variants` | Sí (`atributos[]` → `variant_attributes`) | Sí (PK simple `id`) | Sí (depende funcionalmente de `id`; `product_id` apunta al padre) | Regla de variante implícita (`is_default = 1`) para productos simples y herencia de imagen si `local_image_path IS NULL` |
| `variant_attributes` | Sí (un par atributo-valor atómico por fila) | Sí (PK compuesta `(variant_id, attr_name)`) | Sí | Evita guardar pares en JSON o texto concatenado |
| `product_subcategories` / `product_keywords` | Sí | Sí (PK compuesta sin columnas no clave) | Sí | Los 3 triggers (`trg_validate_product_subcategory_parent`, `trg_validate_product_subcategory_parent_upd` y `trg_cleanup_subcategories_on_category_change`) garantizan coherencia padre-hija con `products.category_id` en altas y ediciones |
| `payment_methods` | Sí | Sí (PK `code`) | Sí | Evita repetir `commission_bps`, `fixed_fee_cents`, `commission_tax_bps` y `counts_as_physical_cash` por regla fija de código |
| `work_sessions` | Sí | Sí (PK `id`) | Sí | `retention_expires_at` se persiste para permitir extender o consultar vigencia por sesión específica sin depender del setting global mutable; `opening_cash_float_cents` registra el fondo inicial de caja |
| `tickets` | Sí | Sí (PK `id`) | Sí (pagos desacoplados en `ticket_payments` y descuentos en `ticket_discounts`) | Ninguna |
| `ticket_payments` | Sí (un método por fila con `UNIQUE (ticket_id, payment_method_code)`) | Sí (`id`, FK `ticket_id`) | Sí (`payment_method_code` referencia `payment_methods`) | **Snapshots históricos permitidos:** `applied_commission_bps`, `applied_fixed_fee_cents` y `applied_commission_tax_bps` congelan la tarifa vigente al confirmar el ticket aunque después cambie en `payment_methods` |
| `ticket_items` | Sí | Sí (PK `id`) | Sí (eliminado `line_total_cents` redundante; se calcula en `v_ticket_totals`) | **Snapshots históricos permitidos:** `product_name_snapshot`, `variant_label_snapshot`, `unit_price_cents_snapshot` y `unit_cost_cents_snapshot` dependen del instante del ticket cerrado, no del catálogo futuro |
| `session_cuts` y `session_cut_breakdowns` | Sí (desglose por método en filas, no en columnas `cash_*`, `transfer_*`) | Sí (`cut_id` + `payment_method_code`) | Sí | **Snapshot contable:** preserva el cierre inmutable de la sesión aunque posteriormente se purguen o ajusten datos del catálogo |
| `inventory_movements` | Sí | Sí (PK `id`, FK `variant_id`) | Sí | Registro histórico *append-only* por variante/unidad vendible |
| `partner_locations` | Sí | Sí (PK simple `id`) | Sí | Catálogo maestro de aliados comerciales y tasa de comisión pactada por defecto |
| `inventory_notes` y `inventory_note_items` | Sí (`UNIQUE (note_id, variant_id)`) | Sí (`id`, FK `note_id`, FK `variant_id`) | Sí | **Snapshots históricos permitidos:** `product_name_snapshot`, `variant_label_snapshot`, `sku_snapshot`, precio y costo preservan la remisión/entrada histórica frente a cambios futuros del catálogo |
| `partner_settlements` y `partner_settlement_items` | Sí (`UNIQUE (settlement_id, variant_id)`) | Sí (`id`, FK `settlement_id`, FK `variant_id`) | Sí | **Snapshots históricos permitidos:** congela comisión pactada (`applied_partner_commission_bps`), importes liquidados y precios/costos del periodo liquidado |
| `promotions` y `promotion_targets` | Sí (un objetivo atómico por fila en `promotion_targets`) | Sí (`id`, FK `promotion_id`) | Sí (FKs explícitas excluyentes por `target_type`, sin dependencias transitivas) | Ninguna |
| `ticket_discounts` | Sí (un descuento o promoción aplicada por fila) | Sí (`id`, FK `ticket_id`) | Sí (`promotion_id` opcional con `ON DELETE SET NULL`) | **Snapshots históricos permitidos:** `label_snapshot`, `discount_bps` y `applied_amount_cents` preservan el desglose del ticket aunque la promoción se edite o borre después |

---

## 5. Paso 4 — Script DDL Inicial Completo (`001_initial_schema.sql`), Vistas y Triggers

### 5.1 Pragmas obligatorios al abrir la base de datos (`IDatabaseAdapter.open`)

```sql
-- 1) SOLO si la BD es nueva (PRAGMA user_version = 0), ejecutar ANTES de WAL y FUERA de transacción:
PRAGMA auto_vacuum = INCREMENTAL;
--    (Si existiera una BD previa ya creada con auto_vacuum = 0, requiere:
--     PRAGMA auto_vacuum = INCREMENTAL; VACUUM; fuera de transacción antes de migrar.)

-- 2) Pragmas en cada apertura de conexión:
PRAGMA foreign_keys = ON;
PRAGMA journal_mode = WAL;
PRAGMA synchronous = NORMAL;
PRAGMA busy_timeout = 5000;
```

> [!IMPORTANT]
> **Orden crítico en SQLite real:** En disco, ejecutar `PRAGMA journal_mode = WAL` antes de `PRAGMA auto_vacuum = INCREMENTAL` inicializa la cabecera del archivo con `auto_vacuum = 0` (`NONE`) y SQLite ignora en silencio cualquier cambio posterior de `auto_vacuum` dentro de `001_initial_schema.sql` o dentro de una transacción. Por ello `PRAGMA auto_vacuum = INCREMENTAL;` **debe** ejecutarse en `IDatabaseAdapter.open()` antes de activar `WAL`.

### 5.2 Script `src/database/migrations/001_initial_schema.sql`

```sql
-- =============================================================================
-- Migration 001: Initial 3NF SQLite schema for lectorpobre-pos
-- Engine: SQLite 3 (auto_vacuum = INCREMENTAL applied in open() prior to WAL)
-- Monetary convention: INTEGER in MXN cents (e.g. $45.50 -> 4550)
-- Commission convention: INTEGER in basis points / bps (e.g. 5.00% -> 500)
-- Date convention: TEXT in ISO-8601 UTC (YYYY-MM-DDTHH:MM:SS.sssZ)
-- =============================================================================

PRAGMA foreign_keys = ON;

-- 1. Categories (mirrored from Sanity `categoria`)
CREATE TABLE IF NOT EXISTS categories (
    id          TEXT PRIMARY KEY,
    sanity_id   TEXT UNIQUE,
    name        TEXT NOT NULL CHECK (length(trim(name)) >= 1),
    slug        TEXT NOT NULL UNIQUE,
    sort_order  INTEGER NOT NULL DEFAULT 0,
    updated_at  TEXT NOT NULL
);

-- 2. Subcategories (mirrored from Sanity `subcategoria`)
CREATE TABLE IF NOT EXISTS subcategories (
    id           TEXT PRIMARY KEY,
    sanity_id    TEXT UNIQUE,
    category_id  TEXT NOT NULL,
    name         TEXT NOT NULL CHECK (length(trim(name)) >= 1),
    slug         TEXT NOT NULL UNIQUE,
    sort_order   INTEGER NOT NULL DEFAULT 0,
    updated_at   TEXT NOT NULL,
    FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE RESTRICT
);

-- 3. Products (Parent commercial entity from Sanity `producto` + POS scope; NO quality_grade)
CREATE TABLE IF NOT EXISTS products (
    id                 TEXT PRIMARY KEY,
    sanity_id          TEXT UNIQUE,
    name               TEXT NOT NULL CHECK (length(trim(name)) BETWEEN 2 AND 120),
    slug               TEXT,
    description        TEXT,
    category_id        TEXT NOT NULL,
    is_active          INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
    product_scope      TEXT NOT NULL DEFAULT 'pos_only' CHECK (product_scope IN ('web_sync', 'pos_only')),
    remote_image_url   TEXT,
    local_image_path   TEXT,
    sanity_rev         TEXT,
    sanity_updated_at  TEXT,
    created_at         TEXT NOT NULL,
    updated_at         TEXT NOT NULL,
    FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE RESTRICT,
    CHECK (
        (product_scope = 'pos_only' AND sanity_id IS NULL)
        OR (product_scope = 'web_sync' AND sanity_id IS NOT NULL AND length(trim(sanity_id)) > 0)
    )
);

-- 3b. Product Variants (sellable & inventory units: 1 implicit default row for simple products, N rows for variants)
CREATE TABLE IF NOT EXISTS product_variants (
    id                   TEXT PRIMARY KEY,
    product_id           TEXT NOT NULL,
    sanity_variant_key   TEXT,
    sku                  TEXT UNIQUE,
    label                TEXT NOT NULL CHECK (length(trim(label)) BETWEEN 1 AND 120),
    is_default           INTEGER NOT NULL DEFAULT 0 CHECK (is_default IN (0, 1)),
    stock                INTEGER NOT NULL DEFAULT 0 CHECK (stock >= 0 AND stock <= 99999),
    price_cents          INTEGER NOT NULL DEFAULT 0 CHECK (price_cents >= 0),
    cost_cents           INTEGER NOT NULL DEFAULT 0 CHECK (cost_cents >= 0),
    is_active            INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
    low_stock_threshold  INTEGER CHECK (low_stock_threshold IS NULL OR low_stock_threshold >= 0),
    remote_image_url     TEXT,
    local_image_path     TEXT,
    sort_order           INTEGER NOT NULL DEFAULT 0,
    created_at           TEXT NOT NULL,
    updated_at           TEXT NOT NULL,
    FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE,
    UNIQUE (product_id, sanity_variant_key)
);

-- At most one implicit default variant per product
CREATE UNIQUE INDEX IF NOT EXISTS idx_unique_default_variant
ON product_variants(product_id) WHERE is_default = 1;

-- 3c. Variant Attributes (normalizes Sanity `variantes[].atributos[]` in 1NF/3FN)
CREATE TABLE IF NOT EXISTS variant_attributes (
    variant_id  TEXT NOT NULL,
    attr_name   TEXT NOT NULL CHECK (length(trim(attr_name)) BETWEEN 1 AND 60),
    attr_value  TEXT NOT NULL CHECK (length(trim(attr_value)) BETWEEN 1 AND 80),
    PRIMARY KEY (variant_id, attr_name),
    FOREIGN KEY (variant_id) REFERENCES product_variants(id) ON DELETE CASCADE
);

-- 4. Product <-> Subcategory N:M junction (1NF/3NF)
CREATE TABLE IF NOT EXISTS product_subcategories (
    product_id      TEXT NOT NULL,
    subcategory_id  TEXT NOT NULL,
    PRIMARY KEY (product_id, subcategory_id),
    FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE,
    FOREIGN KEY (subcategory_id) REFERENCES subcategories(id) ON DELETE CASCADE
);

-- Enforce Sanity rule on INSERT, UPDATE, and parent category change
CREATE TRIGGER IF NOT EXISTS trg_validate_product_subcategory_parent
BEFORE INSERT ON product_subcategories
FOR EACH ROW
WHEN (
    (SELECT category_id FROM products WHERE id = NEW.product_id)
    !=
    (SELECT category_id FROM subcategories WHERE id = NEW.subcategory_id)
)
BEGIN
    SELECT RAISE(ABORT, 'SUBCATEGORY_CATEGORY_MISMATCH');
END;

CREATE TRIGGER IF NOT EXISTS trg_validate_product_subcategory_parent_upd
BEFORE UPDATE ON product_subcategories
FOR EACH ROW
WHEN (
    (SELECT category_id FROM products WHERE id = NEW.product_id)
    !=
    (SELECT category_id FROM subcategories WHERE id = NEW.subcategory_id)
)
BEGIN
    SELECT RAISE(ABORT, 'SUBCATEGORY_CATEGORY_MISMATCH');
END;

CREATE TRIGGER IF NOT EXISTS trg_cleanup_subcategories_on_category_change
AFTER UPDATE OF category_id ON products
FOR EACH ROW
WHEN OLD.category_id != NEW.category_id
BEGIN
    DELETE FROM product_subcategories
    WHERE product_id = NEW.id
      AND subcategory_id IN (
          SELECT id FROM subcategories WHERE category_id != NEW.category_id
      );
END;

-- 5. Product Keywords (normalizes Sanity `palabrasClave[]` in 1NF/3NF)
CREATE TABLE IF NOT EXISTS product_keywords (
    product_id  TEXT NOT NULL,
    keyword     TEXT NOT NULL CHECK (length(trim(keyword)) >= 1),
    PRIMARY KEY (product_id, keyword),
    FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
);

-- 6. Payment Methods Catalog (3NF separation of configurable fee structure & physical cash rule)
CREATE TABLE IF NOT EXISTS payment_methods (
    code                    TEXT PRIMARY KEY CHECK (code IN ('cash', 'transfer', 'terminal')),
    display_name            TEXT NOT NULL,
    commission_bps          INTEGER NOT NULL DEFAULT 0 CHECK (commission_bps BETWEEN 0 AND 10000),
    fixed_fee_cents         INTEGER NOT NULL DEFAULT 0 CHECK (fixed_fee_cents >= 0),
    commission_tax_bps      INTEGER NOT NULL DEFAULT 0 CHECK (commission_tax_bps BETWEEN 0 AND 10000),
    counts_as_physical_cash INTEGER NOT NULL DEFAULT 0 CHECK (counts_as_physical_cash IN (0, 1)),
    is_active               INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1))
);

INSERT OR IGNORE INTO payment_methods (
    code, display_name, commission_bps, fixed_fee_cents, commission_tax_bps, counts_as_physical_cash, is_active
) VALUES
    ('cash',     'Efectivo',           0,   0, 0, 1, 1),
    ('transfer', 'Transferencia',      0,   0, 0, 0, 1),
    ('terminal', 'Terminal (Tarjeta)', 500, 0, 0, 0, 1);

-- 7. Work Sessions (Bazares, Lucha Libre, Taller) with optional opening float & 2-month retention
CREATE TABLE IF NOT EXISTS work_sessions (
    id                        TEXT PRIMARY KEY,
    name                      TEXT NOT NULL CHECK (length(trim(name)) >= 2),
    session_type              TEXT NOT NULL DEFAULT 'bazar' CHECK (session_type IN ('bazar', 'lucha_libre', 'workshop', 'other')),
    location                  TEXT,
    opening_cash_float_cents  INTEGER NOT NULL DEFAULT 0 CHECK (opening_cash_float_cents >= 0),
    status                    TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'closed')),
    started_at                TEXT NOT NULL,
    closed_at                 TEXT,
    retention_expires_at      TEXT,
    notes                     TEXT
);

-- Only one work session can be active at a time
CREATE UNIQUE INDEX IF NOT EXISTS idx_unique_active_work_session
ON work_sessions(status) WHERE status = 'active';

-- 8. Tickets (supports multiple concurrent 'draft' tickets; payment legs normalized in ticket_payments)
CREATE TABLE IF NOT EXISTS tickets (
    id                        TEXT PRIMARY KEY,
    folio                     TEXT NOT NULL UNIQUE,
    session_id                TEXT NOT NULL,
    customer_label            TEXT,
    status                    TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'confirmed', 'cancelled')),
    notes                     TEXT,
    created_at                TEXT NOT NULL,
    updated_at                TEXT NOT NULL,
    confirmed_at              TEXT,
    cancelled_at              TEXT,
    stock_restored_on_cancel  INTEGER CHECK (stock_restored_on_cancel IS NULL OR stock_restored_on_cancel IN (0, 1)),
    cancel_reason             TEXT,
    FOREIGN KEY (session_id) REFERENCES work_sessions(id) ON DELETE CASCADE
);

-- 8b. Ticket Payments (1..N payments per confirmed ticket supporting single & split payments in 3FN)
CREATE TABLE IF NOT EXISTS ticket_payments (
    id                          TEXT PRIMARY KEY,
    ticket_id                   TEXT NOT NULL,
    payment_method_code         TEXT NOT NULL,
    amount_cents                INTEGER NOT NULL CHECK (amount_cents >= 0),
    applied_commission_bps      INTEGER NOT NULL DEFAULT 0 CHECK (applied_commission_bps BETWEEN 0 AND 10000),
    applied_fixed_fee_cents     INTEGER NOT NULL DEFAULT 0 CHECK (applied_fixed_fee_cents >= 0),
    applied_commission_tax_bps  INTEGER NOT NULL DEFAULT 0 CHECK (applied_commission_tax_bps BETWEEN 0 AND 10000),
    created_at                  TEXT NOT NULL,
    UNIQUE (ticket_id, payment_method_code),
    FOREIGN KEY (ticket_id) REFERENCES tickets(id) ON DELETE CASCADE,
    FOREIGN KEY (payment_method_code) REFERENCES payment_methods(code) ON DELETE RESTRICT
);

-- 9. Ticket Line Items (references sellable variant; no redundant line_total_cents column)
CREATE TABLE IF NOT EXISTS ticket_items (
    id                         TEXT PRIMARY KEY,
    ticket_id                  TEXT NOT NULL,
    variant_id                 TEXT NOT NULL,
    product_name_snapshot      TEXT NOT NULL,
    variant_label_snapshot     TEXT NOT NULL DEFAULT '',
    unit_price_cents_snapshot  INTEGER NOT NULL CHECK (unit_price_cents_snapshot >= 0),
    unit_cost_cents_snapshot   INTEGER NOT NULL DEFAULT 0 CHECK (unit_cost_cents_snapshot >= 0),
    quantity                   INTEGER NOT NULL CHECK (quantity > 0),
    UNIQUE (ticket_id, variant_id),
    FOREIGN KEY (ticket_id) REFERENCES tickets(id) ON DELETE CASCADE,
    FOREIGN KEY (variant_id) REFERENCES product_variants(id) ON DELETE RESTRICT
);

-- 10. Session Cuts (immutable financial summary & optional cash count reconciliation)
CREATE TABLE IF NOT EXISTS session_cuts (
    id                             TEXT PRIMARY KEY,
    session_id                     TEXT NOT NULL UNIQUE,
    opening_cash_float_cents       INTEGER NOT NULL DEFAULT 0 CHECK (opening_cash_float_cents >= 0),
    physical_cash_gross_cents      INTEGER NOT NULL CHECK (physical_cash_gross_cents >= 0),
    expected_physical_cash_cents   INTEGER NOT NULL DEFAULT 0 CHECK (expected_physical_cash_cents >= 0),
    counted_physical_cash_cents    INTEGER CHECK (counted_physical_cash_cents IS NULL OR counted_physical_cash_cents >= 0),
    cash_discrepancy_cents         INTEGER,
    total_all_methods_gross_cents  INTEGER NOT NULL CHECK (total_all_methods_gross_cents >= 0),
    total_discount_cents           INTEGER NOT NULL DEFAULT 0 CHECK (total_discount_cents >= 0),
    total_commission_cents         INTEGER NOT NULL CHECK (total_commission_cents >= 0),
    total_production_cost_cents    INTEGER NOT NULL CHECK (total_production_cost_cents >= 0),
    net_profit_cents               INTEGER NOT NULL,
    confirmed_tickets_count        INTEGER NOT NULL CHECK (confirmed_tickets_count >= 0),
    cancelled_tickets_count        INTEGER NOT NULL CHECK (cancelled_tickets_count >= 0),
    created_at                     TEXT NOT NULL,
    FOREIGN KEY (session_id) REFERENCES work_sessions(id) ON DELETE CASCADE,
    CHECK (expected_physical_cash_cents = opening_cash_float_cents + physical_cash_gross_cents),
    CHECK (
        (counted_physical_cash_cents IS NULL AND cash_discrepancy_cents IS NULL)
        OR (
            counted_physical_cash_cents IS NOT NULL
            AND cash_discrepancy_cents = counted_physical_cash_cents - expected_physical_cash_cents
        )
    )
);

-- 11. Session Cut Breakdown by Payment Method (3NF — cash, transfer, terminal)
CREATE TABLE IF NOT EXISTS session_cut_breakdowns (
    cut_id               TEXT NOT NULL,
    payment_method_code  TEXT NOT NULL,
    gross_cents          INTEGER NOT NULL CHECK (gross_cents >= 0),
    commission_cents     INTEGER NOT NULL CHECK (commission_cents >= 0),
    net_cents            INTEGER NOT NULL,
    tickets_count        INTEGER NOT NULL CHECK (tickets_count >= 0),
    PRIMARY KEY (cut_id, payment_method_code),
    FOREIGN KEY (cut_id) REFERENCES session_cuts(id) ON DELETE CASCADE,
    FOREIGN KEY (payment_method_code) REFERENCES payment_methods(code) ON DELETE RESTRICT
);

-- 12. Inventory Kardex (append-only stock movement audit trail per variant)
CREATE TABLE IF NOT EXISTS inventory_movements (
    id              TEXT PRIMARY KEY,
    variant_id      TEXT NOT NULL,
    movement_type   TEXT NOT NULL CHECK (
        movement_type IN (
            'ticket_sale',
            'ticket_cancel_restore',
            'ticket_cancel_no_restore',
            'restock',
            'manual_adjust',
            'csv_import',
            'initial_load',
            'partner_consignment_out',
            'partner_consignment_return',
            'partner_wholesale_out'
        )
    ),
    quantity_delta  INTEGER NOT NULL,
    stock_before    INTEGER NOT NULL CHECK (stock_before >= 0),
    stock_after     INTEGER NOT NULL CHECK (stock_after >= 0),
    reference_type  TEXT,
    reference_id    TEXT,
    reason          TEXT,
    created_at      TEXT NOT NULL,
    FOREIGN KEY (variant_id) REFERENCES product_variants(id) ON DELETE RESTRICT
);

-- 13. CSV Sync Logs (import/export traceability)
CREATE TABLE IF NOT EXISTS sync_logs (
    id               TEXT PRIMARY KEY,
    direction        TEXT NOT NULL CHECK (direction IN ('import', 'export')),
    mode             TEXT NOT NULL CHECK (mode IN ('set', 'delta', 'bootstrap_upsert')),
    file_name        TEXT NOT NULL,
    file_sha256      TEXT,
    idempotency_key  TEXT,
    rows_total       INTEGER NOT NULL DEFAULT 0 CHECK (rows_total >= 0),
    rows_created     INTEGER NOT NULL DEFAULT 0 CHECK (rows_created >= 0),
    rows_updated     INTEGER NOT NULL DEFAULT 0 CHECK (rows_updated >= 0),
    rows_skipped     INTEGER NOT NULL DEFAULT 0 CHECK (rows_skipped >= 0),
    rows_failed      INTEGER NOT NULL DEFAULT 0 CHECK (rows_failed >= 0),
    status           TEXT NOT NULL CHECK (status IN ('preview', 'success', 'partial', 'failed')),
    summary_json     TEXT,
    created_at       TEXT NOT NULL
);

-- 14. Partner Locations (Third-party points of sale e.g. Casa Esmeralda)
CREATE TABLE IF NOT EXISTS partner_locations (
    id                      TEXT PRIMARY KEY,
    name                    TEXT NOT NULL UNIQUE CHECK (length(trim(name)) BETWEEN 2 AND 100),
    business_model          TEXT NOT NULL DEFAULT 'consignment' CHECK (business_model IN ('consignment', 'wholesale', 'both')),
    default_commission_bps  INTEGER NOT NULL DEFAULT 0 CHECK (default_commission_bps BETWEEN 0 AND 10000),
    contact_name            TEXT,
    contact_phone           TEXT,
    address                 TEXT,
    notes                   TEXT,
    is_active               INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
    created_at              TEXT NOT NULL,
    updated_at              TEXT NOT NULL
);

-- 15. Inventory Notes (Chronological entries, partner dispatches & returns outside cash cuts)
CREATE TABLE IF NOT EXISTS inventory_notes (
    id                   TEXT PRIMARY KEY,
    folio                TEXT NOT NULL UNIQUE,
    note_type            TEXT NOT NULL CHECK (
        note_type IN (
            'entry',
            'partner_consignment_out',
            'partner_consignment_return',
            'partner_wholesale_out'
        )
    ),
    partner_id           TEXT,
    source               TEXT NOT NULL DEFAULT 'manual' CHECK (source IN ('manual', 'csv_delta')),
    sync_log_id          TEXT,
    payment_method_code  TEXT,
    payment_status       TEXT NOT NULL DEFAULT 'not_applicable' CHECK (payment_status IN ('not_applicable', 'pending', 'paid')),
    paid_at              TEXT,
    notes                TEXT,
    created_at           TEXT NOT NULL,
    updated_at           TEXT NOT NULL,
    FOREIGN KEY (partner_id) REFERENCES partner_locations(id) ON DELETE RESTRICT,
    FOREIGN KEY (sync_log_id) REFERENCES sync_logs(id) ON DELETE SET NULL,
    FOREIGN KEY (payment_method_code) REFERENCES payment_methods(code) ON DELETE RESTRICT,
    CHECK ((note_type = 'entry' AND partner_id IS NULL) OR (note_type != 'entry' AND partner_id IS NOT NULL)),
    CHECK (source = 'manual' OR note_type = 'entry'),
    CHECK (
        (note_type != 'partner_wholesale_out' AND payment_status = 'not_applicable' AND payment_method_code IS NULL AND paid_at IS NULL)
        OR (note_type = 'partner_wholesale_out' AND payment_status = 'pending' AND payment_method_code IS NULL AND paid_at IS NULL)
        OR (note_type = 'partner_wholesale_out' AND payment_status = 'paid' AND payment_method_code IS NOT NULL AND paid_at IS NOT NULL)
    )
);

-- 16. Inventory Note Line Items (immutable snapshots per variant)
CREATE TABLE IF NOT EXISTS inventory_note_items (
    id                         TEXT PRIMARY KEY,
    note_id                    TEXT NOT NULL,
    variant_id                 TEXT NOT NULL,
    product_name_snapshot      TEXT NOT NULL,
    variant_label_snapshot     TEXT NOT NULL DEFAULT '',
    sku_snapshot               TEXT,
    quantity                   INTEGER NOT NULL CHECK (quantity > 0),
    unit_price_cents_snapshot  INTEGER NOT NULL CHECK (unit_price_cents_snapshot >= 0),
    unit_cost_cents_snapshot   INTEGER NOT NULL DEFAULT 0 CHECK (unit_cost_cents_snapshot >= 0),
    UNIQUE (note_id, variant_id),
    FOREIGN KEY (note_id) REFERENCES inventory_notes(id) ON DELETE CASCADE,
    FOREIGN KEY (variant_id) REFERENCES product_variants(id) ON DELETE RESTRICT
);

-- 17. Partner Consignment Settlements (liquidations independent of work_sessions / session_cuts)
CREATE TABLE IF NOT EXISTS partner_settlements (
    id                              TEXT PRIMARY KEY,
    folio                           TEXT NOT NULL UNIQUE,
    partner_id                      TEXT NOT NULL,
    payment_method_code             TEXT NOT NULL,
    applied_partner_commission_bps  INTEGER NOT NULL DEFAULT 0 CHECK (applied_partner_commission_bps BETWEEN 0 AND 10000),
    gross_sales_cents               INTEGER NOT NULL CHECK (gross_sales_cents >= 0),
    partner_commission_cents        INTEGER NOT NULL CHECK (partner_commission_cents >= 0),
    net_payout_cents                INTEGER NOT NULL CHECK (net_payout_cents >= 0),
    total_production_cost_cents     INTEGER NOT NULL CHECK (total_production_cost_cents >= 0),
    net_profit_cents                INTEGER NOT NULL,
    period_start_at                 TEXT,
    period_end_at                   TEXT,
    settled_at                      TEXT NOT NULL,
    notes                           TEXT,
    created_at                      TEXT NOT NULL,
    FOREIGN KEY (partner_id) REFERENCES partner_locations(id) ON DELETE RESTRICT,
    FOREIGN KEY (payment_method_code) REFERENCES payment_methods(code) ON DELETE RESTRICT
);

-- 18. Partner Consignment Settlement Line Items
CREATE TABLE IF NOT EXISTS partner_settlement_items (
    id                         TEXT PRIMARY KEY,
    settlement_id              TEXT NOT NULL,
    variant_id                 TEXT NOT NULL,
    product_name_snapshot      TEXT NOT NULL,
    variant_label_snapshot     TEXT NOT NULL DEFAULT '',
    quantity_sold              INTEGER NOT NULL CHECK (quantity_sold > 0),
    unit_price_cents_snapshot  INTEGER NOT NULL CHECK (unit_price_cents_snapshot >= 0),
    unit_cost_cents_snapshot   INTEGER NOT NULL DEFAULT 0 CHECK (unit_cost_cents_snapshot >= 0),
    UNIQUE (settlement_id, variant_id),
    FOREIGN KEY (settlement_id) REFERENCES partner_settlements(id) ON DELETE CASCADE,
    FOREIGN KEY (variant_id) REFERENCES product_variants(id) ON DELETE RESTRICT
);

-- 19. Promotions Catalog (local POS offers & bundles; never exported to CSV P6.5-C)
CREATE TABLE IF NOT EXISTS promotions (
    id                  TEXT PRIMARY KEY,
    name                TEXT NOT NULL,
    description         TEXT,
    promo_type          TEXT NOT NULL CHECK (
        promo_type IN ('bundle_price', 'buy_x_get_y', 'percent_off', 'fixed_amount_off', 'combo')
    ),
    scope_type          TEXT NOT NULL CHECK (
        scope_type IN ('all', 'category', 'subcategory', 'product', 'variant', 'combo')
    ),
    min_qty             INTEGER CHECK (min_qty IS NULL OR min_qty > 0),
    buy_qty             INTEGER CHECK (buy_qty IS NULL OR buy_qty > 0),
    pay_qty             INTEGER CHECK (pay_qty IS NULL OR pay_qty > 0),
    bundle_price_cents  INTEGER CHECK (bundle_price_cents IS NULL OR bundle_price_cents >= 0),
    discount_bps        INTEGER CHECK (discount_bps IS NULL OR discount_bps BETWEEN 1 AND 10000),
    discount_cents      INTEGER CHECK (discount_cents IS NULL OR discount_cents > 0),
    min_subtotal_cents  INTEGER NOT NULL DEFAULT 0 CHECK (min_subtotal_cents >= 0),
    priority            INTEGER NOT NULL DEFAULT 100,
    is_stackable        INTEGER NOT NULL DEFAULT 0 CHECK (is_stackable IN (0, 1)),
    is_auto_apply       INTEGER NOT NULL DEFAULT 1 CHECK (is_auto_apply IN (0, 1)),
    starts_at           TEXT,
    ends_at             TEXT,
    is_active           INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
    created_at          TEXT NOT NULL,
    updated_at          TEXT NOT NULL,
    CHECK (ends_at IS NULL OR starts_at IS NULL OR ends_at >= starts_at),
    CHECK (promo_type != 'bundle_price' OR (min_qty IS NOT NULL AND bundle_price_cents IS NOT NULL)),
    CHECK (promo_type != 'buy_x_get_y' OR (buy_qty IS NOT NULL AND pay_qty IS NOT NULL AND pay_qty < buy_qty)),
    CHECK (promo_type != 'percent_off' OR discount_bps IS NOT NULL),
    CHECK (promo_type != 'fixed_amount_off' OR discount_cents IS NOT NULL),
    CHECK (
        promo_type != 'combo' OR (
            scope_type = 'combo'
            AND (bundle_price_cents IS NOT NULL OR discount_cents IS NOT NULL OR discount_bps IS NOT NULL)
        )
    )
);

-- 20. Promotion Targets (3FN explicit FKs by scope without orphaned polymorphic references)
CREATE TABLE IF NOT EXISTS promotion_targets (
    id              TEXT PRIMARY KEY,
    promotion_id    TEXT NOT NULL,
    target_type     TEXT NOT NULL CHECK (target_type IN ('category', 'subcategory', 'product', 'variant')),
    category_id     TEXT,
    subcategory_id  TEXT,
    product_id      TEXT,
    variant_id      TEXT,
    required_qty    INTEGER NOT NULL DEFAULT 1 CHECK (required_qty > 0),
    FOREIGN KEY (promotion_id) REFERENCES promotions(id) ON DELETE CASCADE,
    FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE CASCADE,
    FOREIGN KEY (subcategory_id) REFERENCES subcategories(id) ON DELETE CASCADE,
    FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE,
    FOREIGN KEY (variant_id) REFERENCES product_variants(id) ON DELETE CASCADE,
    CHECK (
        (target_type = 'category' AND category_id IS NOT NULL AND subcategory_id IS NULL AND product_id IS NULL AND variant_id IS NULL) OR
        (target_type = 'subcategory' AND subcategory_id IS NOT NULL AND category_id IS NULL AND product_id IS NULL AND variant_id IS NULL) OR
        (target_type = 'product' AND product_id IS NOT NULL AND category_id IS NULL AND subcategory_id IS NULL AND variant_id IS NULL) OR
        (target_type = 'variant' AND variant_id IS NOT NULL AND category_id IS NULL AND subcategory_id IS NULL AND product_id IS NULL)
    )
);

-- 21. Ticket Discounts & Applied Promotions (frozen snapshots on ticket confirmation)
CREATE TABLE IF NOT EXISTS ticket_discounts (
    id                    TEXT PRIMARY KEY,
    ticket_id             TEXT NOT NULL,
    ticket_item_id        TEXT,
    promotion_id          TEXT,
    source_type           TEXT NOT NULL CHECK (source_type IN ('auto_promo', 'manual_promo', 'house_discount', 'courtesy')),
    discount_kind         TEXT NOT NULL CHECK (discount_kind IN ('fixed_cents', 'percent_bps', 'bundle_price', 'buy_x_get_y', 'combo')),
    label_snapshot        TEXT NOT NULL,
    discount_bps          INTEGER CHECK (discount_bps IS NULL OR discount_bps BETWEEN 0 AND 10000),
    applied_amount_cents  INTEGER NOT NULL CHECK (applied_amount_cents >= 0),
    reason                TEXT,
    created_at            TEXT NOT NULL,
    FOREIGN KEY (ticket_id) REFERENCES tickets(id) ON DELETE CASCADE,
    FOREIGN KEY (ticket_item_id) REFERENCES ticket_items(id) ON DELETE CASCADE,
    FOREIGN KEY (promotion_id) REFERENCES promotions(id) ON DELETE SET NULL
);

-- 22. Local App Settings (tables 1..22 + 3b/3c/8b = 25 3FN tables total)
CREATE TABLE IF NOT EXISTS app_settings (
    key         TEXT PRIMARY KEY,
    value       TEXT NOT NULL,
    updated_at  TEXT NOT NULL
);

INSERT OR IGNORE INTO app_settings (key, value, updated_at) VALUES
    ('low_stock_threshold', '5', '1970-01-01T00:00:00.000Z'),
    ('session_retention_days', '60', '1970-01-01T00:00:00.000Z'),
    ('last_ticket_seq', '0', '1970-01-01T00:00:00.000Z'),
    ('last_inventory_note_seq', '0', '1970-01-01T00:00:00.000Z'),
    ('last_settlement_seq', '0', '1970-01-01T00:00:00.000Z'),
    ('demo_mode', 'false', '1970-01-01T00:00:00.000Z'),
    ('currency', 'MXN', '1970-01-01T00:00:00.000Z'),
    ('transfer_bank_name', '', '1970-01-01T00:00:00.000Z'),
    ('transfer_clabe', '', '1970-01-01T00:00:00.000Z'),
    ('transfer_beneficiary', '', '1970-01-01T00:00:00.000Z'),
    ('transfer_qr_local_path', '', '1970-01-01T00:00:00.000Z');
-- Nota: la tarifa vigente de cada método de pago (% bps, cuota fija, IVA) vive en `payment_methods`.

-- =============================================================================
-- Calculated Views (keep 3NF without redundant stored totals)
-- =============================================================================

-- Available stock per sellable variant accounting for concurrent active 'draft' tickets
CREATE VIEW IF NOT EXISTS v_variant_available_stock AS
SELECT
    pv.id AS variant_id,
    pv.product_id AS product_id,
    pv.stock AS physical_stock,
    COALESCE(SUM(CASE WHEN t.status = 'draft' THEN ti.quantity ELSE 0 END), 0) AS reserved_in_drafts,
    MAX(0, pv.stock - COALESCE(SUM(CASE WHEN t.status = 'draft' THEN ti.quantity ELSE 0 END), 0)) AS available_stock
FROM product_variants pv
LEFT JOIN ticket_items ti ON ti.variant_id = pv.id
LEFT JOIN tickets t ON t.id = ti.ticket_id
GROUP BY pv.id, pv.product_id, pv.stock;

-- Dynamic ticket financial summary (CTEs prevent Cartesian product between items, discounts & split payments)
CREATE VIEW IF NOT EXISTS v_ticket_totals AS
WITH item_totals AS (
    SELECT
        t.id AS ticket_id,
        COALESCE(SUM(
            (CASE WHEN t.status = 'draft' THEN COALESCE(pv.price_cents, ti.unit_price_cents_snapshot)
                  ELSE ti.unit_price_cents_snapshot END) * ti.quantity
        ), 0) AS subtotal_cents,
        COALESCE(SUM(
            (CASE WHEN t.status = 'draft' THEN COALESCE(pv.cost_cents, ti.unit_cost_cents_snapshot)
                  ELSE ti.unit_cost_cents_snapshot END) * ti.quantity
        ), 0) AS production_cost_cents
    FROM tickets t
    LEFT JOIN ticket_items ti ON ti.ticket_id = t.id
    LEFT JOIN product_variants pv ON pv.id = ti.variant_id
    GROUP BY t.id
),
discount_totals AS (
    SELECT
        td.ticket_id,
        COALESCE(SUM(td.applied_amount_cents), 0) AS discount_cents
    FROM ticket_discounts td
    GROUP BY td.ticket_id
),
payment_base AS (
    SELECT
        tp.ticket_id,
        tp.payment_method_code,
        tp.amount_cents,
        tp.applied_commission_tax_bps,
        CASE
            WHEN tp.amount_cents <= 0 THEN 0
            ELSE CAST(ROUND(tp.amount_cents * tp.applied_commission_bps / 10000.0) AS INTEGER)
                 + tp.applied_fixed_fee_cents
        END AS base_commission_cents
    FROM ticket_payments tp
),
payment_totals AS (
    SELECT
        pb.ticket_id,
        COUNT(*) AS payment_legs_count,
        CASE
            WHEN COUNT(*) = 0 THEN NULL
            WHEN COUNT(*) = 1 THEN MAX(pb.payment_method_code)
            ELSE 'mixed'
        END AS payment_summary_code,
        COALESCE(SUM(pb.amount_cents), 0) AS paid_cents,
        COALESCE(SUM(
            CASE
                WHEN pb.amount_cents <= 0 THEN 0
                ELSE pb.base_commission_cents
                     + CAST(ROUND(pb.base_commission_cents * pb.applied_commission_tax_bps / 10000.0) AS INTEGER)
            END
        ), 0) AS commission_cents
    FROM payment_base pb
    GROUP BY pb.ticket_id
)
SELECT
    t.id AS ticket_id,
    t.session_id,
    t.status,
    pt.payment_summary_code AS payment_method_code,
    COALESCE(pt.payment_legs_count, 0) AS payment_legs_count,
    COALESCE(it.subtotal_cents, 0) AS subtotal_cents,
    COALESCE(dt.discount_cents, 0) AS discount_cents,
    MAX(0, COALESCE(it.subtotal_cents, 0) - COALESCE(dt.discount_cents, 0)) AS gross_total_cents,
    COALESCE(pt.paid_cents, 0) AS paid_cents,
    COALESCE(pt.commission_cents, 0) AS commission_cents,
    COALESCE(it.production_cost_cents, 0) AS production_cost_cents
FROM tickets t
LEFT JOIN item_totals it ON it.ticket_id = t.id
LEFT JOIN discount_totals dt ON dt.ticket_id = t.id
LEFT JOIN payment_totals pt ON pt.ticket_id = t.id;

-- Live consignment stock per partner location and sellable variant
CREATE VIEW IF NOT EXISTS v_partner_consignment_stock AS
WITH dispatched AS (
    SELECT
        inotes.partner_id,
        ini.variant_id,
        SUM(CASE WHEN inotes.note_type = 'partner_consignment_out' THEN ini.quantity ELSE 0 END) AS total_dispatched,
        SUM(CASE WHEN inotes.note_type = 'partner_consignment_return' THEN ini.quantity ELSE 0 END) AS total_returned
    FROM inventory_notes inotes
    JOIN inventory_note_items ini ON ini.note_id = inotes.id
    WHERE inotes.partner_id IS NOT NULL
      AND inotes.note_type IN ('partner_consignment_out', 'partner_consignment_return')
    GROUP BY inotes.partner_id, ini.variant_id
),
settled AS (
    SELECT
        ps.partner_id,
        psi.variant_id,
        SUM(psi.quantity_sold) AS total_settled
    FROM partner_settlements ps
    JOIN partner_settlement_items psi ON psi.settlement_id = ps.id
    GROUP BY ps.partner_id, psi.variant_id
)
SELECT
    d.partner_id,
    d.variant_id,
    d.total_dispatched,
    d.total_returned,
    COALESCE(s.total_settled, 0) AS total_settled,
    MAX(0, d.total_dispatched - d.total_returned - COALESCE(s.total_settled, 0)) AS current_consignment_stock
FROM dispatched d
LEFT JOIN settled s ON s.partner_id = d.partner_id AND s.variant_id = d.variant_id;

-- Indexes for fast offline catalog & session queries
CREATE INDEX IF NOT EXISTS idx_subcategories_category ON subcategories(category_id, sort_order);
CREATE INDEX IF NOT EXISTS idx_products_category ON products(category_id, is_active);
CREATE INDEX IF NOT EXISTS idx_products_scope ON products(product_scope, is_active);
CREATE INDEX IF NOT EXISTS idx_products_name ON products(name);
CREATE INDEX IF NOT EXISTS idx_variants_product ON product_variants(product_id, is_active, sort_order);
CREATE INDEX IF NOT EXISTS idx_variants_stock ON product_variants(stock);
CREATE INDEX IF NOT EXISTS idx_variants_sku ON product_variants(sku);
CREATE INDEX IF NOT EXISTS idx_variant_attrs_name_val ON variant_attributes(attr_name, attr_value);
CREATE INDEX IF NOT EXISTS idx_keywords_keyword ON product_keywords(keyword);
CREATE INDEX IF NOT EXISTS idx_tickets_session_status ON tickets(session_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_ticket_items_ticket ON ticket_items(ticket_id);
CREATE INDEX IF NOT EXISTS idx_ticket_items_variant ON ticket_items(variant_id);
CREATE INDEX IF NOT EXISTS idx_ticket_payments_ticket ON ticket_payments(ticket_id);
CREATE INDEX IF NOT EXISTS idx_ticket_payments_method ON ticket_payments(payment_method_code);
CREATE INDEX IF NOT EXISTS idx_movements_variant_created ON inventory_movements(variant_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_sessions_status_closed ON work_sessions(status, closed_at DESC);
CREATE INDEX IF NOT EXISTS idx_inventory_notes_type_created ON inventory_notes(note_type, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_inventory_notes_partner_created ON inventory_notes(partner_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_inventory_note_items_note ON inventory_note_items(note_id);
CREATE INDEX IF NOT EXISTS idx_inventory_note_items_variant ON inventory_note_items(variant_id);
CREATE INDEX IF NOT EXISTS idx_partner_settlements_partner_settled ON partner_settlements(partner_id, settled_at DESC);
CREATE INDEX IF NOT EXISTS idx_partner_settlement_items_settlement ON partner_settlement_items(settlement_id);
CREATE INDEX IF NOT EXISTS idx_partner_settlement_items_variant ON partner_settlement_items(variant_id);
CREATE INDEX IF NOT EXISTS idx_promotions_active_priority ON promotions(is_active, is_auto_apply, priority);
CREATE INDEX IF NOT EXISTS idx_promotion_targets_promo ON promotion_targets(promotion_id, target_type);
CREATE INDEX IF NOT EXISTS idx_ticket_discounts_ticket ON ticket_discounts(ticket_id);
CREATE INDEX IF NOT EXISTS idx_ticket_discounts_item ON ticket_discounts(ticket_item_id);

PRAGMA user_version = 1;
```

---

## 6. Paso 5 — Flujos Transaccionales ACID (SQL de Referencia)

### 6.1 Operación Multi-Ticket Simultánea (`draft`) y Folio Monotónico

Al abrir un nuevo ticket en estado `'draft'`, dentro de `BEGIN IMMEDIATE` se incrementa atómicamente `last_ticket_seq` en `app_settings`:

```sql
UPDATE app_settings
SET value = CAST(CAST(value AS INTEGER) + 1 AS TEXT), updated_at = ?
WHERE key = 'last_ticket_seq';
SELECT value FROM app_settings WHERE key = 'last_ticket_seq';
```

Con ese consecutivo monotónico se genera el folio único (ej. `LP-YYYYMMDD-0001`), evitando que al purgar sesiones archivadas (`DELETE FROM work_sessions`) se reutilicen folios entregados previamente en PDF.

Al agregar `N` unidades de una variante (o producto simple vía su variante implícita) a un ticket en estado `'draft'`, la aplicación consulta `v_variant_available_stock` para impedir que dos tickets abiertos en paralelo comprometan más piezas de las que existen físicamente en `product_variants.stock`:

```sql
SELECT available_stock FROM v_variant_available_stock WHERE variant_id = ?;
```

Mientras un ticket permanece en `'draft'`, se pueden agregar o quitar artículos (uno por uno o vaciar el ticket con `DELETE FROM ticket_items WHERE ticket_id = ?`) sin haber afectado aún `product_variants.stock` ni el kardex, y `v_ticket_totals` muestra en tiempo real los precios vigentes en `product_variants`.

### 6.2 Confirmación de Ticket (`draft` → `confirmed`)

```sql
BEGIN IMMEDIATE;

-- 0. Validar que el ticket en 'draft' tiene >= 1 renglón (EMPTY_TICKET),
--    que SUM(ticket_discounts.applied_amount_cents) <= SUM(product_variants.price_cents * quantity) (INVALID_AMOUNT),
--    y que payments[] (1..3 tramos únicos) cumple SUM(amount_cents) = gross_total_cents (si gross_total_cents = 0, 1 fila con 0).

-- 1. Por cada tramo de payments[] ('cash' | 'transfer' | 'terminal'), leer tarifa vigente y congelar en ticket_payments:
SELECT commission_bps, fixed_fee_cents, commission_tax_bps
FROM payment_methods
WHERE code = ? AND is_active = 1;

INSERT INTO ticket_payments (
    id, ticket_id, payment_method_code, amount_cents,
    applied_commission_bps, applied_fixed_fee_cents, applied_commission_tax_bps, created_at
) VALUES (?, ?, ?, ?, ?, ?, ?, ?);

-- 2. Por cada renglón en ticket_items WHERE ticket_id = ?:
--    2a) Leer stock, nombre padre, etiqueta variante, precio y costo actual (rescate de precios web)
SELECT pv.stock, p.name, pv.label, pv.price_cents, pv.cost_cents
FROM product_variants pv
JOIN products p ON p.id = pv.product_id
WHERE pv.id = ?;

--    2b) Congelar snapshots en ticket_items
UPDATE ticket_items
SET product_name_snapshot = ?,
    variant_label_snapshot = ?,
    unit_price_cents_snapshot = ?,
    unit_cost_cents_snapshot = ?
WHERE id = ?;

--    2c) Descuento atómico con guardia anti-negativos (rowsAffected === 1 o ROLLBACK -> INSUFFICIENT_STOCK)
UPDATE product_variants
SET stock = stock - ?,
    updated_at = ?
WHERE id = ? AND stock >= ?;

--    2d) Registrar salida en Kardex por variante
INSERT INTO inventory_movements (
    id, variant_id, movement_type, quantity_delta,
    stock_before, stock_after, reference_type, reference_id, reason, created_at
) VALUES (?, ?, 'ticket_sale', ?, ?, ?, 'ticket', ?, 'Confirmación de ticket', ?);

-- 3. Confirmar ticket con fecha/hora ISO-8601 UTC exacta (los tramos de pago ya quedaron congelados en ticket_payments)
UPDATE tickets
SET status = 'confirmed',
    confirmed_at = ?,
    updated_at = ?
WHERE id = ? AND status = 'draft';

COMMIT;
```

### 6.3 Cancelación de Ticket con Decisión de Recuperar o No Stock

- **Caso A — Ticket en estado `'draft'`:** No descontó stock físico; se marca `'cancelled'` (o se elimina) liberando al instante su reserva virtual en `v_variant_available_stock`.
- **Caso B — Ticket en estado `'confirmed'`:** El operador elige explícitamente `restoreStock = true | false`:
  - Si `restoreStock = true`: devuelve cada `quantity` a `product_variants.stock`, inserta movimiento `'ticket_cancel_restore'` con `quantity_delta = +quantity`, y marca `stock_restored_on_cancel = 1`.
  - Si `restoreStock = false`: conserva el descuento físico (p. ej. pieza dañada/entregada), inserta traza `'ticket_cancel_no_restore'` con `quantity_delta = 0`, y marca `stock_restored_on_cancel = 0`.

### 6.4 Corte / Cambio de Sesión y Balance Final

1. Calcular totales desde `ticket_payments`, `v_ticket_totals` y `payment_methods` para la sesión activa (`status = 'confirmed'`):
   - **`opening_cash_float_cents`**: Fondo inicial opcional de la sesión (`work_sessions.opening_cash_float_cents`).
   - **`physical_cash_gross_cents`**: Suma de `tp.amount_cents` en `ticket_payments` de tickets confirmados **únicamente** donde `pm.counts_as_physical_cash = 1` (solo tramos `'cash'` tanto de pago único como de Pago Mixto; excluye `'transfer'`, `'terminal'` y el fondo inicial para no alterar cifras de venta).
   - **`expected_physical_cash_cents`**: `opening_cash_float_cents + physical_cash_gross_cents`.
   - **`counted_physical_cash_cents` y `cash_discrepancy_cents`** *(opcional en UI)*: conteo real de caja física y diferencia `counted - expected` (`NULL` si el operador omite el conteo).
   - **Ingreso Bruto (`total_all_methods_gross_cents`)**: Suma bruta de todos los métodos confirmados (Efectivo + Transferencia + Terminal), ya neta de descuentos/promociones.
   - **Total de Descuentos / Cortesías (`total_discount_cents`)**: Suma informativa `SUM(v_ticket_totals.discount_cents)` otorgada en la sesión (promociones automáticas/manuales, descuentos de la casa y cortesías).
   - **Utilidad Bruta antes de comisión *(opcional en UI)***: `total_all_methods_gross_cents - total_production_cost_cents`.
   - **`total_commission_cents`**: **Suma de las comisiones ya redondeadas por cada tramo/ticket confirmado** (`SUM(v_ticket_totals.commission_cents)`, considerando `% + cuota fija + IVA` congelados en `ticket_payments`), garantizando coincidencia exacta al centavo entre los tickets individuales y el corte.
   - **`total_production_cost_cents`**: Suma de `production_cost_cents` (incluyendo el costo real de producción de piezas entregadas en cortesías).
   - **Ganancia Neta (`net_profit_cents`)**: `total_all_methods_gross_cents - total_commission_cents - total_production_cost_cents`.
2. Insertar fila en `session_cuts` (contando tickets confirmados con `COUNT(DISTINCT t.id)` para no duplicar tickets con Pago Mixto, más `opening_cash_float_cents`, `expected_physical_cash_cents`, `counted_physical_cash_cents`, `cash_discrepancy_cents` y `total_discount_cents`) y una fila por cada método usado (`cash`, `transfer`, `terminal`) en `session_cut_breakdowns` (`tickets_count = COUNT(DISTINCT tp.ticket_id)`).
3. Cerrar la sesión actual (`status = 'closed'`, `closed_at = nowIso`, y `retention_expires_at` calculado en formato ISO-8601 UTC exacto `YYYY-MM-DDTHH:MM:SS.sssZ` desde el reloj inyectable de TypeScript sumando `+60 días`, equivalente SQL a `strftime('%Y-%m-%dT%H:%M:%fZ', ?, '+60 days')`), descartar/limpiar borradores `'draft'` pendientes de la sesión cerrada y abrir una nueva sesión activa (`status = 'active'`).
4. **Memoria archivada separada (≥ 2 meses) y compactación en disco (`RNF-03`):** Las sesiones cerradas permanecen accesibles con sus `tickets`, `ticket_items`, `ticket_discounts` y `session_cuts` detallados. El usuario puede eliminar manualmente sesiones archivadas (`DELETE FROM work_sessions WHERE id = ? AND status = 'closed';`, requiriendo advertencia y doble confirmación si `retention_expires_at > nowIso`), ejecutando inmediatamente después **fuera de transacción** `PRAGMA incremental_vacuum;` (o `VACUUM;`) + `PRAGMA wal_checkpoint(TRUNCATE);` para reducir el tamaño real en disco. **Las tablas `inventory_notes`, `partner_locations`, `partner_settlements`, `promotions` y `promotion_targets` permanecen 100 % intactas tras cualquier purga de sesión.**

### 6.5 Flujos Transaccionales ACID: Entradas, Envíos/Devoluciones a Terceros y Liquidaciones (`RF-28` a `RF-31`)

1. **Nota de Entrada de Mercancía (`note_type = 'entry'`):**
   - Dentro de `BEGIN IMMEDIATE`, valida `>= 1` ítem con `quantity > 0` (`EMPTY_INVENTORY_NOTE`), incrementa atómicamente `last_inventory_note_seq` en `app_settings` (folio `ENT-YYYYMMDD-XXXX`), inserta en `inventory_notes` (`partner_id = NULL`, `payment_status = 'not_applicable'`) y `inventory_note_items` (con snapshots actuales), incrementa `product_variants.stock = stock + ?` y registra `inventory_movements` con `movement_type = 'restock'`, `reference_type = 'inventory_note'` y `reference_id = note.id`.
2. **Envío a Punto de Venta Tercero (`partner_consignment_out` o `partner_wholesale_out`):**
   - Valida que `partner_id` exista y `is_active = 1` (`PARTNER_NOT_FOUND`), incrementa `last_inventory_note_seq` (folio `REM-YYYYMMDD-XXXX`), valida y descuenta atómicamente cada variante con `UPDATE product_variants SET stock = stock - ?, updated_at = ? WHERE id = ? AND stock >= ?;` (si `changes === 0`, `ROLLBACK` → `INSUFFICIENT_STOCK`), inserta `inventory_note_items` y registra `inventory_movements` (`'partner_consignment_out'` o `'partner_wholesale_out'`).
   - En `partner_wholesale_out` (compra en firme), inicia con `payment_status = 'pending'` (o `'paid'` si se liquida al entregar, guardando `payment_method_code` y `paid_at`); cuando el aliado pague después, un `UPDATE inventory_notes SET payment_status = 'paid', payment_method_code = ?, paid_at = ?, updated_at = ? WHERE id = ? AND note_type = 'partner_wholesale_out';` registra el cobro sin tocar `product_variants.stock` ni `session_cuts`.
3. **Devolución desde Consignación (`partner_consignment_return`):**
   - Consulta `SELECT current_consignment_stock FROM v_partner_consignment_stock WHERE partner_id = ? AND variant_id = ?;` dentro de `BEGIN IMMEDIATE`. Si `current_consignment_stock < quantity`, aborta con `INSUFFICIENT_CONSIGNMENT_STOCK`. Si es válido, suma `product_variants.stock = stock + ?` e inserta `'partner_consignment_return'` en `inventory_movements`.
4. **Liquidación de Consignación (`partner_settlements` + `partner_settlement_items`):**
   - Valida `partner_id`, incrementa `last_settlement_seq` (folio `LIQ-YYYYMMDD-XXXX`), verifica para cada variante vendida `quantity_sold <= current_consignment_stock` en `v_partner_consignment_stock` (`INSUFFICIENT_CONSIGNMENT_STOCK`), calcula en centavos MXN `gross_sales_cents`, `partner_commission_cents`, `net_payout_cents`, `total_production_cost_cents` y `net_profit_cents`, inserta cabecera + renglones congelados y hace `COMMIT` **sin modificar `product_variants.stock` (ya descontado al enviar) ni `session_cuts`**.

---

## 7. Paso 6 — Puente Bidireccional Sanity ↔ SQLite (Contrato CSV `P6.5-C` v2)

### 7.1 Importación CSV (`Web/Sanity → POS` en modo `set` y Actualización Rápida en modo `delta`)

Aunque **el catálogo web / Sanity sigue siendo la fuente de verdad comercial** de precios y existencias publicadas en línea, `csv-sync` soporta **dos modos complementarios** en el flujo **`Preview (Dry-Run) → Commit`** para agilizar la operación diaria:

1. **Modo `set` (Catálogo completo o plantilla `P6.5-C` v2 `Web/Sanity → POS`):** cada fila representa 1 unidad vendible (`sanity_id,variant_key,sku,slug,nombre,variante,atributos,categoria,subcategorias,stock,precio,activo,imagen_url,imagen_variante_url,palabras_clave` o plantilla simplificada):
   - Agrupa las filas por `sanity_id` padre y busca primero la variante existente por `(sanity_id, variant_key)` (prioritario) o por `sku` único.
   - **Si NO existe localmente el padre (`products`):** crea el registro padre (`product_scope = 'web_sync'`), resuelve/crea `category`/`subcategories` asociadas, normaliza `palabras_clave` en `product_keywords` y crea cada `product_variants` + `variant_attributes` (o la variante `is_default = 1` si `variant_key` viene vacío).
   - **Si SÍ existe el padre pero NO la variante:** inserta la nueva fila en `product_variants` + `variant_attributes` bajo el padre existente.
   - **Si SÍ existe la variante localmente:** actualiza catálogo padre (`name`, `slug`, `category_id`, `product_subcategories`, `product_keywords`, `remote_image_url`, `is_active` recalculado como `1` si al menos una variante del lote está activa), actualiza la variante (`label`, `sku`, `price_cents`, `is_active`, `remote_image_url` pudiendo limpiarse a `NULL` si la columna viene vacía, `variant_attributes`) y permite al operador elegir en el preview si adopta el `stock` del CSV (reemplazo absoluto) o conserva el `stock` local. Respeta estrictamente *columna ausente* vs. *celda vacía*, ejecuta `UPDATE products SET category_id = ?` **antes** de re-insertar subcategorías (respetando `trg_cleanup_subcategories_on_category_change`) y **nunca** auto-elimina categorías vacías (protege `promotion_targets`).
   - **Regla de descarga de miniaturas (`RNF-03`):** corre **post-commit** (fuera de transacción SQLite, concurrencia `3`, timeout `8 s`, hash FNV-1a en clave de caché). Solo descarga/cachea `pv.local_image_path` cuando `imagen_variante_url` no está vacía **y** difiere de `imagen_url` del padre; en caso contrario reutiliza `p.local_image_path`. Al cambiar la URL remota, invalida únicamente rutas cacheadas (`thumbnails/`) respetando fotos manuales locales (`images/`).
   - Registra el movimiento `'csv_import'` en `inventory_movements` (con `variant_id`) y auditoría `mode = 'set'` en `sync_logs`.

2. **Modo `delta` (Plantilla ligera de entrada/salida rápida desde CSV):** columnas `(sku | sanity_id + variant_key)`, `delta` (entero positivo `+N` o negativo `-N`, `!= 0`) y `motivo` opcional:
   - Empareja unidades vendibles existentes tanto `web_sync` como `pos_only` (mediante `sku` único o `(sanity_id, variant_key)`).
   - Valida dentro de `BEGIN IMMEDIATE` que `pv.stock + delta >= 0` (`UPDATE product_variants SET stock = stock + ?, updated_at = ? WHERE id = ? AND (stock + ?) >= 0;`, fallando con `INSUFFICIENT_STOCK` si resultara negativo).
   - Registra `inventory_movements` (`movement_type = 'csv_import'`), `sync_logs` con `mode = 'delta'` y, si hay filas con `delta > 0` y el operador lo solicita en el *preview*, crea automáticamente una **Nota de Entrada** (`inventory_notes` con `note_type = 'entry'`, `source = 'csv_delta'`, `sync_log_id = log.id`) para su respaldo cronológico y PDF.

#### Consulta GROQ oficial para generar el CSV v2 desde Sanity (exactamente 15 columnas)

> Guía completa de reglas, saneo y trampas para agentes IA en [`GUIA_CSV_AGENTES_IA_SANITY_POS.md`](GUIA_CSV_AGENTES_IA_SANITY_POS.md).

```groq
*[_type == "producto" && !(_id in path("drafts.**"))] | order(nombre asc) {
  "filas": select(
    count(variantes) > 0 => variantes[]{
      "sanity_id": ^._id,
      "variant_key": coalesce(_key, ""),
      "sku": coalesce(sku, ""),
      "slug": coalesce(^.slug.current, ""),
      "nombre": coalesce(^.nombre, ""),
      "variante": coalesce(nombre, ""),
      "atributos": array::join(coalesce(atributos[defined(nombre) && defined(valor)]{
        "kv": nombre + "=" + valor
      }.kv, []), "|"),
      "categoria": coalesce(^.categoria->nombre, ""),
      "subcategorias": array::join(coalesce(^.subcategorias[]->nombre, []), "|"),
      "stock": coalesce(stock, 0),
      "precio": coalesce(precio, 0),
      "activo": coalesce(activo, true) && coalesce(^.activo, true),
      "imagen_url": select(
        defined(^.imagenPrincipal.asset->url) => ^.imagenPrincipal.asset->url + "?w=240&h=240&fit=max&fm=jpg&q=82",
        ""
      ),
      "imagen_variante_url": select(
        defined(imagen.asset->url) && imagen.asset->url != ^.imagenPrincipal.asset->url
          => imagen.asset->url + "?w=240&h=240&fit=max&fm=jpg&q=82",
        ""
      ),
      "palabras_clave": array::join(coalesce(^.palabrasClave, []), "|")
    },
    [{
      "sanity_id": _id,
      "variant_key": "",
      "sku": coalesce(sku, ""),
      "slug": coalesce(slug.current, ""),
      "nombre": coalesce(nombre, ""),
      "variante": "",
      "atributos": "",
      "categoria": coalesce(categoria->nombre, ""),
      "subcategorias": array::join(coalesce(subcategorias[]->nombre, []), "|"),
      "stock": coalesce(stock, 0),
      "precio": coalesce(precio, 0),
      "activo": coalesce(activo, true),
      "imagen_url": select(
        defined(imagenPrincipal.asset->url) => imagenPrincipal.asset->url + "?w=240&h=240&fit=max&fm=jpg&q=82",
        ""
      ),
      "imagen_variante_url": "",
      "palabras_clave": array::join(coalesce(palabrasClave, []), "|")
    }]
  )
}.filas[]
```

### 7.2 Exportación CSV (`POS → Panel Web P6.5-C` v2): Únicamente Productos del Catálogo Web

La consulta de exportación recorre `product_variants` unido a `products` y excluye automáticamente cualquier producto local (`product_scope = 'pos_only'`):

```sql
SELECT
    p.sanity_id                                                      AS sanity_id,
    COALESCE(pv.sanity_variant_key, '')                              AS variant_key,
    COALESCE(pv.sku, '')                                             AS sku,
    COALESCE(p.slug, '')                                             AS slug,
    pv.stock                                                         AS stock,
    printf('%.2f', pv.price_cents / 100.0)                           AS precio,
    CASE WHEN p.is_active = 1 AND pv.is_active = 1 THEN 'true' ELSE 'false' END AS activo,
    pv.updated_at                                                    AS updated_at,
    'Corte POS LectorPobre'                                          AS motivo
FROM product_variants pv
JOIN products p ON p.id = pv.product_id
WHERE p.product_scope = 'web_sync'
  AND p.sanity_id IS NOT NULL
  AND trim(p.sanity_id) != ''
ORDER BY p.name ASC, pv.sort_order ASC, pv.label ASC;
```

**Reglas obligatorias del CSV exportado (`P6.5-C` v2):**
- Codificación **UTF-8** (con soporte BOM `\xEF\xBB\xBF` para Excel en Windows), RFC 4180, delimitador `,`.
- Modo **`set`** (stock final absoluto por variante/producto simple, naturalmente idempotente).
- Defensa contra **CSV Formula Injection**: prefijar `'` a cualquier texto que inicie con `=`, `+`, `-`, `@`, `\t` o `\r`.
- Límites del Panel Web: **≤ 1 MB**, **≤ 2,000 filas** y **≤ 15 columnas**, sin binarios ni Base64.

---

## 8. Paso 7 — Respaldo en Un Solo Botón, Modo Demo y Evolución Fase 2

### 8.1 Respaldo con Un Solo Botón (*One-Tap Backup*)

Desde la pantalla principal de `Ajustes` (y acceso rápido desde Corte de Sesión), un botón único **"Crear respaldo ahora"** ejecuta de forma atómica:
1. `PRAGMA wal_checkpoint(TRUNCATE);` para volcar cualquier transacción del `.wal` al archivo `.db`.
2. Copia el archivo `lectorpobre_prod.db` a `lectorpobre-pos-backup-YYYYMMDD-HHmm.db`.
3. Abre directamente la hoja nativa *Compartir / Guardar* (`IFileTransferAdapter.shareExistingFile`) para enviarlo a Google Drive, correo o almacenamiento local.
4. Actualiza `app_settings.last_backup_at`.

Al restaurar un archivo `.db`, la app ejecuta `PRAGMA integrity_check;` y valida `PRAGMA user_version` antes de sustituir la base activa, rechazando archivos inválidos con `BACKUP_CORRUPTED`.

### 8.2 Aislamiento de Modo Demo (Portafolio Público)

`lectorpobre_prod.db` (datos reales, excluidos de Git) y `lectorpobre_demo.db` (semilla ficticia de portafolio) operan en archivos físicamente independientes. Activar **Modo Demo** intercambia la conexión en `IDatabaseAdapter` sin riesgo de mezclar inventario ni cortes reales.

### 8.3 Evolución Fase 2 (PC y Sync REST Directo)

- **PC (Tauri v2) y Sync REST Directo (Fase 2):**
  El esquema conserva `sync_logs`, `sanity_id`, `sku`, `sanity_rev` y `updated_at` para conectar en Fase 2 un endpoint `POST /api/integrations/pos/stock-sync` (Tauri v2 / móvil con Wi-Fi) sin alterar las 25 tablas 3FN existentes (incluido Pago Mixto `ticket_payments`, que ya nace operativo desde Fase 1).

---

*Planificación SQL v2.5 para `lectorpobre-pos` — 3FN estricta (25 tablas, 3 vistas, 3 triggers; motor de promociones/descuentos, comisiones configurables `% + cuota fija + IVA`, pago mixto `ticket_payments`, fondo inicial/arqueo de caja, datos/QR offline de transferencia, entradas y terceros en consignación/compra en firme), alineada con Sanity `v1.9.0` y contrato CSV `P6.5-C` v2.*
