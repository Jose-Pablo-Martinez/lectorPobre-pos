/**
 * @file useTheme.ts
 * @description Composable de tema Claro/Oscuro/Sistema (default `'light'`) persistido vía
 * `IPreferencesAdapter`, sincronizado con `IAppLifecycleAdapter.setStatusBarTheme` y con
 * limpieza automática del listener `matchMedia` en `onScopeDispose`.
 * @satisfies RF-26, RC-02, RC-06, RNF-10
 */
import { computed, getCurrentScope, onScopeDispose, ref } from 'vue';
import type { IAppLifecycleAdapter, IPreferencesAdapter, StatusBarTheme } from '@/core/ports';

/** Clave persistida en `IPreferencesAdapter` para la preferencia de tema visual. */
export const THEME_PREF_KEY = 'theme_mode';

/** Preferencia elegida por el operador. */
export type ThemePreference = 'light' | 'dark' | 'system';

/** Tema efectivamente aplicado sobre `<html>`. */
export type ResolvedTheme = StatusBarTheme;

/** Dependencias opcionales inyectables para pruebas o desacople del contenedor global. */
export interface UseThemeDeps {
  readonly preferences?: IPreferencesAdapter;
  readonly appLifecycle?: IAppLifecycleAdapter;
}

const VALID_PREFERENCES = new Set<ThemePreference>(['light', 'dark', 'system']);

const themePreference = ref<ThemePreference>('light');
const resolvedTheme = ref<ResolvedTheme>('light');
let activeMediaQuery: MediaQueryList | null = null;
let activeMediaListener: ((event: MediaQueryListEvent) => void) | null = null;

function isValidThemePreference(value: string | null): value is ThemePreference {
  return value !== null && VALID_PREFERENCES.has(value as ThemePreference);
}

function resolveSystemTheme(): ResolvedTheme {
  if (globalThis.window === undefined || typeof globalThis.window.matchMedia !== 'function') {
    return 'light';
  }
  return globalThis.window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function applyThemeToDocument(theme: ResolvedTheme): void {
  const root = globalThis.document?.documentElement;
  if (!root) {
    return;
  }
  root.classList.add('theme-switching');
  root.classList.toggle('dark', theme === 'dark');
  const clearFlag = (): void => {
    root.classList.remove('theme-switching');
  };
  if (typeof globalThis.requestAnimationFrame === 'function') {
    globalThis.requestAnimationFrame(clearFlag);
    return;
  }
  clearFlag();
}

function detachMediaListener(): void {
  if (activeMediaQuery && activeMediaListener) {
    activeMediaQuery.removeEventListener('change', activeMediaListener);
  }
  activeMediaQuery = null;
  activeMediaListener = null;
}

/** Reinicia el estado reactivo compartido de tema (útil para aislar pruebas). */
export function resetThemeState(): void {
  detachMediaListener();
  themePreference.value = 'light';
  resolvedTheme.value = 'light';
  globalThis.document?.documentElement.classList.remove('dark', 'theme-switching');
}

/**
 * Gestiona el tema visual global de la aplicación y lo sincroniza con la barra de estado nativa.
 *
 * @param deps - Adaptadores opcionales de preferencias y ciclo de vida.
 * @returns Estado reactivo y acciones `initTheme`, `setTheme` y `toggleLightDark`.
 * @satisfies RF-26, RC-02, RC-06, RNF-10
 */
export function useTheme(deps: UseThemeDeps = {}) {
  const isDark = computed(() => resolvedTheme.value === 'dark');

  async function syncStatusBar(theme: ResolvedTheme): Promise<void> {
    if (!deps.appLifecycle) {
      return;
    }
    await deps.appLifecycle.setStatusBarTheme(theme);
  }

  function applyResolved(theme: ResolvedTheme): void {
    resolvedTheme.value = theme;
    applyThemeToDocument(theme);
    syncStatusBar(theme).catch(() => undefined);
  }

  function syncMediaSubscription(pref: ThemePreference): void {
    detachMediaListener();
    if (
      pref !== 'system' ||
      globalThis.window === undefined ||
      typeof globalThis.window.matchMedia !== 'function'
    ) {
      return;
    }
    const query = globalThis.window.matchMedia('(prefers-color-scheme: dark)');
    const listener = (event: MediaQueryListEvent): void => {
      applyResolved(event.matches ? 'dark' : 'light');
    };
    query.addEventListener('change', listener);
    activeMediaQuery = query;
    activeMediaListener = listener;
  }

  async function setTheme(pref: ThemePreference): Promise<void> {
    themePreference.value = pref;
    const target = pref === 'system' ? resolveSystemTheme() : pref;
    applyResolved(target);
    syncMediaSubscription(pref);
    if (deps.preferences) {
      await deps.preferences.set(THEME_PREF_KEY, pref);
    }
  }

  async function initTheme(): Promise<void> {
    const saved = deps.preferences ? await deps.preferences.get(THEME_PREF_KEY) : null;
    const initial: ThemePreference = isValidThemePreference(saved) ? saved : 'light';
    themePreference.value = initial;
    applyResolved(initial === 'system' ? resolveSystemTheme() : initial);
    syncMediaSubscription(initial);
  }

  async function toggleLightDark(): Promise<void> {
    await setTheme(isDark.value ? 'light' : 'dark');
  }

  if (getCurrentScope()) {
    onScopeDispose(() => {
      detachMediaListener();
    });
  }

  return {
    themePreference,
    resolvedTheme,
    isDark,
    initTheme,
    setTheme,
    toggleLightDark,
  };
}
