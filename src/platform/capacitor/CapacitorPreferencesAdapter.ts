/**
 * @file CapacitorPreferencesAdapter.ts
 * @description Adaptador nativo clave-valor sobre `@capacitor/preferences` para preferencias
 * ligeras del dispositivo (`demo_mode`, `theme_mode`, ruta activa).
 * @satisfies RF-26, RC-07, RNF-10
 */
import { Preferences } from '@capacitor/preferences';
import type { IPreferencesAdapter } from '@/core/ports';

/** Fachada mínima inyectable de `@capacitor/preferences`. */
export interface PreferencesFacade {
  get(options: { key: string }): Promise<{ value: string | null }>;
  set(options: { key: string; value: string }): Promise<void>;
  remove(options: { key: string }): Promise<void>;
}

/** Implementación nativa Android de `IPreferencesAdapter`. */
export class CapacitorPreferencesAdapter implements IPreferencesAdapter {
  private readonly preferences: PreferencesFacade;

  constructor(preferences: PreferencesFacade = Preferences) {
    this.preferences = preferences;
  }

  public async get(key: string): Promise<string | null> {
    const result = await this.preferences.get({ key });
    return result.value ?? null;
  }

  public async set(key: string, value: string): Promise<void> {
    await this.preferences.set({ key, value });
  }

  public async remove(key: string): Promise<void> {
    await this.preferences.remove({ key });
  }
}
