---
name: phase-preview-qa
description: >-
  Guía operativa para generar al cierre de cada subfase de lectorpobre-pos instrucciones rápidas,
  reproducibles y seguras de prueba manual en navegador Web (pnpm dev / pnpm preview + DevTools
  360×800 y 1024×768) y/o en dispositivo físico Android o tableta XPPen (adb install -r, logcat,
  chrome://inspect), decidiendo cuándo basta Web y cuándo es obligatorio validar en hardware real.
---

# Skill `phase-preview-qa` — QA Rápido por Subfase (Web y Android/XPPen Real)

Activa esta skill **al finalizar cualquier subfase implementada de la Fase 3** (o cuando el usuario solicite instrucciones para probar cambios manualmente en navegador o en dispositivo físico Android/XPPen).

Su objetivo es que el operador/desarrollador pueda validar cada entrega en **menos de 3 minutos**, usando el entorno mínimo suficiente y sin comprometer la base SQLite productiva ni violar `SEC-01`.

---

## 1. Matriz de Decisión del Entorno de Prueba

Elige el nivel de verificación según la naturaleza de la subfase entregada:

| Nivel | Cuándo aplicarlo | Subfases Fase 3 | Qué valida |
|---|---|---|---|
| **A. Solo CLI / Vitest** | Cambios puros de dominio, codec CSV, builders PDF o repositorios SQLite sin UI nueva ni wiring runtime | `3.1`, `3.2`, `3.3`, `3.4` | Aritmética MXN, reglas de negocio, `001_initial_schema.sql` (`25` tablas, `3` vistas, `3` triggers), `IT-DB-*` y `PT-01`. |
| **B. Prueba Rápida en Web (`pnpm dev` / `pnpm preview`)** | Toda subfase con vistas Vue, rutas, layouts adaptativos, stores o flujos interactivos ejecutándose sobre `WebSqlJsDatabaseAdapter` | `3.6`, `3.7`, `3.8`, `3.9`, `3.10`, `3.11`, `3.12` | Flujos POS en vivo, responsividad `360×800 px` (smartphone) y `1024×768 px` (XPPen), persistencia tras `F5`, accesibilidad y ausencia de errores en consola. |
| **C. Prueba en Dispositivo Físico Android / XPPen (`adb`) — Recomendada** | Cambios de UI móvil sensibles a gestos del sistema, teclado virtual, hápticos, portapapeles o compartición nativa | `3.6` (`SystemBars` / botón Atrás), `3.8` (hápticos + `copyText` + retorno `singleTask` + teclado), `3.11` (PDF por Android Share) | Ergonomía real con pulgar y stylus, `adjustResize`, safe areas Android 15/16 (`targetSdk 36`) y puente hacia apps NFC externas. |
| **D. Prueba en Dispositivo Físico Android / XPPen (`adb`) — Obligatoria** | Integración directa con plugins Capacitor nativos, archivos `.db`/SAF o aceptación integral en Modo Avión real | `3.5`, `3.12`, `3.13` (`UAT-01..UAT-10`) | `@capacitor-community/sqlite`, `@capacitor/filesystem`, Photo Picker QR sin permisos, Android Share CSV/backup `.db`, Modo Demo aislado y actualización de `.apk`. |

---

## 2. Runbook A — Prueba Rápida en Web (PowerShell 5.1)

Usa este flujo para validar rápidamente en navegador sobre `WebSqlJsDatabaseAdapter` (sin necesitar cable USB ni compilación Gradle):

1. **Levantar servidor local** *(elige `dev` para iteración rápida o `preview` para validar el bundle de producción)*:
   ```powershell
   # Opción 1: Desarrollo inmediato con recarga
   pnpm dev

   # Opción 2: Validación sobre build de producción (recomendado antes de PR)
   pnpm build; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }; pnpm preview --port 4173
   ```
2. **Configurar Chrome / Edge DevTools (`F12` → `Ctrl+Shift+M`):**
   - **Viewport 1 (Smartphone Android):** `360 × 800`, DPR `2` o `3`, orientación vertical. Verificar *Bottom Tab Bar* en Zona del Pulgar, *Bottom Sheet* sin solapamientos y `0` scroll horizontal.
   - **Viewport 2 (Tableta XPPen Magic Drawing / Note Pad):** `1024 × 768`, orientación horizontal. Verificar *Navigation Rail* lateral + *Split View* estable.
   - **Simulación Offline:** pestaña **Network → Throttling → Offline** para confirmar que no aparecen spinners eternos, peticiones externas ni bloqueos.
3. **Verificaciones rápidas en navegador:**
   - **Console:** `0` errores JS, `0` warnings de hidratación/Vue y `0` peticiones de red fallidas (sin CDN externo de fuentes).
   - **Apariencia Claro / Oscuro (desde Subfase `3.6`):** verificar contraste legible tanto en **Modo Claro (predeterminado)** como en **Modo Oscuro** (`html.dark`), comprobando en `3.8`/`3.12` que el QR de transferencia mantenga caja blanca fija.
   - **Persistencia (`RNF-09`):** realizar una acción (ej. crear borrador `'draft'` o registrar producto), presionar **`F5`** y confirmar que el estado sobrevive en SQLite web / IndexedDB.
   - **Accesibilidad básica:** navegar con `Tab` / `Shift+Tab` / `Escape` en modales y *Bottom Sheets* comprobando foco visible no obstruido (`WCAG 2.2 2.4.11`).

---

## 3. Runbook B — Prueba en Dispositivo Físico Android / Tableta XPPen (`adb`, PowerShell 5.1)

Usa este flujo cuando la subfase marque nivel **C (Recomendado)** o **D (Obligatorio)**. Mantén `android/gradle.properties` libre de rutas locales (`scripts/android-gradle.mjs` inyecta JDK 21 automáticamente sin tocar tu JDK 25 global).

1. **Verificar entorno y dispositivo conectado (Depuración USB activa):**
   ```powershell
   pnpm run android:doctor -- --strict; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
   adb devices
   ```
   *(Si prefieres depuración inalámbrica Android 11+: `adb pair <IP>:<PUERTO_PAIR>; adb connect <IP>:<PUERTO_CONEXION>; adb devices`).*
2. **Compilar bundle, sincronizar Capacitor, generar `.apk` Debug e instalar conservando datos (`-r`):**
   ```powershell
   pnpm run android:sync; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
   pnpm run android:apk:debug; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
   adb install -r android\app\build\outputs\apk\debug\app-debug.apk; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
   adb shell am start -n com.lectorpobre.pos/.MainActivity
   ```
3. **Inspección en vivo (WebView DevTools + Logcat filtrado):**
   - **WebView DOM/Console:** abre `chrome://inspect/#devices` en Chrome/Edge de escritorio mientras la app corre en el teléfono/tableta.
   - **Logs nativos SQLite/Capacitor:**
     ```powershell
     adb logcat -c; adb logcat | Select-String "Capacitor|LectorPobre|SQLite|chromium|FATAL"
     ```
4. **Reglas de seguridad de datos, tema y `SEC-01` en pruebas físicas:**
   - Usa siempre `adb install -r` para conservar `lectorpobre_prod.db` / `lectorpobre_demo.db` entre builds `debug` con la misma firma; si vas a cambiar de firma (`debug` → `release` con `.keystore`), **exporta primero un respaldo `.db`** desde *Ajustes*.
   - Desde Subfase `3.6` en adelante, verifica ambos temas (**Claro** y **Oscuro**): la barra de estado (`StatusBar`) debe acompañar al tema activo y el QR de transferencia (`3.8`/`3.12`) debe mantenerse siempre sobre caja blanca.
   - Activa el **Modo Avión real** en pruebas `UAT-01..UAT-10` para verificar operación 100 % offline.
   - **Nunca** captures ni subas al repositorio archivos `.db`, `.keystore` o `.csv` con datos reales del taller (`SEC-01`).

---

## 4. Plantilla Obligatoria de Entrega al Final de Cada Subfase

Siempre que termines la implementación de una subfase de la Fase 3, entrega al usuario una sección llamada **"Guía Rápida de Prueba (QA de la Subfase)"** con estos 4 bloques exactos:

1. **Entorno recomendado y motivo:** indicar claramente si esta subfase requiere `Solo CLI`, `Prueba rápida en Web`, `Web + Android real (recomendado)` o `Web + Android real (obligatorio)` y qué capacidades nativas o de layout justifican esa elección.
2. **Comandos listos para PowerShell 5.1:** bloque copiable usando `;` (nunca `&&`) y comprobación de `$LASTEXITCODE`.
3. **Guion de prueba manual (< 3 minutos, 5–8 pasos):** pasos concretos numerados con acción + resultado esperado (incluyendo `360×800`, `1024×768`, persistencia tras recarga/cierre y validaciones IHC/WCAG aplicables).
4. **Criterios de luz verde antes de commitear:** qué debe observarse en consola/UI/`logcat` para dar el visto bueno e integrar la rama hacia `develop`.
