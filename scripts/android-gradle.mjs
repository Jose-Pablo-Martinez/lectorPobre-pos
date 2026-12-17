/**
 * @file Wrapper portable para ejecutar tareas Gradle de Android con JDK 21 LTS.
 * @description Resuelve automáticamente JDK 21 LTS y ANDROID_HOME e inyecta sus variables
 * únicamente en el subproceso de Gradle sin modificar el JAVA_HOME global del sistema ni
 * ensuciar android/gradle.properties con rutas locales incompatibles con CI Linux.
 * @satisfies RNF-01, SEC-01
 */
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ANDROID_DIR = path.join(ROOT_DIR, 'android');
const WINDOWS_CMD_PATH = path.join(
  process.env.SystemRoot || String.raw`C:\Windows`,
  'System32',
  'cmd.exe',
);
const REQUIRED_JAVA_MAJOR = 21;
const LEGACY_JAVA_OFFSET = 8;
const JAVA_VERSION_PATTERN = /version\s+"(\d+)(?:\.(\d+))?/i;
const ALLOWED_TASKS = new Set([
  'assembleDebug',
  'assembleRelease',
  'clean',
  'testDebugUnitTest',
  'lintDebug',
]);

/**
 * Extrae el número de versión mayor de `java -version`.
 * @param {string} rawText Salida combinada de `java -version`.
 * @returns {number | null} Versión mayor o null si no se pudo parsear.
 */
function parseJavaMajorVersion(rawText) {
  const match = JAVA_VERSION_PATTERN.exec(rawText);
  if (!match?.[1]) {
    return null;
  }
  const first = Number.parseInt(match[1], 10);
  if (first === 1 && match[2]) {
    return Number.parseInt(match[2], 10) || LEGACY_JAVA_OFFSET;
  }
  return first;
}

/**
 * Verifica si un directorio dado contiene un ejecutable `java` cuya versión mayor sea 21.
 * @param {string} candidateHome Ruta candidata a `JAVA_HOME`.
 * @returns {boolean} Verdadero cuando corresponde a JDK 21 LTS válido.
 */
function isValidJdk21Home(candidateHome) {
  if (!candidateHome) {
    return false;
  }
  const javaBinName = process.platform === 'win32' ? 'java.exe' : 'java';
  const javaBin = path.join(candidateHome, 'bin', javaBinName);
  if (!existsSync(javaBin)) {
    return false;
  }
  const result = spawnSync(javaBin, ['-version'], { encoding: 'utf8' });
  if (result.error || result.status !== 0) {
    return false;
  }
  const combined = `${result.stdout ?? ''}\n${result.stderr ?? ''}`;
  return parseJavaMajorVersion(combined) === REQUIRED_JAVA_MAJOR;
}

/**
 * Recolecta rutas candidatas de JDK 21 en Windows sin alterar variables globales.
 * @returns {string[]} Lista ordenada de rutas candidatas.
 */
function collectWindowsJdkCandidates() {
  const candidates = [];
  const envHome = process.env.JAVA_HOME?.trim();
  if (envHome) {
    candidates.push(envHome);
  }
  candidates.push(String.raw`C:\Program Files\Java\jdk-21`);

  const vendorRoots = [
    String.raw`C:\Program Files\Java`,
    String.raw`C:\Program Files\Eclipse Adoptium`,
    String.raw`C:\Program Files\Microsoft`,
  ];

  for (const root of vendorRoots) {
    if (!existsSync(root)) {
      continue;
    }
    const entries = readdirSync(root, { withFileTypes: true });
    for (const entry of entries) {
      if (entry.isDirectory() && entry.name.toLowerCase().includes('jdk-21')) {
        candidates.push(path.join(root, entry.name));
      }
    }
  }
  return candidates;
}

/**
 * Resuelve la ruta de JDK 21 LTS disponible en el equipo.
 * @returns {string | null} Ruta válida a JDK 21 o null si no se encontró.
 */
function resolveJdk21Home() {
  if (process.platform !== 'win32') {
    const envHome = process.env.JAVA_HOME?.trim() ?? '';
    return isValidJdk21Home(envHome) ? envHome : null;
  }
  for (const candidate of collectWindowsJdkCandidates()) {
    if (isValidJdk21Home(candidate)) {
      return candidate;
    }
  }
  return null;
}

/**
 * Resuelve la ruta existente de ANDROID_HOME en entorno local.
 * @returns {string | null} Ruta del SDK Android o null si no existe.
 */
