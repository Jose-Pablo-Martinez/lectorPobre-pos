/**
 * @file Diagnóstico del entorno local para compilación Android (.apk) con Capacitor 8.
 * @description Verifica Node >= 22, pnpm >= 12, Java JDK 21 LTS (documentando activación por
 * sesión cuando coexiste con otro JDK como Java 25), ANDROID_HOME, adb y carpeta android/.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MIN_NODE_MAJOR = 22;
const MIN_PNPM_MAJOR = 12;
const REQUIRED_JAVA_MAJOR = 21;
const REQUIRED_ANDROID_PLATFORM = 'android-36';
const REQUIRED_BUILD_TOOLS_PREFIX = '36.';
const LEGACY_JAVA_OFFSET = 8;
const WINDOWS_JDK21_DEFAULT = String.raw`C:\Program Files\Java\jdk-21`;
const JAVA_VERSION_PATTERN = /version\s+"(\d+)(?:\.(\d+))?/i;

/**
 * Ejecuta un comando sin usar shell:true (mitiga DEP0190 / inyección) y combina salida.
 * @param {string} command Ejecutable o intérprete.
 * @param {readonly string[]} args Argumentos fijos.
 * @returns {{ ok: boolean; output: string }} Resultado unificado.
 */
function runCommand(command, args) {
  const result = spawnSync(command, args, { encoding: 'utf8' });
  if (result.error || result.status !== 0) {
    const combined = `${result.stdout ?? ''}\n${result.stderr ?? ''}`.trim();
    return { ok: false, output: combined };
  }
  const combined = `${result.stdout ?? ''}\n${result.stderr ?? ''}`.trim();
  return { ok: true, output: combined };
}

/**
 * Extrae el número de versión mayor de una cadena semver o de `java -version`.
 * @param {string} rawText Texto con la versión reportada por la herramienta.
 * @returns {number | null} Versión mayor o null si no pudo parsearse.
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
 * Verifica Node.js >= 22.0.0.
 * @returns {{ status: 'OK' | 'WARN'; name: string; detail: string }}
 */
function checkNode() {
  const version = process.versions.node;
  const major = Number.parseInt(version.split('.')[0] ?? '0', 10);
  if (major >= MIN_NODE_MAJOR) {
    return {
      status: 'OK',
      name: 'Node.js',
      detail: `v${version} (requerido >= ${MIN_NODE_MAJOR}.0.0)`,
    };
  }
  return {
    status: 'WARN',
    name: 'Node.js',
    detail: `v${version} es menor a >= ${MIN_NODE_MAJOR}.0.0 requerido por better-sqlite3 y Capacitor 8`,
  };
}

/**
 * Verifica pnpm >= 12.0.0 sin invocar shell:true.
 * @returns {{ status: 'OK' | 'WARN' | 'MISSING'; name: string; detail: string }}
 */
function checkPnpm() {
  let version = '';
  const npmExecPath = process.env.npm_execpath ?? '';
  if (npmExecPath.toLowerCase().includes('pnpm')) {
    const execResult = runCommand(process.execPath, [npmExecPath, '--version']);
    if (execResult.ok) {
      version = execResult.output.trim();
    }
  }

  if (!version) {
    const direct =
      process.platform === 'win32'
        ? runCommand('cmd.exe', ['/d', '/c', 'pnpm', '--version'])
        : runCommand('pnpm', ['--version']);
    if (direct.ok) {
      version = direct.output.trim();
    }
  }

  if (!version) {
    return {
      status: 'MISSING',
      name: 'pnpm',
      detail: 'No detectado en PATH (requerido >= 12.0.0)',
    };
  }

  const major = Number.parseInt(version.split('.')[0] ?? '0', 10);
  if (major >= MIN_PNPM_MAJOR) {
    return {
      status: 'OK',
      name: 'pnpm',
      detail: `v${version} (requerido >= ${MIN_PNPM_MAJOR}.0.0)`,
    };
  }
  return {
    status: 'WARN',
    name: 'pnpm',
    detail: `v${version} encontrado; actualiza a >= ${MIN_PNPM_MAJOR}.0.0`,
  };
}

