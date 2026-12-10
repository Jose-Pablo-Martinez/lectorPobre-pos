---
name: pr-release-guide
description: >-
  Guía obligatoria para redactar Pull Requests hacia develop o main y preparar releases
  en lectorpobre-pos (título en inglés Conventional Commits, plantilla en español, labels de
  .github/release.yml, actualización de CHANGELOG.md y recordatorio paso a paso para
  sincronizar develop con --ff-only y publicar el tag vX.Y.Z que dispara release.yml con el
  .apk). Activar SIEMPRE que el usuario pida generar, preparar o revisar un Pull Request o release.
---

# Skill `pr-release-guide` — Formato de Pull Requests, Limpieza de `develop` y Activación de Releases (`lectorpobre-pos`)

Aplica esta skill **cada vez** que el usuario te solicite redactar, preparar, dar formato o revisar un Pull Request (hacia `develop` o `develop` → `main`) o lanzar una versión.

---

## 1. Reglas de Formato del Pull Request

1. **Título (100 % en inglés, Conventional Commits):**
   - **Feature / fix / refactor / docs / ci hacia `develop`:**
     - `feat(pos): add multi-ticket draft persistence`
     - `fix(sqlite): run auto_vacuum before WAL mode`
     - `ci(github): configure release workflow and secrets validation`
   - **PR de release `develop` → `main`:**
     - `release(vX.Y.Z): <resumen corto en inglés>` (ej. `release(v0.1.0): offline Android POS MVP`).
2. **Descripción (100 % en español):**
   - Completa todos los apartados de `.github/PULL_REQUEST_TEMPLATE.md` con trazabilidad real al ERS (`RF-XX`, `RNF-XX`, `RC-XX`) y pruebas (`UT-*`, `IT-DB-*`, `ST-*`, `SEC-*`), marcando únicamente verificaciones realmente ejecutadas.
3. **Etiquetas (Labels) de `.github/release.yml`:**
   - **PRs hacia `develop`:** sugiere la etiqueta exacta según la categoría (`feat`, `fix`, `security`, `perf`, `ui/ux`, `a11y`, `refactor`, `test`, `docs`, `ci`, `chore`, `dependencies`, `breaking-change`).
   - **PR contenedor `develop` → `main`:** recuerda agregar **`ignore-for-release`** (y si aplica `ci`/`docs` según corresponda) para que el PR de consolidación no salga duplicado debajo de *"Otros Cambios"* al autogenerar notas.
4. **Control de versión (`CHANGELOG.md`):**
   - Si el PR hacia `main` publica una nueva versión (`vX.Y.Z`), verifica que `CHANGELOG.md` tenga su sección `## [X.Y.Z] - YYYY-MM-DD` (Keep a Changelog en español + SemVer + enlaces al pie).
   - Si el PR solo integra cambios de `ci`/`docs`/infraestructura sin nueva versión de app, aclara que no requiere versión nueva ni tag.

---

## 2. Recordatorio Obligatorio al Final de Cada Respuesta de PR

**SIEMPRE** que entregues un Pull Request al usuario, incluye al final esta sección explícita para recordarle el flujo completo sin ensuciar el historial ni olvidar activar el release:

### Checklist post-merge obligatorio

1. **Método de merge por rama:**
   - Hacia `develop`: usar **Squash and merge**.
   - Hacia `main`: usar **Create a merge commit** (nunca squash en `main`).
2. **Mantener limpia la rama `develop` inmediatamente después del merge a `main`** *(evita que `develop` quede "commits behind `main`" y previene PRs inversos `main` → `develop`)*:
   ```powershell
   git fetch origin; git checkout develop; git merge --ff-only origin/main; git push origin develop
   ```
3. **Activar `.github/workflows/release.yml` automáticamente (solo cuando el merge a `main` publique una versión `vX.Y.Z`):**
   - Recuerda que el merge a `main` **no** dispara el release por sí solo; el workflow **Release Android APK** se activa al crear y subir el **tag semántico** desde `main` (tras completar Fase 1 y Fase 2 con `package.json`, `pnpm-lock.yaml`, `android/gradlew` y tus Secrets/Variable `USE_SIGNED_RELEASE` listos):
     ```powershell
     git checkout main; git pull origin main
     git tag -a vX.Y.Z -m "Release vX.Y.Z"
     git push origin vX.Y.Z
     ```
   - Al ejecutarse, `.github/workflows/release.yml` validará que el tag pertenezca a `main`, correrá `vue-tsc`/`lint`/`test:coverage`/`build`, compilará y firmará el `.apk` (según `USE_SIGNED_RELEASE`), generará `SHA256SUMS.txt` y publicará el GitHub Release combinando `CHANGELOG.md` con las notas categorizadas de `.github/release.yml`.
