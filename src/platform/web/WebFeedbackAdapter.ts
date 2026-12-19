/**
 * @file WebFeedbackAdapter.ts
 * @description Adaptador Web de retroalimentación táctil (`navigator.vibrate` opcional) y
 * portapapeles (`navigator.clipboard.writeText`) con fallback silencioso para navegador/E2E.
 * @satisfies RF-36, RC-03, RNF-10
 */
import type { HapticImpact, IDeviceFeedbackAdapter } from '@/core/ports';

const IMPACT_MS: Record<HapticImpact, number> = {
  light: 12,
  medium: 24,
  heavy: 36,
};

function vibrateSafely(pattern: number | number[]): void {
  try {
    globalThis.navigator?.vibrate?.(pattern);
  } catch {
    // Algunos navegadores bloquean `vibrate` antes de una interacción directa.
  }
}

/** Implementación Web de `IDeviceFeedbackAdapter`. */
export class WebFeedbackAdapter implements IDeviceFeedbackAdapter {
  public impact(style: HapticImpact = 'light'): Promise<void> {
    vibrateSafely(IMPACT_MS[style]);
    return Promise.resolve();
  }

  public notifySuccess(): Promise<void> {
    vibrateSafely([16, 24, 16]);
    return Promise.resolve();
  }

  public notifyWarning(): Promise<void> {
    vibrateSafely([24, 24, 24]);
    return Promise.resolve();
  }

  public notifyError(): Promise<void> {
    vibrateSafely([48, 32, 48]);
    return Promise.resolve();
  }

  public async copyText(text: string): Promise<boolean> {
    try {
      const clipboard = globalThis.navigator?.clipboard;
      if (!clipboard) {
        return false;
      }
      await clipboard.writeText(text);
      return true;
    } catch {
      return false;
    }
  }
}
