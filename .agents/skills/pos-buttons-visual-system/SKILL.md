---
name: pos-buttons-visual-system
description: >-
  Sistema visual estandarizado de botones, contraste WCAG AA Claro/Oscuro, consistencia de radios
  (8 px en controles vs 12/16 px en contenedores), disciplina de iconos, toasts breves y voz
  gramatical única (infinitivo + impersonal) para lectorpobre-pos. Complementa y detalla
  pos-ui-ux-quality con prioridad absoluta sobre unslop. Usar siempre al crear, modificar o
  revisar botones, modales de confirmación, formularios, barras de acción y copy de interfaz.
---

# Skill `pos-buttons-visual-system` — Sistema Visual de Botones, Copy y Jerarquía (`lectorpobre-pos`)

Esta skill estandariza el diseño, comportamiento, contraste y redacción de todos los botones, controles interactivos, modales de confirmación y notificaciones in-app en `lectorpobre-pos`.

> **Jerarquía de precedencia:** Esta skill complementa y detalla [`.agents/skills/pos-ui-ux-quality/SKILL.md`](../pos-ui-ux-quality/SKILL.md) (**prioridad 1**) y tiene precedencia total sobre [`.agents/skills/unslop/SKILL.md`](../unslop/SKILL.md) (**prioridad 2**).

---

## 1. Jerarquía Oficial de 6 Variantes (`TouchButton.vue`)

Todos los botones de acción deben utilizar `<TouchButton>` (`src/shared/components/TouchButton.vue`) con el tamaño mínimo táctil de `48×48 px` (`min-h-touch min-w-touch`; `56 px` `min-h-cta` en `cta`). Para botones de solo icono (`Trash2` en filas, tarjetas o descuentos), usar **siempre** `<TouchButton variant="danger-subtle" icon-only>` (`px-0 py-0`, `48×48 px`) — **prohibido** duplicar clases crudas de `<button>` o bajar a `32×32 px`.

- **Botones cortos en tarjetas estrechas (`360 px`):** usar texto conciso (`"Mostrar datos"` + icono `QrCode`, nunca `"Mostrar datos / QR"`) con `shrink-0 whitespace-nowrap` para evitar saltos en dos líneas.
- **Estado seleccionado unificado en toggles/chips/pestañas:** `border-2 border-brand-primary bg-brand-primary/15 font-bold text-ink` (evitando mezclar bordes de `1 px` con `2 px`).
- **Botones utilitarios del encabezado (`AppShellLayout.vue`):** igualar `Menu` (horizontal/tableta) y conmutador de tema (`Sun`/`Moon`) con `border-[1.5px] border-neopop-outline shadow-hard-sm`.

| Variante | Estilo Visual | Contraste Verificado (WCAG AA `>= 4.5:1`) | Uso Permitido |
|---|---|---|---|
| **`cta`** | Rosa Mexicano sólido (`bg-brand-cta`), `border-2 border-neopop-outline`, `font-display font-bold` y `shadow-hard-sm` (`1.5px 1.5px`), altura `>= 56 px`. | Claro `#e4007c` + blanco (`4.66:1`) · Oscuro `#d61f69` + blanco (`4.93:1`). | **Exclusivo** para la acción protagonista de la pantalla (`Cobrar`, `Cobrar $X`, `Realizar corte`). Máximo **1 por vista**. |
| **`primary`** | Azul Maya sólido (`bg-brand-primary`), `border-[1.5px] border-neopop-outline`, `font-display font-bold` y `shadow-hard-sm` (`1.5px 1.5px`). | Claro `#0073a8` + blanco (`5.29:1`) · Oscuro `#22a7e0` + `#020617` (`7.37:1` AAA). | Acción afirmativa principal de creación o guardado (`+ Nuevo ticket` / `+ Nuevo`, `Crear ticket`, `Guardar`, `Aplicar cambios`). La pestaña activa adyacente usa tinte (`bg-brand-primary/15`) + `border-2 border-brand-primary` para evitar ambigüedad. |
| **`secondary`** | Superficie elevada (`bg-surface-elevated`) + borde **continuo** (`border-border-subtle`). **Prohibido `border-dashed` en botones.** | Texto `text-ink` sobre `bg-surface-elevated` (`>= 12:1`). | Acciones neutras y alternativas (`Cancelar`, `Limpiar filtros`, `Ver todos`). |
| **`danger`** | Rojo sólido (`bg-status-danger-bg`), `border-[1.5px] border-neopop-outline`, `font-display font-bold` y `shadow-hard-sm` (`1.5px 1.5px`). | Claro `#b91c1c` + blanco (`6.47:1`) · Oscuro `#dc2626` + blanco (`4.83:1`). | **Exclusivo** para el botón final irreversible dentro de `ConfirmModal` (`Eliminar`, `Vaciar`, `Purgar`, `Restaurar`). |
| **`danger-subtle`** | Tinte rojo (`bg-status-danger/10`, `/12` en oscuro), `border-[1.5px] border-status-danger`, `font-display font-bold`, `text-status-danger` y `shadow-hard-danger` (`1.5px 1.5px`, hundimiento `1px` al presionar). | Claro `#b91c1c` (`5.45:1`) · Oscuro `#fca5a5` sobre `/12` (`6.99:1`; `8.83:1` sobre `#181e26`). | Disparadores destructivos que **abren confirmación** (`Eliminar` en cabecera, `Vaciar ticket`, botón `Trash2` en filas compactas). |
| **`ghost`** | Fondo transparente con hover `bg-surface-input`. | `text-ink` / `text-ink-muted` con foco visible `outline-brand-primary`. | Controles auxiliares discretos (`CloseButton`, acciones de barra superior). |

