/**
 * @file CapacitorHapticsAdapter.ts
 * @description Adaptador nativo de vibración háptica y portapapeles limpio (`copyText`) para
 * confirmaciones de cobro y apoyo offline en pagos con Terminal (`RF-36`, `RC-03`).
 * @satisfies RF-36, RC-03, RNF-10
 */
import { Clipboard } from '@capacitor/clipboard';
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';
import type { HapticImpact, IDeviceFeedbackAdapter } from '@/core/ports';

/** Fachada mínima inyectable de `@capacitor/haptics`. */
export interface HapticsFacade {
  impact(options: { style: ImpactStyle }): Promise<void>;
  notification(options: { type: NotificationType }): Promise<void>;
}

/** Fachada mínima inyectable de `@capacitor/clipboard`. */
export interface ClipboardFacade {
  write(options: { string: string }): Promise<void>;
}

/** Dependencias inyectables opcionales para pruebas unitarias. */
export interface CapacitorHapticsAdapterDeps {
  readonly haptics?: HapticsFacade;
  readonly clipboard?: ClipboardFacade;
}

const IMPACT_STYLE_MAP: Record<HapticImpact, ImpactStyle> = {
  light: ImpactStyle.Light,
  medium: ImpactStyle.Medium,
  heavy: ImpactStyle.Heavy,
};

/** Implementación nativa Android de `IDeviceFeedbackAdapter`. */
export class CapacitorHapticsAdapter implements IDeviceFeedbackAdapter {
  private readonly haptics: HapticsFacade;
  private readonly clipboard: ClipboardFacade;

  constructor(deps: CapacitorHapticsAdapterDeps = {}) {
    this.haptics = deps.haptics ?? Haptics;
    this.clipboard = deps.clipboard ?? Clipboard;
  }

  public async impact(style: HapticImpact = 'light'): Promise<void> {
    try {
      await this.haptics.impact({ style: IMPACT_STYLE_MAP[style] });
    } catch {
      // Un equipo sin motor háptico no debe interrumpir el flujo táctil de cobro.
    }
  }

  private async triggerNotification(type: NotificationType): Promise<void> {
    try {
      await this.haptics.notification({ type });
    } catch {
      // Fallback silencioso para tabletas o emuladores sin respuesta háptica.
    }
  }

  public notifySuccess(): Promise<void> {
    return this.triggerNotification(NotificationType.Success);
  }

  public notifyWarning(): Promise<void> {
    return this.triggerNotification(NotificationType.Warning);
  }

  public notifyError(): Promise<void> {
    return this.triggerNotification(NotificationType.Error);
  }

  public async copyText(text: string): Promise<boolean> {
    try {
      await this.clipboard.write({ string: text });
      return true;
    } catch {
      return false;
    }
  }
}
