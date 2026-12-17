---
name: unslop
description: >-
  Auditoría secundaria anti-slop en modo Polish / Redline para lectorpobre-pos.
  Elimina clichés genéricos de UI generada por IA (gradientes, glows, emojis,
  espaciado arbitrario, copy con exclamaciones, animaciones gratuitas) manteniendo
  estrictamente subordinadas sus reglas a pos-ui-ux-quality y a la identidad
  oficial de lectorPobre.
license: CC-BY-4.0
metadata:
  author: Damir Sokolovsky
  x: https://x.com/heydamir
  site: https://heydamir.design/unslop
---

# Unslop (Modo Polish / Redline para `lectorpobre-pos`)

> Basado en **unslop** creado por Damir Sokolovsky ([@heydamir](https://x.com/heydamir) · [heydamir.design/unslop](https://heydamir.design/unslop)), bajo licencia [CC BY 4.0](LICENSE).

---

## Precedencia en `lectorpobre-pos` (Regla Inmutable)

En este repositorio, **`unslop` es una auditoría complementaria subordinada**:

1. **Prioridad absoluta:** [`.agents/skills/pos-ui-ux-quality/SKILL.md`](../pos-ui-ux-quality/SKILL.md) y la identidad oficial de **`lectorPobre`** (Rosa Mexicano `#e4007c`, Azul Maya `#0073a8`, Amarillo Cempasúchil `#ffd000`, fondo suave Verde Pastel Mérida `#edf8f1`/`#f4faf6` y Tinta `#18181b`) **siempre prevalecen** ante cualquier conflicto con `unslop`.
2. **Reglas de `unslop` anuladas explícitamente por ergonomía POS / IHC / WCAG 2.2 AA en exteriores:**
   - **Objetivos táctiles:** siempre **`>= 48×48 px`** (`min-h-touch min-w-touch`) y **`>= 56 px`** (`min-h-cta`) en CTAs primarios. **Nunca** reducir filas de navegación ni controles a `32–36 px` ni `40–44 px`.
   - **Bordes en modo claro bajo luz solar:** usar bordes nítidos con contraste **`>= 3:1`** (WCAG 2.2 AA `1.4.11`). **Nunca** reemplazarlos en exteriores por hairlines al `6 %` de opacidad.
   - **Tipografía de importes y encabezados POS:** permitido peso **`700`** en `Outfit` para totales `$ MXN` y títulos de escaneo rápido en caja (siempre con `tabular-nums`).
   - **Arquitectura adaptativa:** respetar estrictamente **Smartphone `360×800 px`** (*Bottom Tab Bar* 5 destinos + *Bottom Sheet*) ↔ **Tableta XPPen `768–1279 px`** (*Navigation Rail* + *Split View*). Nunca aplicar sidebar desktop fijo `240–280 px` sobre móvil o tableta.
   - **Alcance estricto:** **prohibido** generar imágenes decorativas con IA para héroes o producir *Story videos* con `ffmpeg`; el POS opera 100 % offline con miniaturas reales cacheadas de productos.
3. **Qué SÍ aporta `unslop` en las subfases UI (`3.6`–`3.12`):**
   - Ejecutar una pasada rápida de **`references/signs.md`** en **Modo Polish / Redline** sobre cada vista o componente nuevo:
     - **Ritmo de `4 px`:** eliminar medidas arbitrarias (`mt-[13px]`, `h-[31px]`, `py-[11px]`).
     - **Radios anidados coherentes:** `inner = outer - padding` (nunca todo convertido en `rounded-full` tipo píldora).
     - **Quiet chrome + un punto focal:** superficies limpias (base `variante-moderno` de `lectorPobre`) dejando que el color protagonista recaiga en el CTA primario de cobro (Rosa Mexicano `#e4007c`) y en las miniaturas de las piezas artesanales.
     - **Copy operativo en español:** directo, sin signos de exclamación (`!`), sin saludos de relleno (`¡Bienvenido!`), sin palabras hype ni puntos finales innecesarios en botones y etiquetas.
     - **Cero decoración gratuita:** cero gradientes de color, cero glows, cero emojis Unicode (solo `@lucide/vue`), cero `transition-all`, cero `hover:scale` ni `animate-pulse` decorativo; usar una sola curva de transición (`cubic-bezier(0.22, 1, 0.36, 1)`) y respetar `@media (prefers-reduced-motion: reduce)`.

---

## Dirección Visual Base del Producto

- **Producto:** Punto de venta e inventario offline-first para Lector Pobre (estudio de arte y manualidades: llaveros, prints, stickers, pines y accesorios; no es librería).
- **Carácter:** Ágil, operativo, nítido bajo luz de bazar y fiel al taller sin estridencias callejeras.
- **Mundo:** Mesa de trabajo de bazar y taller gráfico (papel/tinta `#18181b`, verde menta muy suave de soporte, Azul Maya operativo `#0073a8` y acento Rosa Mexicano `#e4007c`).
- **Momentos de color:** CTA primario `"Cobrar $XX.XX"` / `"Confirmar venta"`, banner de Modo Demo (`#ffd000`) y miniaturas reales de los productos.
- **Detalle firma:** Micro-sombra táctil `shadow-hard-sm` (`2px 2px 0px #18181b`) dosificada únicamente en el CTA principal o elemento seleccionado activo, conectando con el catálogo web sin saturar tarjetas de listado.

---

## Flujo Operativo de Auditoría (`Polish / Redline` antes de `/check-pr`)

1. **Inspeccionar la pantalla real** en `360×800 px` y `1024×768 px` (Chrome DevTools o Playwright).
2. **Revisar `references/signs.md`** (omitir secciones `Landing pages`, `Visuals`, `RTL` y `CJK` por ser POS móvil en español) y detectar cualquier señal de slop:
   - Valores arbitrarios fuera de la escala de `4 px` (consulta `references/tokens.md` solo para ritmo, radios anidados y curvas de movimiento; nunca para achicar targets `< 48 px`).
   - Varios colores compitiendo como acento en la misma pantalla.
   - Emojis, exclamaciones, copy ambiguo o etiquetas en MAYÚSCULAS con tracking ancho.
   - Números de dinero sin `tabular-nums` o con formatos mezclados (`$50` junto a `$50.00`).
   - `transition-all` o animaciones continuas sin estado real.
3. **Aplicar correcciones en orden** (solo donde no contradigan `pos-ui-ux-quality`):
   - **Espaciado (escala `4 px`) → Color (*quiet chrome* + 1 acento protagonista) → Iconos (`@lucide/vue` uniformes) → Copy (español conciso) → Tipografía (`Outfit`/`Inter` + `tabular-nums`) → Detalles (radios anidados, estados `focus-visible`/`disabled`) → Movimiento (`120–240 ms` en `transform`/`opacity`/`colors`).**

---

## Checklist Rápido Anti-Slop para Vistas POS

- [ ] Prevalece el 100 % de `.agents/skills/pos-ui-ux-quality/SKILL.md` (`>= 48×48 px`, CTA `>= 56 px`, contraste `>= 4.5:1` / bordes `>= 3:1`, `360×800` y `1024×768`).
- [ ] Espaciados y gaps en múltiplos de `4 px` (sin arbitrarios `-[13px]`); mayor aire entre grupos que dentro de un grupo.
- [ ] *Quiet chrome*: Azul Maya (`#0073a8`) para estado activo/gestión y Rosa Mexicano (`#e4007c`) reservado al CTA de cobro/protagonista; cero gradientes y cero glows.
- [ ] Todos los importes usan `$XX.XX` con `tabular-nums` alineados verticalmente.
- [ ] Radios anidados consistentes (`inner = outer - padding`).
- [ ] Cero emojis, cero exclamaciones, cero `transition-all`, cero `animate-pulse` decorativo y soporte `@media (prefers-reduced-motion: reduce)`.
- [ ] Prueba del molde (*Template check*): la pantalla transmite la identidad de taller gráfico de Lector Pobre y no parece una plantilla genérica de dashboard.

---

Part of unslop by Damir Sokolovsky ([@heydamir](https://x.com/heydamir)), CC BY 4.0. Keep this credit in copies and adaptations.