- **Sombra Neo-Pop invertida atenuada en Modo Oscuro:** usar contorno `--color-neopop-outline: 148 163 184` (`#94a3b8`) y sombra `--shadow-hard-sm: 1.5px 1.5px 0px rgb(226 232 240 / 0.5)` (`--shadow-hard-danger: 1.5px 1.5px 0px rgb(252 165 165 / 0.55)`). **Nunca** usar blanco puro `#ffffff` al `100 %` para evitar halación en jornadas largas de POS.
- **Estado deshabilitado plano (`disabled:shadow-none`):** todo botón Neo-Pop con relieve (`TouchButton` y botones icono `Trash2`) pierde la sombra al deshabilitarse (`Cobrar $0.00`) para destacar visualmente cuando se vuelve interactivo.
- **Conmutador de tema (`AppShellLayout.vue`):** estilo Neo-Pop (`rounded-lg`, `border-[1.5px] border-neopop-outline`, `shadow-hard-sm`) con icono `Sun` ámbar (`text-status-warn`, hover `rotate-45`) en Modo Oscuro y `Moon` tinta (`-rotate-12`, hover `rotate-0`) en Modo Claro.
- **Prohibido `transition-all`:** animar solo `background-color,border-color,color,transform,box-shadow` (`duration-100 ease-pos`).
- **Prohibido** colocar un botón `danger` sólido directamente en la vista principal sin confirmación previa (`RC-03`).

---

## 2. Consistencia Geométrica de Radios

Mantener jerarquía predecible y radios anidados coherentes (`inner = outer - padding`):

- **`rounded-lg` (`8 px`):** todos los botones (`TouchButton`, `CloseButton`, `QuantityStepper`, `Trash2`), pestañas/chips de filtro, `<input>` y cajas de alerta internas.
- **`rounded-xl` (`12 px`):** tarjetas interiores de producto, renglones de ticket y contenedores de segundo nivel.
- **`rounded-2xl` (`16 px`):** contenedores principales, tarjetas de estado vacío, modales y *Bottom/Side Sheets*.

---

## 3. Voz Gramatical Única y Redacción de Controles (IHC / Material 3 / Apple HIG)

Sostener **una sola voz gramatical** en toda la aplicación (cero mezcla de imperativo, tuteo e infinitivo):

1. **Acciones, botones y preguntas de modal — 100 % infinitivo:**
   - Formato: **`Verbo + objeto`**, *Sentence case*, máximo **`3` palabras**, sin punto final, sin separador `·` entre verbo e importe (`Cobrar $110.00`, nunca `Confirmar venta · $110.00`) y sin exclamaciones.
   - **Prohibido** `"Aceptar"` u `"OK"` genéricos. Usar pares explícitos: `Cancelar` / `Eliminar`, `Cancelar` / `Vaciar`, `Cancelar` / `Crear ticket`, `Cancelar` / `Confirmar corte`.
   - **Etiquetas cortas y comprensibles para el operador (sin jerga interna):** usar `Cortes` (en lugar de `Sesiones`), `Realizar corte` (en lugar de `Cerrar sesión y hacer corte`), `Tienda` (en UI para `workshop`, en lugar de `Taller`) y `Confirmar compra` (en lugar de `Compra en firme`). Reutilizar exactamente **`shortLabel`** entre *Bottom Tab Bar*, *Navigation Rail* y `AppNavDrawer`.
   - Preguntas de modal directas en infinitivo:
     - Referencia personalizada: `¿Eliminar el ticket "Mesa 2"?`, `¿Vaciar el ticket "Mesa 2"?`.
     - Folio automático: `¿Eliminar el Ticket #9?`, `¿Vaciar el Ticket #9?` (evitar redundancia *"el ticket Ticket #9"*).
