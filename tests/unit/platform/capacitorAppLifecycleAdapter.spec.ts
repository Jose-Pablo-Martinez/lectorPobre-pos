import { Style } from '@capacitor/status-bar';
import { describe, expect, it, vi } from 'vitest';
import { CapacitorAppLifecycleAdapter } from '@/platform/capacitor/CapacitorAppLifecycleAdapter';

describe('CapacitorAppLifecycleAdapter — botón Atrás y barra de estado', () => {
  it('intercepta backButton y solo invoca exitApp cuando el handler devuelve false', async () => {
    let registeredListener: (() => void | Promise<void>) | null = null;
    const removeSpy = vi.fn().mockResolvedValue(undefined);
    const appPlugin = {
      addListener: vi.fn((_event: 'backButton', listener: () => void | Promise<void>) => {
        registeredListener = listener;
        return Promise.resolve({ remove: removeSpy });
      }),
      exitApp: vi.fn().mockResolvedValue(undefined),
    };
    const statusBar = { setStyle: vi.fn().mockResolvedValue(undefined) };

    const adapter = new CapacitorAppLifecycleAdapter({ appPlugin, statusBar });
    const handler = vi.fn().mockResolvedValueOnce(true).mockResolvedValueOnce(false);
    const unsubscribe = await adapter.onBackButton(handler);

    expect(registeredListener).not.toBeNull();
    await registeredListener!();
    expect(appPlugin.exitApp).not.toHaveBeenCalled();

    await registeredListener!();
    expect(appPlugin.exitApp).toHaveBeenCalledOnce();

    unsubscribe();
    expect(removeSpy).toHaveBeenCalledOnce();
  });

  it('sincroniza Style.Dark para modo oscuro, Style.Light para modo claro y tolera errores nativos', async () => {
    const appPlugin = {
      addListener: vi.fn(),
      exitApp: vi.fn(),
    };
    const statusBar = {
      setStyle: vi
        .fn()
        .mockResolvedValueOnce(undefined)
        .mockResolvedValueOnce(undefined)
        .mockRejectedValueOnce(new Error('Unsupported WebView')),
    };

    const adapter = new CapacitorAppLifecycleAdapter({ appPlugin, statusBar });
    await adapter.setStatusBarTheme('dark');
    await adapter.setStatusBarTheme('light');
    await expect(adapter.setStatusBarTheme('dark')).resolves.toBeUndefined();

    expect(statusBar.setStyle).toHaveBeenNthCalledWith(1, { style: Style.Dark });
    expect(statusBar.setStyle).toHaveBeenNthCalledWith(2, { style: Style.Light });
    expect(new CapacitorAppLifecycleAdapter()).toBeInstanceOf(CapacitorAppLifecycleAdapter);
  });
});
