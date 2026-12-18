/**
 * @file IPreferencesAdapter.ts
 * @description Puerto ligero clave-valor para preferencias locales del dispositivo
 * (Modo Demo activo y preferencia de tema Claro/Oscuro/Sistema).
 * @satisfies RF-26, RC-07, RNF-10
 */

/** Contrato de almacenamiento ligero clave-valor fuera de SQLite. */
export interface IPreferencesAdapter {
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<void>;
  remove(key: string): Promise<void>;
}
