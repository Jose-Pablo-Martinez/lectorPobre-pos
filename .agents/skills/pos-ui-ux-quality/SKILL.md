---
name: pos-ui-ux-quality
description: >-
  Guía y auditoría especializada de diseño e implementación UI/UX Mobile-First y Tabletas
  para lectorpobre-pos (smartphones Android 360×800 px y tabletas XPPen Magic Drawing/Note Pad
  768–1279 px). Aplica Material Design 3 Adaptive Layouts, patrones POS de alta velocidad
  (Square POS / Shopify POS), Ley de Fitts y Zona del Pulgar (>= 48×48 px / CTA >= 56 px),
  cifras tabulares (tabular-nums), selector visual dedicado (RF-07), multi-ticket/variantes
  en <= 3 toques, UX offline-first sin bloqueos, Modo Demo (RC-07), hápticos (RC-03), WCAG 2.2 AA,
  safe areas Android y cero emojis. Usar siempre al diseñar, crear, modificar o auditar vistas,
  componentes Vue, Bottom Sheets, rieles o estilos Tailwind/CSS.
---

# Skill `pos-ui-ux-quality` — Diseño e Implementación UI/UX Mobile-First & Tabletas (`lectorpobre-pos`)

Aplica esta guía obligatoria al diseñar, crear, modificar o auditar módulos (`src/modules/`), componentes compartidos (`src/shared/components/`), layouts adaptativos o estilos (`tailwind.config.*`, `src/assets/css/`).

> **Jerarquía de skills UI (Precedencia absoluta):** Esta skill (`pos-ui-ux-quality`), complementada por [`.agents/skills/pos-buttons-visual-system/SKILL.md`](../pos-buttons-visual-system/SKILL.md), y la identidad oficial de `lectorPobre` tienen **prioridad total** sobre [`.agents/skills/unslop/SKILL.md`](../unslop/SKILL.md). Usa `unslop` únicamente como pasada complementaria *Polish / Redline* (ritmo de `4 px`, radios anidados, *quiet chrome*, copy sin relleno y cero decoración gratuita) sin relajar jamás objetivos `>= 48×48 px` (`56 px` CTA), contraste exterior `>= 4.5:1` / bordes `>= 3:1` ni los layouts MD3 del POS.

---

## 1. Identidad Visual, Tipografía Numérica y Tokens (`RC-02`, `RC-06`)

- **Dominio:** punto de venta e inventario offline-first para **Lector Pobre**, estudio independiente de arte y manualidades (llaveros, prints, stickers, pines y accesorios; **NO es una librería**).
- **Adaptación del ADN de `lectorPobre` (web callejero → POS operativo/empresarial):** tomar como base la limpieza de `variante-moderno` (*Neo-Pop Limpio y Amigable*) con *quiet chrome*, utilizando la paleta oficial de la artista dosificada para operación prolongada bajo luz exterior:
  - **Superficie base clara:** tinte suave inspirado en Verde Pastel Mérida (`#edf8f1` / `#f4faf6`), tarjetas y paneles en blanco (`#ffffff`) con bordes nítidos (`>= 3:1`) y texto principal en Tinta (`#18181b`).
  - **Acción operativa / navegación / foco:** **Azul Maya** (`#0073a8`, contraste `5.29:1` con texto blanco).
  - **CTA protagonista de cobro y acento de marca (*one bright element*):** **Rosa Mexicano** (`#e4007c` en botón sólido con texto blanco bold; usar variante oscurecida `#c4006a` cuando actúe como texto sobre fondo claro para asegurar `>= 4.5:1`).
  - **Modo Demo (`RC-07`) y alertas de atención:** **Amarillo Cempasúchil** (`#ffd000`) con texto en Tinta (`#18181b`, contraste `12.5:1`).
  - **Detalle firma sutil:** micro-sombra táctil `1.5px 1.5px 0px` (`shadow-hard-sm` y `shadow-hard-danger`) con `border-2` exclusivo en `cta`, `border-[1.5px]` en `primary`/`danger`/`danger-subtle` y **`disabled:shadow-none`** en botones inactivos, evitando la densidad visual pesada de `variante-clasico`.
  - **Referencia Dark Mode oficial de `lectorPobre`:** escala de elevación sin negros puros (`#0f1217` L0 → `#181e26` L1 → `#222a36` L2 → `#2d3746` L3, bordes `#475569`, texto `#f1f5f9`), sombra Neo-Pop **invertida atenuada** (`1.5px 1.5px 0px rgb(226 232 240 / 0.5)` y contorno `#94a3b8`, nunca blanco puro al `100 %`), botones calibrados (`#22a7e0` + `#020617` `7.37:1`, `#d61f69` + blanco `4.93:1`, `#fca5a5` danger-subtle `6.99:1`), conservando el **QR de transferencia siempre sobre fondo blanco** y manteniendo el Modo Claro como predeterminado.
