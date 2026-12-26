# Guía de Formato CSV para Agentes IA (`Sanity production` → `lectorpobre-pos`)

> **Versión:** 1.0 · **Fecha:** 2026-12-26  
> **Audiencia:** Agentes de codificación IA y desarrolladores que lean el dataset `production` de Sanity (`lectorPobre-catalog`) y generen archivos `.csv` listos para importar en **`lectorpobre-pos`** (mientras se implementa el panel web de importación/exportación).  
> **Fuentes verificadas en código:** [`csvCodec.ts`](../src/core/services/csvCodec.ts) · [`csvRowParsers.ts`](../src/core/services/csvRowParsers.ts) · [`csvSetImportPlanner.ts`](../src/core/services/csvSetImportPlanner.ts) · [`csvDeltaImportPlanner.ts`](../src/core/services/csvDeltaImportPlanner.ts) · [`money.ts`](../src/core/services/money.ts) · [`001_initial_schema.sql`](../src/database/migrations/001_initial_schema.sql) · [`003_subcategory_unique_per_category.sql`](../src/database/migrations/003_subcategory_unique_per_category.sql)

---

## 1. Propósito, Alcance y Compatibilidad por Versión

**Sanity (`production`) es la única fuente de verdad comercial** del catálogo web (productos, precios publicados, variantes, categorías, subcategorías, palabras clave e imágenes CDN). El intercambio hacia el POS es 100 % desacoplado vía CSV UTF-8.

### Compatibilidad importante: `v1.1.0` (actual) vs. `v1.2.0` (planificado)

| Comportamiento al importar modo `set` | En `v1.1.0` (actual) | En `v1.2.0` (tras Subplan `v1.2.0`) |
|---|---|---|
| Crear productos nuevos `web_sync` con categorías, subcategorías, keywords e imágenes | Sí | Sí |
| Actualizar `stock`, `precio`, `nombre`, `variante`, `activo` de existentes | Sí | Sí |
| Detectar y actualizar **solo imagen** (sin otros cambios) | **No** (queda como `'unchanged'`) | **Sí** |
| Actualizar `categoria`, `subcategorias` y `palabras_clave` en productos existentes | **No** (solo en alta nueva) | **Sí** |
| Descargar y cachear automáticamente miniaturas en local (`240×240 px`) | **No** | **Sí** (post-commit, no bloqueante) |
| Exportar imágenes `POS → Web` en CSV `P6.5-C` | **No (descartado)** | **No (descartado)** |

---

## 2. Reglas Inmutables del Archivo CSV (Límites Duros de `csvCodec.ts`)

Cualquier archivo que viole una sola de estas reglas será **rechazado antes del Dry-Run**:

- **Codificación:** **UTF-8** (se recomienda **sin BOM**; el parser retira `\uFEFF` si viene al inicio, pero sin BOM es más limpio).
- **Delimitador:** **Coma (`,`)**. *(El parser autodetecta `,` o `;` contando cuál predomina en la primera línea sin comillas; usa siempre `,` para no romper compatibilidad).*
- **Comillas RFC 4180:** Encierra entre comillas dobles `"` cualquier campo que contenga comas (`,`), comillas (`"` escapadas como `""`) o saltos de línea. **Prohibido** dejar comillas sin cerrar.
- **Bytes de control:** **Cero** bytes `0x00..0x1F` salvo `\t` (9), `\n` (10) y `\r` (13).
- **Tamaño máximo:** **`<= 1,048,576` bytes** (`1 MiB`).
- **Filas de datos máximas:** **`<= 2,000`** filas (sin contar la fila de cabeceras).
- **Columnas máximas:** **`<= 15` columnas exactas**. Una columna #16 lanza `CSV_LIMIT_EXCEEDED`.
- **Simetría de filas:** **Cada fila** debe tener exactamente la misma cantidad de celdas que la fila de cabeceras.
- **Cabeceras:** En minúsculas, sin espacios sobrantes, **sin vacíos y sin duplicados**.
- **Saltos de línea:** `\r\n` o `\n` (sin líneas en blanco innecesarias).

---

## 3. Especificación Exacta de las 15 Columnas Canónicas (Modo `set`)

Usa exactamente esta cabecera (15 columnas, ni una más):

