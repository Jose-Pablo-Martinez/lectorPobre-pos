# Subplan de Implementación — Fase 2: Configuración de Entorno Android y Compilación del `.apk` Base (`lectorpobre-pos`)

> **Versión:** 1.2 · **Fecha:** 2026-12-15  
> **Documento padre:** [`planImplementacion_LectorPobre_POS.md`](../planImplementacion_LectorPobre_POS.md) (`v1.5`, §4 — Fase 2)  
> **Documentos normativos aplicables:** [`AGENTS.md`](../../AGENTS.md) · [`LOCAL_ANDROID_SETUP.md`](../LOCAL_ANDROID_SETUP.md) · [`Arquitectura_Detallada_LectorPobre_POS.md`](../Arquitectura_Detallada_LectorPobre_POS.md) (`v2.5`) · [`Planificacion_BaseDatos_SQL_LectorPobre_POS.md`](../Planificacion_BaseDatos_SQL_LectorPobre_POS.md) (`v2.5` — 25 tablas) · [`ERS_LectorPobre_POS.md`](../ERS_LectorPobre_POS.md) (`v1.5` — `RF-01..RF-38`) · [`VyV_LectorPobre_POS.md`](../VyV_LectorPobre_POS.md) (`v2.5` — `UAT-01..UAT-10`) · [`DEVELOPMENT_GUIDELINES.md`](../DEVELOPMENT_GUIDELINES.md) (`v1.4`) · [`stack_tecnologico.md`](../stack_tecnologico.md) · [`.agents/skills/pos-ui-ux-quality/SKILL.md`](../../.agents/skills/pos-ui-ux-quality/SKILL.md) · [`ci.yml`](../../.github/workflows/ci.yml) · [`release.yml`](../../.github/workflows/release.yml)

---

## 1. Objetivo y Alcance Estricto de la Fase 2

El objetivo de la **Fase 2** es dejar el entorno Windows local y el proyecto nativo `android/` completamente configurados, endurecidos y validados para compilar, firmar e instalar el primer **`.apk` base** de **`lectorpobre-pos`** (`com.lectorpobre.pos`) sobre smartphones Android y tabletas **XPPen Magic Drawing / Note Pad**, manteniendo compatibilidad total con los workflows de CI/CD en `ubuntu-24.04`.

### Qué SÍ entra en Fase 2

1. **Verificación y preparación del entorno Android local en Windows 10/11:** instalación/validación de dependencias `pnpm` (incluyendo la incorporación recomendada de **`@capacitor/clipboard@^8.0.0`** para soporte nativo del botón *"Copiar monto"* de `RF-36` vía `android.content.ClipboardManager` sin depender de `navigator.clipboard` frágil en WebView), generación segura de `.env.local`, activación acotada de **JDK 21 LTS** sin alterar el `JAVA_HOME` global (JDK 25), instalación de Android SDK (`cmdline-tools`, `platform-tools` con `adb`, `platforms;android-36`, `build-tools;36.0.0`, y opcionalmente `platforms;android-35` / `build-tools;35.0.0`), y configuración de `ANDROID_HOME` y `Path`.
2. **Generación y sincronización del proyecto nativo Android con Capacitor `8.7.1`:** `pnpm build`, `pnpm exec cap add android` y `pnpm exec cap sync android`.
3. **Endurecimiento técnico nativo de `android/`, `capacitor.config.ts` y `.gitattributes`:**
   - Seguridad SQLite WAL y privacidad (`android:allowBackup="false"`, `android:fullBackupContent="false"`, `data_extraction_rules.xml`, `android:usesCleartextTraffic="false"`), protegiendo tanto la BD como los datos bancarios/CLABE (`transfer_*`) y el archivo QR local de transferencia (`RF-36`).
   - Comportamiento de teclado, orientación y multitarea (`android:windowSoftInputMode="adjustResize"`, orientación libre para smartphone y tableta XPPen, y `launchMode="singleTask"` + `configChanges` en `MainActivity` validado para alternar rápidamente hacia apps NFC externas como *Point Tap* / *Clip Tap* y regresar sin recargar el WebView — `UAT-10`).
   - `file_paths.xml` con `cache-path` y `files-path` para `@capacitor/share`.
   - `signingConfigs.release` condicional en `android/app/build.gradle` compatible tanto con firmas locales (`android/keystore.properties`) como con el pipeline automático de firma de `.github/workflows/release.yml`.
   - Configuración nativa Edge-to-Edge (`SystemBars` y `StatusBar` en `capacitor.config.ts` para Android 15/16 / `targetSdk 36`).
   - `android/gradle.properties` 100 % portable (sin rutas Windows hardcodeadas) y `android/gradlew` con finales de línea `LF` y permiso ejecutable `+x`.
4. **Automatización segura local y diagnóstico (`scripts/` y `package.json`):**
   - `scripts/android-gradle.mjs` para invocar `./gradlew` / `gradlew.bat` con JDK 21 inyectado solo al subproceso.
   - Scripts `android:sync`, `android:apk:debug` y `android:apk:release` en `package.json`.
   - Ampliación de `scripts/android-doctor.mjs` para verificar `platforms/android-36`, `build-tools`, `sdkmanager` y alertar si `android/gradle.properties` contiene `org.gradle.java.home` con ruta local.
5. **Actualización documental:** alinear [`docs/LOCAL_ANDROID_SETUP.md`](../LOCAL_ANDROID_SETUP.md), [`CHANGELOG.md`](../../CHANGELOG.md), [`docs/stack_tecnologico.md`](../stack_tecnologico.md) (registrando `@capacitor/clipboard` en §3.2 si se aprueba) y [`docs/planImplementacion_LectorPobre_POS.md`](../planImplementacion_LectorPobre_POS.md) (corrigiendo rutas hacia `implementationPlans/Subplan_Fase1_LectorPobre_POS.md` y `Subplan_Fase2_LectorPobre_POS.md`).
6. **Compilación verificada, prueba en dispositivo (`adb`) y puertas de calidad:** compilar `app-debug.apk`, inspeccionar el artefacto, ejecutar `pnpm run android:doctor -- --strict`, probar instalación, retorno *background → foreground* y logs vía `adb` en dispositivo físico (o declarar explícitamente como UAT pendiente si no hay dispositivo conectado) y aprobar las 4 puertas locales + `SEC-01`.