- **Cero emojis de sistema:** terminantemente prohibido usar emojis Unicode en botones, badges, alertas, pestañas o títulos; usa exclusivamente iconos SVG de `@lucide/vue`.
- **Tipografía optimizada para escaneo rápido en caja:**
  - `Outfit` para títulos y totales destacados; `Inter` para etiquetas y datos operativos.
  - **`tabular-nums` (`font-variant-numeric: tabular-nums`) obligatorio** en todos los precios, cantidades, subtotales, comisiones (`5 %` terminal) y totales en `$ MXN` para alinear decimales verticalmente y evitar errores de lectura bajo presión.
  - Truncamiento estricto a 1–2 líneas (`truncate` / `line-clamp-2`) en tarjetas de selector; escalar peso y tamaño tipográfico en importes y totales finales.
- **Legibilidad bajo luz exterior de bazar:** contraste mínimo **`>= 4.5:1`** en texto y **`>= 3:1`** en controles/bordes UI; superficies tonales claras y definidas (sin depender de sombras sutiles invisibles bajo luz solar directa). Si se habilita Dark Mode, respetar elevación sin negros puros (`#0f1217` / `#181e26`) y verificar contraste equivalente.
- **Tokens centralizados:** usar únicamente tokens de `tailwind.config.*` y `src/assets/css/`; prohibido hardcodear hexadecimales de marca o usar `:style` inline para tokens de diseño. Respetar siempre `@media (prefers-reduced-motion: reduce)`.

---

## 2. Arquitectura Adaptativa: Smartphone Android → Tableta XPPen (`RC-01`, Material Design 3)

La interfaz se diseña **primero para operación de pie con una sola mano en smartphone** y se adapta progresivamente mediante *Adaptive Window Size Classes* de Material Design 3:

| Clase / Dispositivo | Regla Ancho / Alto (`useViewportLayout`) | Patrón de Layout Obligatorio | Ergonomía Clave |
|---|---|---|---|
| **Compact Portrait — Smartphone Vertical** | `width < 768 && height > 500` (base `360×800 px`, **P1**) | Columna única + **Bottom Tab Bar** fija abajo (**4 accesos fijos**: `Ventas`, `Catálogo`, `Promos`, `Cortes` + **5.º botón `Menú`** que abre `AppNavDrawer` con los 7 módulos usando `shortLabel`) + ticket/formularios en **Bottom Sheet** con manija de arrastre (`>= 80 px` cierra) y `CloseButton` (`0` scroll horizontal). | **Zona del Pulgar (40 % inferior):** prohibido colocar iconos de módulo sueltos en el encabezado o tiras horizontales de pestañas que corten etiquetas en `360 px`; resaltar `Menú` cuando esté abierto o al visitar un módulo secundario (`/partners`, `/csv-sync`, `/settings`). |
| **Compact Height — Smartphone Horizontal** | `height <= 500` (base `800×360 px`, **P1**) | Header delgado + **`AppNavDrawer`** izquierdo (`Menu`) + **Side Sheet derecho** (`h-dvh`, `max-w-[min(420px,88vw)]`) para ticket/modales. | **PROHIBIDO** usar `md:` de Tailwind a ciegas en modales/sheets (ignora la altura); aprovechar todo el alto vertical disponible sin doble tarjeta anidada. |
| **Medium Portrait — Tableta Vertical** | `768 <= width < 1024 && height > 500` (ej. `768×1024 px`, **P1**) | **Navigation Rail** lateral animado (`pos-rail`) + **1 columna amplia** de contenido/catálogo + **Side Sheet derecho** para ticket activo. | Evita aplastar un *Split View* estrecho en `672 px` útiles; cómodo con dedo y lápiz óptico (*stylus*). |
| **Expanded Landscape — Tableta Horizontal / PC** | `width >= 1024 && height > 500` (ej. `1024×768`, `1376×1032`, **P1/P2**) | **Navigation Rail** lateral animado (`pos-rail`) + **Master-Detail / Split View** cómodo (con **autoselección del primer elemento** si existen registros) + contenedor `max-w-[1600px]` (`2xl:grid-cols-4` en catálogo). | Contexto permanente del total/detalle sin paneles vacíos innecesarios; aprovechamiento completo de tabletas grandes y futuros monitores PC (Fase 2). |

- **Regla de iconos, botones y voz gramatical única (`RC-02`, `RC-03`):**
  - Ver detalle completo en [`.agents/skills/pos-buttons-visual-system/SKILL.md`](../pos-buttons-visual-system/SKILL.md) (6 variantes de `TouchButton`, radios `rounded-lg` en controles vs `rounded-xl`/`rounded-2xl` en contenedores y contraste AA Claro/Oscuro).
  - El botón de cierre `X` (`CloseButton.vue`) significa **siempre** *cerrar panel/diálogo/notificación*, nunca eliminar datos.
  - No duplicar icono + texto redundante en acciones secundarias destructivas: usar **solo texto** `"Eliminar"` en cabeceras amplias y **solo icono** `Trash2` (`aria-label` explícito) en filas compactas de listas.
  - **Voz gramatical única en toda la interfaz:** usar **infinitivo** en botones, acciones y preguntas de modal (`Eliminar` / `Cancelar`, `Vaciar` / `Cancelar`, `Crear ticket` / `Cancelar`, `¿Eliminar el Ticket #9?`, `¿Eliminar el ticket "Mesa 2"?` — nunca `"Aceptar"` genérico) y estilo **impersonal/descriptivo** en subtítulos, ayudas, estados vacíos y mensajes de error (cero imperativos `Toca`/`Elige`/`Revisa`/`Agrega`/`Verifica` y cero tuteo `¿Deseas...?`).
  - **Sheet vs Dialog centrado:** `ConfirmModal` y micro-formularios breves usan siempre `placement="center"` (`z-50`, ajustados al contenido y sin manija); **prohibido** apilar una *Bottom Sheet* sobre otra *Bottom Sheet* o meter una confirmación corta en un *Side Sheet* `h-dvh`. En modales de formulario de 2 columnas (tableta grande/PC), usar `max-width="2xl"`, `min-w-0` en cada columna grid y `VisualCatalogPicker` con `:embedded="true"` (máx. `2` columnas y filtro de categorías en `TouchSelect` sin scroll horizontal).
  - **Vistas Maestro ↔ Detalle (`useMasterDetailOverlay`):** encapsular siempre la alternancia móvil + registro de botón Atrás Android en `src/shared/composables/useMasterDetailOverlay.ts`. En detalles densos en móvil (`< 1024 px`), dividir en **2 sub-pestañas compactas** (ej. **`Resumen` | `Tickets (N)`**) para evitar scroll vertical excesivo.
  - Tipografías oficiales empaquetadas 100 % offline (`@fontsource-variable/outfit` + `@fontsource-variable/inter`).