```csv
sanity_id,variant_key,sku,slug,nombre,variante,atributos,categoria,subcategorias,stock,precio,activo,imagen_url,imagen_variante_url,palabras_clave
```

| # | Cabecera exacta | Origen en Sanity (`producto`) | ¿Obligatoria? | Formato exacto / Restricciones SQLite | Ejemplo válido | Ejemplo INVÁLIDO |
|---|---|---|---|---|---|---|
| 1 | `sanity_id` | `_id` (sin `drafts.`) | **Sí** (alta) | Texto no vacío, sin espacios internos. Clave padre única en `products.sanity_id`. | `prod-llavero-dragon` | `drafts.prod-1` o vacío |
| 2 | `variant_key` | `variantes[]._key` | No (vacía en producto simple) | Identificador estable de variante. Único junto con `sanity_id`. | `vk_ch_holo` | Duplicar `(sanity_id, variant_key)` |
| 3 | `sku` | `variantes[].sku` o `producto.sku` | No (recomendada) | Único global **insensible a mayúsculas** (dejar vacía si no existe). Recomendado `^[A-Z0-9_-]{3,40}$`. | `LP-DRG-CHH` | Repetir `LP-DRG-CHH` en 2 filas |
| 4 | `slug` | `slug.current` | No | Slug web del producto padre. | `llavero-dragon` | URL completa `https://...` |
| 5 | `nombre` | `nombre` | **Sí** | **`2` a `120` caracteres** (tras `trim()`). Igual en todas las variantes del mismo `sanity_id`. | `"Llavero Dragón, ed. bazar"` | `A` (1 char) o `>120` chars |
| 6 | `variante` | `variantes[].nombre` | No (vacía en simple) | **`1` a `120` caracteres** si no está vacía (en alta simple vacía se asigna `'Estándar'`). | `Chico · Holográfico` | `>120` chars |
| 7 | `atributos` | `variantes[].atributos[]` | No | Pares `nombre=valor` separados por `\|`. `nombre`: **1–60 chars**, `valor`: **1–80 chars**. Sin claves duplicadas insensibles a mayúsculas. | `Tamaño=Chico\|Acabado=Holográfico` | `Tamaño=Chico\|tamaño=Grande` o `SoloTexto` |
| 8 | `categoria` | `categoria->nombre` | Sí en alta | Nombre legible de categoría (**no slug**). Misma en todas las filas del mismo `sanity_id`. | `Llaveros` | `llaveros-acrilico` (slug) |
| 9 | `subcategorias` | `subcategorias[]->nombre` | No | Lista separada por `\|` con **nombres legibles** (no slugs). Deben pertenecer a la misma `categoria`. Se permiten nombres homónimos en distintas categorías (migración `v3`). | `Acrílico\|Fantasía` | `acrilico\|fantasia` (slugs) |
| 10 | `stock` | `variantes[].stock` / `stock` | **Sí** | Entero sin decimales ni signo entre **`0` y `99999`**. | `12` | `-1`, `12.5`, `100000` o vacío |
| 11 | `precio` | `variantes[].precio` / `precio` | Sí (o hereda) | Decimal MXN con **punto** (`.`), **máx. 2 decimales**, sin coma de miles ni signo `$`. | `95.00` | `"95,50"` (¡se lee como `$9,550.00`!) o `95.999` |
| 12 | `activo` | `activo` (+ `variante.activo`) | No (default `true`) | **Solo `true` o `false`** en minúsculas. *(El parser también acepta `1`/`si`/`sí`, pero usa siempre `true`/`false`).* | `true` | `yes` (¡se evalúa como `false`!) |
| 13 | `imagen_url` | `imagenPrincipal.asset->url` | No | URL **`https://`** (ideal `cdn.sanity.io`) con query canónico `?w=240&h=240&fit=max&fm=jpg&q=82`. Misma en todas las filas del `sanity_id`. | `https://cdn.sanity.io/images/.../abc.jpg?w=240&h=240&fit=max&fm=jpg&q=82` | `http://...` o URL cruda sin `?w=240` |
| 14 | `imagen_variante_url` | `variantes[].imagen.asset->url` | No | URL **`https://`** con el mismo query `?w=240&h=240&fit=max&fm=jpg&q=82`. **Dejar vacía** si la variante usa la misma foto que el padre. | `https://cdn.sanity.io/images/.../var.jpg?w=240&h=240&fit=max&fm=jpg&q=82` | Repetir `imagen_url` (o `http://`) |
| 15 | `palabras_clave` | `palabrasClave[]` | No | Lista de términos de búsqueda separados por `\|`. Sin duplicados. | `dragon\|llavero\|fantasia` | Separar por comas sin comillas |

