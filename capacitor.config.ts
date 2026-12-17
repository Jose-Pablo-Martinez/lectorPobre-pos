import type { CapacitorConfig } from '@capacitor/cli';

/**
 * Configuración nativa de Capacitor 8 para Android (smartphones y tabletas [incluyendo XPPen]).
 */
const config: CapacitorConfig = {
  appId: 'com.lectorpobre.pos',
  appName: 'LectorPobre POS',
  webDir: 'dist',
  android: {
    allowMixedContent: false,
  },
  plugins: {
    StatusBar: {
      overlaysWebView: false,
    },
    SystemBars: {
      insetsHandling: 'css',
      initialViewportFitValueHint: 'cover',
    },
  },
};

export default config;