### Qué NO entra en Fase 2 (Prohibido anticipar)

- **No** implementar entidades de dominio, puertos ni servicios (`src/core/*` es Fase 3.1).
- **No** crear migraciones ni repositorios SQLite (`001_initial_schema.sql` de 25 tablas —incluida `ticket_payments` de Pago Mixto `RF-38`— y `src/database/*` son Fase 3.2).
- **No** implementar adaptadores nativos TypeScript en `src/platform/capacitor/*.ts` (es Fase 3.3).
- **No** instalar `sql.js` ni configurar Vercel o GitHub Pages (es Fase 4).
- **No** generar ni versionar archivos `.keystore`, `.jks` ni `keystore.properties` dentro del repositorio (`SEC-01`).
- **No** incorporar funcionalidades o permisos fuera de alcance reforzados en `ERS v1.5`: **cero login/roles (`RF-27`)**, **cero impresión térmica/ESC-POS (`RF-15`)**, **cero SDK *Tap to Pay* embebido**, **cero permiso `android.permission.NFC`**, **cero pasarelas bancarias/PCI**, **cero permisos invasivos `READ_MEDIA_IMAGES` / `READ_EXTERNAL_STORAGE`**, **cero SDK directo de Sanity** ni **compilación Tauri v2**.

---

## 2. Auditoría del Entorno Local y Toolchain Real Verificado

### 2.1 Estado real de la máquina local (auditado en `chore/phase2-androidsetup`)

| Componente | Estado detectado | Diagnóstico y acción requerida |
|---|---|---|
| **Rama Git** | `chore/phase2-androidsetup` | Rama de trabajo activa. Nota: `docs/Subplan_Fase1_LectorPobre_POS.md` figura movido a `docs/implementationPlans/Subplan_Fase1_LectorPobre_POS.md`. |
| **Node.js** | `v24.16.0` (`[OK]`) | Cumple `>= 22.0.0`. |
| **pnpm** | `v12.18.0` (`[OK]`) | Cumple `>= 12.0.0` (`packageManager` fijado en `package.json`). |
| **`JAVA_HOME` global** | `C:\Program Files\Java\jdk-25.0.1` (`[WARN]`) | Se conserva sin modificar en el sistema; incompatible directamente con Gradle 8.14 / AGP 8.13. |
| **JDK 21 LTS local** | `C:\Program Files\Java\jdk-21` (`21.0.1+12-LTS-29`) | **Ya instalado.** No requiere reinstalación; solo activación por sesión o vía `scripts/android-gradle.mjs`. |
| **`ANDROID_HOME` / SDK** | `[MISSING]` | No existe SDK en `%LOCALAPPDATA%\Android\Sdk`, `C:\Android\Sdk` ni instalación de Android Studio. |
| **`adb` / `sdkmanager`** | `[MISSING]` | Se instalarán con Android Command-Line Tools y `platform-tools` en el Bloque B. |
| **Carpeta `android/`** | `[WARN]` | Aún no generada; se creará en el Bloque C con `pnpm exec cap add android`. |

### 2.2 Matriz técnica real de `@capacitor/android@8.7.1` y `@capacitor-community/sqlite@8.1.1`

Verificada directamente contra la plantilla empaquetada en `node_modules/@capacitor/cli/assets/android-template.tar.gz` y `node_modules/@capacitor-community/sqlite/android/build.gradle`:

| Parámetro nativo | Valor real en plantilla / plugin | Impacto en Fase 2 |
|---|---|---|
| **Gradle Wrapper** | `gradle-8.14.3-all.zip` | Exige JDK 21 LTS para ejecutar el daemon de Gradle y compilar Java/Kotlin sin `Unsupported class file major version`. |
| **Android Gradle Plugin (AGP)** | `8.13.0` | Compatible con Gradle `8.14.3` y JDK 21; soporta empaquetado moderno `jniLibs.useLegacyPackaging = false`. |
| **`minSdkVersion`** | `24` (Android 7.0 Nougat) | Cubre smartphones Android vigentes y tabletas XPPen Magic Drawing / Note Pad. |
| **`compileSdkVersion` / `targetSdkVersion`** | `36` (Android 16) | Activa **Edge-to-Edge obligatorio** y exige API 36 instalada en el SDK local. |
| **Compatibilidad Java** | `JavaVersion.VERSION_21` | `sqlite` declara `sourceCompatibility` y `targetCompatibility` en `VERSION_21`. |
| **SQLite nativo** | `net.zetetic:sqlcipher-android:4.17.0@aar` + `androidx.sqlite:sqlite:2.4.0` + `androidx.room:room-runtime:2.6.1` | Librerías nativas `.so` (JNI) incluidas en el `.apk`; requieren alineación compatible con páginas de 16 KB en Android 15/16. |
| **Plugins Capacitor instalados (`package.json`) + alta recomendada** | **Ya instalados (7):** `@capacitor/app`, `@capacitor/filesystem`, `@capacitor/haptics`, `@capacitor/preferences`, `@capacitor/share`, `@capacitor/status-bar`, `@capacitor-community/sqlite`.<br>**Recomendado en Fase 2 (8.º):** `@capacitor/clipboard@^8.0.0` (`peerDependencies: @capacitor/core >= 8.0.0`, `0` permisos extra en `AndroidManifest.xml`). | Los 8 plugins se registran en `capacitor.settings.gradle` y `capacitor.plugins.json` al correr `cap add android` / `cap sync android`; `@capacitor/clipboard` garantiza `IDeviceFeedbackAdapter.copyText` (`RF-36`) vía `android.content.ClipboardManager` nativo. |

---

## 3. Decisiones Técnicas Clave de Experto Android