---

## 4. Consulta GROQ Oficial Corregida (`Sanity production`, exactamente 15 columnas)

> **Importante:** Esta consulta corrige la versión antigua de `Planificacion_BaseDatos_SQL_LectorPobre_POS.md` §7.1 (la cual proyectaba 18 columnas y usaba `slug.current` en subcategorías). **Úsala como plantilla base:**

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

### Post-procesamiento obligatorio al serializar a CSV (JS/TS/Python)

No confíes en que el resultado GROQ ya sea CSV seguro. Al convertir el JSON a CSV:

1. **Orden fijo de las 15 claves:** exactamente el orden de la §3.
2. **Saneo de delimitadores internos:**
   - En `subcategorias` y `palabras_clave`: reemplazar cualquier `|` literal dentro de un elemento individual por espacio o `/` antes de unir con `|`.
   - En `atributos`: eliminar `|` o `=` extra dentro de cada `nombre` o `valor`, deduplicar claves insensible a mayúsculas, y truncar/validar `nombre <= 60` y `valor <= 80`.
3. **Números exactos:**
   - `stock`: `Math.max(0, Math.min(99999, Math.trunc(Number(row.stock))))`.
   - `precio`: `Number(row.precio).toFixed(2)` (siempre con punto decimal, nunca coma).
4. **Booleanos estrictos:** convertir a `'true'` o `'false'` literal.
5. **Orden de variantes (vital para `v1.1.0`):** dentro de cada `sanity_id`, ordenar poniendo **variantes activas (`true`) primero**, evitando que el padre quede con `is_active = 0` si la primera variante estaba desactivada.
6. **Validar duplicados antes de escribir:** cero `(sanity_id, variant_key)` repetidos y cero `sku` no vacíos repetidos (comparación `.trim().toUpperCase()`).
7. **Escape RFC 4180:** envolver en `"..."` cualquier campo que contenga `,`, `"` o `\n`/`\r`, duplicando comillas internas (`""`).
8. **Neutralizar fórmulas (`SEC-05`):** si un campo textual (`nombre`, `variante`, `categoria`, `palabras_clave`, etc.) empieza con `=`, `+`, `-`, `@`, `\t` o `\r`, limpiarlo o advertir al usuario.
9. **Verificar tamaño y límites:** confirmar `bytes <= 1_048_576` y `filas <= 2_000`.

---

## 5. Las 14 Trampas Críticas que Todo Agente IA Debe Evitar