/**
 * Valida que JAVA_HOME exista y apunte exactamente a JDK 21 cuando `java` en PATH ya es JDK 21.
 * @param {string} javaHome Valor actual de la variable de entorno JAVA_HOME.
 * @param {string} sessionHint Instrucción de activación por sesión.
 * @returns {{ status: 'OK' | 'WARN'; name: string; detail: string }}
 */
function checkJavaHomeConsistency(javaHome, sessionHint) {
  if (!javaHome) {
    return {
      status: 'WARN',
      name: 'Java JDK',
      detail: `JDK 21 en PATH, pero JAVA_HOME no está definido (Gradle exige JAVA_HOME apuntando a JDK 21). ${sessionHint}`,
    };
  }

  const javaBinName = process.platform === 'win32' ? 'java.exe' : 'java';
  const javaHomeBin = path.join(javaHome, 'bin', javaBinName);
  if (!existsSync(javaHomeBin)) {
    return {
      status: 'WARN',
      name: 'Java JDK',
      detail: `JDK 21 en PATH, pero JAVA_HOME=${javaHome} no contiene un ejecutable java válido. ${sessionHint}`,
    };
  }

  const homeResult = runCommand(javaHomeBin, ['-version']);
  const homeMajor = homeResult.ok ? parseJavaMajorVersion(homeResult.output) : null;
  if (homeMajor !== REQUIRED_JAVA_MAJOR) {
    return {
      status: 'WARN',
      name: 'Java JDK',
      detail: `java en PATH es JDK 21, pero JAVA_HOME=${javaHome} apunta a JDK ${homeMajor ?? 'desconocido'}; Gradle prioriza JAVA_HOME. ${sessionHint}`,
    };
  }

  return { status: 'OK', name: 'Java JDK', detail: `JDK 21 LTS (JAVA_HOME=${javaHome})` };
}

/**
 * Verifica Java JDK 21 LTS y JAVA_HOME, sugiriendo activación acotada por sesión si hay otro JDK.
 * @returns {{ status: 'OK' | 'WARN' | 'MISSING'; name: string; detail: string }}
 */
function checkJava() {
  const javaResult = runCommand('java', ['-version']);
  const javaHome = process.env.JAVA_HOME?.trim() ?? '';

  if (!javaResult.ok) {
    return {
      status: 'MISSING',
      name: 'Java JDK',
      detail:
        'java no encontrado en PATH; instala Eclipse Temurin JDK 21 LTS (ver docs/LOCAL_ANDROID_SETUP.md)',
    };
  }

  const sessionHint =
    process.platform === 'win32'
      ? String.raw`Activa JDK 21 en esta sesión PowerShell: $env:JAVA_HOME = '${WINDOWS_JDK21_DEFAULT}'; $env:Path = "$env:JAVA_HOME\bin;$env:Path"`
      : 'Configura JAVA_HOME apuntando a JDK 21 LTS para este proyecto';

  const major = parseJavaMajorVersion(javaResult.output);
  if (major === REQUIRED_JAVA_MAJOR) {
    return checkJavaHomeConsistency(javaHome, sessionHint);
  }

  const hasLocalJdk21 = process.platform === 'win32' && existsSync(WINDOWS_JDK21_DEFAULT);
  const jdk21Note = hasLocalJdk21 ? ` (JDK 21 detectado en ${WINDOWS_JDK21_DEFAULT})` : '';
  return {
    status: 'WARN',
    name: 'Java JDK',
    detail: `Detectado JDK ${major ?? 'desconocido'}; Capacitor 8/Gradle exige JDK 21 LTS${jdk21Note}. ${sessionHint}`,
  };
}

/**
 * Verifica ANDROID_HOME (o fallback estándar en Windows) y subcarpetas esenciales.
 * @returns {{ status: 'OK' | 'WARN' | 'MISSING'; name: string; detail: string; sdkPath: string }}
 */