### Decisión 1 (CRÍTICA) — Mantener `android/gradle.properties` 100 % portable para no romper CI (`ubuntu-24.04`)
- **Problema:** Si se escribe `org.gradle.java.home=C:/Program Files/Java/jdk-21` dentro de `android/gradle.properties` (archivo versionado en Git), Gradle fallará inmediatamente en los runners Linux de `.github/workflows/ci.yml` (`android-apk-build`) y `.github/workflows/release.yml` (`build-and-release-apk`), donde Temurin JDK 21 se instala en `/opt/hostedtoolcache/...`.
- **Solución adoptada:** Mantener `android/gradle.properties` libre de rutas locales del desarrollador. En Windows, activar JDK 21 mediante:
  1. La variable de sesión PowerShell (`$env:JAVA_HOME = 'C:\Program Files\Java\jdk-21'; $env:Path = "$env:JAVA_HOME\bin;$env:Path"`), y
  2. El wrapper Node **`scripts/android-gradle.mjs`** (`pnpm run android:apk:debug`), que detecta JDK 21 en el equipo y lo inyecta **únicamente en el `env` del subproceso Gradle**, dejando intacto el `JAVA_HOME` global (JDK 25) y el build de CI.

### Decisión 2 — Protección anti-corrupción SQLite WAL y privacidad de datos (`allowBackup="false"`)
- **Problema:** La plantilla por defecto de Capacitor trae `android:allowBackup="true"`. En una app POS con SQLite en modo **WAL** (`PRAGMA journal_mode = WAL`), Android Auto Backup puede respaldar o restaurar el archivo `.db` sin sincronía con `-wal`/`-shm`, provocando corrupción silenciosa o mezcla de ventas/cortes a través de Google Drive. Además, con `ERS v1.5` (`RF-36`), `app_settings` y el almacenamiento privado guardan datos bancarios de transferencia (`transfer_*`: CLABE, banco, beneficiario) y la imagen QR local de cobro.
- **Solución adoptada:** Fijar `android:allowBackup="false"`, `android:fullBackupContent="false"`, `android:dataExtractionRules="@xml/data_extraction_rules"` (API 31+) y `android:usesCleartextTraffic="false"` en `AndroidManifest.xml`. Así se protege la integridad de SQLite WAL y se evita exponer datos bancarios/QR a respaldos automáticos en la nube; los respaldos se realizan exclusivamente de forma explícita en 1 toque (`RF-24`) tras ejecutar `PRAGMA wal_checkpoint(TRUNCATE);`.

### Decisión 3 — Soporte Edge-to-Edge obligatorio en Android 15/16 (`targetSdk 36`)
- **Problema:** Con `targetSdkVersion = 36`, Android fuerza renderizado *edge-to-edge* detrás de la barra de estado y barra de navegación gestual. Si el WebView no recibe los *insets* seguros o el teclado virtual tapa inputs, el operador pierde visibilidad del botón de cobro o campos de precio.
- **Solución adoptada:** Configurar el plugin **`SystemBars`** nativo de Capacitor 8 en `capacitor.config.ts` con `insetsHandling: 'css'` e `initialViewportFitValueHint: 'cover'` (complementado con `StatusBar: { overlaysWebView: false }` y `viewport-fit=cover` ya presente en `index.html`), y añadir `android:windowSoftInputMode="adjustResize"` en `MainActivity` dentro de `AndroidManifest.xml`. Esto garantiza el funcionamiento correcto de `env(safe-area-inset-*)` y `--safe-area-inset-*` tanto en Chromium `< 140` como `>= 140`.

### Decisión 4 — Ergonomía dual Smartphone + Tableta XPPen (`RC-01`)
- **Decisión:** Conservar `android:screenOrientation` sin restricción (`unspecified`) en `MainActivity` para operar en vertical en smartphones (`360×800 px`) y en horizontal/vertical en tabletas XPPen (`768–1279 px`, *Split View* con dedo y lápiz óptico). Mantener completo el atributo `android:configChanges` del template de Capacitor para evitar recargas destructivas del WebView al rotar la tableta.

### Decisión 5 — Firma dual Local + CI (`.github/workflows/release.yml`) y empaquetado `jniLibs`
- **Problema:** Si `android/app/build.gradle` exige `keystore.properties` incondicionalmente, `./gradlew assembleRelease` fallará en `release.yml` (CI firma después el APK sin firmar con `zipalign` + `apksigner` usando GitHub Secrets). Por otro lado, sin `signingConfigs.release` condicional, no sería posible compilar un release firmado en local.
- **Solución adoptada:** En `android/app/build.gradle`, definir `signingConfigs.release` dentro de un bloque `if (keystorePropertiesFile.exists())` leyendo `android/keystore.properties` (ignorado por Git). De este modo:
  - En **CI (`release.yml`)**: no existe `android/keystore.properties`, por lo que `./gradlew assembleRelease` produce el APK sin firmar en `android/app/build/outputs/apk/release/` y el workflow ejecuta `zipalign -p -f 4`, `apksigner sign` y `apksigner verify`.
  - En **local**: si existe `android/keystore.properties` apuntando a `%USERPROFILE%\.android-keys\lectorpobre-pos.keystore`, `.\gradlew.bat assembleRelease` firma directamente el `.apk`.
- Además, incluir `packaging { jniLibs { useLegacyPackaging = false } }` en `android/app/build.gradle` para asegurar la alineación moderna (16 KB) de librerías nativas como `sqlcipher-android`.

### Decisión 6 — Mínimo privilegio en permisos, `FileProvider` y selección de QR local sin permisos de galería
- **Permisos:** Mantener únicamente `android.permission.INTERNET` en `AndroidManifest.xml` (requerido para descarga opcional de miniaturas cacheadas `RF-07`, sin bloquear jamás la operación offline). **Prohibido** declarar `android.permission.NFC`, `CAMERA`, `BLUETOOTH*`, `ACCESS_FINE_LOCATION`, `READ_MEDIA_IMAGES`, `READ_EXTERNAL_STORAGE` o `WRITE_EXTERNAL_STORAGE`.
- **`pickImageFile` para QR de Transferencia (`RF-36`, cero `BLOB`s):** En Android API 24–36 (`targetSdk 36`), la selección del archivo de imagen QR en Ajustes (`IFileTransferAdapter.pickImageFile`) utiliza **Android Photo Picker / Storage Access Framework (SAF)** mediante `<input type="file" accept="image/*" />` atendido por `WebChromeClient.onShowFileChooser`, el cual **no requiere permisos declarados**. La imagen elegida se copia al almacenamiento privado (`Directory.Data` vía `@capacitor/filesystem`) y se renderiza en `TransferPaymentInfoModal` con `Capacitor.convertFileSrc(...)` bajo `https://localhost` (`allowMixedContent: false`, `usesCleartextTraffic="false"`).
- **`FileProvider` (`file_paths.xml`):** Conservar `<cache-path name="my_cache_images" path="." />` y añadir `<files-path name="app_files" path="." />` (evaluando en runtime con `@capacitor/filesystem` / `@capacitor/share`) para compartir de forma segura CSVs `P6.5-C`, PDFs de tickets/notas y respaldos `.db` sin exponer rutas internas no autorizadas ni requerir almacenamiento externo amplio.