| # | Trampa | Causa exacta en el POS | Síntoma si la cometes | Cómo evitarla |
|---|---|---|---|---|
| **1** | **Incluir más de 15 columnas** (ej. añadir `sanity_rev`, `sanity_updated_at`, `categoria_slug`) | `CSV_MAX_COLUMNS = 15` en `csvCodec.ts` | Rechazo inmediato con `CSV_LIMIT_EXCEEDED`. | Usa **solo** las 15 columnas exactas de la §3. |
| **2** | **Incluir borradores de Sanity (`drafts.*`)** | No filtrar `!(_id in path("drafts.**"))` | Duplica productos en el POS y crea registros fantasma con `sanity_id` `drafts.xxx`. | Filtrar siempre `!(_id in path("drafts.**"))` en GROQ. |
| **3** | **Exportar slugs en `subcategorias`** (`slug.current` en vez de `nombre`) | `syncTaxonomyOps.ts` inserta literal el texto recibido en `subcategories.name` | La UI muestra filtros feos como `acrilico-transparente` o `lucha-libre`. | Usar `subcategorias[]->nombre` y `categoria->nombre`. |
| **4** | **Usar `"yes"`, `"no"`, `"TRUE"`, `"si "` o textos libres en `activo`** | `parseBooleanCell()` solo trata `true`/`1`/`si`/`sí` como `true`; cualquier otro valor no vacío devuelve `false` | **`"yes"` desactiva todo tu catálogo.** | Emitir estrictamente `true` o `false` en minúsculas. |
| **5** | **Usar coma decimal en `precio` (`"45,50"`)** | `parseMxnInputToCents()` ejecuta `.replaceAll(',', '')` antes de parsear | **`"45,50"` se importa como `\$4,550.00`.** | Usar siempre punto decimal (`45.50`), sin `$` ni separador de miles. |
| **6** | **Más de 2 decimales o valores negativos en `precio`** | `MXN_INPUT_PATTERN = /^\d{1,12}(?:\.\d{1,2})?$/` | Fila marcada como `'error'` en Dry-Run. | Formatear siempre con `.toFixed(2)` y `>= 0`. |
| **7** | **SKU o `(sanity_id, variant_key)` duplicados** | `UNIQUE` en `product_variants.sku` y chequeo en `csvSetImportPlanner.ts` | Rechazo en Dry-Run o error `INVALID_CSV_FORMAT` al aplicar. | Deduplicar en script; si un SKU está vacío, dejarlo `""` (varios `NULL` sí se permiten en SQLite). |
| **8** | **Violar longitudes de `CHECK` SQLite** | `products.name` `2..120`, `label` `1..120`, `attr_name` `1..60`, `attr_value` `1..80` | Error de inserción / rollback de transacción ACID. | Validar y recortar limpiamente antes de emitir el CSV. |
| **9** | **Atributos sin `=` o con claves duplicadas (`Color=Rojo\|color=Azul`)** | `parseAttributesCell()` omite segmentos sin `=` y `replaceVariantAttributes()` deduplica por minúsculas | Se pierden atributos silenciosamente. | Emitir `Clave=Valor` limpio y único por variante. |
| **10** | **URLs `http://` o sin parámetros de tamaño (`?w=240`)** | `fetchBinaryBytes()` rechaza `http:`; bajar fotos originales satura RAM (`<= 150 MB`) y datos móviles | Sin miniaturas en Android o picos de memoria. | Siempre `https://` y anexar `?w=240&h=240&fit=max&fm=jpg&q=82` para `cdn.sanity.io`. |
| **11** | **Repetir `imagen_url` en `imagen_variante_url`** | Riesgo de caché innecesaria si no coinciden exactas por query params | Descargas duplicadas o ruido en Dry-Run. | Si la variante usa la misma foto que el padre, dejar `imagen_variante_url` **vacía**. |
| **12** | **Metadatos inconsistentes entre filas del mismo `sanity_id`** | Un producto padre solo tiene 1 `nombre`, 1 `categoria`, 1 `imagen_url` | La fila 1 gana o el Dry-Run (`v1.2.0`) marca conflicto. | Generar todos los campos `^.` del padre idénticos en cada variante. |
| **13** | **Abrir y re-guardar el CSV en Microsoft Excel (locale español)** | Excel puede cambiar delimitador a `;`, meter BOM, alterar `stock`/`SKU` numéricos a notación científica (`1E+12`), o convertir `precio` a `,` | Daños silenciosos en precios, SKUs o codificación. | Generar siempre el CSV por script directo y enviarlo sin re-guardarlo en Excel. |
| **14** | **Mezclar columnas de `delta` dentro de un CSV `set`** | `detectCsvModeFromHeaders()` elige `delta` si hay `delta` sin `stock`, o ignora `delta` si también hay `stock` | Comportamiento inesperado al analizar el archivo. | Nunca incluir columna `delta` en archivos `set`, ni `stock` en archivos `delta`. |

---

## 6. Referencia Rápida: Modo `delta` y Exportación `P6.5-C` (`POS → Web`)

### 6.1 Modo `delta` (solo ajustes rápidos `+N` / `-N` de variantes existentes)

Compatible tanto con productos `web_sync` como con `pos_only`:

```csv
sku,delta,motivo
LP-DRG-CH,+10,Reposición de taller
LP-POS-01,-2,Salida para muestra en evento
```

*(Alternativamente: `sanity_id,variant_key,sku,delta,motivo`).*