- **Safe Areas / Edge-to-Edge (Android 15/16+):**
  - Aplicar `env(safe-area-inset-top)` en el encabezado y en el banner persistente de Modo Demo.
  - Aplicar `env(safe-area-inset-bottom)` en la *Bottom Tab Bar*, *Bottom Sheets* y barras sticky inferiores para evitar solapamientos con barras de gestos o navegación del sistema.

---

## 3. Ergonomía Táctil, Ley de Fitts y Prevención de Errores (`RC-01`, `RC-03`, WCAG 2.2 AA)

- **Objetivos táctiles (superando WCAG 2.2 AA `2.5.8` para entorno POS):**
  - Mínimo obligatorio **`48×48 px` (`min-h-12 min-w-12`)** en todo botón, chip de categoría/variante, stepper `+`/`-` y fila interactiva.
  - Acciones primarias de alta frecuencia (`"Cobrar"`, **`"Cobrar $X"`** sin `·`, `"Realizar corte"`, teclado numérico y botones de efectivo rápido) con altura recomendada **`>= 56 px` (`min-h-14`)**.
  - Si un icono mide `20–24 px`, expandir su caja interactiva con *padding* (`p-3` / `min-h-12 min-w-12`) para mantener limpieza visual sin sacrificar área táctil.
- **Espaciado anti *fat-finger* y separación de riesgo:**
  - Mínimo **`>= 8 px` (`gap-2`)** entre controles densos (botones `+`/`-`, chips de variantes, teclado numérico).
  - Mínimo **`>= 12–16 px` (`gap-3` / `gap-4`)** o separación visual clara entre acciones frecuentes de cobro (`"Cobrar"`) y acciones destructivas (`"Vaciar ticket"`, `"Cancelar venta"`).
- **Confirmación de acciones destructivas (`RC-03`):**
  - Activar acciones en `click`/`touchend` (**WCAG 2.2 `2.5.2 Pointer Cancellation`**; nunca en `touchstart` irreversible).
  - Exigir diálogo modal explícito antes de:
    1. Cancelar un ticket confirmado (obligando a elegir explícitamente si se recupera stock o no).
    2. Ejecutar corte de sesión mientras existan tickets `'draft'` abiertos.
    3. Purgar sesiones archivadas (**doble confirmación** si siguen dentro del periodo de retención de `60 días`).
- **Retroalimentación háptica diferenciada (`RC-03` via `IDeviceFeedbackAdapter`):**
  - `light` al sumar/modificar ítem; `medium` al confirmar venta o corte; `heavy` al bloquear por stock insuficiente o acción inválida.

---

## 4. Flujos POS de Alta Velocidad (Square / Shopify aplicados a `RF-07`–`RF-14`)

- **Selector visual dedicado (`RF-07` — regla estricta de alcance):**
  - Mostrar **1 tarjeta por producto padre** con miniatura cacheada (`<= 240×240 px`, `aspect-square`, fallback gráfico offline sin CLS), nombre (`line-clamp-2`), categoría, precio o rango (`Desde $XX.XX`) en `tabular-nums` y semáforo multimodal de disponibilidad (texto + icono Lucide + color).
  - **PROHIBIDO** incluir una barra de búsqueda libre dentro de la vista del ticket activo (`RF-07`). La búsqueda y filtros viven únicamente en el selector visual.
- **Venta rápida en `<= 3` toques (`RC-01`):**
  - **Producto simple:** **1 toque** en la tarjeta lo añade de inmediato al ticket borrador activo.
  - **Producto con variantes:** tocar la tarjeta abre un selector táctil rápido (*Bottom Sheet* en smartphone / modal compacto en tableta) agrupado por atributo, con chips **`>= 48×48 px`**, miniatura propia o heredada del padre, precio y stock real de cada variante. Las variantes sin stock permanecen visibles pero atenuadas (`opacity-60`, `disabled`/`aria-disabled`, badge `"Agotado"`) impidiendo sobreventa.
