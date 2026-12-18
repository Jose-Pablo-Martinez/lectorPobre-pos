/**
 * @file IAppLifecycleAdapter.ts
 * @description Puerto de ciclo de vida nativo para interceptar el botón físico Atrás
 * (cierre ordenado de modales/Bottom Sheets) y sincronizar la barra de estado con el tema activo.
 * @satisfies RNF-09, RNF-10, RC-01
 */

/** Esquema visual de la barra de estado del sistema operativo. */
export type StatusBarTheme = 'light' | 'dark';

/** Función de cancelación para remover un listener registrado en ciclo de vida. */
export type UnsubscribeFn = () => void;

/** Contrato del adaptador de ciclo de vida de plataforma y barras del sistema. */
export interface IAppLifecycleAdapter {
  onBackButton(handler: () => boolean | Promise<boolean>): Promise<UnsubscribeFn>;
  setStatusBarTheme(theme: StatusBarTheme): Promise<void>;
}
