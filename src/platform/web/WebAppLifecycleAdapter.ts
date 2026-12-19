/**
 * @file WebAppLifecycleAdapter.ts
 * @description Adaptador Web de ciclo de vida que enlaza `popstate` del navegador y actualiza
 * `<meta name="theme-color">` acorde al modo Claro/Oscuro activo.
 * @satisfies RNF-09, RNF-10, RC-01
 */
import type { IAppLifecycleAdapter, StatusBarTheme, UnsubscribeFn } from '@/core/ports';

const THEME_COLOR_LIGHT = '#edf8f1';
const THEME_COLOR_DARK = '#0f1217';

/** Implementación Web de `IAppLifecycleAdapter`. */
export class WebAppLifecycleAdapter implements IAppLifecycleAdapter {
  public onBackButton(handler: () => boolean | Promise<boolean>): Promise<UnsubscribeFn> {
    const listener = (): void => {
      Promise.resolve(handler()).catch(() => undefined);
    };
    window.addEventListener('popstate', listener);
    return Promise.resolve(() => {
      window.removeEventListener('popstate', listener);
    });
  }

  public setStatusBarTheme(theme: StatusBarTheme): Promise<void> {
    const color = theme === 'dark' ? THEME_COLOR_DARK : THEME_COLOR_LIGHT;
    let meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    if (!meta) {
      meta = document.createElement('meta');
      meta.name = 'theme-color';
      document.head.append(meta);
    }
    meta.content = color;
    return Promise.resolve();
  }
}