- **Multi-ticket y edición en línea (`RF-09`..`RF-12`):**
  - Cambiar entre múltiples tickets `'draft'` mediante pestañas/chips accesibles (`role="tablist"` / `role="tab"`) persistiendo cada cambio al instante en SQLite (`RNF-09`).
  - Modificar cantidades (`+`/`-`) y eliminar línea directamente **en línea** dentro de cada renglón del ticket, sin navegar a pantallas secundarias ni abrir formularios pesados.
- **Cobro sin fricción (`RF-13`, `RF-14`):**
  - Selector claro de método de pago (`Efectivo`, `Transferencia`, `Tarjeta · 5 %`) mostrando en vivo comisión (`bps` redondeada por ticket) e importe neto cuando aplique.
  - Botones de **denominación rápida en efectivo** (**`Exacto` iluminado por defecto** con `aria-pressed="true"` y leyenda `Pago exacto · Cambio: $0.00`, más `$50`, `$100`, `$200`, `$500`, `$1,000`) + entrada numérica limpia que actualiza el resaltado, sincroniza `dueCents` en Pago Mixto y regresa a `Exacto` al borrar el campo.
  - Botón final de cobro con pulsación sostenida de `2 s` etiquetado **`"Cobrar $X"`** (sin separador `·`).
  - **Post-venta no bloqueante:** confirmación local en `< 50 ms` (`RNF-04`) liberando de inmediato un CTA primario para iniciar el siguiente ticket; exportar/compartir comprobante o PDF es opcional y nunca bloquea la fila.

---

## 5. UX Resiliente Offline-First, Rendimiento y Modo Demo (`RNF-01`–`RNF-04`, `RC-07`)

- **Offline por defecto (`RNF-01`):** SQLite local es siempre la fuente de verdad. **Prohibido** mostrar modales de alerta tipo *"Sin conexión"* o spinners de carga en ventas, filtros o cortes locales. Cualquier estado de sincronización pendiente con el catálogo web se comunica de forma ambiental y discreta (badge sutil en el módulo correspondiente).
- **Banner persistente de Modo Demo (`RC-07`):** cuando el Modo Demo esté activo (`lectorpobre_demo.db`), renderizar en **todas las rutas** un banner superior fijo de alto contraste (`env(safe-area-inset-top)`) con icono Lucide + texto literal `"MODO DEMO — Datos ficticios"`.
- **Memoria y fluidez con hasta `2,000` variantes (`RNF-02`–`RNF-04`):**
  - Paginación reutilizable con `usePagination` + `PaginationBar` (oculta automáticamente si `totalPages <= 1`) en **todos** los listados largos de formularios (liquidaciones, devoluciones, resúmenes de remisiones/entradas), fichas de detalle e historiales (`<= 150 MB` RAM), preservando cantidades capturadas por llave (`id`/`variantId`) al cambiar de página y saltando a la última página al agregar un nuevo renglón. En historiales crecientes (ej. tickets de sesión y cortes archivados), combinar siempre paginación con **buscador rápido** (`normalizeText` + `CloseButton`) y filtros (`TouchSelect` / pestañas).
  - Usar `shallowRef` en colecciones grandes del catálogo/kardex/historial.
  - Miniaturas con `aspect-square` fijo (cero CLS), `:key="normalizedSrc"` y `decoding="async"` (evitar `loading="lazy"` dentro de `<dialog>`/`BottomSheet` animados en WebView).
  - Si se crean URLs de previsualización (`URL.createObjectURL`) desde filesystem local, liberar siempre con `URL.revokeObjectURL` en `onBeforeUnmount` / `onScopeDispose`.

---

## 6. Accesibilidad WAI-ARIA APG + WCAG 2.2 AA (`RC-02`)