### Decisión 7 — Normalización Git `LF` / `CRLF` y permiso `+x` en `android/gradlew`
- **Problema:** En Windows, `cap add android` genera `android/gradlew` sin permiso ejecutable en el índice Git y con riesgo de conversión `CRLF` si no está cubierto explícitamente en `.gitattributes`, lo que provoca fallos en `ubuntu-24.04` aunque el workflow ejecute `chmod +x gradlew`.
- **Solución adoptada:** Agregar reglas explícitas en `.gitattributes` para `gradlew`, `*.gradle`, `*.properties`, `*.xml`, `*.java`, `*.pro` como `text eol=lf` (manteniendo `*.bat text eol=crlf`) y registrar el bit ejecutable con `git update-index --chmod=+x android/gradlew`.

### Decisión 8 — Soporte nativo para Asistentes Offline en Caja (`RF-36`, `UAT-10`)
- **`@capacitor/clipboard@^8.0.0`:** En Android WebView, `navigator.clipboard.writeText()` suele fallar o ser bloqueado por políticas de foco/gesto del usuario al pulsar *"Copiar monto"* en `CheckoutSheet`. Instalar `@capacitor/clipboard@^8.0.0` (`peerDependencies: @capacitor/core >= 8.0.0`, `0` permisos adicionales) habilita `android.content.ClipboardManager` nativo y confiable detrás de `IDeviceFeedbackAdapter.copyText` (que se implementará en Fase 3.2/3.3).
- **Multitarea fluida hacia *Point Tap* / *Clip Tap*:** Conservar `android:launchMode="singleTask"` y `android:configChanges` en `MainActivity` asegura que, al cambiar de app para pegar el monto en *Mercado Pago Point Tap* o *Clip Tap* y volver a `LectorPobre POS`, Android reanude la instancia existente del WebView sin recargar la app ni perder el modal de cobro ni el borrador abierto.

---

## 4. Diseño Detallado de Implementación Paso a Paso

Ejecuta los **6 bloques en orden estricto** desde la raíz `C:\Users\j_pab\Documents\dev\lectorPobre-pos` en **Windows PowerShell 5.1** (recordando separar sentencias con `;`, nunca `&&`, y comprobar `$LASTEXITCODE`).

---

### Bloque A — Verificación de Dependencias, `.env.local` y Activación de JDK 21 en Sesión

1. **Verificar instalación y builds nativos aprobados (`better-sqlite3`, `esbuild`):**
   ```powershell
   pnpm install --frozen-lockfile; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
   ```
   *(Nota: `pnpm-workspace.yaml` ya declara `allowBuilds` para `better-sqlite3` y `esbuild`; si pnpm solicitara confirmación interactiva en un entorno limpio, ejecutar `npx pnpm approve-builds`).*
2. **Preparar `.env.local` sin sobrescribir configuración previa:**
   ```powershell
   pnpm run setup; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
   ```
3. **Activar JDK 21 LTS únicamente en la ventana PowerShell actual (conservando JDK 25 global):**
   ```powershell
   $env:JAVA_HOME = 'C:\Program Files\Java\jdk-21'; $env:Path = "$env:JAVA_HOME\bin;$env:Path"
   java -version
   ```
   Confirmar salida `java version "21.0.1" ... LTS`.
4. **(Recomendado para `RF-36` — previa aprobación) Instalar `@capacitor/clipboard@^8.0.0` antes de generar `android/`:**
   ```powershell
   pnpm add @capacitor/clipboard@^8.0.0; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
   pnpm install --frozen-lockfile; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
   ```
   *(Verifica que `pnpm-lock.yaml` quede consistente y sin scripts bloqueados en `pnpm-workspace.yaml` antes de `cap add android`).*

---

### Bloque B — Instalación y Configuración del Android SDK en Windows

> **Estado actual verificado:** No existe Android SDK instalado todavía en el equipo. Se recomienda **Opción A (Android Command-Line Tools)** por ligereza y control exacto, o **Opción B (Android Studio)** si además deseas administrar emuladores AVD desde interfaz gráfica.