2. **Subtítulos, ayudas, estados vacíos y mensajes de error — 100 % impersonal/descriptivo:**
   - Usar frases breves y neutras (`Ticket vacío`, `Sin artículos agregados`, `Borradores activos de la sesión`, `Variantes disponibles`, `Es necesario agregar al menos un artículo antes de confirmar la venta`).
   - **Prohibido** imperativos (`Toca`, `Elige`, `Revisa`, `Confirma`, `Agrega`, `Verifica`) y tuteo (`¿Deseas...?`, `que ya no necesites`).

---

## 4. Disciplina de Iconos y Cierre Estandarizado

- **No duplicar icono + texto redundante** en acciones destructivas amplias: usar solo texto `"Eliminar"` o `"Vaciar ticket"` en cabeceras/pies de panel.
- **Solo icono con `aria-label` explícito** en filas compactas repetitivas (ej. `Trash2` en listas de tickets o renglones).
- **`CloseButton` (`X`)** significa **siempre y únicamente** *cerrar panel/diálogo/notificación/limpiar búsqueda* (`<CloseButton label="Limpiar búsqueda" icon-size="sm" />`); nunca se usa para borrar datos.
- **Cero doble tacha (`×`) en buscadores (`input[type="search"]`):** suprimir siempre los pseudoelementos nativos `::-webkit-search-cancel-button` / `::-webkit-search-decoration` en `src/assets/css/main.css` y renderizar únicamente `<CloseButton>` para evitar la duplicación con el icono nativo azul de Android WebView / Chromium.
- **Cero emojis Unicode** en botones, badges o toasts: exclusivamente iconos de `@lucide/vue`.

---

## 5. Sheet vs Dialog, Modales Limpios, Doble Verificación y Toasts Breves

- **Separación estricta *Sheet* vs *Dialog centrado* (Material Design 3 / Apple HIG):**
  - **Sheet (`placement="auto"` / `z-40`):** exclusivo para listas, selectores y paneles con scroll (`TicketsListSheet`, `ActiveTicketPane`, `VariantQuickPickerModal`, `CheckoutSheet`, formularios largos).
  - **Dialog centrado (`placement="center"` / `z-50`, altura ajustada al contenido, sin manija de arrastre):** obligatorio para todas las confirmaciones (`ConfirmModal`, `max-width="sm"`) y micro-formularios de 1 campo (`CreateTicketModal`, `max-width="md"`). **Prohibido** apilar una *Bottom Sheet* sobre otra *Bottom Sheet* o renderizar una confirmación breve dentro de un *Side Sheet* `h-dvh`.
- **Sin cuerpo de relleno en `ConfirmModal`:** el prop `message` es opcional. Si un borrador está vacío, omitir el mensaje y ocultar el cuerpo (`hideBody`) mostrando únicamente la pregunta y los botones `Cancelar` / `Eliminar`. Cuando existan piezas reservadas, mostrar una sola línea cuantificada (`Se liberará 1 pieza reservada.` / `Se liberarán N piezas reservadas.`).
- **Confirmación simple vs doble verificación (`requireDoubleConfirm`):**
  - **Confirmación simple:** eliminar/vaciar borradores (`draft`).
  - **Doble verificación obligatoria (`requireDoubleConfirm`):**
    1. Purgar sesiones archivadas dentro de la ventana de retención de `60` días (`RF-23`).
    2. Cancelar un ticket confirmado (obligando además a elegir explícitamente si se devuelve el stock o no, `RF-14`).
    3. Restaurar un respaldo `.db` sobre la base productiva (`RF-25`).
