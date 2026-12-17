# Guía Local de Entorno Android y Compilación `.apk` (Windows 10/11)

> **Propósito:** Configurar tu entorno local en Windows para diagnosticar, compilar, firmar e instalar la aplicación **`lectorpobre-pos`** (`com.lectorpobre.pos`) en smartphones Android y tabletas **XPPen Magic Drawing / Note Pad** sin comprometer llaves privadas (`SEC-01`) ni perder la base de datos SQLite en actualizaciones.

---

## 1. Decisión de Java JDK: Conservar JDK Global y Usar JDK 21 LTS en Este Proyecto

**Capacitor 8** (y su Android Gradle Plugin) compilan proyectos Android con `JavaVersion.VERSION_21`:

- **JDK 17** falla por versión antigua (`invalid source release: 21`).
- **JDK 25** (u otras versiones superiores recientes) provoca errores de compatibilidad en Gradle 8.x / Kotlin DSL (`Unsupported class file major version`).
- **Decisión adoptada en `lectorpobre-pos`:** Si tu equipo ya tiene otra versión global en `JAVA_HOME` (por ejemplo **JDK 25** en `C:\Program Files\Java\jdk-25.0.1`), **no necesitas desinstalarla ni cambiar tu `JAVA_HOME` global**. Mantén tu JDK global y activa **JDK 21 LTS** únicamente dentro de las sesiones de este proyecto y en la configuración de Gradle.

### 1.1 Si aún no tienes JDK 21 instalado en el equipo

