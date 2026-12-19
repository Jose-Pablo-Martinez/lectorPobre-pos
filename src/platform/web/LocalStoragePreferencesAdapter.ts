/**
 * @file LocalStoragePreferencesAdapter.ts
 * @description Adaptador Web ligero clave-valor sobre `localStorage` con fallback en memoria
 * para conservar `demo_mode`, tema y ruta activa en navegador/Playwright.
 * @satisfies RF-26, RC-07, RNF-10
 */
import type { IPreferencesAdapter } from '@/core/ports';

const KEY_PREFIX = 'lectorpobre:';

/** Implementación Web de `IPreferencesAdapter`. */
export class LocalStoragePreferencesAdapter implements IPreferencesAdapter {
  private readonly memoryFallback = new Map<string, string>();

  private scopedKey(key: string): string {
    return `${KEY_PREFIX}${key}`;
  }

  public get(key: string): Promise<string | null> {
    const namespaced = this.scopedKey(key);
    try {
      return Promise.resolve(globalThis.localStorage.getItem(namespaced));
    } catch {
      return Promise.resolve(this.memoryFallback.get(namespaced) ?? null);
    }
  }

  public set(key: string, value: string): Promise<void> {
    const namespaced = this.scopedKey(key);
    try {
      globalThis.localStorage.setItem(namespaced, value);
    } catch {
      this.memoryFallback.set(namespaced, value);
    }
    return Promise.resolve();
  }

  public remove(key: string): Promise<void> {
    const namespaced = this.scopedKey(key);
    try {
      globalThis.localStorage.removeItem(namespaced);
    } catch {
      this.memoryFallback.delete(namespaced);
    }
    return Promise.resolve();
  }
}