function resolveAndroidHome() {
  const configured = process.env.ANDROID_HOME?.trim() ?? '';
  if (configured && existsSync(configured)) {
    return configured;
  }
  if (process.platform === 'win32' && process.env.LOCALAPPDATA) {
    const fallback = path.join(process.env.LOCALAPPDATA, 'Android', 'Sdk');
    if (existsSync(fallback)) {
      return fallback;
    }
  }
  return null;
}

/**
 * Construye el entorno aislado del subproceso Gradle con JDK 21 al frente de PATH.
 * @param {string} jdk21Home Ruta validada de JDK 21.
 * @param {string} androidHome Ruta validada del SDK Android.
 * @returns {NodeJS.ProcessEnv} Copia segura de variables de entorno para spawnSync.
 */
function buildGradleChildEnv(jdk21Home, androidHome) {
  const childEnv = { ...process.env };
  childEnv.JAVA_HOME = jdk21Home;
  childEnv.ANDROID_HOME = androidHome;

  // En Windows la clave puede llamarse "Path" o "PATH"; se actualiza la clave existente sin duplicar.
  const pathKey = Object.keys(childEnv).find((key) => key.toUpperCase() === 'PATH') ?? 'PATH';
  const currentPath = childEnv[pathKey] ?? '';
  const jdkBin = path.join(jdk21Home, 'bin');
  childEnv[pathKey] = currentPath ? `${jdkBin}${path.delimiter}${currentPath}` : jdkBin;

  return childEnv;
}

/**
 * Ejecuta la tarea Gradle validada contra `android/` sin usar `shell: true`.
 * @param {string} task Nombre de tarea dentro de `ALLOWED_TASKS`.
 * @param {NodeJS.ProcessEnv} childEnv Variables de entorno con JDK 21 y ANDROID_HOME.
 * @returns {number} Código de salida del proceso Gradle.
 */
function runGradleTask(task, childEnv) {
  if (process.platform === 'win32') {
    const result = spawnSync(WINDOWS_CMD_PATH, ['/d', '/c', 'gradlew.bat', task], {
      cwd: ANDROID_DIR,
      env: childEnv,
      stdio: 'inherit',
    });
    return result.status ?? 1;
  }
  const result = spawnSync(path.join(ANDROID_DIR, 'gradlew'), [task], {
    cwd: ANDROID_DIR,
    env: childEnv,
    stdio: 'inherit',
  });
  return result.status ?? 1;
}

/**
 * Punto de entrada del wrapper Gradle.
 */
function main() {
  const task = process.argv[2]?.trim() ?? '';
  if (!ALLOWED_TASKS.has(task)) {
    console.error(
      `[ERROR] Tarea Gradle no permitida o faltante: "${task || '(vacía)'}". Permitidas: ${[...ALLOWED_TASKS].join(', ')}`,
    );
    process.exitCode = 1;
    return;
  }

  const wrapperFile = path.join(
    ANDROID_DIR,
    process.platform === 'win32' ? 'gradlew.bat' : 'gradlew',
  );
  if (!existsSync(ANDROID_DIR) || !existsSync(wrapperFile)) {
    console.error(
      '[ERROR] No existe la carpeta android/ o gradlew. Ejecuta primero "pnpm exec cap add android".',
    );
    process.exitCode = 1;
    return;
  }

  const jdk21Home = resolveJdk21Home();
  if (!jdk21Home) {
    console.error(
      '[ERROR] No se encontró JDK 21 LTS. Instala Eclipse Temurin 21 (ver docs/LOCAL_ANDROID_SETUP.md).',
    );
    process.exitCode = 1;
    return;
  }

  const androidHome = resolveAndroidHome();
  if (!androidHome) {
    console.error(
      '[ERROR] No se encontró ANDROID_HOME. Configura el Android SDK (ver docs/LOCAL_ANDROID_SETUP.md).',
    );
    process.exitCode = 1;
    return;
  }

  if (task === 'assembleRelease' && !existsSync(path.join(ANDROID_DIR, 'keystore.properties'))) {
    console.log(
      '[INFO] No se detectó android/keystore.properties; Gradle generará el APK release sin firmar (esperado en CI antes de apksigner).',
    );
  }

  console.log(`[INFO] Ejecutando Gradle (${task}) con JDK 21: ${jdk21Home}`);
  const status = runGradleTask(task, buildGradleChildEnv(jdk21Home, androidHome));
  process.exitCode = status;

  if (status === 0 && task === 'assembleDebug') {
    console.log('[OK] APK debug generado en: android/app/build/outputs/apk/debug/app-debug.apk');
  }
}

main();