- **Pulsación sostenida de `2 s` exclusiva para cobro final (`HoldConfirmButton.vue`):** el botón **`"Cobrar $X"`** (sin puntito `·`) dentro de `CheckoutSheet.vue` exige mantener presionado **2 segundos** mostrando barra de progreso de **amarillo → verde** hasta emitir el toast `"Venta registrada"` (prevención explícita de cobros por dedazo accidental en caja). En acciones sobre borradores se mantiene confirmación por modal simple (`ConfirmModal`) y en purga/cancelación/restauración doble confirmación (`requireDoubleConfirm`).
- **Toasts in-app discretos y semánticos (`2200`–`2400 ms`):** ubicar `ToastRegion` en la **zona superior** (`top-[calc(0.625rem+var(--app-safe-top))]`, `z-[60]`), compacto (`w-auto max-w-[min(21rem,calc(100vw-2rem))]`), con **tinte semántico opaco** (`bg-toast-ok` verde éxito, `bg-toast-danger` rojo error, `bg-toast-warn` ámbar, `bg-toast-info` azul) y ajuste de línea (`break-words`, cero `truncate`).
- **Separación de catálogos de mensajes (`src/shared/utils/`):**
  - `errorMessages.ts`: los 19 códigos de dominio `AppErrorCode` y `getUserErrorMessage()`.
  - `validationMessages.ts`: mensajes de validación inline específicos por campo (auto-ocultados tras `4.5 s` o al editar; si faltan múltiples campos obligatorios, listarlos juntos y resaltar cada control con `border-2 border-status-danger` + `aria-invalid="true"`).
  - `toastMessages.ts`: confirmaciones operativas breves in-app (`TOAST_MESSAGES`, `TOAST_DURATION_SHORT_MS`) para toda acción significativa (ticket vaciado, artículo quitado, descuento/promo/cortesía aplicada o quitada, promoción activada/desactivada, PDF generado, fallo al copiar, objetivo de combo agregado/quitado).
- **`StockBadge.vue` en español interno sin iconos:** mostrar exclusivamente texto legible (`text-sm font-bold tabular-nums`) con color contrastado: **`N disponibles`** / **`1 disponible`** (verde en `available`, ámbar en `low_stock`) y **`Agotado`** (rojo).
- **Plantilla legal de comprobantes PDF (`pdfPrimitives.ts`, `ticketPdfBuilder.ts`):** encabezado **`"Lector Pobre - Taller de Arte"`**, pie **`"Comprobante informativo sin efectos fiscales"`** y leyenda final no-CFDI en tickets (`"Este comprobante se emite únicamente como referencia y no constituye una factura electrónica (CFDI) conforme al Código Fiscal de la Federación."`).

---

## 6. Controles de Formulario Propios Neo-Pop (Cero `<select>` / `<input type="date">` / checkboxes genéricos)

Para mantener coherencia visual entre Android, tabletas XPPen y Web (Subfases `3.8`–`3.12`):

- **`TouchSelect.vue`** en lugar de `<select>` nativo: botón disparador `>= 48 px` que abre diálogo centrado (`BottomSheet placement="center" max-width="sm"`) con opciones táctiles, marca activa, prop `invalid`, `searchText` enriquecido (SKU, keywords, atributos) y **búsqueda difusa (`textNormalizer.ts`)** siempre activa en selectores de entidades (`:searchable="true"`).
- **Bloqueo de scroll de fondo (`useBodyScrollLock.ts`):** todo `BottomSheet` y `AppNavDrawer` debe bloquear `html`/`body` con conteo de referencias y `flush: 'sync'` para evitar fuga de scroll en overlays y modales anidados.
- **Copy claro de alcance en promociones:** usar **`"Todo el ticket"`** (nunca `"Todo el catálogo"`) para el alcance `all`, y **no** ofrecer alcance global en **`Paquete precio fijo`** (`bundle_price`).
- **`TouchSwitch.vue`** en lugar de `<input type="checkbox">` plano: basado en `<input type="checkbox" class="sr-only peer" />` (`Web:S6819` limpio), fila táctil completa `>= 48 px`, soporte `tone="primary" | "danger"`.
- **`DateRangePicker.vue`** en lugar de `<input type="date">` nativo: calendario táctil en diálogo centrado con encabezados de 2 letras (`Lu Ma Mi Ju Vi Sá Do`), día de hoy destacado, días pasados deshabilitados por defecto, banda de rango, resumen humano (`"5 días · 21 dic – 25 dic"`) y botón contextual en infinitivo (`"Aplicar 1 día"`, `"Aplicar N días"`, `"Mantener sin límite"`).
- **`BottomSheet placement="form"`** para formularios y hojas operativas largas: *Bottom Sheet* en celular vertical (`360×800`), *Side Sheet* derecho en celular horizontal (`800×360`) y diálogo centrado en tableta vertical/horizontal (`>= 768×501`) para evitar espacio blanco muerto.

