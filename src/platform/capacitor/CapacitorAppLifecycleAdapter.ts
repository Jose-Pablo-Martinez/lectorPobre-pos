/**
 * @file CapacitorAppLifecycleAdapter.ts
 * @description Adaptador nativo de ciclo de vida Android para interceptar el botón físico Atrás
 * (cierre ordenado de modales/Bottom Sheets antes de salir) y sincronizar la barra de estado
 * con el tema Claro/Oscuro activo.
 * @satisfies RNF-09, RNF-10, RC-01
 */
import { App } from '@capacitor/app';
import { StatusBar, Style } from '@capacitor/status-bar';
import type { IAppLifecycleAdapter, StatusBarTheme, UnsubscribeFn } from '@/core/ports';

/** Handle de cancelación devuelto por `@capacitor/app`. */
export interface AppListenerHandle {
  remove(): Promise<void>;
}

/** Fachada mínima inyectable de `@capacitor/app`. */
export interface AppPluginFacade {
  addListener(
    eventName: 'backButton',
    listenerFunc: () => void | Promise<void>,
  ): Promise<AppListenerHandle>;
  exitApp(): Promise<void>;
}

/** Fachada mínima inyectable de `@capacitor/status-bar`. */
export interface StatusBarPluginFacade {
  setStyle(options: { style: Style }): Promise<void>;
}

/** Dependencias inyectables opcionales para pruebas unitarias. */
export interface CapacitorAppLifecycleAdapterDeps {
  readonly appPlugin?: AppPluginFacade;
  readonly statusBar?: StatusBarPluginFacade;
}

/** Implementación nativa Android de `IAppLifecycleAdapter`. */
export class CapacitorAppLifecycleAdapter implements IAppLifecycleAdapter {
  private readonly appPlugin: AppPluginFacade;
  private readonly statusBar: StatusBarPluginFacade;

  constructor(deps: CapacitorAppLifecycleAdapterDeps = {}) {
    this.appPlugin = deps.appPlugin ?? App;
    this.statusBar = deps.statusBar ?? StatusBar;
  }

  public async onBackButton(handler: () => boolean | Promise<boolean>): Promise<UnsubscribeFn> {
    const handle = await this.appPlugin.addListener('backButton', async () => {
      const handled = await handler();
      if (!handled) {
        await this.appPlugin.exitApp();
      }
    });
    return () => {
      handle.remove().catch(() => undefined);
    };
  }

  public async setStatusBarTheme(theme: StatusBarTheme): Promise<void> {
    // En Capacitor StatusBar, `Style.Dark` pinta iconos claros (fondo oscuro) y viceversa.
    const style = theme === 'dark' ? Style.Dark : Style.Light;
    try {
      await this.statusBar.setStyle({ style });
    } catch {
      // En dispositivos o WebViews sin control de barra de sistema no debe fallar el tema.
    }
  }
}