- **Grupos de opciones (`radiogroup` APG):** usar `role="radiogroup"` + `aria-labelledby` (ID estable con `useId()` de Vue 3.5), `role="radio"` + `aria-checked` y navegación con flechas + *roving tabindex* en selectores de variantes y métodos de pago.
- **Modales y Bottom Sheets (`dialog` APG):** `role="dialog"`, `aria-modal="true"`, `aria-labelledby`, mover foco al abrir, **focus trap** (`Tab` / `Shift+Tab`, respetando solo el `<dialog>` superior cuando hay modales anidados), **bloqueo de scroll de fondo (`useBodyScrollLock` con conteo de referencias)**, cierre con `Escape` y restauración exacta del foco al disparador original. En *Bottom Sheets* arrastrables, incluir siempre botón de cierre o alternativa de toque simple (**WCAG 2.2 `2.5.7 Dragging Movements`**).
- **Feedback dinámico (`aria-live`):** cambios de total del ticket, alertas de stock insuficiente/límite y confirmación de venta deben anunciarse mediante `aria-live="polite"` (`role="status"` / `role="alert"`).
- **Foco visible no obstruido (`2.4.11`):** aplicar `scroll-margin-top` / `scroll-margin-bottom` para que banners sticky o la *Bottom Tab Bar* jamás tapen el elemento enfocado.
- **Indicador de existencias (`StockBadge.vue`):** sin iconos redundantes para priorizar lectura rápida con tipografía `text-sm font-bold tabular-nums` y terminología interna en español (`N disponibles`, `1 disponible`, `Agotado`).
- **Buscadores sin doble `×`:** ocultar `::-webkit-search-cancel-button` nativo en `main.css` y usar siempre `<CloseButton label="Limpiar búsqueda" icon-size="sm" />`.

---

## 7. Calidad de Código UI (Vue 3.5+ / Tailwind / SonarCloud)

- **Vue 3.5 nativo:** *Reactive Props Destructure* directo en `defineProps<Props>()` (nunca asignar `defineProps()` a variable intermedia), `defineModel()`, `useTemplateRef()` y `useId()`; **prohibido `v-html` (`RNF-05`)**.
- **HTML semántico nativo (`S6819`):** usar `<button>`, `<nav>`, `<main>`, `<fieldset>`/`<legend>`, `<article>` en lugar de `<div>`/`<span>` clickables.
- **Orden de clases Tailwind:** `Layout → Tamaño → Espaciado → Tipografía → Visual → Interacción → Responsivo → Estados`.
- **Anti-duplicación y anti-God-file (`< 1 %` CPD SonarCloud):** si un bloque o combinación de clases Tailwind aparece en **`>= 3` lugares**, extraerlo a `src/shared/components/`. Evitar archivos `utils`/helpers `> 300` líneas dividiendo por responsabilidad cohesiva (presentación, construcción de payload, validación) y manteniendo complejidad cognitiva `<= 15`.

---

## 8. Checklist de Verificación UI/UX POS (Antes de Entregar)

1. **Smartphone Android (`360×800 px`):** `0` scroll horizontal, CTA y barra inferior en zona del pulgar, safe areas respetadas, ticket en *Bottom Sheet*.
2. **Tableta XPPen (`1024×768 px`):** *Navigation Rail* + *Split View* estable (catálogo izquierda, ticket y total fijo derecha), usable con dedo y lápiz óptico.
3. **Ergonomía y anti-error:** todos los targets `>= 48×48 px` (CTA primario `>= 56 px`), separación `>= 8 px` entre controles densos y `>= 12 px` respecto a acciones destructivas, `tabular-nums` en todos los montos `$ MXN`, modales de confirmación en cancelación/corte/purga (`RC-03`).
4. **Invariantes POS:** `0` buscadores dentro del ticket (`RF-07`), venta simple en 1 toque y variantes en `<= 3` toques, banner `"MODO DEMO — Datos ficticios"` visible en todas las rutas (`RC-07`), cero emojis (solo Lucide) y contraste `>= 4.5:1`.
5. **Pruebas:** limpieza de listeners/timers/`objectURLs` tras `wrapper.unmount()` en Vitest y flujos E2E Playwright en **`360×800 px` y `1024×768 px`** sin `waitForTimeout`.