---

## 7. Checklist Rápido Antes de Entregar UI

- [ ] Todos los botones usan `<TouchButton>` (o estilo equivalente con `rounded-lg` y `>= 48×48 px`; `cta >= 56 px`).
- [ ] Ningún botón usa `border-dashed`.
- [ ] Selectores, interruptores y rangos de fecha usan `TouchSelect`, `TouchSwitch` y `DateRangePicker` (cero controles genéricos nativos).
- [ ] Contraste `>= 4.5:1` verificado tanto en `:root` (Claro) como en `html.dark` (Oscuro), especialmente `cta` y `danger`.
- [ ] `variant="danger"` sólido aparece únicamente en la confirmación final dentro de `ConfirmModal`.
- [ ] Cero imperativos/tuteo en toda la vista; acciones/preguntas en infinitivo y ayudas/errores impersonales.
- [ ] `ConfirmModal` sin mensaje de relleno cuando el borrador está vacío.
- [ ] Buscadores `input[type="search"]` usan `<CloseButton>` sin doble `×` nativa en Android WebView.
- [ ] Botones `Trash2` usan `<TouchButton variant="danger-subtle" icon-only>` (`48×48 px`) y botones cortos en tarjetas llevan `whitespace-nowrap`.
- [ ] Modales y viñetas bloquean scroll de fondo (`useBodyScrollLock`) y validan señalando cada campo faltante/inválido con `border-status-danger` + `aria-invalid`.
- [ ] Límites de texto en inputs cortos acompañados de contador `tabular-nums` responsivo (`ej. 0 / 24`).

---

## 8. Lecciones Aprendidas Anti-Regresión (UI/UX, Formularios y SonarQube)

Reglas destiladas de las correcciones de campo en las subfases `3.8` y `3.9` para evitar repetir fallos en `3.10`–`3.12`:

1. **Cero destello blanco por `:disabled` global en mutaciones rápidas:** nunca deshabilitar visualmente botones hermanos (`QuantityStepper`, `Nuevo`, `Eliminar`, `Activar/Desactivar` de otras tarjetas) mientras corre una actualización rápida. Usar guardas internas de reentrancia en el store/handlers o un identificador puntual por tarjeta (`togglingId` / `loadingDetailId`).
2. **Cero salto o parpadeo al filtrar listas/historiales:** mostrar `"Cargando..."` solo en la carga inicial (`hasLoadedOnce`), descartar respuestas fuera de orden (`activeRequestId`) y reservar una altura mínima estable (`min-h-44`) al alternar entre resultados y estado vacío.
3. **Claridad monetaria, valores iniciales realistas y errores de rango específicos:**
   - Mostrar sufijo explícito **`MXN`** en todos los campos y resúmenes monetarios (`$XX.XX MXN`).
   - Iniciar vacíos (`''` con `placeholder="0.00"`) los campos numéricos obligatorios donde `0` no es un valor real habitual (ej. costo de producción).
   - Diferenciar siempre formato inválido frente a límite máximo excedido (`99,999 piezas`, `0–100 %`).
4. **Acciones contextuales y cero controles duplicados:** mostrar en el encabezado únicamente el CTA de la pestaña activa y no repetir `Limpiar filtros` ni botones primarios tanto en la barra superior como en el estado vacío.
5. **Confirmación en 2 pasos para acciones sensibles o irreversibles:** exigir confirmación explícita (modal centrado `ConfirmModal`, confirmación inline o diálogo de selección de método de cobro) al marcar compras pagadas, registrar liquidaciones o eliminar registros.
6. **Imágenes locales sin bloqueo lazy en WebView:** en `CachedThumbnail.vue`, usar `:key="normalizedSrc"` sin `loading="lazy"` (con `decoding="async"`) para reflejar cambios de imagen de inmediato dentro de `<dialog>`/`BottomSheet` animados.
7. **Alta cohesión, bajo acoplamiento e higiene SonarQube:**
   - Elevar helpers sin estado fuera de `defineStore` (`typescript:S7721`).
   - Mantener complejidad cognitiva `<= 15` (`typescript:S3776`) extrayendo validadores puros.
   - Reutilizar utilidades comunes desde `src/shared/utils/` (fechas UTC, nombres seguros de archivo PDF) para sostener duplicación `< 1 %` (CPD) y cero imports cruzados entre módulos de `src/modules/`.
