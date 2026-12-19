import { ImpactStyle, NotificationType } from '@capacitor/haptics';
import { describe, expect, it, vi } from 'vitest';
import { CapacitorHapticsAdapter } from '@/platform/capacitor/CapacitorHapticsAdapter';

describe('CapacitorHapticsAdapter — hápticos táctiles y portapapeles limpio', () => {
  it('envía intensidades hápticas y notificaciones semánticas correctas', async () => {
    const haptics = {
      impact: vi.fn().mockResolvedValue(undefined),
      notification: vi.fn().mockResolvedValue(undefined),
    };
    const clipboard = { write: vi.fn().mockResolvedValue(undefined) };
    const adapter = new CapacitorHapticsAdapter({ haptics, clipboard });

    await adapter.impact();
    await adapter.impact('medium');
    await adapter.impact('heavy');
    expect(haptics.impact).toHaveBeenNthCalledWith(1, { style: ImpactStyle.Light });
    expect(haptics.impact).toHaveBeenNthCalledWith(2, { style: ImpactStyle.Medium });
    expect(haptics.impact).toHaveBeenNthCalledWith(3, { style: ImpactStyle.Heavy });

    await adapter.notifySuccess();
    await adapter.notifyWarning();
    await adapter.notifyError();
    expect(haptics.notification).toHaveBeenNthCalledWith(1, { type: NotificationType.Success });
    expect(haptics.notification).toHaveBeenNthCalledWith(2, { type: NotificationType.Warning });
    expect(haptics.notification).toHaveBeenNthCalledWith(3, { type: NotificationType.Error });
  });

  it('no interrumpe el flujo si el dispositivo carece de motor háptico y reporta resultado de copyText', async () => {
    const haptics = {
      impact: vi.fn().mockRejectedValue(new Error('No vibrator')),
      notification: vi.fn().mockRejectedValue(new Error('No vibrator')),
    };
    const clipboard = {
      write: vi.fn().mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error('Denied')),
    };
    const adapter = new CapacitorHapticsAdapter({ haptics, clipboard });

    await expect(adapter.impact('light')).resolves.toBeUndefined();
    await expect(adapter.notifyError()).resolves.toBeUndefined();
    expect(await adapter.copyText('199.00')).toBe(true);
    expect(await adapter.copyText('199.00')).toBe(false);
    expect(new CapacitorHapticsAdapter()).toBeInstanceOf(CapacitorHapticsAdapter);
  });
});
