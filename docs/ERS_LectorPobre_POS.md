# Especificación de Requisitos de Software (ERS)
## Sistema de Punto de Venta e Inventario Offline (`lectorpobre-pos`)

| Campo del Documento | Valor |
|---|---|
| **Estándar de Referencia** | IEEE Std 830-1998 / ISO/IEC/IEEE 29148:2018 |
| **Sistema** | Aplicación Offline de Control de Inventario y Punto de Venta (`lectorpobre-pos`) |
| **Versión** | 1.7 (Consolidado `v1.2.0` — Sincronización CSV `set` de imágenes y taxonomía, caché automática/manual de miniaturas offline con fallback remoto, guía rápida de primera apertura y línea base completa Fase 1 Mobile-First `.apk` Android / XPPen) |
| **Fecha** | 26 de diciembre de 2026 |
| **Ámbito** | Gestión offline de catálogo local, reporte PDF interno de existencias completas (`web_sync` + `pos_only`), motor local de promociones/ofertas y descuentos de la casa/cortesías al cobrar, comisiones variables por método de pago (`bps + cuota fija + IVA`), pago mixto (*Split Payment*) en un mismo ticket, asistentes offline de cobro en caja, control de entradas de mercancía, envíos/liquidaciones a puntos de venta terceros (consignación y compra en firme), operación multi-ticket, cortes de sesión con fondo inicial, arqueo y balance físico/neto, respaldo en un toque y puente CSV hacia el catálogo web de Lector Pobre |

---

## Índice