- `delta`: entero distinto de `0` (`+10` o `-2`). El stock resultante debe quedar entre `0` y `99999`.
- Nunca usar `delta` para dar de alta productos nuevos ni cambiar precios/categorías/imágenes.

### 6.2 Exportación `POS → Web P6.5-C` (formato que *produce* el POS)

Si te piden consumir el CSV **exportado desde el POS** para actualizar Sanity:

```csv
sanity_id,variant_key,sku,slug,stock,precio,activo,updated_at,motivo
```

- **9 columnas exactas**, solo productos `web_sync` con `sanity_id` no nulo (excluye automáticamente `pos_only`).
- **No contiene imágenes**, costos (`cost_cents`), promociones ni notas de terceros.
- Al leer campos textuales, recuerda que `csvCodec.ts` antepone `'` (`SEC-05`) a cualquier valor que iniciara con `=`, `+`, `-`, `@`, `\t` o `\r`.

---

## 7. Ejemplo Completo de CSV Válido (`set`) y Checklist Pre-Entrega

### Ejemplo mínimo válido (multi-variante con/sin foto propia + producto simple + texto con coma)

```csv
sanity_id,variant_key,sku,slug,nombre,variante,atributos,categoria,subcategorias,stock,precio,activo,imagen_url,imagen_variante_url,palabras_clave
prod-drg-01,vk-ch-nrm,LP-DRG-CH,llavero-dragon,"Llavero Dragón, ed. bazar",Chico · Normal,Tamaño=Chico|Acabado=Normal,Llaveros,Acrílico|Fantasía,12,85.00,true,https://cdn.sanity.io/images/demo/production/dragon.jpg?w=240&h=240&fit=max&fm=jpg&q=82,,dragon|llavero
prod-drg-01,vk-gr-hol,LP-DRG-GRH,llavero-dragon,"Llavero Dragón, ed. bazar",Grande · Holográfico,Tamaño=Grande|Acabado=Holográfico,Llaveros,Acrílico|Fantasía,4,130.00,true,https://cdn.sanity.io/images/demo/production/dragon.jpg?w=240&h=240&fit=max&fm=jpg&q=82,https://cdn.sanity.io/images/demo/production/dragon-holo.jpg?w=240&h=240&fit=max&fm=jpg&q=82,dragon|llavero
prod-pin-01,,LP-PIN-LCH,pin-mascara-lucha,Pin Máscara Lucha Libre,,Material=Esmaltado,Pines,Lucha Libre,15,90.00,true,https://cdn.sanity.io/images/demo/production/pin.jpg?w=240&h=240&fit=max&fm=jpg&q=82,,lucha|pin
```

### Checklist obligatorio antes de entregar el CSV al usuario

- [ ] Codificado en **UTF-8** sin bytes de control binarios.
- [ ] Exactamente **15 columnas** en cabecera (`sanity_id` hasta `palabras_clave`), **sin** `sanity_rev`, `sanity_updated_at`, `categoria_slug` ni `delta`.
- [ ] Cero documentos `drafts.*` de Sanity.
- [ ] Todas las filas tienen exactamente **15 celdas** (comas internas entre comillas RFC 4180).
- [ ] Peso **`<= 1,048,576 bytes`** y **`<= 2,000` filas de datos**.
- [ ] `categoria` y `subcategorias` usan **nombres legibles** (`->nombre`), no slugs.
- [ ] `stock` es entero entre `0` y `99999`; `precio` usa **punto decimal** con 2 decimales (`85.00`).
- [ ] `activo` es exclusivamente `true` o `false`.
- [ ] Cero duplicados en `(sanity_id, variant_key)` y cero duplicados en `sku` no vacío (insensible a mayúsculas).
- [ ] Longitudes dentro de límites (`nombre` 2–120, `variante` 1–120 si presente, `attr_name` 1–60, `attr_value` 1–80).
- [ ] Todas las URLs de imagen son `https://` con `?w=240&h=240&fit=max&fm=jpg&q=82` y `imagen_variante_url` queda vacía cuando coincide con `imagen_url`.
- [ ] En productos multi-variante, los campos del padre (`nombre`, `categoria`, `subcategorias`, `imagen_url`) son idénticos en todas sus filas y las variantes activas aparecen primero.