8. **Feedback visual silencioso en selección múltiple rápida (`VisualCatalogPicker`):** al agregar productos desde POS, Entradas o Remisiones, resaltar la tarjeta con pulso verde (`border-status-ok bg-status-ok/15`) y badge numérico de cantidad agregada (`selectedQuantityByVariantId`) en lugar de emitir un toast por cada clic (evita saturar la pantalla al agregar múltiples piezas seguidas).
9. **Contadores de caracteres estandarizados (`CharCounter.vue`):** todo campo con `maxlength` debe usar `<CharCounter :current :max />` con progresión de color gris (`< 80 %`), ámbar (`>= 80 %`) y rojo (`100 %`). Prohibido renderizar contadores estáticos manuales.
10. **Paginación discreta y selector embebido (`usePagination`, `PaginationBar.vue`, `VisualCatalogPicker embedded`):** en **todos** los listados largos —formularios de múltiples renglones (`PartnerSettlementSheet`, `PartnerReturnSheet`, resúmenes de `PartnerDispatchSheet`/`InventoryEntrySheet`), fichas de detalle (`PartnerConsignmentBalanceCard`) y reportes cronológicos— usar `usePagination` + `PaginationBar` (visible solo si `totalPages > 1`), preservando valores capturados por llave (`id`/`variantId`) entre páginas, mostrando el total acumulado visible en el encabezado y saltando a la última página al añadir un renglón. En modales de 2 columnas usar `VisualCatalogPicker` con `:embedded="true"` (máx. `2` columnas + `TouchSelect` de categorías) y `min-w-0` en cada columna grid.
11. **Eliminación crítica en 2 pasos + pulsación sostenida (`HoldConfirmButton variant="danger"`):** al borrar entidades padre (ej. productos en inventario), abrir diálogo centrado con `HoldConfirmButton variant="danger"` (`2 s`), aplicando borrado físico si no hay historial o desactivación lógica automática si existe historial operativo SQLite.
12. **Lenguaje cotidiano en infinitivo y aclaraciones contables:** evitar jerga comercial opaca (usar `"Confirmar compra"` en lugar de `"Compra en firme"`), incluir un aviso breve explicando el efecto en caja/stock dentro de modales contables como liquidaciones de consignación, y soportar ambas modalidades de comisión (`Descontar del precio` vs `Recargo del aliado`).
13. **Prevención de fatiga de alertas en cortes (`draft` vacíos vs con artículos):** contar y alertar **únicamente** borradores `'draft'` con `items.length > 0` (mostrando además cuántas piezas reservadas se liberarán). Los borradores vacíos creados automáticamente para la fila se descartan en silencio al cerrar la jornada.
14. **Claridad en modales de doble contexto (actual vs siguiente):** cuando un modal cierra un ciclo y abre el siguiente (ej. `CloseSessionCutModal`), separar explícitamente los totales vigentes arriba (**`Fondo inicial actual`** + **`Efectivo esperado`** + ingreso y ganancia neta) de los campos de apertura abajo (**`Fondo inicial siguiente ($ MXN)`** con ayuda breve `Opcional · se puede editar después`).
15. **Estado activo por defecto coherente en calculadora de efectivo:** iniciar **`Exacto`** iluminado (`aria-pressed="true"`) con texto `Pago exacto · Cambio: $0.00` cuando el campo está vacío; cambiar el resaltado al tocar una denominación o escribir manualmente, sincronizar `dueCents` si cambia en Pago Mixto y regresar a `Exacto` al borrar el campo.
16. **Etiquetas de navegación y límites realistas de texto:** compartir `shortLabel` en *Bottom Tab Bar*, *Navigation Rail* y `AppNavDrawer` (`Ventas`, `Catálogo`, `Promos`, `Aliados`, `Cortes`, `Archivos`, `Ajustes`). Ajustar `maxlength` al uso real de pantalla (ej. `48` caracteres para nombres de sesión) siempre acompañado de `<CharCounter />`.
17. **Reutilización de composables compartidos (`CPD < 1 %`):** extraer patrones repetidos entre módulos hacia `src/shared/composables/` — ej. **`useMasterDetailOverlay`** para *Maestro ↔ Detalle* + botón Atrás Android y **`useTransientFormError`** para errores temporales de formulario — antes de duplicar lógica entre vistas.