1. Descarga **Eclipse Temurin JDK 21 (LTS) — Windows x64 `.msi`** desde [Adoptium](https://adoptium.net/temurin/releases/?version=21).
2. Durante el instalador:
   - Instala en la ruta estándar (ej. `C:\Program Files\Eclipse Adoptium\jdk-21...` o `C:\Program Files\Java\jdk-21`).
   - Si deseas conservar otro JDK (como JDK 25) como predeterminado global, **desmarca** _"Set JAVA_HOME variable"_ y _"Add to PATH"_ durante el asistente.

### 1.2 Activar JDK 21 solo en tu sesión PowerShell 5.1 (para `android:doctor` y compilación)

Antes de ejecutar las pruebas de `pnpm run android:doctor` o compilar desde consola, ejecuta en esa ventana de PowerShell _(ajusta la ruta si instalaste Temurin en `C:\Program Files\Eclipse Adoptium\jdk-21...`)_:

```powershell
$env:JAVA_HOME = 'C:\Program Files\Java\jdk-21'; $env:Path = "$env:JAVA_HOME\bin;$env:Path"
java -version
```

Debes ver `java version "21..."` (u `openjdk version "21..."`). Este cambio vive **únicamente en la ventana actual de PowerShell** y no altera las variables del sistema.

### 1.3 Compilar con JDK 21 de forma automática sin romper CI Linux (`scripts/android-gradle.mjs`)

> **Importante (Portabilidad CI):** **NO** agregues `org.gradle.java.home=C:/...` dentro de `android/gradle.properties`, ya que ese archivo se versiona en Git y rompería los workflows de GitHub Actions en `ubuntu-24.04`.

En su lugar, el repositorio incluye el wrapper seguro `scripts/android-gradle.mjs`:

```powershell
pnpm run android:apk:debug
```

Este comando detecta automáticamente tu instalación local de **JDK 21 LTS** (`C:\Program Files\Java\jdk-21` o Adoptium) y la inyecta únicamente al proceso hijo de Gradle, manteniendo tu `JAVA_HOME` global en JDK 25 y el repositorio 100 % compatible con Linux.

---

## 2. Instalación de Android SDK en Windows

El proyecto necesita únicamente el SDK base (`platform-tools`, `build-tools` y `platforms;android-35` / `android-36`). Tienes **dos opciones**:

### Opción A — Ligera sin IDE pesado (Android Command-Line Tools)

1. Descarga **Command line tools only (Windows)** desde [developer.android.com/studio](https://developer.android.com/studio#command-line-tools-only).
2. Crea la carpeta destino estándar:
   ```powershell
   New-Item -ItemType Directory -Force -Path "$env:LOCALAPPDATA\Android\Sdk\cmdline-tools\latest"
   ```
3. Descomprime el `.zip` y mueve el contenido interno de `cmdline-tools\` (las carpetas `bin/`, `lib/`, `NOTICE.txt`, `source.properties`) para que quede **exactamente** así:
   ```text
   %LOCALAPPDATA%\Android\Sdk\cmdline-tools\latest\bin\sdkmanager.bat
   ```
   _(Precaución común: evita dejar `cmdline-tools\latest\cmdline-tools\bin\...`)._

### Opción B — Con Android Studio

1. Instala **Android Studio** y abre **More Actions → SDK Manager**.
2. Confirma que _Android SDK Location_ apunte a `%LOCALAPPDATA%\Android\Sdk`.
3. En la pestaña **SDK Platforms**, instala **Android 15 (API 35)** y **Android 16 (API 36)** (la requerida por Capacitor 8).
4. En **SDK Tools**, marca **Android SDK Build-Tools** y **Android SDK Platform-Tools**.

### 2.1 Configurar variables de entorno en Windows (una sola vez)

En **Inicio → Editar las variables de entorno de esta cuenta**, agrega o actualiza:

1. **Variable de usuario `ANDROID_HOME`:**
   ```text
   %LOCALAPPDATA%\Android\Sdk
   ```
2. **Agregar al `Path` de tu usuario:**
   - `%LOCALAPPDATA%\Android\Sdk\platform-tools`
   - `%LOCALAPPDATA%\Android\Sdk\cmdline-tools\latest\bin`

Cierra y reabre tu terminal PowerShell para recargar el entorno.

### 2.2 Instalar paquetes SDK y aceptar licencias (Opción A o verificación general)

En las versiones recientes de **Android Command-Line Tools**, el binario moderno **`android.exe`** reemplaza a `sdkmanager.bat` (además, `cmd.exe` divide los argumentos con `;` como `"platforms;android-36"` al llamar `.bat` desde PowerShell). Con **JDK 21 activo** en sesión (paso 1.2), ejecuta:

```powershell
android sdk install "platform-tools" "platforms;android-36" "build-tools;36.0.0" "platforms;android-35" "build-tools;35.0.0"
adb version
```

_(Si usas una versión antigua de Command-Line Tools sin `android.exe`, puedes usar `sdkmanager --licenses` y `sdkmanager` desde `cmd.exe` o pasando los argumentos entre comillas dobles escapadas).*

---

## 3. Diagnóstico Automático (`pnpm run android:doctor`)

Siempre que configures una máquina nueva o antes de compilar un `.apk`, activa JDK 21 en sesión y corre el doctor del repositorio:

```powershell
$env:JAVA_HOME = 'C:\Program Files\Java\jdk-21'; $env:Path = "$env:JAVA_HOME\bin;$env:Path"
pnpm run android:doctor
```

Para exigir que **todos** los controles estén en `[OK]` (útil en Fase 2 antes de `assembleDebug`):

```powershell
pnpm run android:doctor -- --strict
```

| Estado      | Significado                                                                                                     | Acción requerida                                                               |
| ----------- | --------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| `[OK]`      | Herramienta y versión alineadas (`Node >= 22`, `pnpm >= 12`, `JDK 21`, `ANDROID_HOME`, `adb`).                  | Ninguna.                                                                       |
| `[WARN]`    | Elemento funcional con advertencia (ej. JDK 25 activo en sesión, o carpeta `android/` aún no creada en Fase 1). | En Fase 1, activa JDK 21 con el comando de §1.2; `android/` se crea en Fase 2. |
| `[MISSING]` | Falta instalar o definir la variable en `PATH` (`ANDROID_HOME`, `adb`).                                         | Completa §2.1 y §2.2 y reinicia la terminal.                                   |

---

## 4. Firma Segura (`.keystore`) y Conservación de Datos SQLite (`SEC-01`)

> **Regla crítica de Android:** El sistema operativo asocia el almacén privado de SQLite (`/data/data/com.lectorpobre.pos/`) a la **firma digital exacta** del `.apk`.
>
> - Si instalas un `.apk` de `debug` y luego intentas instalar encima un `release` (o un `.apk` firmado con otra `.keystore`), Android fallará con **`INSTALL_FAILED_UPDATE_INCOMPATIBLE`**, obligando a desinstalar y **borrando la base de datos SQLite del negocio**.
> - Conserva **un único `.keystore`** fuera del repositorio para todas las instalaciones productivas del taller y resguarda sus contraseñas en un gestor seguro.

### 4.1 Crear el `.keystore` fuera del repositorio (una sola vez)

```powershell
New-Item -ItemType Directory -Force -Path "$env:USERPROFILE\.android-keys"
keytool -genkeypair -v `
  -keystore "$env:USERPROFILE\.android-keys\lectorpobre-pos.keystore" `
  -alias lectorpobre-pos `
  -keyalg RSA `
  -keysize 2048 `
  -validity 10000
```

**Prohibido (`SEC-01`):** Nunca copies `.keystore`, `.jks` ni `keystore.properties` dentro de una carpeta versionable del proyecto ni los añadas con `git add -f`. El `.gitignore` raíz bloquea `*.keystore`, `*.jks` y `keystore.properties`, y CI ejecuta Gitleaks en cada push.

### 4.2 Configurar `android/keystore.properties` para builds `release` locales (Fase 2+)

Si deseas compilar un `.apk` de producción firmado localmente, crea el archivo ignorado **`android/keystore.properties`** (`android/app/build.gradle` lo detecta de forma condicional; cuando no existe —como en GitHub Actions `release.yml`— Gradle genera el APK sin firmar para firmarlo después con `apksigner` usando Encrypted Secrets):

```properties
storeFile=C:/Users/<tu-usuario>/.android-keys/lectorpobre-pos.keystore
storePassword=<tu-password-store>
keyAlias=lectorpobre-pos
keyPassword=<tu-password-key>
```

### 4.3 Subir la llave a GitHub Secrets (para `.github/workflows/release.yml`)

Para que los tags `vX.Y.Z` generen el `.apk` firmado automáticamente en GitHub Releases:

1. Copia el `.keystore` en Base64 al portapapeles:
   ```powershell
   [Convert]::ToBase64String([IO.File]::ReadAllBytes("$env:USERPROFILE\.android-keys\lectorpobre-pos.keystore")) | Set-Clipboard
   ```
2. En **GitHub → Settings → Secrets and variables → Actions → Repository secrets**, crea:
   - `ANDROID_KEYSTORE_BASE64` _(contenido del portapapeles)_
   - `ANDROID_KEY_ALIAS` (`lectorpobre-pos`)
   - `ANDROID_KEYSTORE_PASSWORD`
   - `ANDROID_KEY_PASSWORD`
3. En la pestaña **Variables**, crea `USE_SIGNED_RELEASE` = `true`.

### 4.4 Protocolo seguro para actualizar el `.apk` sin perder ventas ni inventario

1. Dentro de la app, ve a **Ajustes → Respaldar BD en 1 toque** para exportar `lectorpobre-pos-backup-YYYYMMDD-HHmm.db` fuera del almacenamiento privado de la app (`Downloads` / Drive local).
2. Verifica que el nuevo `.apk` esté firmado con la **misma `.keystore`** (o que ambos sean `debug` si estás en fase de pruebas internas).
3. Instala **encima sin desinstalar** (`adb install -r ...` o abriendo el `.apk` en el dispositivo). Las migraciones SQLite _forward-only_ (`PRAGMA user_version`) actualizarán el esquema conservando el historial previo intacto.

---

## 5. Comandos de Compilación Local (PowerShell 5.1)

_(Recuerda: en Windows PowerShell 5.1 separa comandos con `;`, nunca `&&`, y verifica `$LASTEXITCODE`.)_

### 5.1 Inicialización única de la plataforma nativa (solo en Fase 2)

```powershell
$env:JAVA_HOME = 'C:\Program Files\Java\jdk-21'; $env:Path = "$env:JAVA_HOME\bin;$env:Path"
pnpm build; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
pnpm exec cap add android; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
pnpm exec cap sync android
```

### 5.2 Flujo diario tras cambios en código web (`src/`)

```powershell
pnpm run android:sync; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
pnpm run android:apk:debug
```

- **Salida Debug:** `android\app\build\outputs\apk\debug\app-debug.apk`
- **Salida Release (firma localmente si existe `android/keystore.properties`):**
  ```powershell
  pnpm run android:apk:release
  ```
  Salida: `android\app\build\outputs\apk\release\app-release.apk` (o `app-release-unsigned.apk` si no existe `android/keystore.properties`).

---

## 6. Depuración en Dispositivo Real (`adb` por USB y Wi-Fi)

### 6.1 Preparar el smartphone Android o tableta XPPen

1. Abre **Ajustes → Acerca del dispositivo** y toca **7 veces** en _Número de compilación_ para habilitar **Opciones para desarrolladores**.
2. Entra a **Opciones para desarrolladores** y activa **Depuración por USB** _(y en dispositivos Xiaomi/HyperOS activa también **Instalar vía USB** si aplica)_.
3. Conecta por cable USB y acepta el diálogo _"¿Permitir depuración por USB?"_ marcando _"Permitir siempre desde esta computadora"_.

### 6.2 Instalar y verificar desde PowerShell

```powershell
adb devices
adb install -r android\app\build\outputs\apk\debug\app-debug.apk
```

- Si `adb devices` muestra `unauthorized`, desbloquea la pantalla del teléfono/tableta y acepta la huella RSA.
- Usa siempre `-r` (_replace_) para conservar los datos existentes cuando la firma coincide.

### 6.3 Depuración inalámbrica por Wi-Fi (Android 11+)

1. En **Opciones para desarrolladores → Depuración inalámbrica**, activa el interruptor y entra para ver _Vincular dispositivo con código de vinculación_ (`IP:PUERTO_PAIR` y código de 6 dígitos).
2. Empareja y conecta una sola vez:
   ```powershell
   adb pair <IP>:<PUERTO_PAIR>
   adb connect <IP>:<PUERTO_CONEXION>
   adb devices
   ```

### 6.4 Inspección de WebView y logs SQLite

- **DevTools del navegador / WebView:** con el dispositivo conectado por `adb`, abre Chrome en Windows y entra a `chrome://inspect/#devices` para depurar el DOM, consola JS, almacenamiento y dimensiones `360×800 px` / `1024×768 px`.
- **Logs en tiempo real (Capacitor + SQLite):**
  ```powershell
  adb logcat -c; adb logcat | Select-String "Capacitor|LectorPobre|SQLite"
  ```

---

## 7. Solución Rápida de Errores Frecuentes

| Síntoma / Error                                             | Causa                                                                        | Solución                                                                                                                                            |
| ----------------------------------------------------------- | ---------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Unsupported class file major version 69` / fallo de Gradle | Se ejecutó `gradlew` directamente con **JDK 25** global en lugar de JDK 21.               | Compila con `pnpm run android:apk:debug` (`scripts/android-gradle.mjs`) o ejecuta el comando de sesión §1.2 (nunca agregues `org.gradle.java.home` en `android/gradle.properties`). |
| `invalid source release: 21`                                | Se usó **JDK 17** o inferior.                                                | Cambia a **JDK 21 LTS** (§1).                                                                                                                       |
| `SDK location not found`                                    | Falta `ANDROID_HOME` o `android/local.properties`.                           | Define `ANDROID_HOME` (§2.1) o crea `android/local.properties` con `sdk.dir=C:\\Users\\<usuario>\\AppData\\Local\\Android\\Sdk` (ignorado por Git). |
| `INSTALL_FAILED_UPDATE_INCOMPATIBLE`                        | El `.apk` instalado tiene firma distinta (ej. `debug` vs `release`).         | Exporta backup desde Ajustes antes de desinstalar la versión previa e instala con la `.keystore` definitiva (§4.4).                                 |
| `ERR_PNPM_BAD_PM_VERSION` en CI                             | Desajuste entre `version:` en workflow y `packageManager` en `package.json`. | Mantén `pnpm/action-setup` sin fijar `version:` en `.github/workflows/*.yml` para que lea `packageManager`.                                         |