function checkAndroidHome() {
  const configured = process.env.ANDROID_HOME?.trim() ?? '';
  const localFallback =
    process.platform === 'win32' && process.env.LOCALAPPDATA
      ? path.join(process.env.LOCALAPPDATA, 'Android', 'Sdk')
      : '';

  const candidate = configured || (localFallback && existsSync(localFallback) ? localFallback : '');
  if (!candidate) {
    return {
      status: 'MISSING',
      name: 'ANDROID_HOME',
      detail: 'No definido (requerido en Fase 2; ver docs/LOCAL_ANDROID_SETUP.md)',
      sdkPath: '',
    };
  }

  if (!existsSync(candidate)) {
    return {
      status: 'MISSING',
      name: 'ANDROID_HOME',
      detail: `Ruta inexistente: ${candidate}`,
      sdkPath: '',
    };
  }

  const hasPlatformTools = existsSync(path.join(candidate, 'platform-tools'));
  const hasPlatforms = existsSync(path.join(candidate, 'platforms'));
  if (!configured) {
    return {
      status: 'WARN',
      name: 'ANDROID_HOME',
      detail: `Variable sin definir, pero existe SDK en ${candidate} (platform-tools=${hasPlatformTools}, platforms=${hasPlatforms})`,
      sdkPath: candidate,
    };
  }

  if (!hasPlatformTools || !hasPlatforms) {
    return {
      status: 'WARN',
      name: 'ANDROID_HOME',
      detail: `${candidate} incompleto (platform-tools=${hasPlatformTools}, platforms=${hasPlatforms})`,
      sdkPath: candidate,
    };
  }

  return { status: 'OK', name: 'ANDROID_HOME', detail: candidate, sdkPath: candidate };
}

/**
 * Verifica disponibilidad de `adb` en PATH o dentro de platform-tools.
 * @param {string} sdkPath Ruta detectada del SDK Android.
 * @returns {{ status: 'OK' | 'MISSING'; name: string; detail: string }}
 */
function checkAdb(sdkPath) {
  const exeName = process.platform === 'win32' ? 'adb.exe' : 'adb';
  const sdkAdb = sdkPath ? path.join(sdkPath, 'platform-tools', exeName) : '';
  const targetBin = sdkAdb && existsSync(sdkAdb) ? sdkAdb : 'adb';
  const result = runCommand(targetBin, ['version']);

  if (!result.ok) {
    return {
      status: 'MISSING',
      name: 'adb',
      detail: 'No disponible (se instala con Android platform-tools en Fase 2)',
    };
  }

  const firstLine = result.output.split(/\r?\n/)[0] ?? 'adb disponible';
  return { status: 'OK', name: 'adb', detail: firstLine };
}

/**
 * Verifica plataformas y build-tools requeridos por Capacitor 8 (android-36 y build-tools 36.x).
 * @param {string} sdkPath Ruta detectada del SDK Android.
 * @returns {{ status: 'OK' | 'WARN' | 'MISSING'; name: string; detail: string }}
 */
function checkSdkPackages(sdkPath) {
  if (!sdkPath) {
    return {
      status: 'MISSING',
      name: 'SDK API 36',
      detail: 'Sin ANDROID_HOME; no es posible validar platforms/android-36 ni build-tools',
    };
  }

  const platformDir = path.join(sdkPath, 'platforms', REQUIRED_ANDROID_PLATFORM);
  const buildToolsDir = path.join(sdkPath, 'build-tools');
  const hasPlatform36 = existsSync(platformDir);
  const buildToolVersions = existsSync(buildToolsDir)
    ? readdirSync(buildToolsDir, { withFileTypes: true })
        .filter((entry) => entry.isDirectory())
        .map((entry) => entry.name)
    : [];
  const hasBuildTools36 = buildToolVersions.some((ver) => ver.startsWith(REQUIRED_BUILD_TOOLS_PREFIX));

  if (hasPlatform36 && hasBuildTools36) {
    return {
      status: 'OK',
      name: 'SDK API 36',
      detail: `${REQUIRED_ANDROID_PLATFORM} + build-tools [${buildToolVersions.join(', ')}]`,
    };
  }

  if (!hasPlatform36 && buildToolVersions.length === 0) {
    return {
      status: 'MISSING',
      name: 'SDK API 36',
      detail: `Falta ${REQUIRED_ANDROID_PLATFORM} y build-tools en ${sdkPath}`,
    };
  }

  return {
    status: 'WARN',
    name: 'SDK API 36',
    detail: `Incompleto (${REQUIRED_ANDROID_PLATFORM}=${hasPlatform36}, build-tools=[${buildToolVersions.join(', ')}])`,
  };
}

/**
 * Verifica disponibilidad de `android` CLI o `sdkmanager` dentro del SDK.
 * @param {string} sdkPath Ruta detectada del SDK Android.
 * @returns {{ status: 'OK' | 'WARN'; name: string; detail: string }}
 */