#### Opción A (Recomendada — Ligera sin IDE pesado)
1. Descargar **Command line tools only (Windows)** (`commandlinetools-win-*_latest.zip`) desde [developer.android.com/studio](https://developer.android.com/studio#command-line-tools-only).
2. Crear la estructura exacta exigida por Android SDK y descomprimir dentro el contenido interno de `cmdline-tools\` (`bin/`, `lib/`, `NOTICE.txt`, `source.properties`):
   ```powershell
   $sdkRoot = "$env:LOCALAPPDATA\Android\Sdk"
   $latestDir = "$sdkRoot\cmdline-tools\latest"
   New-Item -ItemType Directory -Force -Path $latestDir | Out-Null
   ```
   Verificar que exista exactamente **`%LOCALAPPDATA%\Android\Sdk\cmdline-tools\latest\bin\sdkmanager.bat`** (evitar el error común `cmdline-tools\latest\cmdline-tools\bin\...`).

#### Opción B (Alternativa — Android Studio)
1. Instalar Android Studio y abrir **More Actions → SDK Manager**.
2. Confirmar ubicación `%LOCALAPPDATA%\Android\Sdk`.
3. Instalar **Android 16 (API 36)**, **Android 15 (API 35)**, **Android SDK Build-Tools 36.0.0** (y `35.0.0`) y **Android SDK Platform-Tools**.

#### Configuración persistente de variables de usuario en Windows (sin sobrescribir el `Path` existente)
Ejecutar en PowerShell (solo una vez) para guardar `ANDROID_HOME` en el entorno de usuario y anexar `platform-tools` + `cmdline-tools\latest\bin` al `Path` de usuario de forma idempotente:

```powershell
$sdkRoot = "$env:LOCALAPPDATA\Android\Sdk"
[Environment]::SetEnvironmentVariable('ANDROID_HOME', $sdkRoot, 'User')

$userPath = [Environment]::GetEnvironmentVariable('Path', 'User')
$parts = if ($userPath) { $userPath -split ';' | Where-Object { $_ -ne '' } } else { @() }
$needed = @(
  "$sdkRoot\platform-tools",
  "$sdkRoot\cmdline-tools\latest\bin"
)
foreach ($entry in $needed) {
  if ($parts -notcontains $entry) { $parts += $entry }
}
[Environment]::SetEnvironmentVariable('Path', ($parts -join ';'), 'User')
```

Cargar las variables en la sesión actual (manteniendo JDK 21 activo):
```powershell
$env:ANDROID_HOME = "$env:LOCALAPPDATA\Android\Sdk"
$env:Path = "$env:JAVA_HOME\bin;$env:ANDROID_HOME\platform-tools;$env:ANDROID_HOME\cmdline-tools\latest\bin;$env:Path"
```

#### Instalación de paquetes SDK y aceptación de licencias
```powershell
sdkmanager --licenses; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
sdkmanager "platform-tools" "platforms;android-36" "build-tools;36.0.0" "platforms;android-35" "build-tools;35.0.0"; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
adb version; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
pnpm run android:doctor
```

---

### Bloque C — Generación Inicial del Proyecto Nativo `android/` con Capacitor `8.7.1`

1. Compilar el bundle de producción web (`dist/`) para que `cap add android` encuentre `webDir`:
   ```powershell
   pnpm build; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
   ```
2. Generar la carpeta nativa `android/` y sincronizar plugins y assets iniciales:
   ```powershell
   pnpm exec cap add android; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
   pnpm exec cap sync android; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
   ```
3. **Verificación de higiene Git (`SEC-01`):**
   - Confirmar que **SÍ** se rastrearán: `android/build.gradle`, `android/settings.gradle`, `android/variables.gradle`, `android/gradle.properties`, `android/gradlew`, `android/gradlew.bat`, `android/gradle/wrapper/*`, `android/app/build.gradle`, `android/app/proguard-rules.pro`, `android/app/src/main/AndroidManifest.xml`, `android/app/src/main/java/com/lectorpobre/pos/MainActivity.java`, `android/app/src/main/res/**`.
   - Confirmar que **NO** aparecen en `git status` (quedan ignorados por `android/.gitignore` y `.gitignore` raíz): `android/app/src/main/assets/public/`, `android/app/src/main/assets/capacitor.config.json`, `android/app/src/main/assets/capacitor.plugins.json`, `android/app/src/main/res/xml/config.xml`, `android/capacitor-cordova-android-plugins/`, `android/.gradle/`, `android/app/build/`, `android/local.properties`, `*.apk`.

---

### Bloque D — Endurecimiento del Proyecto Nativo `android/`, `capacitor.config.ts` y `.gitattributes`

Aplicar exactamente los siguientes ajustes sobre los archivos generados:

1. **Crear `android/app/src/main/res/xml/data_extraction_rules.xml`:**
   Deshabilita respaldo en la nube y transferencia directa entre dispositivos para proteger SQLite WAL en Android 12+ (API 31+):
   ```xml
   <?xml version="1.0" encoding="utf-8"?>
   <data-extraction-rules>
       <cloud-backup>
           <exclude domain="root" path="." />
           <exclude domain="file" path="." />
           <exclude domain="database" path="." />
           <exclude domain="sharedpref" path="." />
       </cloud-backup>
       <device-transfer>
           <exclude domain="root" path="." />
           <exclude domain="file" path="." />
           <exclude domain="database" path="." />
           <exclude domain="sharedpref" path="." />
       </device-transfer>
   </data-extraction-rules>
   ```

2. **Actualizar `android/app/src/main/AndroidManifest.xml`:**
   - En `<application>`:
     - `android:allowBackup="false"`
     - `android:fullBackupContent="false"`
     - `android:dataExtractionRules="@xml/data_extraction_rules"`
     - `android:usesCleartextTraffic="false"`
   - En `<activity android:name=".MainActivity">`:
     - Añadir `android:windowSoftInputMode="adjustResize"` (evita que el teclado numérico o calculadora de cambio tape botones de cobro o campos de precio).
     - Mantener `android:exported="true"`, `android:launchMode="singleTask"` y `android:configChanges` completo (clave para alternar hacia *Point Tap* / *Clip Tap* y volver sin recargar el WebView — `RF-36`, `UAT-10`), **sin** fijar `screenOrientation` (permitiendo uso en vertical en smartphone y horizontal/vertical en tableta XPPen).
   - Mantener `<provider>` de `FileProvider` y únicamente `<uses-permission android:name="android.permission.INTERNET" />` (**sin** `NFC`, `READ_MEDIA_IMAGES` ni `READ/WRITE_EXTERNAL_STORAGE`).

3. **Actualizar `android/app/src/main/res/xml/file_paths.xml`:**
   Incluir acceso controlado tanto a caché como a archivos internos para compartición de CSV `P6.5-C`, PDFs y backups `.db`:
   ```xml
   <?xml version="1.0" encoding="utf-8"?>
   <paths xmlns:android="http://schemas.android.com/apk/res/android">
       <cache-path name="my_cache_images" path="." />
       <files-path name="app_files" path="." />
   </paths>
   ```

4. **Ajustar `android/gradle.properties` (sin rutas locales):**
   - Actualizar `org.gradle.jvmargs=-Xmx2048m` (mayor estabilidad en compilaciones con `sqlcipher-android` y AGP 8.13).
   - Habilitar `org.gradle.caching=true` y conservar `android.useAndroidX=true`.
   - **Prohibido** escribir `org.gradle.java.home` en este archivo (rompería CI en Linux).

5. **Endurecer `android/app/build.gradle`:**
   - Alinear `versionCode 1` y `versionName "0.1.0"` (coherente con `package.json`).
   - Verificar `namespace = "com.lectorpobre.pos"` y `applicationId "com.lectorpobre.pos"`.
   - Agregar configuración `packaging { jniLibs { useLegacyPackaging = false } }` para alineación nativa (16 KB) compatible con `sqlcipher-android`.
   - Agregar bloque `signingConfigs.release` condicional leyendo `../keystore.properties` (en raíz o `android/keystore.properties`, manteniendo la convención `android/keystore.properties`):
     ```groovy
     def keystorePropertiesFile = file('../keystore.properties')
     def keystoreProperties = new Properties()
     if (keystorePropertiesFile.exists()) {
         keystorePropertiesFile.withInputStream { keystoreProperties.load(it) }
     }
     ```
     Y asignar `signingConfig signingConfigs.release` en `buildTypes.release` **solo si** `keystorePropertiesFile.exists()` es verdadero (para no romper `release.yml` cuando `USE_SIGNED_RELEASE=true` firma en un paso separado con `apksigner`).

6. **Blindar `android/.gitignore`:**
   - Descomentar `*.jks` y `*.keystore`, y añadir `keystore.properties` explícitamente para reforzar la protección local junto al `.gitignore` de la raíz.

7. **Actualizar `capacitor.config.ts`:**
   - Añadir la configuración de `SystemBars` de Capacitor 8 (`insetsHandling: 'css'`, `initialViewportFitValueHint: 'cover'`) junto a `StatusBar: { overlaysWebView: false }` y `android: { allowMixedContent: false }` para soportar *edge-to-edge* sin solapamientos en Android 15/16 (`targetSdk 36`).

8. **Normalizar finales de línea en `.gitattributes` y permiso `+x` de `gradlew`:**
   - Añadir en `.gitattributes` reglas explícitas `text eol=lf` para `gradlew`, `*.gradle`, `*.properties`, `*.xml`, `*.java` y `*.pro` (conservando `*.bat text eol=crlf`).
   - Ejecutar `git update-index --chmod=+x android/gradlew` tras generar `android/` para asegurar ejecución directa en `ubuntu-24.04`.

---

### Bloque E — Automatización Segura (`scripts/`, `package.json`) y Documentación Interna

1. **Crear `scripts/android-gradle.mjs`:**
   - Script Node ESM puro que ejecuta `gradlew.bat` (Windows) o `./gradlew` (Linux/macOS) usando `spawnSync` **sin `shell: true`** (mitiga DEP0190 e inyección de comandos).
   - Acepta únicamente tareas permitidas en lista blanca (`assembleDebug`, `assembleRelease`, `clean`, `testDebugUnitTest`, `lintDebug`).
   - Resuelve automáticamente **JDK 21 LTS**:
     1. Verifica si `process.env.JAVA_HOME` ya apunta a JDK 21.
     2. Si no, en Windows busca rutas estándar (`C:\Program Files\Java\jdk-21` y carpetas `jdk-21*` en `C:\Program Files\Eclipse Adoptium` o `C:\Program Files\Java`).
     3. Inyecta `JAVA_HOME` y antepone `<jdk21>/bin` al `PATH` **únicamente en las variables de entorno del proceso hijo Gradle**.
     4. Si no encuentra JDK 21, falla con código `1` y mensaje claro en español indicando instalar Temurin 21.
   - Si recibe `assembleRelease` y no existe `android/keystore.properties`, advierte claramente en consola que se generará un `.apk` release sin firmar (comportamiento esperado en CI antes de `apksigner`).

2. **Agregar scripts convenientes en `package.json`:**
   - `"android:sync": "pnpm build && pnpm exec cap sync android"` *(Nota: en `package.json`, los scripts internos corren bajo `/bin/sh` en Linux y `cmd.exe` en Windows, donde `&&` es válido y estándar; o usar `vite build` + script si se prefiere consistencia multiplataforma)*.
   - `"android:apk:debug": "node scripts/android-gradle.mjs assembleDebug"`
   - `"android:apk:release": "node scripts/android-gradle.mjs assembleRelease"`

3. **Mejorar `scripts/android-doctor.mjs`:**
   - Añadir verificación de `platforms/android-36` (requerido por `compileSdkVersion = 36` de Capacitor 8) y `build-tools/` dentro de `ANDROID_HOME`.
   - Añadir verificación de `sdkmanager` disponible.
   - Añadir chequeo defensivo en `android/gradle.properties`: reportar `[WARN]` si detecta `org.gradle.java.home=` con ruta local para prevenir rotura de CI en `ubuntu-24.04`.
   - Añadir pruebas unitarias si se extrae lógica pura o verificar cobertura `>= 90 %` en cualquier módulo dentro de `src/` que se modifique (nota: `scripts/` está excluido en `vitest.config.ts` / `sonar-project.properties`, pero debe pasar `eslint` y pruebas manuales de ejecución).

4. **Actualizar documentación interna:**
   - **`docs/LOCAL_ANDROID_SETUP.md`:**
     - Corregir §1.3 reemplazando la recomendación de poner `org.gradle.java.home` en `android/gradle.properties` por el uso de `pnpm run android:apk:debug` (`scripts/android-gradle.mjs`) o sesión PowerShell (`$env:JAVA_HOME`), explicando que `gradle.properties` debe permanecer portable para CI Linux.
     - Actualizar la ruta de `keystore.properties` a `android/keystore.properties` acorde a `android/app/build.gradle`.
     - Actualizar ejemplos de SDK a `platforms;android-36` y `build-tools;36.0.0` (manteniendo `android-35` como opcional).
   - **`docs/planImplementacion_LectorPobre_POS.md`:**
     - Actualizar §4 (paso 4) retirando la instrucción de `org.gradle.java.home` dentro de `android/gradle.properties` y referenciando `implementationPlans/Subplan_Fase2_LectorPobre_POS.md` y `scripts/android-gradle.mjs` (y corregir el enlace de Fase 1 hacia `implementationPlans/Subplan_Fase1_LectorPobre_POS.md`).
   - **`docs/stack_tecnologico.md`:**
     - Registrar `@capacitor/clipboard` en §3.2 junto a los plugins nativos usados por `IDeviceFeedbackAdapter.copyText` (`RF-36`) si se aprueba su instalación.
   - **`CHANGELOG.md`:**
     - Documentar bajo `## [Unreleased]` la inicialización de `android/`, endurecimiento de seguridad Android, `@capacitor/clipboard` (si aplica), soporte `SystemBars` edge-to-edge y scripts `android-gradle.mjs`.

---

### Bloque F — Compilación del `.apk` Base, Prueba en Dispositivo (`adb`) y Puertas de Calidad

1. **Verificar diagnóstico estricto:**
   ```powershell
   $env:JAVA_HOME = 'C:\Program Files\Java\jdk-21'; $env:Path = "$env:JAVA_HOME\bin;$env:Path"
   pnpm run android:doctor -- --strict; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
   ```
   Todos los controles deben reportar `[OK]`.

2. **Compilar el `.apk` Debug base de extremo a extremo:**
   ```powershell
   pnpm build; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
   pnpm exec cap sync android; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
   pnpm run android:apk:debug; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
   ```
   Confirmar que exista `android\app\build\outputs\apk\debug\app-debug.apk` con tamaño no nulo.

3. **Inspección técnica del `.apk` compilado:**
   - Verificar metadatos (`package: name='com.lectorpobre.pos'`, `sdkVersion:'24'`, `targetSdkVersion:'36'`, permisos mínimos) usando `aapt2 dump badging` desde `%LOCALAPPDATA%\Android\Sdk\build-tools\36.0.0\aapt2.exe` (si está disponible) y firma debug con `apksigner.bat verify --print-certs`.

4. **Prueba de humo en dispositivo real (`adb` — Smartphone Android y/o Tableta XPPen):**
   - Conectar dispositivo con **Depuración USB** activa:
     ```powershell
     adb devices
     adb install -r android\app\build\outputs\apk\debug\app-debug.apk
     adb shell am start -n com.lectorpobre.pos/.MainActivity
     ```
   - Validar visualmente en pantalla:
     - Arranca el shell "LectorPobre POS" sin pantalla en blanco ni solapamiento con la barra de estado o gestos inferiores (*edge-to-edge* `targetSdk 36`).
     - Rotación vertical ↔ horizontal fluida sin pérdida de estado.
     - **Retorno *background → foreground* (`UAT-10` / `RF-36`):** enviar la app a segundo plano (botón *Home* o abrir otra app), volver a `LectorPobre POS` y confirmar que `MainActivity` (`singleTask`) conserva la vista intacta sin recargar el WebView.
     - Revisar logs sin errores fatales:
       ```powershell
       adb logcat -d | Select-String "Capacitor|chromium|AndroidRuntime|FATAL"
       ```
   - *(Si en el momento de ejecución no hay smartphone ni tableta XPPen conectados, declarar explícitamente esta prueba física como UAT pendiente en el reporte final sin simular resultados).*

5. **Ejecutar las 4 puertas locales + verificación de esquema + auditoría `SEC-01`:**
   ```powershell
   pnpm exec vue-tsc --noEmit; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
   pnpm lint; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
   pnpm run test:coverage; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
   pnpm build; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
   pnpm run db:verify; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
   git status --short
   ```
   *(Nota: `pnpm run db:verify` ya valida la lista esperada de **25 tablas** alineada con `v2.5`, saliendo limpio en Fase 2 mientras `001_initial_schema.sql` siga pendiente hasta Fase 3.2).*
   Confirmar que `git status` no muestre `.apk`, `.keystore`, `.jks`, `keystore.properties`, `android/local.properties`, `android/.gradle/`, `android/app/build/` ni `.env.local`.

---

## 5. Precauciones, Seguridad (`SEC-01`) y Solución de Problemas Frecuentes

| Síntoma / Riesgo | Causa raíz | Prevención / Solución en Fase 2 |
|---|---|---|
| **CI `ubuntu-24.04` falla al compilar Android** | `org.gradle.java.home` con ruta `C:/...` en `android/gradle.properties` | Nunca agregar `org.gradle.java.home` a `gradle.properties`; usar `pnpm run android:apk:debug` (`scripts/android-gradle.mjs`) o `$env:JAVA_HOME` en sesión. |
| **`./gradlew: Permission denied` o `/usr/bin/env: 'sh\r'` en CI** | `gradlew` guardado con `CRLF` o sin bit `+x` desde Windows | Regla `gradlew text eol=lf` en `.gitattributes` + `git update-index --chmod=+x android/gradlew`. |
| **`Unsupported class file major version 69` en local** | Gradle corrió con JDK 25 global | Usar `pnpm run android:apk:debug` o activar JDK 21 en sesión PowerShell 5.1. |
| **`sdkmanager` no reconocido o error `cmdline-tools`** | Descompresión anidada `cmdline-tools\latest\cmdline-tools\bin` | Mover el contenido interno para que exista `cmdline-tools\latest\bin\sdkmanager.bat`. |
| **Corrupción silenciosa SQLite WAL tras reinstalar/respaldar en Google** | `android:allowBackup="true"` por defecto en Capacitor | Fijar `android:allowBackup="false"`, `fullBackupContent="false"` y `data_extraction_rules.xml`. |
| **Barra superior o teclado tapa controles en Android 15/16** | `targetSdk 36` aplica *edge-to-edge* por defecto | Configurar `SystemBars` (`insetsHandling: 'css'`) en `capacitor.config.ts` y `adjustResize` en `AndroidManifest.xml`. |
| **`INSTALL_FAILED_UPDATE_INCOMPATIBLE` al pasar a producción** | Cambio de firma `debug` → `.keystore` release | Conservar 1 única `.keystore` fuera del repo (`%USERPROFILE%\.android-keys\`); exportar backup `.db` antes de cambiar de firma `debug` a `release`. |
| **`navigator.clipboard.writeText()` falla al copiar monto en Android WebView (`RF-36`)** | Restricciones de foco/gesto en WebView al pulsar *"Copiar monto"* | Instalar `@capacitor/clipboard@^8.0.0` para usar `android.content.ClipboardManager` nativo en `IDeviceFeedbackAdapter.copyText`. |
| **Permisos rechazados/innecesarios al seleccionar QR local en Android 13–16 (`targetSdk 36`)** | Solicitar `READ_MEDIA_IMAGES` o `READ_EXTERNAL_STORAGE` manualmente | Usar Android Photo Picker / SAF (`<input type="file" accept="image/*" />`) + copiar a `Directory.Data` + `Capacitor.convertFileSrc(...)` sin declarar permisos de almacenamiento. |
| **Error de sintaxis en PowerShell 5.1** | Uso de `&&` en comandos encadenados | Separar siempre comandos con `;` y verificar `$LASTEXITCODE`. |

---

## 6. Propuesta de Commits Atómicos Manuales para Fase 2

> **Recordatorio (`AGENTS.md` §9):** Nunca ejecutar `git commit` o `git push` automáticamente. Entregar al usuario los comandos listos para auditar y ejecutar manualmente tras validar las puertas locales.

1. **`chore(deps): instalar @capacitor/clipboard para soporte nativo de portapapeles [RF-36]`** *(si se aprueba su inclusión)*
   - `package.json`, `pnpm-lock.yaml`
2. **`chore(android): inicializar proyecto nativo Android con Capacitor 8 y normalizar gradlew`**
   - `.gitattributes`
   - `android/build.gradle`, `android/settings.gradle`, `android/variables.gradle`, `android/gradle.properties`, `android/gradlew`, `android/gradlew.bat`, `android/gradle/wrapper/*`
   - `android/app/build.gradle`, `android/app/proguard-rules.pro`, `android/app/src/**`, `android/.gitignore`
   *(Aplicando previamente `git update-index --chmod=+x android/gradlew` y verificando que `android/app/src/main/assets/public/` y `build/` no se incluyan).*
3. **`chore(android): endurecer manifest, SystemBars edge-to-edge, firma condicional y FileProvider`**
   - `capacitor.config.ts`
   - `android/app/src/main/AndroidManifest.xml`, `android/app/src/main/res/xml/data_extraction_rules.xml`, `android/app/src/main/res/xml/file_paths.xml`, `android/app/build.gradle`, `android/gradle.properties`, `android/.gitignore`
   *(Nota: si se aplica el endurecimiento inmediatamente después de `cap add android`, los commits 2 y 3 pueden quedar separados: primero el template limpio + `.gitattributes`, luego el endurecimiento en diff limpio y auditable).*
4. **`chore(scripts): agregar wrapper Gradle JDK 21 y ampliar diagnóstico android:doctor`**
   - `scripts/android-gradle.mjs`, `scripts/android-doctor.mjs`, `package.json`
5. **`docs(android): actualizar guía LOCAL_ANDROID_SETUP.md, stack, plan maestro y CHANGELOG.md`**
   - `docs/LOCAL_ANDROID_SETUP.md`, `docs/stack_tecnologico.md`, `docs/planImplementacion_LectorPobre_POS.md`, `CHANGELOG.md`
   *(Si aún no se ha commiteado el movimiento de `Subplan_Fase1_LectorPobre_POS.md` hacia `docs/implementationPlans/`, incluir la reorganización de `docs/implementationPlans/` en un commit `docs(plans): organizar subplanes en docs/implementationPlans`)*

- **Etiquetas recomendadas para el PR hacia `develop` (`.github/release.yml`):** `chore`, `ci`, `documentation`.

---

## 7. Criterios de Aceptación (Definition of Done de Fase 2)

- [ ] `ANDROID_HOME` configurado apuntando a `%LOCALAPPDATA%\Android\Sdk` con `platform-tools` (`adb`), `platforms;android-36`, `build-tools;36.0.0` y licencias aceptadas.
- [ ] `pnpm run android:doctor -- --strict` reporta `[OK]` en todos los checks (`Node.js`, `pnpm`, `Java JDK` en sesión/wrapper, `ANDROID_HOME`, `adb`, `Proyecto android/`).
- [ ] Proyecto `android/` generado con Capacitor `8.7.1`, `android/gradlew` con finales `LF` y bit ejecutable `+x` en Git, y `android/gradle.properties` libre de rutas locales (`org.gradle.java.home` ausente).
- [ ] `@capacitor/clipboard@^8.0.0` instalado y sincronizado en `android/` (`capacitor.settings.gradle`) para soporte nativo de `RF-36` (*Copiar monto*).
- [ ] `AndroidManifest.xml` endurecido (`allowBackup="false"`, `data_extraction_rules.xml`, `usesCleartextTraffic="false"`, `windowSoftInputMode="adjustResize"`, orientación libre, mínimo privilegio con cero permisos `NFC` / `READ_MEDIA_IMAGES`), `file_paths.xml` completo y `SystemBars` configurado en `capacitor.config.ts`.
- [ ] `android/app/build.gradle` soporta `signingConfigs.release` condicional sin romper compilación sin `keystore.properties` en CI.
- [ ] `pnpm run android:apk:debug` compila exitosamente `android/app/build/outputs/apk/debug/app-debug.apk` en Windows manteniendo `JAVA_HOME` global del sistema en JDK 25.
- [ ] Prueba de humo con `adb devices` y `adb install -r` (incluyendo retorno *background → foreground* para validar `singleTask` sin recarga WebView) ejecutada en dispositivo físico Android / tableta XPPen (o declarada explícitamente como pendiente si no hubo hardware conectado).
- [ ] `pnpm exec vue-tsc --noEmit`, `pnpm lint`, `pnpm run test:coverage`, `pnpm build` y `pnpm run db:verify` pasan con `0` errores, sin archivos de prueba en `src/` y con `git status` limpio respecto a `SEC-01` (cero `.apk`, `.keystore`, `keystore.properties`, `local.properties` o `.env.local` rastreados).
