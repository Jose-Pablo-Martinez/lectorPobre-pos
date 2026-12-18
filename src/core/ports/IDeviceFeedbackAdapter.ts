/**
 * @file IDeviceFeedbackAdapter.ts
 * @description Puerto de retroalimentación háptica táctil y portapapeles limpio para
 * copiar el monto en Terminal sin acoplamiento PCI ni plugins en UI.
 * @satisfies RF-36, RC-03, RNF-10
 */

/** Intensidad de vibración háptica disponible en dispositivo móvil. */
export type HapticImpact = 'light' | 'medium' | 'heavy';

/** Contrato de retroalimentación háptica y copia de texto al portapapeles. */
export interface IDeviceFeedbackAdapter {
  impact(style?: HapticImpact): Promise<void>;
  notifySuccess(): Promise<void>;
  notifyWarning(): Promise<void>;
  notifyError(): Promise<void>;
  copyText(text: string): Promise<boolean>;
}