function checkSdkCli(sdkPath) {
  if (!sdkPath) {
    return {
      status: 'WARN',
      name: 'SDK CLI',
      detail: 'Sin ANDROID_HOME; instala Android Command-Line Tools (android / sdkmanager)',
    };
  }

  const cliDir = path.join(sdkPath, 'cmdline-tools', 'latest', 'bin');
  const candidates =
    process.platform === 'win32'
      ? ['android.exe', 'sdkmanager.bat']
      : ['android', 'sdkmanager'];
  const found = candidates.filter((bin) => existsSync(path.join(cliDir, bin)));

  if (found.length > 0) {
    return { status: 'OK', name: 'SDK CLI', detail: `${cliDir} (${found.join(', ')})` };
  }

  return {
    status: 'WARN',
    name: 'SDK CLI',
    detail: `No se encontró android/sdkmanager en ${cliDir}`,
  };
}

/**
 * Verifica si la carpeta nativa android/ de Capacitor ya fue generada (Fase 2).
 * @returns {{ status: 'OK' | 'WARN'; name: string; detail: string }}
 */
function checkAndroidProject() {
  const androidDir = path.join(ROOT_DIR, 'android');
  const gradlewFile = path.join(
    androidDir,
    process.platform === 'win32' ? 'gradlew.bat' : 'gradlew',
  );

  if (existsSync(androidDir) && existsSync(gradlewFile)) {
    return { status: 'OK', name: 'Proyecto android/', detail: 'Carpeta nativa y gradlew listos' };
  }

  return {
    status: 'WARN',
    name: 'Proyecto android/',
    detail: 'No generado aún (normal en Fase 1; se crea en Fase 2 con pnpm exec cap add android)',
  };
}

/**
 * Alerta si `android/gradle.properties` fija `org.gradle.java.home`, lo cual rompería CI Linux.
 * @returns {{ status: 'OK' | 'WARN'; name: string; detail: string }}
 */
function checkGradlePropertiesPortability() {
  const propsPath = path.join(ROOT_DIR, 'android', 'gradle.properties');
  if (!existsSync(propsPath)) {
    return {
      status: 'WARN',
      name: 'Gradle portable',
      detail: 'android/gradle.properties aún no existe (pendiente de cap add android)',
    };
  }

  const lines = readFileSync(propsPath, 'utf8').split(/\r?\n/);
  const hasHardcodedJavaHome = lines.some((line) => {
    const trimmed = line.trim();
    return trimmed.length > 0 && !trimmed.startsWith('#') && trimmed.startsWith('org.gradle.java.home=');
  });

  if (hasHardcodedJavaHome) {
    return {
      status: 'WARN',
      name: 'Gradle portable',
      detail:
        'android/gradle.properties define org.gradle.java.home (romperá CI ubuntu-24.04; usa pnpm run android:apk:debug)',
    };
  }

  return {
    status: 'OK',
    name: 'Gradle portable',
    detail: 'Sin rutas locales en android/gradle.properties',
  };
}

/**
 * Ejecuta todas las inspecciones y muestra reporte tabular sin abortar al primer faltante.
 */
function main() {
  console.log(`=== Android Doctor (${process.platform}) ===`);

  const androidHomeCheck = checkAndroidHome();
  const checks = [
    checkNode(),
    checkPnpm(),
    checkJava(),
    androidHomeCheck,
    checkSdkPackages(androidHomeCheck.sdkPath),
    checkSdkCli(androidHomeCheck.sdkPath),
    checkAdb(androidHomeCheck.sdkPath),
    checkAndroidProject(),
    checkGradlePropertiesPortability(),
  ];

  for (const item of checks) {
    const tag = `[${item.status}]`.padEnd(10, ' ');
    console.log(`${tag} ${item.name.padEnd(19, ' ')} ${item.detail}`);
  }

  const criticalFailed = checks.some(
    (item) => (item.name === 'Node.js' || item.name === 'pnpm') && item.status !== 'OK',
  );
  const hasAnyWarning = checks.some((item) => item.status !== 'OK');

  if (criticalFailed || (process.argv.includes('--strict') && hasAnyWarning)) {
    process.exitCode = 1;
  }
}

main();