1. [Introducción](#1-introducción)
   - 1.1 Propósito
   - 1.2 Alcance del Producto
   - 1.3 Definiciones, Acrónimos y Glosario del Dominio
   - 1.4 Referencias Normativas
   - 1.5 Visión General del Documento
2. [Descripción General](#2-descripción-general)
   - 2.1 Perspectiva del Sistema dentro del Ecosistema Lector Pobre
   - 2.2 Resumen de Capacidades del Sistema
   - 2.3 Clases y Características de Usuarios
   - 2.4 Modelo Conceptual del Ciclo de Vida
   - 2.5 Restricciones de Negocio y Operación
   - 2.6 Suposiciones y Dependencias Externas
   - 2.7 Interfaces Externas y Contratos de Intercambio
3. [Requisitos Funcionales (RF)](#3-requisitos-funcionales-rf)
   - 3.1 Catálogo, Alta de Productos e Intercambio CSV (`RF-01` a `RF-05`)
   - 3.2 Búsqueda y Selector Visual de Artículos (`RF-06` a `RF-07`)
   - 3.3 Gestión de Tickets y Operación Multi-Ticket (`RF-08` a `RF-16`)
   - 3.4 Sesiones, Corte, Balance Financiero e Historial Archivado (`RF-17` a `RF-23`)
   - 3.5 Respaldos, Modo Demo y Acceso Local (`RF-24` a `RF-27`)
   - 3.6 Control de Entradas de Mercancía y Puntos de Venta de Terceros (`RF-28` a `RF-31`)
   - 3.7 Motor de Promociones, Ofertas y Descuentos en Caja (`RF-32` a `RF-34`)
   - 3.8 Comisiones Configurables, Asistentes Offline en Caja, Arqueo y Pago Mixto (`RF-35` a `RF-38`)
   - 3.9 Reporte PDF de Inventario Completo para Consulta Interna (`RF-39`)
4. [Requisitos No Funcionales (RNF)](#4-requisitos-no-funcionales-rnf) (`RNF-01` a `RNF-10`)
5. [Requisitos de Atributos de Calidad (RC — ISO/IEC 25010 & IHC)](#5-requisitos-de-atributos-de-calidad-rc--isoiec-25010--ihc) (`RC-01` a `RC-07`)
6. [Matriz de Trazabilidad de Requisitos (1 a 1)](#6-matriz-de-trazabilidad-de-requisitos-1-a-1)

---

## 1. Introducción

### 1.1 Propósito

El presente documento especifica de manera formal, completa, atómica y verificable los requisitos funcionales, no funcionales y atributos de calidad del sistema **`lectorpobre-pos`**. Sirve como contrato técnico y funcional único para diseñar la base de datos SQLite en 3FN, construir la aplicación móvil/tableta offline (`.apk`) y validar cada capacidad mediante pruebas automatizadas y de aceptación.

### 1.2 Alcance del Producto

**`lectorpobre-pos`** es una aplicación móvil/tableta local (*offline-first*) para **Lector Pobre**, un estudio independiente de arte y manualidades (llaveros de diseño propio, prints de ilustración, stickers, pines y accesorios; **no es una librería**), diseñada para agilizar ventas presenciales y control de inventario en bazares y funciones de lucha libre:

1. Gestión local del inventario con alta manual individual (productos simples o con variantes/subproductos) y carga/actualización masiva mediante CSV v2 desde el catálogo web (que actúa siempre como **fuente de verdad comercial** de precios y productos publicados en línea), habilitando en el POS tanto reemplazo absoluto (`set`) como ajustes rápidos por incremento/decremento (`delta` `+N`/`-N`) para que el POS exporte ágilmente existencias actualizadas hacia la web.
2. Diferenciación entre artículos del catálogo web (`web_sync`) y artículos exclusivos de operación POS (`pos_only`), exportando CSV únicamente de los primeros (por variante/unidad vendible) para que el Panel de Control web (`P6.5-C`) actualice existencias automáticamente.
3. Control cronológico de **entradas de mercancía** (notas de entrada/reposición con folio, fecha/hora exacta y comprobante PDF sencillo) y **puntos de venta de terceros / aliados comerciales** (operando bajo **consignación** —como *Casa Esmeralda*— o **compra en firme**, descontando el stock local al enviar para no sobrevender en línea, registrando devoluciones, liquidaciones de consignación con comisión pactada, estado de pago, notas de remisión/devolución/liquidación en PDF sencillo y reporte independiente fuera de los cortes de caja).
4. Selector visual de artículos con búsqueda difusa (incluyendo variantes/SKUs), filtrado por categorías/subcategorías y vista previa de imagen optimizada en caché (con herencia de miniatura cuando la variante no tiene foto propia), sin buscador libre dentro del ticket.
5. Operación simultánea de múltiples tickets en borrador (soportando agregar distintas variantes del mismo producto padre en un mismo ticket), evaluación automática y manual de promociones locales (`bundle_price`, `buy_x_get_y`, `percent_off`, `fixed_amount_off`, `combo`) más descuentos manuales de la casa y cortesías al cobrar con desglose congelado en ticket, PDF y corte, confirmación con pago único o **Pago Mixto (*Split Payment*)** (`Efectivo`, `Transferencia` y/o `Terminal (Tarjeta)` con comisión configurable `% + cuota fija + IVA`, `5 %` / `500 bps` plano por defecto), asistentes offline de caja (calculadora rápida de cambio en efectivo, tarjeta/QR offline de transferencia y botón *Copiar monto* para apps externas como Point Tap/Clip Tap), cancelación con decisión explícita de restaurar o no el stock, y exportación de ticket digital a PDF sencillo.
6. Cierre/corte de sesión con fondo inicial opcional de caja (*caja chica*) y arqueo opcional, cálculo de balance bruto por tipo de pago (excluyendo Transferencia, Terminal y fondo inicial de la venta bruta física en caja), efectivo esperado en caja, ingreso bruto, utilidad bruta antes de comisión y ganancia neta por costo de producción, salvaguardando sesiones cerradas durante al menos dos meses en memoria archivada independiente con purga manual.
7. Respaldo íntegro de la base de datos con un solo botón y Modo Demo aislado para demostración pública.

**Exclusiones explícitas (Fuera de Alcance):**
- **No imprime tickets físicos** en impresoras térmicas o Bluetooth.
- **No procesa pagos electrónicos ni se conecta a pasarelas bancarias o terminales físicas** (la selección de método de pago es exclusivamente informativa para el balance final; cobros con tarjeta mediante celular NFC se realizan en apps externas certificadas como *Mercado Pago Point Tap* o *Clip Tap to Pay* usando el botón auxiliar *Copiar monto*).
- **No implementa autenticación de usuarios, contraseñas ni sistema de roles**, al ser una aplicación local de uso directo en dispositivo propio.
- **No gestiona ni almacena piezas defectuosas** (ni en web ni en POS); las piezas con defecto quedan fuera de inventario.
- **No se conecta directamente a la base NoSQL de Sanity** desde el `.apk`.

### 1.3 Definiciones, Acrónimos y Glosario del Dominio

| Término / Acrónimo | Definición en el Dominio |
|---|---|
| **Ticket / Nota** | Registro de venta local con folio único, fecha y hora, lista de artículos, precios congelados y método de pago. Puede existir en estado Borrador, Confirmado o Cancelado. |
| **Sesión de Trabajo** | Periodo operativo continuo (ej. un día de bazar o función de lucha libre) que agrupa tickets activos hasta ejecutar un corte. |
| **Corte de Sesión** | Acción que cierra la sesión activa, limpia los tickets del tablero operativo, calcula los balances financieros (caja física, bruto por método y neto) y archiva la sesión. |
| **Memoria Archivada** | Almacén histórico separado de la vista operativa activa donde las sesiones cerradas y sus tickets detallados se conservan al menos 2 meses (60 días) hasta su borrado manual. |
| **Producto `web_sync`** | Artículo sincronizable vinculado al catálogo web de Sanity mediante `sanity_id` (y opcionalmente `sku`). Único subconjunto incluido al exportar CSV hacia el Panel Web. |
| **Producto `pos_only`** | Artículo exclusivo de venta presencial o local creado en el POS, excluido de la exportación CSV hacia la tienda web. |
| **Producto Simple vs. Con Variantes (Subproductos)** | Un **producto simple** se vende como una única unidad (`is_default = 1` implícita en `product_variants`); un **producto con variantes** agrupa bajo un mismo diseño padre (`products`) múltiples opciones vendibles (`product_variants` + `variant_attributes`), cada una con su propio precio, stock, costo de producción, SKU e imagen opcional con herencia del padre. |
| **Costo de Producción** | Monto unitario invertido en fabricar o adquirir cada variante o pieza (`product_variants.cost_cents`), usado para calcular ganancias netas exactas en el corte. |
| **Comisión por Método de Pago (Terminal)** | Esquema configurable por método de pago (`commission_bps` porcentual + `fixed_fee_cents` cuota fija opcional + `commission_tax_bps` IVA opcional sobre la comisión) descontado en el cálculo neto del balance (`5 %` / `500 bps` plano por defecto en `terminal`, `0` fija, `0` IVA; ajustable p. ej. a `2.99 % + $1.00 + 16 % IVA` de Clip Tap o `3.6 % + $3.00 + 16 % IVA` de Stripe). |
| **Fondo Inicial de Caja y Arqueo** | Monto opcional de cambio inicial (*caja chica*, `opening_cash_float_cents`) registrado al abrir una sesión de trabajo para calcular al corte el **Efectivo Esperado en Caja** (`opening_cash_float_cents + physical_cash_gross_cents`) y comparar opcionalmente contra el conteo físico (`counted_physical_cash_cents`, diferencia `cash_discrepancy_cents`) sin alterar la venta bruta en efectivo. |
| **Pago Mixto (*Split Payment*)** | Modalidad de cobro que permite dividir el total neto de un ticket en `2` o `3` métodos distintos en `ticket_payments` (ej. `$100.00` en `cash` + `$80.00` en `terminal`), cumpliendo `SUM(amount_cents) = gross_total_cents` y aplicando comisiones únicamente sobre el tramo correspondiente. |
| **CSV `P6.5-C` v2** | Contrato estándar UTF-8 (RFC 4180) de intercambio de stock a nivel de unidad vendible (`sanity_id`, `variant_key`, `sku`, `stock`, `precio`, `activo`) entre `lectorpobre-pos` y el Panel de Control web (`admin/`). |
| **Modo CSV `delta` vs. `set`** | Modalidad de importación CSV donde **`set`** sobrescribe existencias exactas desde la web y **`delta`** suma (`+N` por llegada de nueva mercancía) o resta (`-N` por salidas externas) al stock actual de cada variante emparejada por `(sanity_id, variant_key)` o `sku` (compatible también con `pos_only` por `sku`). |
| **Nota de Inventario (Entrada / Remisión / Devolución)** | Documento cronológico local con folio monotónico (`ENT-` o `REM-`), fecha/hora exacta y detalle congelado de variantes para registrar entradas nuevas de mercancía o movimientos con puntos de venta terceros sin afectar los cortes de caja de bazar. |
| **Punto de Venta Tercero / Aliado Comercial** | Tienda o colaborador externo que comercializa piezas de Lector Pobre (ej. *Casa Esmeralda*) bajo esquema de **consignación** (`consignment`), **compra en firme** (`wholesale`) o ambos (`both`). |
| **Consignación vs. Compra en Firme** | En **consignación**, el aliado recibe mercancía en resguardo conservando saldo vivo por variante (`v_partner_consignment_stock`), puede devolver piezas no vendidas y paga periódicamente lo vendido descontando su comisión pactada (`bps`) mediante una **Liquidación**. En **compra en firme**, la mercancía sale definitivamente al aliado contra un estado de cobro (`pending` → `paid`) sin devoluciones de consignación. |
| **Liquidación de Consignación** | Registro contable periódico por aliado en consignación que descuenta del saldo en consignación las unidades vendidas por el tercero, calcula venta bruta, comisión del aliado (`bps`), pago neto recibido, costo de producción y ganancia neta, y emite un comprobante PDF sin alterar la caja física del bazar. |
| **Promoción / Oferta Local** | Regla promocional configurable offline en SQLite (`promotions` + `promotion_targets`) de tipo `bundle_price` (ej. *3 stickers por \$50*), `buy_x_get_y` (ej. *2x1* o *3x2*), `percent_off`, `fixed_amount_off` o `combo`, con prioridad, apilamiento y vigencia opcional; exclusiva del POS (nunca se exporta en CSV `P6.5-C`). |
| **Descuento de la Casa / Cortesía** | Rebaja manual aplicada en caja al ticket completo o a un renglón específico (`ticket_item_id`) por monto fijo (`$ MXN`), porcentaje (`%`) o cortesía al `100 %` (total `$0.00`), con motivo opcional y trazabilidad congelada en `ticket_discounts`. |
| **IHC** | Interacción Humano-Computadora (ergonomía táctil, claridad cognitiva, prevención de errores). |

### 1.4 Referencias Normativas

- **IEEE Std 830-1998** — *IEEE Recommended Practice for Software Requirements Specifications*.
- **ISO/IEC/IEEE 29148:2018** — *Systems and software engineering — Life cycle processes — Requirements engineering*.
- **ISO/IEC 25010:2023** — *Systems and software Quality Requirements and Evaluation (SQuaRE)*.
- **W3C WCAG 2.2** — *Web Content Accessibility Guidelines* (Nivel AA).
- **RFC 4180** — *Common Format and MIME Type for Comma-Separated Values (CSV) Files*.

### 1.5 Visión General del Documento

La **Sección 2** describe el contexto del sistema, el perfil de usuario único local, el modelo conceptual de estados de tickets y sesiones, las restricciones y los contratos externos. Las **Secciones 3, 4 y 5** especifican formalmente los Requisitos Funcionales (`RF`), No Funcionales (`RNF`) y de Atributos de Calidad (`RC`). La **Sección 6** presenta la matriz de trazabilidad 1 a 1 contra los requerimientos de origen.

---

## 2. Descripción General

### 2.1 Perspectiva del Sistema dentro del Ecosistema Lector Pobre

`lectorpobre-pos` opera de forma **autónoma y offline** sobre dispositivos móviles Android y tabletas XPPen, sirviendo como extensión operativa de campo para el catálogo web `lectorpobre` (Nuxt SSG + Sanity NoSQL) y el futuro Panel de Control web (`admin/` + Go `P6.5-C`). **La página web / Sanity conserva siempre la autoridad comercial como fuente de verdad de precios y stock publicados en línea**, mientras `lectorpobre-pos` facilita modificar de forma rápida el stock local (mediante ventas presenciales, entradas de mercancía, envíos a puntos de venta de terceros o importación CSV en modo `delta`/`set`) y genera inmediatamente el CSV `P6.5-C` (`set`) actualizado para propagar las existencias reales hacia la web.

### 2.2 Resumen de Capacidades del Sistema

1. Alta manual de productos y carga/actualización masiva por CSV desde el catálogo web (`set`) o ajuste rápido de existencias por incremento/decremento (`delta` `+N`/`-N`).
2. Control cronológico de entradas de mercancía y gestión integral de puntos de venta de terceros (consignación, compra en firme, devoluciones, liquidaciones y exportación a PDF sencillo), totalmente independiente de los cortes de caja de eventos.
3. Exportación CSV compatible con `P6.5-C` restringida a productos vinculados a la web (`web_sync`).
4. Búsqueda difusa y navegación por categorías/subcategorías (`AND`) con selector visual e imagen optimizada en caché.
5. Gestión concurrente de múltiples tickets activos con fecha/hora, adición en lote, evaluación automática de promociones y aplicación táctil de descuentos de la casa/cortesías, y edición libre antes de confirmar.
6. Confirmación atómica con pago único o Pago Mixto (`Efectivo`, `Transferencia`, `Terminal (Tarjeta)` con comisión configurable `% + cuota fija + IVA`), asistentes offline de cobro (calculadora de cambio, tarjeta/QR offline de transferencia y copiar monto), congelamiento del desglose de promociones/descuentos, cancelación con recuperación opcional de stock y exportación digital a PDF sencillo.
7. Corte de sesión con desglose por método de pago, balance físico sin transferencia ni terminal, fondo inicial de caja y arqueo opcional, ingreso bruto / utilidad bruta / ganancia neta, retención mínima de 2 meses en memoria archivada y respaldo en un solo botón.

### 2.3 Clases y Características de Usuarios

| Clase de Usuario | Descripción Operativa | Capacidades Autorizadas |
|---|---|---|
| **Operador Único Local (Dueño / Vendedor en Bazar)** | Usuario único de confianza que opera físicamente su smartphone Android o tableta XPPen en eventos y taller. | Acceso total sin login ni restricciones por rol (`RF-27`) a catálogo, selector, multi-ticket, cortes, historial archivado, importación/exportación CSV, respaldos y Modo Demo. |

### 2.4 Modelo Conceptual del Ciclo de Vida

#### 2.4.1 Estados del Ticket

| Estado | Naturaleza | Significado en el Dominio |
|---|---|---|
| **Borrador** (`DRAFT`) | Activo / Editable | Ticket abierto en captura; permite agregar/quitar ítems o vaciarse sin haber descontado stock físico aún (reserva virtual contra doble captura). Pueden coexistir varios en paralelo. |
| **Confirmado** (`CONFIRMED`) | Cerrado / Contable | Ticket finalizado con fecha/hora, método de pago y precios/costos congelados; descontó atómicamente el stock y alimenta el corte de sesión y PDF digital. |
| **Cancelado** (`CANCELLED`) | Terminal | Ticket anulado por error de captura o desistencia. Si estaba Confirmado, el operador decide explícitamente si restaura o no las existencias al inventario. |

#### 2.4.2 Estados de la Sesión de Trabajo

| Estado | Naturaleza | Significado en el Dominio |
|---|---|---|
| **Activa** (`ACTIVE`) | Única Vigente | Sesión en curso donde operan los tickets activos. Solo existe una sesión activa a la vez. |
| **Cerrada / Archivada** (`CLOSED`) | Histórica (≥ 2 meses) | Sesión finalizada tras ejecutar el corte; preserva su corte contable y tickets detallados en memoria archivada separada al menos 60 días. |
| **Purgada** (`PURGED`) | Eliminada | Sesión cerrada eliminada explícitamente por el usuario desde el gestor de memoria archivada para liberar almacenamiento. |

#### 2.4.3 Diagrama Conceptual de Transiciones

```mermaid
stateDiagram-v2
    [*] --> Borrador: Crear nuevo ticket
    Borrador --> Borrador: Agregar / quitar / vaciar articulos
    Borrador --> Confirmado: Confirmar con metodo de pago (descuenta stock ACID)
    Borrador --> Cancelado: Cancelar borrador (libera reserva virtual)
    Confirmado --> Cancelado: Cancelar con decision (restaurar o no stock)
    Confirmado --> [*]: Corte de sesion (pasa a Memoria Archivada)
    Cancelado --> [*]
```

### 2.5 Restricciones de Negocio y Operación

1. **Cero piezas defectuosas en inventario:** El sistema no registra calidades diferenciadas (`primera`/`segunda`); toda pieza defectuosa se descarta fuera del sistema.
2. **Exclusividad de caja física en balance:** Los pagos con Transferencia y Terminal (Tarjeta) **no** se suman a la venta bruta física en efectivo para evitar descuadres al contar billetes y monedas.
3. **Sin impresora, pasarela ni roles:** Cualquier integración con impresora térmica, cobro bancario real o inicio de sesión queda estrictamente prohibida en esta línea base.
4. **Cero conexión directa a Sanity desde el `.apk`:** Todo intercambio web se realiza por archivos CSV UTF-8.
5. **Separación contable estricta entre caja de bazar y movimiento de inventario/terceros:** Las entradas de mercancía, los envíos o devoluciones de terceros y las liquidaciones/cobros a puntos de venta externos nunca generan tickets de venta ni modifican el balance físico (`physical_cash_gross_cents`) de los cortes de sesión, ni se eliminan al purgar sesiones archivadas.

### 2.6 Suposiciones y Dependencias Externas

- El catálogo web de Lector Pobre provee `sanity_id` estables (y opcionalmente `sku` y URL de imagen en Sanity CDN) al generar el CSV de catálogo.
- La exportación de stock hacia la web asume compatibilidad con el flujo `Preview → Commit` (`P6.5-C`) del Panel de Control web.
- El almacenamiento interno del dispositivo Android/XPPen cuenta con espacio disponible para SQLite, miniaturas cacheadas y respaldos temporales.

### 2.7 Interfaces Externas y Contratos de Intercambio

#### 2.7.1 Contrato CSV de Exportación de Stock (`POS → Panel Web P6.5-C` v2)

| Regla / Columna | Especificación |
|---|---|
| **Filtro de inclusión** | Únicamente registros de `product_variants` cuyo producto padre tenga `product_scope = 'web_sync'` y `sanity_id` no nulo (excluye `pos_only`). |
| **Formato y límites** | CSV RFC 4180, UTF-8 (con soporte BOM `\xEF\xBB\xBF`), delimitador `,`, máximo `1 MB`, `2,000` filas y `15` columnas, modo `set`. |
| **Columnas canónicas** | `sanity_id,variant_key,sku,slug,stock,precio,activo,updated_at,motivo` |
| **Seguridad CSV** | Cualquier campo de texto que inicie con `=`, `+`, `-`, `@`, `\t` o `\r` se prefija con `'` (anti-*CSV Formula Injection*). |

#### 2.7.2 Contrato CSV de Importación de Catálogo y Ajustes Rápidos (`Web/Sanity → POS` y CSV `delta`)

Acepta archivos UTF-8 (delimitador `,` o `;`, con remoción de BOM, `<= 1 MB`, `<= 2,000` filas, `<= 15` columnas) en dos modalidades complementarias dentro del flujo *Dry-Run (`Preview → Commit`)*:
1. **Plantilla completa de catálogo web (`P6.5-C` v2, modo `set`):** columnas `sanity_id`, `variant_key`, `sku`, `slug`, `nombre`, `variante`, `atributos`, `categoria`, `subcategorias`, `stock`, `precio`, `activo`, `imagen_url`, `imagen_variante_url` y `palabras_clave` (o plantilla simplificada `P6.5-C` v2). Soporta tanto **creación automática de productos y variantes nuevas** agrupadas bajo `sanity_id` padre como actualización de precios/metadatos y reemplazo absoluto de `stock` (o conservación del stock local).
2. **Plantilla ligera de actualización rápida de inventario (modo `delta`):** columnas mínimas `(sku | sanity_id + variant_key)`, `delta` (entero positivo `+N` por entrada nueva o negativo `-N` por salida externa, distinto de `0`) y `motivo` opcional. Empareja unidades existentes tanto `web_sync` como `pos_only` (vía `sku` único), valida que `stock_actual + delta >= 0` y permite al operador decidir en el *preview* si agrupa las entradas `+N` en una **Nota de Entrada** (`ENT-`) con comprobante PDF.

#### 2.7.3 Formato de Documentos Digitales en PDF Sencillo (Tickets, Entradas y Terceros)

Generador local offline en formato A4/carta o nota ligera para tres familias documentales (siempre con fecha/hora exacta, folio único, detalle por producto + etiqueta de variante, leyendas informativas sin validez fiscal y envío por hoja nativa *Compartir*):
1. **Ticket digital de venta (`RF-16`):** nombre del estudio (*Lector Pobre*), folio del ticket, fecha y hora exacta de creación/confirmación, tabla de artículos (cantidad, nombre + variante, precio unitario, subtotal), desglose de promociones y descuentos aplicados (etiqueta y monto) si existen, total, método de pago o desglose de Pago Mixto (`Efectivo $X · Transferencia $Y`) informativo y nota *"Comprobante informativo sin validez fiscal"*.
2. **Nota de Entrada de Mercancía (`RF-28`):** folio `ENT-...`, fecha y hora de recepción, origen (`Captura manual` o `Importación CSV delta`), tabla de variantes recibidas (SKU, producto + variante, piezas entrantes `+N`, stock resultante) y notas.
3. **Documentos de Puntos de Venta de Terceros (`RF-29`, `RF-30`):** **Nota de Remisión / Consignación**, **Nota de Venta Compra en Firme**, **Nota de Devolución de Tercero** y **Comprobante de Liquidación de Consignación** (`REM-...` / `LIQ-...`), incluyendo datos del aliado comercial (ej. *Casa Esmeralda*), modelo (`Consignación` / `Compra en firme`), detalle de piezas/precios sugeridos, estado de cobro o desglose de venta bruta, comisión pactada y pago neto.

#### 2.7.4 Catálogo Estándar de Códigos de Error de Dominio

| Código (`AppErrorCode`) | Condición de Disparo |
|---|---|
| `INSUFFICIENT_STOCK` | Cantidad solicitada excede `available_stock` de la variante (`v_variant_available_stock`) al agregar al ticket, confirmar ticket, enviar a tercero o aplicar un delta negativo en CSV. |
| `PRODUCT_NOT_FOUND` | Identificador de producto padre inexistente en SQLite local. |
| `VARIANT_NOT_FOUND` | Identificador de variante/subproducto (`variant_id`, `variant_key` o `sku`) inexistente o inactivo en SQLite local. |
| `PARTNER_NOT_FOUND` | Punto de venta tercero/aliado (`partner_id`) inexistente o inactivo al registrar envío, devolución o liquidación. |
| `INSUFFICIENT_CONSIGNMENT_STOCK` | Intento de devolver o liquidar más unidades de una variante que las actualmente vigentes en consignación (`v_partner_consignment_stock`) con ese aliado. |
| `SUBCATEGORY_CATEGORY_MISMATCH` | Subcategoría seleccionada no pertenece a la categoría padre del producto (`trg_validate_product_subcategory_parent`). |
| `TICKET_NOT_EDITABLE` | Intento de modificar o vaciar ítems de un ticket ya `CONFIRMED` o `CANCELLED`. |
| `EMPTY_TICKET` | Intento de confirmar o exportar a PDF un ticket sin renglones activos. |
| `EMPTY_INVENTORY_NOTE` | Intento de confirmar o exportar a PDF una nota de entrada, envío a tercero, devolución o liquidación sin renglones válidos (`quantity > 0`). |
| `INVALID_AMOUNT` | Cantidad, costo, descuento, tarifa de comisión, fondo inicial, conteo de efectivo o tramos de pago mixto inválidos (incluye `SUM(ticket_discounts.applied_amount_cents) > subtotal_cents`, `SUM(ticket_payments.amount_cents) != gross_total_cents`, métodos duplicados, tramos `<= 0` en total positivo, comisión/cuota fija negativa o CLABE distinta de 18 dígitos). |
| `PROMOTION_NOT_FOUND` | Identificador de promoción/oferta (`promotion_id`) inexistente o inactivo al editar o aplicar manualmente. |
| `INVALID_PROMOTION_RULE` | Regla de promoción inválida (p. ej. `pay_qty >= buy_qty`, vigencia invertida `ends_at < starts_at`, parámetros faltantes para `promo_type` o `combo` sin objetivos válidos). |
| `SESSION_ALREADY_CLOSED` | Intento de confirmar tickets o emitir corte sobre una sesión previamente cerrada. |
| `INVALID_CSV_FORMAT` | Archivo binario, bytes nulos `\x00`, UTF-8 inválido o estructura de columnas inconsistente. |
| `INVALID_CSV_HEADER` | Ausencia de columnas obligatorias (`sanity_id`/`sku`, `stock` o `nombre` en altas nuevas). |
| `CSV_LIMIT_EXCEEDED` | Archivo supera `1 MB` o `2,000` filas. |
| `BACKUP_CORRUPTED` | Archivo de respaldo falla `PRAGMA integrity_check` o validación de esquema al intentar restaurar. |
| `MIGRATION_FAILED` | Fallo al aplicar una migración SQLite (`PRAGMA user_version`); detiene el arranque sin corromper datos. |
| `FILE_TRANSFER_CANCELLED` | El operador canceló el selector de archivos o la hoja nativa de compartición (no crítico). |

---

## 3. Requisitos Funcionales (RF)

### 3.1 Catálogo, Alta de Productos e Intercambio CSV

#### `RF-01` — Alta manual individual de productos
| Atributo | Especificación |
|---|---|
| **ID** | `RF-01` |
| **Nombre** | Alta manual individual de productos en el POS |
| **Categoría** | Catálogo e Inventario |
| **Prioridad** | Esencial |
| **Actor / Fuente** | Operador Único Local (Catálogo e Inventario) |
| **Especificación** | El sistema deberá permitir registrar manualmente un nuevo producto uno por uno capturando nombre (`2..120` caracteres), categoría obligatoria, subcategorías temáticas opcionales pertenecientes a esa categoría e imagen opcional, en dos modalidades: **(a) Producto simple** (crea automáticamente una variante default implícita `is_default = 1` con precio de venta `>= 0.00`, costo de producción `>= 0.00`, stock entero `0..99999` y SKU opcional) o **(b) Producto con variantes/subproductos** (capturando 1 o más variantes con etiqueta legible, pares opcionales `atributos[]`, precio, costo de producción, stock, SKU único e imagen propia opcional), asignando por defecto `product_scope = 'pos_only'` (solo podrá marcarse `web_sync` si se proporciona un `sanity_id` válido, evitando artículos en limbo fuera del CSV `P6.5-C`), y registrando un movimiento `initial_load` en el kardex por cada variante cuyo stock inicial sea mayor a cero. |
| **Precondiciones** | Existe al menos una categoría registrada y el formulario cumple validaciones de rango, unicidad de SKU y restricción `sanity_id` cuando aplique. |
| **Postcondiciones** | El producto padre y sus variantes quedan persistidos en SQLite en 3FN y disponibles de inmediato en el selector visual del POS. |
| **Criterio de Verificación** | Crear un producto simple y otro con 2 variantes con distinto costo de producción y stock `10`, verificando asignación automática de `pos_only` y registro en `products`, `product_variants` e `inventory_movements`. |

#### `RF-02` — Edición y ajuste manual de inventario con trazabilidad
| Atributo | Especificación |
|---|---|
| **ID** | `RF-02` |
| **Nombre** | Edición de producto, variantes y ajuste manual de existencias con kardex |
| **Categoría** | Catálogo e Inventario |
| **Prioridad** | Esencial |
| **Actor / Fuente** | Operador Único Local (Catálogo e Inventario) |
| **Especificación** | El sistema deberá permitir editar los datos del producto padre (nombre, categoría —eliminando automáticamente subcategorías incompatibles con la nueva categoría—, estado activo) y de cada variante (`label`, `atributos`, `precio`, `cost_cents`, `sku`, `low_stock_threshold`, imagen propia opcional y estado activo), así como realizar ajustes explícitos de inventario por variante (reposición `+N` o corrección manual `-N/+N`) registrando obligatoriamente `variant_id`, `stock_before`, `stock_after` y motivo en el historial de movimientos (`inventory_movements`). |
| **Precondiciones** | El producto y variante existen en la base local y el stock resultante es mayor o igual a cero. |
| **Postcondiciones** | El catálogo y existencias de la variante se actualizan sin alterar snapshots de tickets ya confirmados. |
| **Criterio de Verificación** | Ajustar stock de una variante de `5` a `12` por reposición y confirmar existencia de movimiento `restock` con delta `+7` mientras tickets históricos conservan su precio y etiqueta original. |

#### `RF-03` — Importación CSV para catálogo web (`set`) y actualización rápida (`delta`)
| Atributo | Especificación |
|---|---|
| **ID** | `RF-03` |
| **Nombre** | Importación CSV v2 con vista previa para alta/actualización web (`set`) y ajustes rápidos de stock (`delta`) |
| **Categoría** | Catálogo e Intercambio CSV |
| **Prioridad** | Esencial |
| **Actor / Fuente** | Operador Único Local (Contrato Web `P6.5-C` y Ajustes Rápidos) |
| **Especificación** | El sistema deberá leer archivos CSV UTF-8 v2 (1 fila por unidad vendible), ejecutar una vista previa (*Dry-Run*) agrupando filas por `sanity_id` padre y emparejando cada unidad por `(sanity_id, variant_key)` o `sku` único (compatible con `pos_only` existentes cuando coincida su `sku`), permitiendo operar en dos modos explícitos: **(a) Catálogo Web (`set`)** para crear productos y variantes `'web_sync'` nuevos, actualizar nombres/precios/atributos/`categoria`/`subcategorias`/`palabras_clave`/imágenes (detectando cambios exclusivos de imagen con normalización `cdn.sanity.io` `?w=240&h=240&fit=max&fm=jpg&q=82`, permitiendo limpiar `imagen_variante_url` al heredar del padre, respetando fotos manuales locales en `images/`, distinguiendo estrictamente *columna ausente* vs. *celda vacía* sin auto-eliminar categorías referenciadas por promociones, calculando `products.is_active` como activo si al menos una variante del lote está activa y advirtiendo en Dry-Run cuando haya cambios de categoría), y eligiendo si adopta el `stock` del CSV o conserva el local (evitando descargar miniaturas duplicadas si la variante hereda del padre), y **(b) Ajuste Rápido (`delta`)** con columna `delta` (`+N` para sumar mercancía nueva o `-N` para restar salidas externas) validando `stock_actual + delta >= 0`, registrando `sync_logs.mode` (`set` o `delta`), `inventory_movements` (`csv_import`) y permitiendo opcionalmente generar una Nota de Entrada (`RF-28`) cuando existan incrementos positivos. |
| **Precondiciones** | El archivo CSV es UTF-8 válido, pesa `<= 1 MB`, contiene `<= 2,000` filas, `<= 15` columnas y cumple las cabeceras requeridas para el modo elegido (`stock` en `set` o `delta` en ajuste rápido). |
| **Postcondiciones** | En modo `set`, los productos/variantes nuevas quedan como `web_sync` con `sanity_id` válido y los existentes se actualizan según la opción elegida; en modo `delta`, los stocks existentes (web o `pos_only` por `sku`) se incrementan/decrementan atómicamente y la operación queda auditada en `sync_logs` e `inventory_movements`. |
| **Criterio de Verificación** | (1) Importar CSV `set` con 1 producto nuevo de 4 variantes y 1 update de precio; (2) importar CSV `delta` con `+10` en una variante `web_sync` y `-2` en una `pos_only` por `sku` verificando rechazo si `stock + delta < 0`, actualización atómica y registro `mode = 'delta'` en `sync_logs`. |

#### `RF-04` — Exportación CSV de stock exclusiva de productos del catálogo web
| Atributo | Especificación |
|---|---|
| **ID** | `RF-04` |
| **Nombre** | Exportación CSV compatible con `P6.5-C` v2 exclusiva de productos web |
| **Categoría** | Catálogo e Intercambio CSV |
| **Prioridad** | Esencial |
| **Actor / Fuente** | Operador Único Local (Contrato Web `P6.5-C`) |
| **Especificación** | El sistema deberá generar y permitir compartir/guardar un archivo CSV UTF-8 (RFC 4180, modo `set`) con las columnas `sanity_id,variant_key,sku,slug,stock,precio,activo,updated_at,motivo`, recorriendo `product_variants` e incluyendo **exclusivamente** variantes cuyo producto padre tenga `product_scope = 'web_sync'` y `sanity_id` válido, excluyendo todo artículo exclusivo de POS (`pos_only`) y saneando prefijos peligrosos (`=`, `+`, `-`, `@`, `\t`, `\r`). |
| **Precondiciones** | Existen productos `web_sync` registrados localmente. |
| **Postcondiciones** | Se genera un archivo `.csv` `<= 1 MB` / `<= 2,000` filas listo para ser procesado por el Panel de Control web (`P6.5-C`). |
| **Criterio de Verificación** | Exportar CSV con mezcla de productos `web_sync` y `pos_only` y comprobar que solo los `web_sync` aparecen en el archivo y que fórmulas en texto se escapan con `'`. |

#### `RF-05` — Indicadores de disponibilidad y alerta de stock bajo
| Atributo | Especificación |
|---|---|
| **ID** | `RF-05` |
| **Nombre** | Semáforo de existencias y alerta de stock bajo configurable |
| **Categoría** | Catálogo e Inventario |
| **Prioridad** | Deseable |
| **Actor / Fuente** | Sistema / Operador Único Local (Catálogo e Inventario) |
| **Especificación** | El sistema deberá calcular y mostrar mediante texto, icono y color tres estados de disponibilidad usando el umbral propio de cada variante (`product_variants.low_stock_threshold`) o, en su defecto, el umbral global configurable (`5` por defecto): **Agotado** (`stock = 0`), **Stock bajo** (`1 <= stock <= umbral`) y **Disponible** (`stock > umbral`). En la tarjeta del producto padre se mostrará el estado agregado (Agotado solo si todas las variantes activas tienen stock `0`). |
| **Precondiciones** | Existen productos y variantes cargadas en el inventario local. |
| **Postcondiciones** | El operador identifica visual y textualmente qué variantes/piezas están por agotarse o agotadas sin depender únicamente del color. |
| **Criterio de Verificación** | Evaluar variantes con stock `0`, `5` y `6` frente al umbral `5` y confirmar etiquetas e iconos diferenciados tanto por variante como agregados en tarjeta. |

---

### 3.2 Búsqueda y Selector Visual de Artículos

#### `RF-06` — Buscador difuso de artículos y filtrado por categorías/subcategorías
| Atributo | Especificación |
|---|---|
| **ID** | `RF-06` |
| **Nombre** | Buscador difuso y filtrado por categorías y subcategorías (`AND`) |
| **Categoría** | Búsqueda y Selector Visual |
| **Prioridad** | Esencial |
| **Actor / Fuente** | Operador Único Local (Operación Bazar) |
| **Especificación** | El sistema deberá proveer un buscador tolerante a errores tipográficos, mayúsculas y acentos (reutilizando la lógica de normalización y búsqueda difusa de la plataforma web sobre nombre del producto padre, etiquetas/atributos de sus variantes, SKU y palabras clave) combinado con filtros por categoría principal y multi-selección `AND` de subcategorías temáticas. |
| **Precondiciones** | Existen productos, variantes, categorías, subcategorías o palabras clave en la base SQLite local. |
| **Postcondiciones** | El selector visual actualiza instantáneamente el listado mostrando únicamente los artículos que satisfacen la búsqueda y todos los filtros seleccionados. |
| **Criterio de Verificación** | Buscar con error ortográfico (ej. `"yavero dragon"` o SKU de variante) y filtrar por categoría + 2 subcategorías comprobando coincidencia exacta `AND`. |

#### `RF-07` — Selección de artículos mediante selector visual con vista previa optimizada
| Atributo | Especificación |
|---|---|
| **ID** | `RF-07` |
| **Nombre** | Selector visual de artículos con imagen optimizada en caché y selector táctil de variantes |
| **Categoría** | Búsqueda y Selector Visual |
| **Prioridad** | Esencial |
| **Actor / Fuente** | Operador Único Local (Operación Bazar) |
| **Especificación** | La incorporación de artículos a un ticket deberá realizarse exclusivamente desde un **selector visual dedicado de artículos** (no desde un campo buscador embebido dentro de la vista del ticket), mostrando **1 tarjeta por producto padre** con su **vista previa de imagen optimizada** (miniatura ligera cacheada localmente o fallback gráfico offline), nombre, categoría, rango o precio único y stock agregado: si es **producto simple**, se añade en **1 toque**; si es **producto con variantes**, al tocar la tarjeta se abre un selector táctil rápido (controles `>= 48×48 px`, ej. matriz compacta por atributo) mostrando cada variante con su miniatura propia o heredada del padre, precio y stock disponible para evitar confusiones entre piezas similares. |
| **Precondiciones** | Existe al menos un ticket en borrador activo o en proceso de apertura. |
| **Postcondiciones** | El operador identifica visualmente el diseño y la variante exacta antes de añadirla al ticket seleccionado en 1–2 toques, incluso sin conexión a internet. |
| **Criterio de Verificación** | Verificar en UI que dentro del ticket no existe barra de búsqueda libre, que un producto simple añade en 1 toque y un producto con 4 variantes despliega su selector táctil con miniaturas cacheadas offline y stock disponible. |

---

### 3.3 Gestión de Tickets y Operación Multi-Ticket

#### `RF-08` — Creación de ticket con registro de fecha y hora
| Atributo | Especificación |
|---|---|
| **ID** | `RF-08` |
| **Nombre** | Apertura de ticket de cliente con folio monotónico y fecha/hora automática |
| **Categoría** | Gestión de Tickets |
| **Prioridad** | Esencial |
| **Actor / Fuente** | Operador Único Local (Operación Bazar) |
| **Especificación** | El sistema deberá permitir crear un nuevo ticket en estado Borrador (`DRAFT`) vinculado a la sesión de trabajo activa, asignándole automáticamente un identificador único, folio legible generado mediante secuencia monotónica persistida (`last_ticket_seq` en `app_settings` para no reutilizar folios tras purgas de sesiones), etiqueta opcional de cliente/referencia y marca temporal exacta de fecha y hora ISO-8601 UTC visible en la UI en hora local y persistida en el ticket. |
| **Precondiciones** | Existe una sesión de trabajo en estado Activa. |
| **Postcondiciones** | El ticket queda guardado en SQLite en estado Borrador con su folio irrepetible y fecha/hora de creación visibles. |
| **Criterio de Verificación** | Abrir un nuevo ticket, purgar sesiones archivadas previas y verificar que el folio siguiente continúa incrementándose sin reutilizar folios anteriores. |

#### `RF-09` — Operación simultánea de múltiples tickets activos
| Atributo | Especificación |
|---|---|
| **ID** | `RF-09` |
| **Nombre** | Soporte concurrente de múltiples tickets en borrador |
| **Categoría** | Gestión de Tickets |
| **Prioridad** | Esencial |
| **Actor / Fuente** | Operador Único Local (Operación Bazar) |
| **Especificación** | El sistema deberá permitir mantener abiertos y alternar en tiempo real entre **múltiples tickets en estado Borrador simultáneamente** (correspondientes a distintos clientes o notas separadas del mismo cliente, y pudiendo añadir distintas variantes del mismo producto padre en un mismo ticket), conservando el contenido parcial de cada uno y calculando el `stock disponible` real por variante descontando virtualmente las unidades reservadas en otros borradores abiertos (`v_variant_available_stock`). |
| **Precondiciones** | Existen 1 o más tickets en borrador en la sesión activa. |
| **Postcondiciones** | Ningún ticket abierto sobrescribe a otro y la suma de unidades de una variante entre todos los borradores abiertos nunca excede `product_variants.stock`. |
| **Criterio de Verificación** | Con stock `5`, agregar `3` unidades en Ticket A, cambiar a Ticket B y comprobar que el selector solo permite agregar hasta `2` unidades adicionales. |

#### `RF-10` — Adición individual o en lote de artículos validada contra stock
| Atributo | Especificación |
|---|---|
| **ID** | `RF-10` |
| **Nombre** | Agregar artículos al ticket uno por uno o en cantidad múltiple |
| **Categoría** | Gestión de Tickets |
| **Prioridad** | Esencial |
| **Actor / Fuente** | Operador Único Local (Operación Bazar) |
| **Especificación** | El sistema deberá permitir agregar un artículo desde el selector visual en incrementos unitarios (`+1`) o especificando una cantidad entera positiva múltiple (`N >= 1`), rechazando cualquier adición que exceda el stock disponible (`available_stock`) o sobre productos con `stock = 0`. |
| **Precondiciones** | El ticket está en estado Borrador y `available_stock >= cantidad_solicitada`. |
| **Postcondiciones** | El renglón se agrega o incrementa en el ticket activo actualizando el total aproximado; si supera el stock disponible se rechaza con `INSUFFICIENT_STOCK`. |
| **Criterio de Verificación** | Agregar `1` unidad y luego un lote de `4` unidades de un producto con stock `5`; intentar agregar `1` más verificando rechazo `INSUFFICIENT_STOCK`. |

#### `RF-11` — Eliminación individual y vaciado total de ticket no confirmado
| Atributo | Especificación |
|---|---|
| **ID** | `RF-11` |
| **Nombre** | Quitar artículos uno a uno o limpiar ticket en borrador |
| **Categoría** | Gestión de Tickets |
| **Prioridad** | Esencial |
| **Actor / Fuente** | Operador Único Local (Operación Bazar) |
| **Especificación** | Mientras un ticket permanezca en estado Borrador (`DRAFT`), el sistema deberá permitir decrementar o eliminar artículos individualmente de uno en uno, así como limpiar por completo todos los artículos del ticket en una sola acción; esta capacidad quedará bloqueada una vez confirmado el ticket (`TICKET_NOT_EDITABLE`). |
| **Precondiciones** | El ticket se encuentra en estado Borrador y contiene al menos un artículo. |
| **Postcondiciones** | Los artículos eliminados liberan su reserva virtual en el selector y el total aproximado se recalcula a cero al vaciar. |
| **Criterio de Verificación** | Eliminar 1 artículo de un ticket con 3 ítems, luego limpiar el ticket completo verificando total `$0.00`, y verificar bloqueo sobre ticket confirmado. |

#### `RF-12` — Rescate de precios web, cálculo de total y congelamiento
| Atributo | Especificación |
|---|---|
| **ID** | `RF-12` |
| **Nombre** | Rescate de precios del catálogo web, total aproximado y congelamiento al confirmar |
| **Categoría** | Gestión de Tickets |
| **Prioridad** | Esencial |
| **Actor / Fuente** | Sistema (Control Financiero) |
| **Especificación** | Mientras el ticket permanezca en Borrador (`DRAFT`), `v_ticket_totals` calculará en tiempo real el subtotal, la suma de descuentos/promociones registrados en `ticket_discounts` (`applied_amount_cents`) y el total utilizando los precios y costos vigentes rescatados del catálogo (`product_variants`); al confirmar, se validará `SUM(ticket_discounts.applied_amount_cents) <= subtotal_cents` (rechazando excesos con `INVALID_AMOUNT`) y se congelarán `product_name_snapshot`, `variant_label_snapshot`, `unit_price_cents_snapshot` y `unit_cost_cents_snapshot` en `ticket_items` junto con los registros congelados de `ticket_discounts`. |
| **Precondiciones** | Cada variante/artículo cuenta con precio unitario y costo de producción definidos (`>= 0`). |
| **Postcondiciones** | Los cambios de catálogo previos a confirmar actualizan el borrador en vivo, mientras que los tickets confirmados quedan inmutables frente a futuros cambios de precio/costo, etiqueta o reglas de promoción. |
| **Criterio de Verificación** | Confirmar un ticket con producto a `$100.00`, cambiar luego su precio en catálogo a `$150.00` y comprobar que el ticket confirmado conserva `$100.00`, y rechazar confirmación si `SUM(ticket_discounts.applied_amount_cents) > subtotal_cents`. |

#### `RF-13` — Confirmación de ticket con método de pago (sin pasarela bancaria)
| Atributo | Especificación |
|---|---|
| **ID** | `RF-13` |
| **Nombre** | Confirmación atómica de ticket seleccionando método de pago |
| **Categoría** | Gestión de Tickets |
| **Prioridad** | Esencial |
| **Actor / Fuente** | Operador Único Local (Operación Bazar) |
| **Especificación** | El sistema deberá permitir confirmar un ticket en borrador con al menos 1 artículo (rechazando vacíos con `EMPTY_TICKET`) exigiendo seleccionar uno o varios métodos de pago en `ticket_payments` (`RF-38`, únicamente para registro contable del balance final: **Efectivo** `cash`, **Transferencia** `transfer` y/o **Terminal (Tarjeta)** `terminal`), aplicando y congelando por cada tramo la tarifa vigente configurada en `payment_methods` (`applied_commission_bps`, `applied_fixed_fee_cents` y `applied_commission_tax_bps`, por defecto `500 bps` / `5 %` plano en `terminal`), ejecutando dentro de una transacción ACID el descuento de stock en `product_variants`, el registro en kardex (`ticket_sale`, por `variant_id`) y el guardado de `confirmed_at`. No se procesará ningún cobro electrónico real. |
| **Precondiciones** | El ticket está en `DRAFT`, contiene `>= 1` ítem, `SUM(ticket_discounts.applied_amount_cents) <= subtotal_cents` (admitiendo cortesía al `100 %` con total `$0.00`), todos los ítems cuentan con stock suficiente en `product_variants`, cada método de pago elegido existe y está activo en `payment_methods`, y `SUM(ticket_payments.amount_cents) = gross_total_cents`. |
| **Postcondiciones** | El ticket pasa a `CONFIRMED` con sus filas en `ticket_payments` y snapshots de comisión congelados (`applied_commission_bps`, `applied_fixed_fee_cents`, `applied_commission_tax_bps`); si falla cualquier ítem por stock insuficiente o suma de pagos inválida, la transacción revierte por completo (`ROLLBACK`). |
| **Criterio de Verificación** | Confirmar ticket con 2 artículos pagado con Terminal (Tarjeta) verificando descuento atómico de ambos stocks y registro congelado en `ticket_payments` de la tarifa vigente (por defecto `500 bps`, `0` fija, `0` IVA). |

#### `RF-14` — Cancelación de ticket con decisión de recuperar o no el stock
| Atributo | Especificación |
|---|---|
| **ID** | `RF-14` |
| **Nombre** | Cancelación de ticket con decisión explícita sobre recuperación de stock |
| **Categoría** | Gestión de Tickets |
| **Prioridad** | Esencial |
| **Actor / Fuente** | Operador Único Local (Operación Bazar) |
| **Especificación** | El sistema deberá permitir cancelar y retirar del flujo activo un ticket: si estaba en Borrador se descarta liberando la reserva virtual; si estaba Confirmado, el sistema deberá presentar una confirmación obligatoria preguntando al operador si **desea recuperar el stock** de los artículos (reintegrando cantidades con movimiento `ticket_cancel_restore`) o **no recuperar el stock** (dejando el descuento aplicado con registro `ticket_cancel_no_restore`), excluyendo en ambos casos el ticket cancelado de los totales financieros del corte. |
| **Precondiciones** | El ticket existe en estado Borrador o Confirmado dentro de la sesión activa. |
| **Postcondiciones** | El ticket transiciona a `CANCELLED` con `stock_restored_on_cancel` registrado; el inventario refleja exactamente la decisión elegida. |
| **Criterio de Verificación** | Cancelar un ticket confirmado eligiendo *Recuperar stock* (stock vuelve a valor previo) y otro eligiendo *No recuperar stock* (stock permanece descontado y venta excluida de ingresos). |

#### `RF-15` — Exclusión de impresión física de tickets
| Atributo | Especificación |
|---|---|
| **ID** | `RF-15` |
| **Nombre** | Ausencia de impresión física de comprobantes |
| **Categoría** | Gestión de Tickets |
| **Prioridad** | Esencial |
| **Actor / Fuente** | Sistema (Operación Bazar) |
| **Especificación** | El sistema no deberá requerir, incluir ni depender de controladores de impresión térmica, comandos ESC/POS ni conexión Bluetooth/USB hacia impresoras de tickets. |
| **Precondiciones** | Operación completa de creación y confirmación de tickets. |
| **Postcondiciones** | Todo el ciclo de venta concluye sin dependencias de hardware de impresión. |
| **Criterio de Verificación** | Inspección de dependencias y flujo UI confirmando ausencia de módulos de impresión física. |

#### `RF-16` — Exportación de ticket digital a PDF sencillo con fecha y hora
| Atributo | Especificación |
|---|---|
| **ID** | `RF-16` |
| **Nombre** | Generación de comprobante digital en PDF sencillo |
| **Categoría** | Gestión de Tickets |
| **Prioridad** | Deseable |
| **Actor / Fuente** | Operador Único Local (Operación Bazar) |
| **Especificación** | El sistema deberá permitir generar de manera offline un archivo PDF sencillo y legible para cualquier ticket confirmado (activo o consultado en sesiones archivadas) cuando un cliente lo solicite digitalmente, incluyendo nombre del estudio, folio, fecha y hora exacta, detalle de artículos (con `variant_label_snapshot` cuando sea una variante), precios unitarios, desglose de promociones/descuentos, total y método de pago registrado (o desglose de montos cuando sea Pago Mixto), habilitando su envío mediante la hoja nativa *Compartir*. |
| **Precondiciones** | El ticket se encuentra en estado Confirmado. |
| **Postcondiciones** | Se genera un archivo PDF ligero listo para compartir por WhatsApp, correo o guardar localmente. |
| **Criterio de Verificación** | Generar PDF de un ticket confirmado y verificar visualmente que contiene folio, fecha/hora exacta, renglones y monto total exacto. |

---

### 3.4 Sesiones, Corte, Balance Financiero e Historial Archivado

#### `RF-17` — Historial de tickets de la sesión activa
| Atributo | Especificación |
|---|---|
| **ID** | `RF-17` |
| **Nombre** | Consulta del historial de tickets de la sesión activa |
| **Categoría** | Sesiones y Cortes |
| **Prioridad** | Esencial |
| **Actor / Fuente** | Operador Único Local (Operación Bazar) |
| **Especificación** | El sistema deberá almacenar y listar cronológicamente todos los tickets confirmados y cancelados de la sesión activa, mostrando folio, fecha y hora, método de pago, estado y monto total, permitiendo abrir su detalle completo. |
| **Precondiciones** | Existe una sesión de trabajo activa. |
| **Postcondiciones** | El operador consulta al instante cualquier venta registrada en la jornada actual. |
| **Criterio de Verificación** | Confirmar 3 tickets y cancelar 1 en la sesión activa y comprobar que los 4 aparecen en el historial con su fecha/hora y estado. |

#### `RF-18` — Corte y cambio de sesión con limpieza del tablero activo
| Atributo | Especificación |
|---|---|
| **ID** | `RF-18` |
| **Nombre** | Ejecución de corte y cambio a nueva sesión de trabajo |
| **Categoría** | Sesiones y Cortes |
| **Prioridad** | Esencial |
| **Actor / Fuente** | Operador Único Local (Control Financiero) |
| **Especificación** | El sistema deberá permitir ejecutar el corte de la sesión activa para: (1) generar el balance financiero definitivo en `session_cuts` y `session_cut_breakdowns` (consolidando el fondo inicial `opening_cash_float_cents`, el efectivo esperado en caja `expected_physical_cash_cents` y el arqueo opcional `counted_physical_cash_cents` / `cash_discrepancy_cents`), (2) limpiar el tablero operativo de tickets activos y borradores pendientes, (3) trasladar la sesión cerrada con sus tickets a la memoria archivada por un mínimo predeterminado de 2 meses (`60` días), y (4) abrir una nueva sesión de trabajo limpia (permitiendo capturar su fondo inicial opcional). |
| **Precondiciones** | Existe una sesión activa; si existen tickets en borrador no confirmados, el sistema advierte antes de descartarlos al cerrar la sesión. |
| **Postcondiciones** | El tablero operativo inicia en cero para la nueva sesión mientras el corte y tickets previos quedan preservados en memoria archivada. |
| **Criterio de Verificación** | Ejecutar corte con 5 tickets confirmados; confirmar limpieza del tablero activo, creación de nueva sesión vacía y presencia de la sesión cerrada en memoria archivada. |

#### `RF-19` — Balance final por tipo de pago excluyendo Transferencia y Terminal de caja física
| Atributo | Especificación |
|---|---|
| **ID** | `RF-19` |
| **Nombre** | Desglose por método de pago y balance bruto de efectivo físico |
| **Categoría** | Sesiones y Cortes |
| **Prioridad** | Esencial |
| **Actor / Fuente** | Sistema / Operador Único Local (Control Financiero) |
| **Especificación** | En el balance final de corte, el sistema deberá mostrar por separado el monto bruto vendido por cada tipo de pago (**Efectivo** `cash`, **Transferencia** `transfer` y **Terminal (Tarjeta)** `terminal`, sumando los tramos de `ticket_payments` tanto de pago único como de Pago Mixto e indicando la comisión descontada calculada por tramo en `SUM(v_ticket_totals.commission_cents)`), y deberá calcular el **Balance de Venta Total Bruta en Caja Física** (`physical_cash_gross_cents`) considerando **únicamente lo cobrado en Efectivo** (excluyendo explícitamente los montos pagados con Transferencia, Terminal y el fondo inicial `opening_cash_float_cents` para no provocar descuadres en las ventas ni al contar el dinero físico; el fondo inicial se suma aparte para mostrar `expected_physical_cash_cents`). Este corte corresponde exclusivamente a ventas directas de la sesión de bazar y **nunca** incluye liquidaciones de consignación ni ventas en firme a terceros (`RF-29`–`RF-31`). |
| **Precondiciones** | Existen tickets confirmados (o fondo inicial / movimientos) en la sesión evaluada. |
| **Postcondiciones** | El resumen del corte distingue claramente: (a) Bruto vendido en Efectivo Físico, (b) Fondo Inicial + Efectivo Esperado en Caja (y diferencia de arqueo si se capturó conteo), (c) Bruto en Transferencia, (d) Bruto, Comisión y Neto en Terminal (Tarjeta), y (e) Total General vendido. |
| **Criterio de Verificación** | Registrar `$500` Efectivo + `$300` Transferencia + `$200` Terminal (Tarjeta · 5 % com. = `$10`) con fondo inicial de `$400`; verificar que Venta Bruta en Efectivo muestra `$500.00`, Efectivo Esperado en Caja `$900.00`, Terminal neto `$190.00` y Total General bruto `$1,000.00`. |

#### `RF-20` — Cálculo de ingreso bruto, utilidad bruta y ganancia neta real en el corte
| Atributo | Especificación |
|---|---|
| **ID** | `RF-20` |
| **Nombre** | Cálculo de ingreso bruto, utilidad bruta antes de comisión y ganancia neta |
| **Categoría** | Sesiones y Cortes |
| **Prioridad** | Esencial |
| **Actor / Fuente** | Sistema (Control Financiero) |
| **Especificación** | El sistema deberá calcular y presentar en el corte de sesión: (1) el **Ingreso Bruto** (`total_all_methods_gross_cents`: suma de importes netos de descuento cobrados en tickets confirmados de todos los métodos de pago), (2) opcionalmente la **Utilidad Bruta antes de comisión** (`Ingreso Bruto - total_production_cost_cents`), (3) la **Ganancia Neta** (`net_profit_cents = Ingreso Bruto - total_production_cost_cents - total_commission_cents`), donde `total_production_cost_cents` suma `unit_cost_cents_snapshot * quantity` (incluyendo costo real de piezas entregadas en cortesías) y `total_commission_cents` suma las comisiones redondeadas por ticket según su tarifa congelada (`RF-35`, `5 %` por defecto), y (4) de forma informativa, el acumulado `total_discount_cents` (suma de promociones, descuentos de la casa y cortesías otorgadas en la sesión). |
| **Precondiciones** | La sesión cuenta con tickets confirmados y costos unitarios registrados. |
| **Postcondiciones** | El operador visualiza sin ambigüedad cuánto ingresó en total, cuánto dejó el producto antes de comisiones y cuál es la utilidad neta real tras descontar costo y comisiones. |
| **Criterio de Verificación** | Con venta de `$200.00` por Terminal (Tarjeta · comisión `$10.00`) y costo de producción `$70.00`, comprobar **Ingreso Bruto = `$200.00`**, **Utilidad Bruta = `$130.00`** y **Ganancia Neta = `$120.00`**. |

#### `RF-21` — Salvaguarda de sesiones anteriores por mínimo dos meses en memoria archivada
| Atributo | Especificación |
|---|---|
| **ID** | `RF-21` |
| **Nombre** | Retención mínima de dos meses de sesiones anteriores en memoria separada |
| **Categoría** | Memoria Archivada de Sesiones |
| **Prioridad** | Esencial |
| **Actor / Fuente** | Sistema (Memoria Archivada) |
| **Especificación** | El sistema deberá almacenar las sesiones cerradas y todos sus tickets asociados en una sección de memoria archivada separada del historial operativo vigente, salvaguardándolas por un periodo predeterminado mínimo de **dos meses (60 días)** desde la fecha de cierre sin eliminarlas automáticamente antes de cumplirse dicho plazo, persistiendo `retention_expires_at` en formato ISO-8601 UTC exacto (`YYYY-MM-DDTHH:MM:SS.sssZ`). |
| **Precondiciones** | Al menos una sesión ha sido cerrada mediante corte (`RF-18`). |
| **Postcondiciones** | Cada sesión cerrada conserva `retention_expires_at = closed_at + 60 días` (ISO-8601 UTC) y permanece accesible en la memoria archivada. |
| **Criterio de Verificación** | Cerrar una sesión y comprobar que aparece en Memoria Archivada con `retention_expires_at` en formato `...T...Z` a `+60` días sin mezclarse con los tickets de la nueva sesión activa. |

#### `RF-22` — Consulta detallada de tickets de sesiones archivadas
| Atributo | Especificación |
|---|---|
| **ID** | `RF-22` |
| **Nombre** | Consulta detallada de cortes y tickets de sesiones anteriores |
| **Categoría** | Memoria Archivada de Sesiones |
| **Prioridad** | Esencial |
| **Actor / Fuente** | Operador Único Local (Memoria Archivada) |
| **Especificación** | Mientras una sesión archivada no haya sido borrada de la memoria, el sistema deberá permitir consultarla en detalle mostrando su resumen de corte (bruto por método, caja física, neto) y el listado completo de tickets individuales con fecha, hora, artículos, cantidades y montos. |
| **Precondiciones** | Existe al menos una sesión cerrada no borrada en Memoria Archivada. |
| **Postcondiciones** | El usuario inspecciona cualquier ticket pasado o regenera su PDF digital sin afectar la sesión activa actual. |
| **Criterio de Verificación** | Abrir una sesión cerrada de semanas anteriores, seleccionar un ticket y verificar todos sus renglones, fecha/hora y corte original intactos. |

#### `RF-23` — Borrado manual controlado de sesiones archivadas
| Atributo | Especificación |
|---|---|
| **ID** | `RF-23` |
| **Nombre** | Eliminación selectiva de sesiones anteriores en memoria archivada |
| **Categoría** | Memoria Archivada de Sesiones |
| **Prioridad** | Esencial |
| **Actor / Fuente** | Operador Único Local (Memoria Archivada) |
| **Especificación** | El sistema deberá proporcionar acceso explícito a la memoria archivada para eliminar manualmente sesiones cerradas anteriores sin afectar el inventario vigente ni la sesión activa ni reutilizar folios previos (`last_ticket_seq`). Para sesiones cuya retención de 60 días ya venció bastará una confirmación explícita; si el operador intenta eliminar una sesión cuyo periodo de retención de 60 días aún sigue vigente (`retention_expires_at > ahora`), se mostrará una **advertencia de vigencia y doble confirmación obligatoria**. Tras eliminar, ejecutará compactación (`PRAGMA incremental_vacuum` / `VACUUM` fuera de transacción) para liberar espacio en disco. |
| **Precondiciones** | Existen sesiones cerradas almacenadas en Memoria Archivada. |
| **Postcondiciones** | La sesión seleccionada, su corte y sus tickets archivados se eliminan liberando espacio físico; el stock actual de `products`, el kardex, la sesión activa, las notas de entrada/terceros y las liquidaciones permanecen intactos. |
| **Criterio de Verificación** | Eliminar una sesión vencida y otra vigente (verificando doble confirmación en esta última) comprobando liberación en disco, stock intacto y secuencia de folios preservada. |

---

### 3.5 Respaldos, Modo Demo y Acceso Local

#### `RF-24` — Respaldo completo de base de datos con un solo botón
| Atributo | Especificación |
|---|---|
| **ID** | `RF-24` |
| **Nombre** | Generación y exportación de respaldo íntegro con un solo botón |
| **Categoría** | Respaldos y Mantenimiento |
| **Prioridad** | Esencial |
| **Actor / Fuente** | Operador Único Local (Resiliencia Offline) |
| **Especificación** | El sistema deberá ofrecer una acción directa de **un solo botón** (*"Crear respaldo ahora"*) que consolide el WAL de SQLite (`PRAGMA wal_checkpoint(TRUNCATE)`), genere una copia íntegra y autocontenida de la base de datos (`lectorpobre-pos-backup-YYYYMMDD-HHmm.db`) y abra de inmediato la hoja nativa de guardado/compartición del dispositivo. |
| **Precondiciones** | La base de datos productiva se encuentra abierta y saludable. |
| **Postcondiciones** | El usuario obtiene un archivo `.db` completo (catálogo, variantes, tickets, sesiones, cortes, notas de entrada, puntos de venta terceros, liquidaciones y kardex) guardado o enviado fuera del teléfono en un toque. |
| **Criterio de Verificación** | Pulsar el botón único de respaldo y verificar creación del `.db` consolidado, apertura de hoja *Compartir* y registro de `last_backup_at`. |

#### `RF-25` — Restauración validada desde archivo de respaldo
| Atributo | Especificación |
|---|---|
| **ID** | `RF-25` |
| **Nombre** | Restauración segura de respaldo SQLite |
| **Categoría** | Respaldos y Mantenimiento |
| **Prioridad** | Deseable |
| **Actor / Fuente** | Operador Único Local (Resiliencia Offline) |
| **Especificación** | El sistema deberá permitir seleccionar un archivo de respaldo `.db`, verificar su integridad mediante `PRAGMA integrity_check` y compatibilidad de esquema (`user_version`) antes de reemplazar la base activa tras confirmación explícita del usuario, rechazando archivos corruptos con `BACKUP_CORRUPTED`. |
| **Precondiciones** | El usuario selecciona un archivo `.db` válido desde el almacenamiento local. |
| **Postcondiciones** | Si es válido, restaura los datos y ejecuta migraciones pendientes si las hubiera; si es inválido, conserva intacta la base actual. |
| **Criterio de Verificación** | Intentar restaurar un archivo corrupto verificando rechazo `BACKUP_CORRUPTED` sin daño a datos activos, y restaurar un respaldo válido verificando recuperación total. |

#### `RF-26` — Modo Demo aislado para demostración y portafolio público
| Atributo | Especificación |
|---|---|
| **ID** | `RF-26` |
| **Nombre** | Aislamiento físico de Modo Demo con datos ficticios |
| **Categoría** | Portafolio y Privacidad |
| **Prioridad** | Deseable |
| **Actor / Fuente** | Operador / Evaluador de Portafolio |
| **Especificación** | El sistema deberá incluir un **Modo Demo** conmutable desde configuración que opere sobre un archivo de base de datos físicamente separado (`lectorpobre_demo.db`) poblado con catálogo y sesiones ficticias, mostrando un indicador visual permanente en la interfaz mientras esté activo e impidiendo cualquier escritura hacia la base real (`lectorpobre_prod.db`). |
| **Precondiciones** | El usuario activa o desactiva el conmutador de Modo Demo en `Ajustes`. |
| **Postcondiciones** | Las ventas, tickets y cortes realizados en Modo Demo nunca modifican ni exponen datos reales del negocio. |
| **Criterio de Verificación** | Activar Modo Demo, crear un ticket y confirmar venta; desactivar Modo Demo y verificar que la base productiva no contiene esa venta. |

#### `RF-27` — Operación local directa sin roles ni inicio de sesión
| Atributo | Especificación |
|---|---|
| **ID** | `RF-27` |
| **Nombre** | Acceso operativo inmediato sin sistema de roles ni autenticación |
| **Categoría** | Acceso Local |
| **Prioridad** | Esencial |
| **Actor / Fuente** | Operador Único Local (Operación Bazar) |
| **Especificación** | El sistema deberá permitir el acceso inmediato a todas sus pantallas y operaciones desde el arranque local de la aplicación sin exigir pantallas de login, contraseñas, tokens de sesión ni gestión de roles de usuario. |
| **Precondiciones** | Aplicación instalada y abierta localmente en el dispositivo del propietario. |
| **Postcondiciones** | El operador accede directamente a la vista principal de venta rápida POS o inventario en menos de 2 segundos. |
| **Criterio de Verificación** | Iniciar la app en frío y verificar entrada directa al módulo operativo sin pantallas de autenticación. |

---

### 3.6 Control de Entradas de Mercancía y Puntos de Venta de Terceros

#### `RF-28` — Notas cronológicas de entrada de mercancía con comprobante PDF
| Atributo | Especificación |
|---|---|
| **ID** | `RF-28` |
| **Nombre** | Registro agrupado de entradas de mercancía por lote, fecha y exportación a PDF sencillo |
| **Categoría** | Inventario, Entradas y Terceros |
| **Prioridad** | Esencial |
| **Actor / Fuente** | Operador Único Local (Taller e Inventario) |
| **Especificación** | El sistema deberá permitir registrar **Notas de Entrada** agrupadas (folio monotónico `ENT-YYYYMMDD-XXXX` desde `last_inventory_note_seq` y fecha/hora exacta ISO-8601 UTC) seleccionando múltiples productos/variantes desde el selector visual táctil (o vinculando automáticamente los incrementos positivos de una importación CSV modo `delta`), incrementando atómicamente `product_variants.stock`, registrando movimientos `'restock'` en `inventory_movements` con `reference_type = 'inventory_note'` y `reference_id = note.id`, y generando un archivo **PDF sencillo** offline con la lista de piezas ingresadas, cantidades, stock resultante y notas, sin alterar los cortes de sesión. |
| **Precondiciones** | Existe al menos una variante válida con `quantity > 0` (rechaza notas vacías con `EMPTY_INVENTORY_NOTE`). |
| **Postcondiciones** | El stock disponible aumenta en `product_variants` para verse reflejado en POS y futura exportación `P6.5-C`, queda trazabilidad cronológica en `inventory_notes` / `inventory_note_items` / `inventory_movements` y se habilita la descarga/compartición del PDF de entrada. |
| **Criterio de Verificación** | Crear nota de entrada con 3 variantes (`+5`, `+10`, `+2`) verificando folio `ENT-...`, stock incrementado, 3 filas `'restock'` ligadas al `note.id`, cero cambios en `session_cuts` y PDF válido (`%PDF-`). |

#### `RF-29` — Gestión de puntos de venta terceros, envíos/devoluciones y notas de remisión PDF
| Atributo | Especificación |
|---|---|
| **ID** | `RF-29` |
| **Nombre** | Catálogo de aliados comerciales y registro de envíos/devoluciones (consignación y compra en firme) |
| **Categoría** | Inventario, Entradas y Terceros |
| **Prioridad** | Esencial |
| **Actor / Fuente** | Operador Único Local (Canales Externos / Terceros) |
| **Especificación** | El sistema deberá permitir administrar un catálogo de puntos de venta terceros (`partner_locations`, ej. *Casa Esmeralda*) especificando modelo comercial (**Consignación** `consignment`, **Compra en firme** `wholesale` o **Ambos** `both`), tasa de comisión pactada por defecto en *basis points* (`default_commission_bps`, ej. `2000` = 20 %) y datos de contacto; así como registrar tres tipos de movimientos con folio monotónico (`REM-YYYYMMDD-XXXX`), fecha/hora y generación de **PDF sencillo**: **(1) Envío en consignación** (`partner_consignment_out`), **(2) Devolución desde consignación** (`partner_consignment_return`, validando contra `v_partner_consignment_stock` sin exceder lo vigente con ese aliado — `INSUFFICIENT_CONSIGNMENT_STOCK`), y **(3) Venta por compra en firme** (`partner_wholesale_out`, con estado de cobro `pending` o `paid` + método de pago). Todo envío resta atómicamente de `product_variants.stock` (validando `stock >= quantity`, o `INSUFFICIENT_STOCK`) e inserta trazabilidad en `inventory_movements` para que la exportación CSV `P6.5-C` hacia la web refleje existencias reales disponibles sin sobreventa. |
| **Precondiciones** | El aliado existe y está activo (`PARTNER_NOT_FOUND` en caso contrario), la nota contiene `>= 1` ítem (`EMPTY_INVENTORY_NOTE`) y existe stock local suficiente en envíos o saldo suficiente en consignación en devoluciones. |
| **Postcondiciones** | El inventario local se actualiza atómicamente en SQLite, los snapshots de nombre, variante, SKU, precio y costo quedan congelados en `inventory_note_items`, el reporte de terceros registra el documento y puede generarse el PDF de remisión/devolución offline. |
| **Criterio de Verificación** | Dar de alta a *Casa Esmeralda* (`consignment`), enviar 6 unidades de una variante con stock `10` (stock local baja a `4`, exportación `P6.5-C` reporta `4`), devolver `2` (stock local sube a `6`) y registrar una salida de compra en firme en estado `pending` verificando folio `REM-...` y PDF legible. |

#### `RF-30` — Saldo vivo en consignación, liquidaciones con comisión y cobro de compra en firme
| Atributo | Especificación |
|---|---|
| **ID** | `RF-30` |
| **Nombre** | Consulta de inventario en consignación por aliado, liquidación contable y registro de pagos |
| **Categoría** | Inventario, Entradas y Terceros |
| **Prioridad** | Esencial |
| **Actor / Fuente** | Operador Único Local (Control Financiero de Aliados) |
| **Especificación** | El sistema deberá calcular en tiempo real mediante `v_partner_consignment_stock` el **saldo vigente en consignación** por aliado y variante (`enviado - devuelto - liquidado`) y permitir registrar **Liquidaciones de Consignación** (`partner_settlements` + `partner_settlement_items`, folio monotónico `LIQ-YYYYMMDD-XXXX`) indicando periodo, método de pago (`cash`/`transfer`/`terminal`), comisión pactada (`applied_partner_commission_bps`) y cantidades vendidas por variante (validando `quantity_sold <= current_consignment_stock`, o `INSUFFICIENT_CONSIGNMENT_STOCK`), calculando automáticamente en centavos MXN: venta bruta (`gross_sales_cents`), comisión retenida por el aliado (`partner_commission_cents`), pago neto recibido (`net_payout_cents`), costo de producción (`total_production_cost_cents`) y ganancia neta real (`net_profit_cents`), con emisión de **Comprobante de Liquidación en PDF sencillo**; además de permitir marcar como pagadas (`pending` → `paid`, fecha y método de pago) las notas de compra en firme. Ninguna liquidación ni cobro a terceros afecta los cortes de caja (`session_cuts`) ni el inventario local ya descontado al enviar. |
| **Precondiciones** | El aliado existe, la liquidación incluye al menos 1 variante vendida (`quantity_sold > 0`) y `quantity_sold` no supera `v_partner_consignment_stock` para ese aliado. |
| **Postcondiciones** | La liquidación queda persistida de forma inmutable reduciendo el saldo pendiente en `v_partner_consignment_stock` sin volver a tocar `product_variants.stock`, se preserva el historial financiero independiente y se habilita la exportación del comprobante PDF. |
| **Criterio de Verificación** | Con 4 piezas vigentes en consignación con *Casa Esmeralda* (comisión `20 %` = `2000 bps`, precio `$100.00`, costo `$35.00`), liquidar `3` vendidas verificando: saldo restante `1`, bruto `$300.00`, comisión aliado `$60.00`, neto recibido `$240.00`, ganancia neta `$135.00`, comprobante PDF generado y `session_cuts` intactos. |

#### `RF-31` — Reporte cronológico independiente de entradas y puntos de venta terceros
| Atributo | Especificación |
|---|---|
| **ID** | `RF-31` |
| **Nombre** | Historial y reporte cronológico de entradas de mercancía, envíos, devoluciones y liquidaciones fuera de cortes de caja |
| **Categoría** | Reportes e Historial de Inventario |
| **Prioridad** | Esencial |
| **Actor / Fuente** | Operador Único Local (Control de Inventario y Aliados) |
| **Especificación** | El sistema deberá ofrecer una vista de reporte cronológico filtrable por **rango de fechas**, **tipo de movimiento/nota** (`Entradas`, `Consignación salida`, `Consignación devolución`, `Compra en firme`, `Liquidaciones`) y **aliado comercial**, completamente independiente de la vista de `Sesiones y Cortes` de eventos, permitiendo inspeccionar cualquier movimiento histórico, ver totales acumulados del periodo (unidades ingresadas, unidades enviadas a terceros, saldo pendiente en consignación y cobros/liquidaciones recibidas) y re-exportar su comprobante PDF en cualquier momento, conservando estos registros intactos aunque el operador purgue sesiones archivadas de bazar (`RF-23`). |
| **Precondiciones** | Existen notas de inventario o liquidaciones registradas en SQLite. |
| **Postcondiciones** | El operador audita en segundos qué entró al stock, qué se entregó a *Casa Esmeralda* u otros puntos de venta, en qué fecha exacta ocurrió y cuánto falta por liquidar o cobrar, sin mezclarse con los reportes de caja de eventos. |
| **Criterio de Verificación** | Registrar entradas, envíos y liquidaciones en distintas fechas, purgar una sesión archivada de bazar (`RF-23`) y verificar que el reporte cronológico conserva íntegros todos los registros filtrables por fecha y aliado y permite regenerar sus PDFs. |

---

### 3.7 Motor de Promociones, Ofertas y Descuentos en Caja

#### `RF-32` — Catálogo local de promociones y ofertas configurables
| Atributo | Especificación |
|---|---|
| **ID** | `RF-32` |
| **Nombre** | Administración offline de promociones y ofertas por producto, variante, categoría o combo |
| **Categoría** | Promociones y Descuentos |
| **Prioridad** | Esencial |
| **Actor / Fuente** | Operador Único Local (Catálogo e Inventario / Caja) |
| **Especificación** | El sistema deberá permitir crear, editar, activar/desactivar y eliminar reglas promocionales locales almacenadas en `promotions` y `promotion_targets` (3FN), soportando cinco modalidades en centavos MXN (`INTEGER`) y *basis points* (`bps`): **(1) `bundle_price`** (ej. *3 stickers por `$50.00`* mediante `min_qty` y `bundle_price_cents`), **(2) `buy_x_get_y`** (ej. *2x1* o *3x2* mediante `buy_qty` y `pay_qty < buy_qty`), **(3) `percent_off`** (`discount_bps` `1..10000` con `min_qty` o `min_subtotal_cents` opcionales), **(4) `fixed_amount_off`** (`discount_cents > 0`), y **(5) `combo`** (combinación mixta de objetivos con `required_qty` en `promotion_targets` y precio o rebaja fija). Cada promoción declarará alcance (`scope_type`: `all`, `category`, `subcategory`, `product`, `variant`, `combo`), vigencia opcional ISO-8601 UTC (`starts_at`/`ends_at`), `priority`, `is_stackable` e `is_auto_apply`, validando invariantes con `INVALID_PROMOTION_RULE`. Las promociones locales nunca se exportan en el CSV `P6.5-C`. |
| **Precondiciones** | La regla cumple las restricciones estructurales de su `promo_type`, vigencia coherente (`ends_at >= starts_at` si ambos existen) y objetivos existentes cuando `scope_type != 'all'`. |
| **Postcondiciones** | La promoción queda persistida en SQLite local disponible de inmediato para evaluación automática o aplicación manual en caja, sin alterar CSV `P6.5-C`. |
| **Criterio de Verificación** | Crear una promo `bundle_price` (*3 stickers por `$50.00`*), una `buy_x_get_y` (*3x2*) y un `combo` mixto verificando rechazo `INVALID_PROMOTION_RULE` si `pay_qty >= buy_qty` o `ends_at < starts_at`, y confirmar que `P6.5-C` las excluye. |

#### `RF-33` — Evaluación automática de ofertas y aplicación táctil de descuentos de la casa / cortesías al cobrar
| Atributo | Especificación |
|---|---|
| **ID** | `RF-33` |
| **Nombre** | Motor determinista de promociones en borrador y controles táctiles de descuento manual al cobrar |
| **Categoría** | Promociones y Descuentos |
| **Prioridad** | Esencial |
| **Actor / Fuente** | Sistema / Operador Único Local (Operación Bazar) |
| **Especificación** | Al modificar ítems de un ticket `'draft'`, el motor puro en dominio deberá recalcular de forma determinista (`< 100 ms`) las promociones vigentes con `is_auto_apply = 1` según `priority`, `is_stackable` y alcance (bonificando en `buy_x_get_y` las piezas elegibles de menor precio unitario y aplicando múltiplos completos en `bundle_price` y `combo`), persistiendo al instante los resultados `'auto_promo'` en `ticket_discounts` (`RNF-09`). Adicionalmente, desde el ticket activo o el panel de cobro, el operador deberá contar con controles táctiles (`>= 48×48 px`) para aplicar o retirar sin fricción: **(a) Descuento de la casa** por porcentaje rápido (`5 %`, `10 %`, `15 %`, `20 %` o `%` libre) o monto fijo (`$ MXN`), **(b) Descuento individual por artículo** (`ticket_item_id`), **(c) Promoción manual** (`is_auto_apply = 0`) y **(d) Cortesía al `100 %`** (total `$0.00`), con motivo opcional. El total descontado nunca podrá superar el subtotal (`SUM(applied_amount_cents) <= subtotal_cents` o `INVALID_AMOUNT`) y la comisión terminal (`bps`) se calculará siempre sobre el total final ya descontado. |
| **Precondiciones** | El ticket está en `DRAFT` y contiene `>= 1` ítem; si se aplica promoción manual, el `promotion_id` existe y está activo (`PROMOTION_NOT_FOUND` en caso contrario). |
| **Postcondiciones** | `v_ticket_totals` refleja al instante subtotal, suma de `ticket_discounts`, total final y comisión estimada tras cada ajuste. |
| **Criterio de Verificación** | Agregar 3 stickers de `$20.00` con regla `bundle_price` `$50.00` verificando descuento automático de `$10.00`; añadir luego descuento manual de la casa `10 %` sobre un ticket o cortesía `100 %` verificando rechazo si el total de descuentos supera `subtotal_cents` y comisión terminal calculada sobre el monto final descontado. |

#### `RF-34` — Trazabilidad histórica congelada en ticket, PDF y resumen de corte
| Atributo | Especificación |
|---|---|
| **ID** | `RF-34` |
| **Nombre** | Congelamiento inmutable de promociones/descuentos en ticket confirmado, comprobante PDF y corte |
| **Categoría** | Promociones, Descuentos y Control Financiero |
| **Prioridad** | Esencial |
| **Actor / Fuente** | Sistema (Control Financiero) |
| **Especificación** | Al confirmar un ticket (`DRAFT` → `CONFIRMED`), el sistema deberá congelar en `ticket_discounts` la etiqueta legible (`label_snapshot`), origen (`source_type`), tipo (`discount_kind`), tasa (`discount_bps`), monto aplicado (`applied_amount_cents`), motivo y referencia opcional (`promotion_id` con `ON DELETE SET NULL`), garantizando que ediciones o eliminaciones futuras del catálogo de promociones nunca alteren tickets históricos ni su comprobante PDF (`RF-16`). En el cierre de sesión (`RF-18`, `RF-20`), `session_cuts` consolidará `total_discount_cents` como suma informativa de todos los descuentos y cortesías aplicados en tickets confirmados de la sesión. |
| **Precondiciones** | Ticket confirmado con una o más filas en `ticket_discounts`. |
| **Postcondiciones** | El ticket histórico, su PDF regenerable y el corte archivado conservan el desglose exacto de promociones, descuentos de la casa y cortesías otorgadas. |
| **Criterio de Verificación** | Confirmar un ticket con promo `3x$50` y descuento de la casa, eliminar después la promoción en `promotions` y verificar que el ticket histórico, su PDF y `session_cuts.total_discount_cents` mantienen los montos e historial intactos. |

---

### 3.8 Comisiones Configurables, Asistentes Offline en Caja, Arqueo y Pago Mixto

#### `RF-35` — Configuración variable de comisiones por método de pago (`% + cuota fija + IVA`)
| Atributo | Especificación |
|---|---|
| **ID** | `RF-35` |
| **Nombre** | Administración de tarifas de comisión variables por método de pago con congelamiento histórico |
| **Categoría** | Configuración Financiera y Pagos |
| **Prioridad** | Esencial |
| **Actor / Fuente** | Operador Único Local (`Ajustes` / Control Financiero) |
| **Especificación** | El sistema deberá permitir editar en `Ajustes` los parámetros de comisión de cada método en `payment_methods` (`terminal`, y opcionalmente `transfer`/`cash`): tasa porcentual en *basis points* (`commission_bps` `0..10000`, `500` = `5.00 %` por defecto en `terminal`), cuota fija por transacción en centavos MXN (`fixed_fee_cents >= 0`, `0` por defecto) e impuesto IVA sobre la comisión en *basis points* (`commission_tax_bps` `0..10000`, `0` por defecto; ej. `1600` = `16 %` para tarifas mexicanas como `2.99 % + $1.00 + IVA` de Clip Tap o `3.6 % + $3.00 + IVA` de Stripe). Al calcular la comisión por tramo de pago en `money.ts` y `v_ticket_totals`, si el monto del tramo (`amount_cents`) es `0`, la comisión será `0`; si `amount_cents > 0`, se calculará `base = ROUND(amount_cents * commission_bps / 10000.0) + fixed_fee_cents`, `iva = ROUND(base * commission_tax_bps / 10000.0)` y `total = base + iva`. Todo cambio futuro afectará únicamente tickets nuevos y nunca modificará los snapshots congelados en `ticket_payments` de tickets ya `CONFIRMED`. |
| **Precondiciones** | Los parámetros ingresados cumplen `0 <= commission_bps <= 10000`, `fixed_fee_cents >= 0` y `0 <= commission_tax_bps <= 10000` (de lo contrario rechaza con `INVALID_AMOUNT`). |
| **Postcondiciones** | `payment_methods` guarda la tarifa actualizada y los siguientes tickets confirmados congelan `applied_commission_bps`, `applied_fixed_fee_cents` y `applied_commission_tax_bps` en `ticket_payments` preservando el historial anterior. |
| **Criterio de Verificación** | Configurar `terminal` con `299 bps`, `100` centavos (`$1.00`) y `1600 bps` (`16 % IVA`); confirmar ticket de `$500.00` (`50000` centavos) en `terminal` verificando `base = 1495 + 100 = 1595`, `iva = ROUND(1595 * 0.16) = 255`, comisión `1850` (`$18.50`); cambiar luego la tarifa y comprobar que el ticket previo conserva `$18.50`. |

#### `RF-36` — Asistentes offline de cobro en caja (cambio, tarjeta/QR transferencia y copiar monto)
| Atributo | Especificación |
|---|---|
| **ID** | `RF-36` |
| **Nombre** | Herramientas táctiles auxiliares en modal de cobro para Efectivo, Transferencia y Terminal externa |
| **Categoría** | Operación Bazar y UX |
| **Prioridad** | Esencial |
| **Actor / Fuente** | Operador Único Local (`POS` / `Ajustes`) |
| **Especificación** | En el panel de cobro (`CheckoutSheet`), sin conexión a internet ni integración con pasarelas bancarias, el sistema deberá ofrecer un asistente contextual según cada método seleccionado (tanto en pago único por el total como sobre el tramo correspondiente cuando esté activo el Pago Mixto `RF-38`): **(a) Efectivo (`cash`):** calculadora rápida de cambio con botones táctiles (`>= 48×48 px`, `tabular-nums`) para denominaciones mexicanas (`Exacto`, `$50`, `$100`, `$200`, `$500`, `$1,000`) y captura manual del monto recibido, mostrando al instante el cambio exacto a entregar o el faltante si el monto recibido es menor al importe a cubrir en efectivo; **(b) Transferencia (`transfer`):** botón de un toque (`"Mostrar datos / QR"`) que despliega una vista limpia de alto contraste (`>= 4.5:1`) con banco, beneficiario, CLABE (18 dígitos) y/o imagen QR local de CoDi/Mercado Pago previamente guardados en `Ajustes` (`app_settings` + archivo local en filesystem, cero `BLOB`s); y **(c) Terminal (`terminal`):** botón táctil `"Copiar monto"` (`>= 48×48 px`) que copia al portapapeles el importe exacto del pago con terminal en formato numérico limpio (ej. `185.00` o el tramo parcial `80.00`) vía `IDeviceFeedbackAdapter.copyText` para pegarlo sin errores en apps externas (*Mercado Pago Point Tap*, *Clip Tap*, etc.), con retroalimentación háptica/visual sin acoplamiento PCI. |
| **Precondiciones** | El ticket en `DRAFT` tiene `>= 1` ítem; para el visor de Transferencia existen datos bancarios o QR local configurados en `Ajustes` (si no, muestra acceso directo a configurarlos). |
| **Postcondiciones** | El operador entrega cambio exacto, exhibe datos/QR offline sin dictar 18 dígitos y copia el monto sin errores de dedo, manteniendo el cobro 100 % offline y sin pasarela. |
| **Criterio de Verificación** | (1) En `cash` sobre total `$135.00`, pulsar `$200` verificando cambio `$65.00`; (2) en `transfer`, abrir tarjeta offline con CLABE y QR local cargado; (3) en `terminal`, pulsar `"Copiar monto"` verificando copia de `"135.00"` y aviso visual. |

#### `RF-37` — Fondo inicial de caja y arqueo al corte de sesión
| Atributo | Especificación |
|---|---|
| **ID** | `RF-37` |
| **Nombre** | Registro opcional de fondo inicial de caja (*caja chica*) y arqueo de efectivo físico al cerrar sesión |
| **Categoría** | Sesiones, Cortes y Control Financiero |
| **Prioridad** | Esencial |
| **Actor / Fuente** | Operador Único Local (Control Financiero) |
| **Especificación** | Al iniciar o editar una sesión de trabajo activa (`work_sessions`), el sistema deberá permitir registrar opcionalmente el **Fondo Inicial de Caja** en centavos MXN (`opening_cash_float_cents >= 0`, `0` por defecto, p. ej. `$500.00` en cambio inicial), sin sumarlo nunca a `physical_cash_gross_cents` ni a las ganancias del corte. Al ejecutar el corte (`RF-18`), calculará el **Efectivo Esperado en Caja** (`expected_physical_cash_cents = opening_cash_float_cents + physical_cash_gross_cents`) y permitirá opcionalmente capturar el **Efectivo Físico Contado** (`counted_physical_cash_cents >= 0`) para persistir y mostrar la diferencia de arqueo (`cash_discrepancy_cents = counted_physical_cash_cents - expected_physical_cash_cents`, indicando sobrante positivo, faltante negativo o cuadre exacto `$0.00`). |
| **Precondiciones** | Existe una sesión activa; si se captura `opening_cash_float_cents` o `counted_physical_cash_cents`, debe ser entero `>= 0` (`INVALID_AMOUNT` en caso contrario). |
| **Postcondiciones** | `session_cuts` congela `opening_cash_float_cents`, `expected_physical_cash_cents`, `counted_physical_cash_cents` (o `NULL` si se omitió el conteo) y `cash_discrepancy_cents` sin contaminar la venta bruta ni la utilidad neta. |
| **Criterio de Verificación** | Abrir sesión con fondo inicial `$500.00`, confirmar ventas por `$650.00` en efectivo y `$200.00` en transferencia, cerrar corte capturando conteo físico `$1,140.00` y verificar: `physical_cash_gross_cents = 65000`, `expected_physical_cash_cents = 115000`, `cash_discrepancy_cents = -1000` (`-$10.00` faltante) y `total_all_methods_gross_cents = 85000`. |

#### `RF-38` — Pago mixto (*Split Payment*) en un mismo ticket
| Atributo | Especificación |
|---|---|
| **ID** | `RF-38` |
| **Nombre** | División opcional del cobro de un ticket entre múltiples métodos de pago (`ticket_payments`) |
| **Categoría** | Gestión de Tickets y Cobro |
| **Prioridad** | Esencial |
| **Actor / Fuente** | Operador Único Local (`POS` / Control Financiero) |
| **Especificación** | Desde el panel de cobro (`CheckoutSheet`), manteniendo en `1` toque el cobro por un único método (`100 %` del total por defecto), el sistema deberá ofrecer un conmutador táctil (`"Dividir pago"`) para repartir el total neto del ticket (`gross_total_cents`) entre `2` o `3` métodos distintos en `ticket_payments` (`cash`, `transfer`, `terminal`, con restricción `UNIQUE (ticket_id, payment_method_code)`), mostrando en tiempo real el saldo restante por asignar (`tabular-nums`) con acceso rápido para rellenar el faltante en el siguiente método. Al confirmar, si `gross_total_cents = 0` (cortesía `100 %`) se registrará `1` tramo con `amount_cents = 0`; si `gross_total_cents > 0`, validará que todos los tramos tengan `amount_cents > 0`, sin métodos repetidos y que `SUM(amount_cents) = gross_total_cents` (`INVALID_AMOUNT` en caso contrario), calculando y congelando comisiones **únicamente sobre el `amount_cents` de cada tramo** y sumando al corte `physical_cash_gross_cents` solo la porción en efectivo sin duplicar `confirmed_tickets_count`. |
| **Precondiciones** | El ticket está en `DRAFT` con `>= 1` ítem y el desglose de pagos cumple `SUM(amount_cents) = gross_total_cents` con métodos únicos y activos en `payment_methods`. |
| **Postcondiciones** | `ticket_payments` persiste `1..3` filas inmutables ligadas al ticket confirmado; el corte de sesión (`session_cut_breakdowns`), `physical_cash_gross_cents` y el PDF reflejan el desglose exacto sin inflar el conteo de tickets. |
| **Criterio de Verificación** | Confirmar ticket de `$180.00` dividido en `$100.00` Efectivo + `$80.00` Terminal (`5 %` plano); verificar `commission_cents = 400` (`$4.00` solo sobre `$80.00`), `physical_cash_gross_cents += 10000`, `confirmed_tickets_count = 1`, PDF con ambos métodos y rechazo `INVALID_AMOUNT` si la suma de tramos difiere de `$180.00`. |

---

### 3.9 Reporte PDF de Inventario Completo para Consulta Interna

#### `RF-39` — Exportación de reporte PDF del inventario completo actual para consulta interna (`web_sync` + `pos_only`)
| Atributo | Especificación |
|---|---|
| **ID** | `RF-39` |
| **Nombre** | Exportación de reporte PDF del inventario completo actual para consulta interna (`web_sync` + `pos_only`) |
| **Categoría** | Catálogo e Inventario |
| **Prioridad** | Deseable |
| **Actor / Fuente** | Operador Único Local (Catálogo e Inventario) |
| **Especificación** | Desde la vista de Inventario, el sistema deberá permitir generar y compartir/guardar en `1` toque un documento **PDF sencillo 100 % offline** (`%PDF-1.4` puro sin impresión térmica ni dependencias DOM, reutilizando `pdfPrimitives.ts` y `pdfDocumentLayout.ts`) con el estado vigente del **inventario completo** —incluyendo tanto productos `web_sync` como exclusivos locales `pos_only`— sin modificar ni contaminar el contrato CSV `P6.5-C` (`RF-04`). El operador podrá exportar todo el catálogo activo o respetar los filtros activos en pantalla (categoría, subcategorías, semáforo de stock y origen) y activar opcionalmente un conmutador privado para incluir costos de producción. Cada renglón deberá mostrar nombre legible del producto padre, etiqueta de variante (si aplica), categoría, SKU (si existe), origen (`Web` / `Solo POS`), existencias actuales, estado del semáforo (`Disponible` / `Stock bajo` / `Agotado`) y precio unitario `$ MXN` (más costo unitario solo si se solicita), acompañado de encabezado *Lector Pobre*, fecha/hora ISO-8601 UTC legible (`DD/MM/YYYY HH:MM UTC`), resumen final (total de variantes, piezas totales, conteo de agotadas/bajo stock y valorizado referencial en centavos MXN) y leyenda `"Comprobante informativo sin validez fiscal"`. Si el conjunto filtrado está vacío, informará claramente sin fallar ni generar un PDF corrupto. |
| **Precondiciones** | Existen productos/variantes en la base SQLite local (o filtro activo evaluado en `catalogStore`). |
| **Postcondiciones** | Se emite un archivo `inventario-stock-YYYYMMDD-HHmm.pdf` válido (`%PDF-1.4` con tabla `xref` y paginación automática) entregado mediante `IFileTransferAdapter.saveAndShareBinary` sin escribir ni alterar tablas SQLite. |
| **Criterio de Verificación** | Sembrar al menos 1 producto `web_sync` con 2 variantes y 1 producto `pos_only` simple (uno con stock `0` y otro con stock bajo), generar el PDF con y sin costos de producción, y verificar `%PDF-1.4`, inclusión de ambos orígenes (`Web` y `Solo POS`), etiquetas legibles, semáforos y totales exactos en centavos (`UT-DOM-12`). |

---

## 4. Requisitos No Funcionales (RNF)

#### `RNF-01` — Operación 100 % Offline-First Real
| Atributo | Especificación |
|---|---|
| **ID** | `RNF-01` |
| **Categoría** | Fiabilidad y Disponibilidad |
| **Prioridad** | Esencial |
| **Especificación** | El 100 % de las operaciones de consulta de catálogo, selector visual con miniaturas cacheadas, gestión multi-ticket, confirmación de ventas, cancelación, cortes de sesión, generación de PDF y respaldo local deberán ejecutarse completamente sin conexión a internet ni dependencia de servidores externos. |
| **Criterio de Verificación** | Ejecutar flujo completo de venta, corte, PDF y respaldo con el dispositivo en Modo Avión real. |

#### `RNF-02` — Optimización de Consumo de Memoria RAM
| Atributo | Especificación |
|---|---|
| **ID** | `RNF-02` |
| **Categoría** | Eficiencia de Desempeño — Recursos |
| **Prioridad** | Esencial |
| **Especificación** | La aplicación deberá mantener un consumo de memoria RAM acotado y estable en dispositivos Android de gama media (`<= 150 MB` en operación continua con hasta `2,000` productos) aplicando paginación o renderizado virtualizado en listados largos y evitando cargar imágenes originales de alta resolución o archivos binarios completos en memoria. |
| **Criterio de Verificación** | Perfilar memoria en Android/Chrome DevTools con `2,000` productos sembrados durante navegación y operación multi-ticket sin fugas ni exceder `150 MB`. |

#### `RNF-03` — Optimización de Consumo de Memoria de Almacenamiento
| Atributo | Especificación |
|---|---|
| **ID** | `RNF-03` |
| **Categoría** | Eficiencia de Desempeño — Almacenamiento |
| **Prioridad** | Esencial |
| **Especificación** | El sistema deberá minimizar el espacio en disco prohibiendo almacenar imágenes como `BLOB` en SQLite, descargando post-commit (fuera de transacción, concurrencia acotada `3` y timeout de `8 s`) únicamente miniaturas redimensionadas (`<= 240×240 px` en WebP/JPEG optimizado con hash FNV-1a en clave de caché) **y evitando duplicar descargas cuando una variante hereda la imagen de su producto padre**. En Web almacenará los blobs de miniaturas en IndexedDB (sin Base64 en `sql.js`), ofrecerá `fallbackSrc` remoto en `CachedThumbnail.vue` tras restaurar un respaldo `.db` y un botón manual **"Descargar miniaturas"** en `/csv-sync`. Además aplicará compresión al generar PDFs sencillos y configurará `PRAGMA auto_vacuum = INCREMENTAL` para compactación controlada (`PRAGMA incremental_vacuum` / `VACUUM` fuera de transacción + `WAL checkpoint`) tras purgas de sesiones archivadas manteniendo la base SQLite por debajo de `20 MB` en uso normal. |
| **Criterio de Verificación** | Verificar que `products` y `product_variants` no contienen columnas `BLOB`, que las variantes sin imagen propia no generan archivos duplicados en disco, que las miniaturas cacheadas promedian `< 30 KB` y que al purgar sesiones archivadas el tamaño real en disco disminuye. |

#### `RNF-04` — Desempeño y Latencia Local Instantánea
| Atributo | Especificación |
|---|---|
| **ID** | `RNF-04` |
| **Categoría** | Eficiencia de Desempeño — Tiempo |
| **Prioridad** | Esencial |
| **Especificación** | Con un catálogo de hasta `2,000` variantes/unidades vendibles en SQLite local, las consultas de búsqueda difusa y filtrado de categorías deberán responder en `< 100 ms`, la confirmación transaccional ACID de un ticket en `< 50 ms`, y la generación del CSV `P6.5-C` completo en `< 500 ms`. |
| **Criterio de Verificación** | Ejecutar benchmark automatizado en Vitest (`PT-01`) sobre SQLite sembrado con `2,000` variantes/SKUs midiendo tiempos bajo los umbrales fijados. |

#### `RNF-05` — Seguridad Local, Saneamiento y Privacidad de Repositorio Público
| Atributo | Especificación |
|---|---|
| **ID** | `RNF-05` |
| **Categoría** | Seguridad |
| **Prioridad** | Esencial |
| **Especificación** | El sistema deberá ejecutar el 100 % de las sentencias SQL mediante consultas parametrizadas con placeholders `?` (previniendo inyección SQL), prohibir el uso de `v-html` en componentes Vue (previniendo XSS en nombres/notas importadas por CSV), sanear celdas exportadas contra *CSV Formula Injection*, y mantener excluidos del repositorio público cualquier archivo `.keystore`, `.jks`, `.db` real o `.csv` de negocio mediante `.gitignore` y verificación automática con `gitleaks`. |
| **Criterio de Verificación** | Pruebas automatizadas con payloads SQLi/XSS, revisión de ausencia de `v-html`, `UT-CSV-06` y ejecución de `gitleaks` en CI con `0` hallazgos. |

#### `RNF-06` — Precisión Monetaria y Atomicidad ACID
| Atributo | Especificación |
|---|---|
| **ID** | `RNF-06` |
| **Categoría** | Fiabilidad e Integridad |
| **Prioridad** | Esencial |
| **Especificación** | Todos los importes monetarios (precios, costos de producción, descuentos, comisiones y cortes) deberán almacenarse y calcularse exclusivamente como enteros en centavos MXN (`INTEGER`), y toda confirmación o cancelación de ticket deberá ejecutarse en transacciones ACID (`BEGIN IMMEDIATE ... COMMIT / ROLLBACK`) impidiendo existencias negativas (`CHECK stock >= 0`). |
| **Criterio de Verificación** | Pruebas unitarias de aritmética exacta (`$19.90 + $0.10 = 2000`) y prueba de rollback ACID cuando el segundo artículo del ticket carece de stock. |

#### `RNF-07` — Integridad Relacional en Tercera Forma Normal (3FN) y Migraciones Seguras
| Atributo | Especificación |
|---|---|
| **ID** | `RNF-07` |
| **Categoría** | Fiabilidad y Mantenibilidad de Datos |
| **Prioridad** | Esencial |
| **Especificación** | La base de datos SQLite deberá mantenerse normalizada en **3FN** (con excepción justificada únicamente para snapshots históricos inmutables de tickets/cortes y tablas virtuales de índice de búsqueda), activar `PRAGMA foreign_keys = ON` y `journal_mode = WAL` en cada conexión, validar la jerarquía categoría-subcategoría mediante los 3 triggers padre-hija y evolucionar mediante migraciones incrementales controladas por `PRAGMA user_version` sin perder datos al actualizar el `.apk`. |
| **Criterio de Verificación** | Pruebas de integración verificando rechazo de FKs huérfanas, integridad de triggers en INSERT/UPDATE de subcategorías y cambio de categoría, y migración `v1 → v2` conservando ventas previas. |

#### `RNF-08` — Interoperabilidad Estricta con Contrato CSV `P6.5-C`
| Atributo | Especificación |
|---|---|
| **ID** | `RNF-08` |
| **Categoría** | Interoperabilidad |
| **Prioridad** | Esencial |
| **Especificación** | Los archivos CSV generados y consumidos deberán cumplir RFC 4180 en codificación UTF-8 (tolerando BOM `\xEF\xBB\xBF`), cabeceras canónicas `P6.5-C` v2 (`sanity_id`, `variant_key`, `sku`, etc.), exportación idempotente en modo `set`, importación en modo `set` o `delta` y topes de tamaño (`<= 1 MB`, `<= 2,000` filas, `<= 15` columnas). |
| **Criterio de Verificación** | Suite automatizada de parseo/serialización con fixtures reales exportados desde Excel Windows y Sanity. |

#### `RNF-09` — Tolerancia a Cierres Abruptos y Persistencia de Borradores
| Atributo | Especificación |
|---|---|
| **ID** | `RNF-09` |
| **Categoría** | Fiabilidad y Recuperabilidad |
| **Prioridad** | Esencial |
| **Especificación** | Todos los tickets en estado Borrador (`DRAFT`) deberán persistirse inmediatamente en SQLite tras cada cambio de ítem (no solo en memoria RAM de Pinia), garantizando su recuperación íntegra si el dispositivo se apaga, se queda sin batería o Android cierra la app en segundo plano. |
| **Criterio de Verificación** | Agregar artículos a 2 tickets en borrador, forzar cierre de la aplicación y reabrir verificando recuperación intacta de ambos borradores. |

#### `RNF-10` — Desacoplamiento Hexagonal para Escalabilidad a PC (Fase 2)
| Atributo | Especificación |
|---|---|
| **ID** | `RNF-10` |
| **Categoría** | Portabilidad |
| **Prioridad** | Deseable |
| **Especificación** | Todo acceso a base de datos, archivos, compartición y hápticos deberá consumirse exclusivamente mediante interfaces en `src/core/ports/`, prohibiendo importaciones directas de `@capacitor/*` en UI, Pinia o dominio para habilitar una futura compilación de escritorio con Tauri v2 sin reescribir la lógica de negocio. |
| **Criterio de Verificación** | Verificación estática en CI mediante regla ESLint `no-restricted-imports` con `0` violaciones. |

---

## 5. Requisitos de Atributos de Calidad (RC — ISO/IEC 25010 & IHC)

#### `RC-01` — Usabilidad, Ergonomía Táctil e IHC Multi-Dispositivo
| Atributo | Especificación |
|---|---|
| **ID** | `RC-01` |
| **Categoría** | Usabilidad / IHC |
| **Prioridad** | Esencial |
| **Especificación** | La interfaz deberá seguir principios de Interacción Humano-Computadora (*Ley de Fitts*, baja carga cognitiva y prevención de fatiga en operación de pie): en smartphones (`< 768px`, base `360×800`) navegación principal en zona inferior alcanzable con el pulgar y controles táctiles mínimos de `48×48 px`; en tabletas XPPen (`768–1279px`) vista dividida (*Split View*) con selector visual a la izquierda y ticket activo a la derecha apta para dedo y lápiz óptico; flujo de venta rápida en `<= 3` toques. |
| **Criterio de Verificación** | Smoke tests en viewports `360×800` y `1024×768` + prueba UAT física en smartphone Android y tableta XPPen. |

#### `RC-02` — Accesibilidad Visual y Codificación Multimodal (WCAG 2.2 AA)
| Atributo | Especificación |
|---|---|
| **ID** | `RC-02` |
| **Categoría** | Usabilidad / Accesibilidad |
| **Prioridad** | Esencial |
| **Especificación** | Las pantallas deberán garantizar contraste mínimo `4.5:1` legible bajo luz exterior de bazar y comunicar todo estado crítico (stock agotado, stock bajo, método de pago, Modo Demo activo) mediante **texto explícito e icono además de color**. |
| **Criterio de Verificación** | Inspección de componentes y validación visual en exteriores durante UAT. |

#### `RC-03` — Retroalimentación Háptica y Prevención de Errores Humanos
| Atributo | Especificación |
|---|---|
| **ID** | `RC-03` |
| **Categoría** | Usabilidad / Protección contra Errores |
| **Prioridad** | Deseable |
| **Especificación** | El sistema deberá emitir respuesta háptica diferenciada al sumar artículos, confirmar tickets o detectar stock insuficiente, y exigir confirmación modal explícita en acciones destructivas (cancelar ticket confirmado decidiendo sobre el stock, ejecutar corte con borradores abiertos o eliminar sesiones archivadas, con doble confirmación si siguen dentro del plazo vigente de 60 días). |
| **Criterio de Verificación** | Verificación física de hápticos en Android y pruebas de diálogos de confirmación antes de acciones destructivas. |

#### `RC-04` — Mantenibilidad, Tipado Estricto y Modularidad
| Atributo | Especificación |
|---|---|
| **ID** | `RC-04` |
| **Categoría** | Mantenibilidad |
| **Prioridad** | Esencial |
| **Especificación** | El código deberá mantener tipado estricto TypeScript (`strict`, `noUncheckedIndexedAccess`), organización modular por cortes verticales (`modules/`) con funciones pequeñas de responsabilidad única y aprobación del análisis estático (`vue-tsc`, ESLint y Quality Gate en SonarCloud). |
| **Criterio de Verificación** | Cero errores en `vue-tsc --noEmit`, ESLint y estado `Passed` en SonarCloud. |

#### `RC-05` — Verificabilidad y Automatización en CI
| Atributo | Especificación |
|---|---|
| **ID** | `RC-05` |
| **Categoría** | Mantenibilidad / Capacidad de Prueba |
| **Prioridad** | Esencial |
| **Especificación** | La lógica de dominio, codec CSV `P6.5-C` y capa de repositorios SQLite deberán estar cubiertas por pruebas automatizadas ejecutadas en GitHub Actions en cada *push*/PR, alcanzando `>= 90 %` de cobertura en `src/core/` y `>= 85 %` en repositorios SQLite. |
| **Criterio de Verificación** | Reporte de cobertura Vitest V8 en CI cumpliendo los umbrales establecidos. |

#### `RC-06` — Eficiencia de Aprendizaje y Consistencia Visual
| Atributo | Especificación |
|---|---|
| **ID** | `RC-06` |
| **Categoría** | Usabilidad / Aprendibilidad |
| **Prioridad** | Deseable |
| **Especificación** | La interfaz conservará la identidad visual y terminología consistente con el ecosistema Lector Pobre (*Taller Urbano Neo-Pop*, iconografía Lucide, formato `$ MXN`) e incluirá una **guía rápida inicial de 8 pasos** en lenguaje cotidiano con navegación no lineal, omitible, re-abrible y desactivable permanentemente desde **Ajustes** mediante dos claves independientes en `IPreferencesAdapter` (`onboarding_seen_version` y `onboarding_disabled`), para que el operador complete su primera venta, corte y exportación CSV sin manual extenso. |
| **Criterio de Verificación** | Suite E2E `ST-09` en `360×800` y `1024×768` (primera apertura automática, salto directo, omisión, reapertura y desactivación inmune a cambios de versión) más sesión UAT cronometrada. |

#### `RC-07` — Aislamiento Visual de Modo Demo
| Atributo | Especificación |
|---|---|
| **ID** | `RC-07` |
| **Categoría** | Usabilidad / Prevención de Confusión |
| **Prioridad** | Deseable |
| **Especificación** | Cuando el Modo Demo esté activo, toda pantalla operativa deberá mostrar un banner superior persistente claramente identificable (*"MODO DEMO — Datos ficticios"*) impidiendo confundir operaciones de prueba con inventario o contabilidad real. |
| **Criterio de Verificación** | Activar Modo Demo y verificar visibilidad del banner en todas las rutas del router (`ST-05`). |

---

## 6. Matriz de Trazabilidad de Requisitos (1 a 1)

| ID | Nombre del Requisito | Dominio de Origen | Actor / Fuente | Prioridad | Método de Verificación Asociado |
|---|---|---|---|---|---|
| `RF-01` | Alta manual individual de productos (`pos_only` por defecto) | Catálogo e Inventario | Operador Único | Esencial | Prueba unitaria/integración (`ProductRepository.create` + kardex `initial_load` + CHECK `sanity_id`) |
| `RF-02` | Edición y ajuste manual con kardex y limpieza de subcategorías | Catálogo e Inventario | Operador Único | Esencial | Prueba integración SQLite (`IT-DB-07`, trigger cambio de categoría + kardex) |
| `RF-03` | Importación CSV (`set` web y ajuste rápido `delta`) | Contrato Web `P6.5-C` | Operador Único | Esencial | Prueba CSV/SQLite (`UT-CSV-01..04`, `UT-CSV-07`, `IT-DB-09`, `IT-DB-12`, `ST-04`) |
| `RF-04` | Exportación CSV `P6.5-C` exclusiva de productos web | Contrato Web `P6.5-C` | Operador Único | Esencial | Prueba dominio/integración (`UT-DOM-06`, `UT-CSV-05`, `IT-DB-09`, `ST-04`) |
| `RF-05` | Indicadores de disponibilidad y alerta de stock bajo | Catálogo e Inventario | Sistema / Operador | Deseable | Prueba BVA (`UT-DOM-05`, `UT-UI-02`) |
| `RF-06` | Buscador difuso y filtrado por categorías/subcategorías `AND` | Operación Bazar | Operador Único | Esencial | Prueba unitaria y E2E (`UT-DOM-07`, `ST-03`, `PT-01a/b`) |
| `RF-07` | Selector visual de artículos con preview de imagen optimizada | Operación Bazar | Operador Único | Esencial | Prueba E2E y UAT (`ST-01`, `ST-02`, `UAT-03`) |
| `RF-08` | Creación de ticket con folio monotónico y fecha/hora | Operación Bazar | Operador Único | Esencial | Prueba integración y UI (`IT-DB-04`, `IT-DB-08` no reutilización de folio, `ST-01`) |
| `RF-09` | Operación simultánea de múltiples tickets en borrador | Operación Bazar | Operador Único | Esencial | Prueba multi-ticket con `v_variant_available_stock` (`IT-DB-04`, `ST-01`) |
| `RF-10` | Adición individual o en lote validada contra stock | Operación Bazar | Operador Único | Esencial | Prueba BVA (`UT-DOM-04`, `ST-01`) |
| `RF-11` | Eliminación individual y vaciado total de ticket no confirmado | Operación Bazar | Operador Único | Esencial | Prueba store/integración (`UT-UI-01`, `TICKET_NOT_EDITABLE` tras confirmar) |
| `RF-12` | Rescate de precios web, validación de `ticket_discounts` y congelamiento | Control Financiero | Sistema | Esencial | Prueba integración (`v_ticket_totals` en vivo + `INVALID_AMOUNT` + snapshots en `ticket_items` y `ticket_discounts`) |
| `RF-13` | Confirmación de ticket (`cash`, `transfer`, `terminal` con comisión configurable) | Operación Bazar | Operador Único | Esencial | Prueba ACID (`IT-DB-04`, `IT-DB-05`, `IT-DB-15`, `EMPTY_TICKET`, `UAT-01`) |
| `RF-14` | Cancelación de ticket con decisión de recuperar o no stock | Operación Bazar | Operador Único | Esencial | Prueba integración (`IT-DB-06`: `restoreStock = true` vs `false`) |
| `RF-15` | Exclusión de impresión física de tickets | Operación Bazar | Sistema | Esencial | Inspección de arquitectura y dependencias |
| `RF-16` | Exportación de ticket digital a PDF sencillo con fecha/hora | Operación Bazar | Operador Único | Deseable | Prueba de generación PDF y UAT (`UT-DOM-08`, `UAT-06`) |
| `RF-17` | Historial de tickets de la sesión activa | Operación Bazar | Operador Único | Esencial | Prueba integración y E2E (`IT-DB-08`, `ST-05`) |
| `RF-18` | Corte y cambio de sesión con limpieza del tablero activo y arqueo | Control Financiero | Operador Único | Esencial | Prueba integración corte de sesión (`IT-DB-08`, `IT-DB-15`) |
| `RF-19` | Balance final excluyendo Transferencia, Terminal y fondo de venta física | Control Financiero | Sistema / Operador | Esencial | Prueba de balance en corte (`cash` vs `transfer` vs `terminal` + `physical_cash_gross_cents` + `expected_physical_cash_cents`) |
| `RF-20` | Ingreso bruto, utilidad bruta y ganancia neta en corte | Control Financiero | Sistema | Esencial | Prueba unitaria/integración (`UT-DOM-02`, `UT-DOM-03`, `UT-DOM-11`, `IT-DB-08`, `IT-DB-15`) |
| `RF-21` | Salvaguarda de sesiones anteriores por mínimo 2 meses (ISO-8601 UTC) | Memoria Archivada | Sistema | Esencial | Prueba integración (`retention_expires_at = closed_at + 60 días` ISO UTC) |
| `RF-22` | Consulta detallada de tickets de sesiones archivadas | Memoria Archivada | Operador Único | Esencial | Prueba integración de lectura en `work_sessions` cerradas (`ST-06`) |
| `RF-23` | Borrado manual controlado (doble confirmación < 60 días) y compactación | Memoria Archivada | Operador Único | Esencial | Prueba integración (`DELETE work_sessions` + `incremental_vacuum` + stock intacto) |
| `RF-24` | Respaldo completo de base de datos con un solo botón | Resiliencia Offline | Operador Único | Esencial | Prueba checkpoint WAL + exportación `.db` (`IT-DB-11`, `UAT-08`) |
| `RF-25` | Restauración validada desde archivo de respaldo | Resiliencia Offline | Operador Único | Deseable | Prueba integración (`PRAGMA integrity_check`, `BACKUP_CORRUPTED`) |
| `RF-26` | Modo Demo aislado para portafolio público | Portafolio y Privacidad | Operador / Evaluador | Deseable | Prueba aislamiento (`IT-DB-10`, `ST-05`, `UAT-08`) |
| `RF-27` | Acceso local inmediato sin roles ni inicio de sesión | Operación Bazar | Operador Único | Esencial | Inspección de arranque y `ST-01` |
| `RF-28` | Notas cronológicas de entrada de mercancía con PDF sencillo | Entradas e Inventario | Operador Único | Esencial | Prueba integración (`IT-DB-12`), PDF (`UT-DOM-10`) y E2E (`ST-07`) |
| `RF-29` | Catálogo de terceros, envíos/devoluciones (consignación y firme) y remisión PDF | Puntos de Venta Terceros | Operador Único | Esencial | Prueba integración (`IT-DB-13`), PDF (`UT-DOM-10`), `ST-07` y `UAT-09` |
| `RF-30` | Saldo en consignación (`v_partner_consignment_stock`), liquidación y pago firme | Control Financiero Aliados | Operador / Sistema | Esencial | Prueba dominio/integración (`UT-DOM-09`, `IT-DB-13`) y E2E (`ST-07`) |
| `RF-31` | Reporte cronológico independiente de entradas y terceros fuera de cortes | Reportes Inventario | Operador Único | Esencial | Prueba integración/aislamiento (`IT-DB-12`, `IT-DB-13`) y E2E (`ST-07`) |
| `RF-32` | Catálogo local de promociones y ofertas configurables | Promociones y Descuentos | Operador Único | Esencial | Prueba dominio/integración (`INVALID_PROMOTION_RULE`, `IT-DB-14`) |
| `RF-33` | Evaluación automática de ofertas y descuentos táctiles de la casa/cortesías | Promociones y Descuentos | Sistema / Operador | Esencial | Prueba dominio/UI/E2E (`UT-PROMO-01..06`, `IT-DB-14`, `ST-08`) |
| `RF-34` | Trazabilidad congelada de descuentos en ticket, PDF y corte (`total_discount_cents`) | Control Financiero | Sistema | Esencial | Prueba integración/PDF (`UT-DOM-08`, `IT-DB-14`, `ST-08`) |
| `RF-35` | Configuración variable de comisiones (`% + cuota fija + IVA`) con snapshot | Configuración Financiera | Operador Único | Esencial | Prueba unitaria/integración (`UT-DOM-11`, `IT-DB-15`) |
| `RF-36` | Asistentes offline de cobro en caja (cambio, QR transferencia y copiar monto) | Operación Bazar | Operador Único | Esencial | Prueba unitaria/UI y UAT (`UT-DOM-11`, `UT-UI-04`, `UAT-10`) |
| `RF-37` | Fondo inicial de caja (`opening_cash_float_cents`) y arqueo al corte | Control Financiero | Operador Único | Esencial | Prueba integración y UAT (`IT-DB-15`, `UAT-10`) |
| `RF-38` | Pago mixto (*Split Payment*) por tramos en `ticket_payments` | Operación Bazar | Operador Único | Esencial | Prueba unitaria/integración/E2E (`UT-DOM-11`, `UT-UI-04`, `IT-DB-15`, `ST-08`, `UAT-10`) |
| `RF-39` | Exportación de reporte PDF de inventario completo (`web_sync` + `pos_only`) | Catálogo e Inventario | Operador Único | Deseable | Prueba unitaria PDF (`UT-DOM-12`), UI Inventario y UAT (`ST-07`, `UAT-09`) |
| `RNF-01` | Operación 100 % Offline-First real | Resiliencia Offline | Sistema | Esencial | Prueba UAT en Modo Avión real (`UAT-03`) |
| `RNF-02` | Optimización de consumo de memoria RAM (`<= 150 MB`) | Desempeño y Recursos | Sistema | Esencial | Perfilado de memoria con `2,000` productos |
| `RNF-03` | Optimización de almacenamiento (`auto_vacuum` incremental, sin BLOBs, caché offline `<= 240 px` con fallback) | Desempeño y Recursos | Sistema | Esencial | Inspección DDL 3FN, tamaño miniaturas (`< 30 KB`), `ST-04` (descarga manual) y liberación tras purga |
| `RNF-04` | Desempeño local instantáneo (`< 100 ms` / `< 50 ms`) | Desempeño y Recursos | Sistema | Esencial | Benchmark automatizado en Vitest (`PT-01a..d`) |
| `RNF-05` | Seguridad local, saneamiento y privacidad en repo público | Seguridad y Privacidad | Sistema | Esencial | `gitleaks`, `pnpm audit`, `SEC-01..SEC-07` |
| `RNF-06` | Precisión monetaria en centavos MXN y atomicidad ACID | Control Financiero | Sistema | Esencial | `UT-DOM-01..03`, `IT-DB-04`, `IT-DB-05` |
| `RNF-07` | Integridad relacional en 3FN (3 triggers) y migraciones seguras | Catálogo e Inventario | Sistema | Esencial | `IT-DB-01`, `IT-DB-02`, `IT-DB-03`, `UAT-07` |
| `RNF-08` | Interoperabilidad estricta con contrato CSV `P6.5-C` | Contrato Web `P6.5-C` | Sistemas Integrados | Esencial | `UT-CSV-01..07`, `IT-DB-09`, `IT-DB-12` |
| `RNF-09` | Tolerancia a cierres abruptos y persistencia de borradores | Resiliencia Offline | Sistema | Esencial | Prueba de reapertura tras cierre con borradores persistidos (`IT-DB-04`, `UAT-05`) |
| `RNF-10` | Desacoplamiento hexagonal para Fase 2 PC (Tauri v2) | Escalabilidad | Equipo Ingeniería | Deseable | Regla ESLint `no-restricted-imports` en CI (`SEC-06`) |
| `RC-01` | Usabilidad, ergonomía táctil e IHC multi-dispositivo | Usabilidad / IHC | Operador Único | Esencial | `ST-01`, `ST-02`, `UAT-01`, `UAT-02` |
| `RC-02` | Accesibilidad visual y codificación multimodal (WCAG 2.2 AA) | Usabilidad / IHC | Operador Único | Esencial | `UT-UI-02` e inspección de contraste |
| `RC-03` | Retroalimentación háptica y prevención de errores humanos | Usabilidad / IHC | Operador Único | Deseable | `UAT-04`, pruebas de diálogos de confirmación |
| `RC-04` | Mantenibilidad, tipado estricto y modularidad | Calidad de Ingeniería | Equipo Ingeniería | Esencial | `vue-tsc`, ESLint y SonarCloud en CI |
| `RC-05` | Verificabilidad y cobertura automatizada en CI | Calidad de Ingeniería | Equipo Ingeniería | Esencial | Pipeline GitHub Actions + Vitest V8 Coverage |
| `RC-06` | Eficiencia de aprendizaje, consistencia visual y guía rápida de 8 pasos | Usabilidad / IHC | Operador Único | Deseable | `ST-09`, unitarias de guía rápida y sesión UAT cronometrada |
| `RC-07` | Aislamiento visual permanente en Modo Demo | Portafolio y Privacidad | Evaluador / Operador | Deseable | `UT-UI-03`, `ST-05` |
