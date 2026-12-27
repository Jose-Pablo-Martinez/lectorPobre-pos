import { afterEach, describe, expect, it, vi } from 'vitest';
import type {
  IAppLifecycleAdapter,
  IDeviceFeedbackAdapter,
  IFileTransferAdapter,
  IPreferencesAdapter,
} from '@/core/ports';
import {
  DEMO_DB_NAME,
  DEMO_MODE_PREF_KEY,
  PROD_DB_NAME,
  type PlatformAdapters,
  bootstrapPlatformAppServices,
  createAppServicesFromAdapters,
  createPlatformAdapters,
  getAppServices,
  hasAppServices,
  resetAppServices,
  resetDemoDatabase,
  resolveActiveDbMode,
  resolveDbNameForMode,
  setAppServices,
  subscribeAppServices,
  switchPlatformDatabaseMode,
} from '@/platform';
import { NodeSqliteAdapter } from '@/platform/web/nodeSqliteAdapter';

function createMemoryPreferences(initial: Record<string, string> = {}): IPreferencesAdapter {
  const entries = new Map<string, string>(Object.entries(initial));
  return {
    get: (key) => Promise.resolve(entries.get(key) ?? null),
    set: (key, value) => {
      entries.set(key, value);
      return Promise.resolve();
    },
    remove: (key) => {
      entries.delete(key);
      return Promise.resolve();
    },
  };
}

function createBoundaryAdapters(preferences = createMemoryPreferences()): PlatformAdapters {
  const db = new NodeSqliteAdapter();
  const fileTransfer: IFileTransferAdapter = {
    pickCsvFile: () => Promise.resolve(null),
    pickDatabaseBackupFile: () => Promise.resolve(null),
    pickImageFile: () => Promise.resolve(null),
    saveAndShareCsv: () => Promise.resolve(),
    saveAndShareBinary: () => Promise.resolve(),
    shareExistingFile: () => Promise.resolve(),
    cacheThumbnail: () => Promise.resolve(null),
    deleteLocalFile: () => Promise.resolve(),
    resolveDisplayUrl: (localPath) => localPath,
  };
  const feedback: IDeviceFeedbackAdapter = {
    impact: () => Promise.resolve(),
    notifySuccess: () => Promise.resolve(),
    notifyWarning: () => Promise.resolve(),
    notifyError: () => Promise.resolve(),
    copyText: () => Promise.resolve(true),
  };
  const appLifecycle: IAppLifecycleAdapter = {
    onBackButton: () => Promise.resolve(() => undefined),
    setStatusBarTheme: () => Promise.resolve(),
  };
  return {
    db,
    fileTransfer,
    feedback,
    preferences,
    appLifecycle,
    clock: {
      nowIso: () => '2026-04-01T12:00:00.000Z',
      nowDate: () => new Date('2026-04-01T12:00:00.000Z'),
    },
  };
}

describe('appServices y factory de plataforma — integración real con SQLite 3FN', () => {
  afterEach(() => {
    resetAppServices();
  });

  it('compone los 9 repositorios reales y administra el ciclo de vida del contenedor global', async () => {
    expect(hasAppServices()).toBe(false);
    expect(() => getAppServices()).toThrowError('aún no han sido inicializados');

    const adapters = createBoundaryAdapters();
    await adapters.db.open(':memory:');
    const services = createAppServicesFromAdapters(adapters, {
      dbMode: 'prod',
      dbName: PROD_DB_NAME,
    });
    setAppServices(services);

    expect(hasAppServices()).toBe(true);
    expect(getAppServices()).toBe(services);
    expect(Object.keys(services.repos).toSorted()).toEqual([
      'inventory',
      'inventoryNotes',
      'partners',
      'products',
      'promotions',
      'sessions',
      'settings',
      'sync',
      'tickets',
    ]);
    await adapters.db.close();
  });

  it('resuelve el modo activo Prod/Demo respetando forceDemoMode y la preferencia guardada', async () => {
    const emptyPrefs = createMemoryPreferences();
    expect(
      await resolveActiveDbMode(emptyPrefs, {
        forceDemoMode: false,
        appEnv: 'test',
        lowStockDefault: 3,
      }),
    ).toBe('prod');
    expect(
      await resolveActiveDbMode(emptyPrefs, {
        forceDemoMode: true,
        appEnv: 'test',
        lowStockDefault: 3,
      }),
    ).toBe('demo');
    const demoPrefs = createMemoryPreferences({ [DEMO_MODE_PREF_KEY]: 'true' });
    expect(
      await resolveActiveDbMode(demoPrefs, {
        forceDemoMode: false,
        appEnv: 'test',
        lowStockDefault: 3,
      }),
    ).toBe('demo');
    expect(resolveDbNameForMode('prod')).toBe(PROD_DB_NAME);
    expect(resolveDbNameForMode('demo')).toBe(DEMO_DB_NAME);
  });

  it('enruta dinámicamente a cargador nativo o web según isNative', async () => {
    const nativeAdapters = createBoundaryAdapters();
    const webAdapters = createBoundaryAdapters();
    const loadNative = vi.fn().mockResolvedValue(nativeAdapters);
    const loadWeb = vi.fn().mockResolvedValue(webAdapters);

    expect(
      await createPlatformAdapters({
        isNative: true,
        loadNativeAdapters: loadNative,
        loadWebAdapters: loadWeb,
      }),
    ).toBe(nativeAdapters);
    expect(loadNative).toHaveBeenCalledOnce();
    expect(loadWeb).not.toHaveBeenCalled();

    expect(
      await createPlatformAdapters({
        isNative: false,
        loadNativeAdapters: loadNative,
        loadWebAdapters: loadWeb,
      }),
    ).toBe(webAdapters);
    expect(loadWeb).toHaveBeenCalledOnce();
  });

  it('bootstrapPlatformAppServices abre lectorpobre_prod.db o demo y aplica migraciones reales', async () => {
    const openedNames: string[] = [];
    const adapters = createBoundaryAdapters(
      createMemoryPreferences({ [DEMO_MODE_PREF_KEY]: 'true' }),
    );
    const originalOpen = adapters.db.open.bind(adapters.db);
    adapters.db.open = async (name: string) => {
      openedNames.push(name);
      await originalOpen(':memory:');
    };

    const services = await bootstrapPlatformAppServices({
      isNative: false,
      loadWebAdapters: () => Promise.resolve(adapters),
      envConfig: { forceDemoMode: false, appEnv: 'test', lowStockDefault: 3 },
    });

    expect(openedNames).toEqual([DEMO_DB_NAME]);
    expect(services.dbMode).toBe('demo');
    expect(await services.db.getUserVersion()).toBe(3);
    const counts = await services.repos.settings.getLocalDiagnosticsCounts();
    expect(counts.productsCount).toBe(0);

    await services.repos.settings.setSetting('bootstrap_smoke', 'real-ok');
    expect(await services.repos.settings.getSetting('bootstrap_smoke')).toBe('real-ok');

    const servicesWithDefaultClock = createAppServicesFromAdapters(
      {
        db: adapters.db,
        fileTransfer: adapters.fileTransfer,
        feedback: adapters.feedback,
        preferences: adapters.preferences,
        appLifecycle: adapters.appLifecycle,
      },
      { dbMode: 'prod', dbName: PROD_DB_NAME },
    );
    expect(servicesWithDefaultClock.clock.nowIso()).toMatch(/^\d{4}-\d{2}-\d{2}T/);

    const defaultNative = await createPlatformAdapters({ isNative: true });
    expect(defaultNative.db).toBeDefined();
    const defaultWeb = await createPlatformAdapters({ isNative: false });
    expect(defaultWeb.db).toBeDefined();

    await services.db.close();
  });

  it('siembra datos demo solo en Web cuando la URL incluye ?seed=demo y limpia el parámetro', async () => {
    const originalUrl = window.location.href;
    const adapters = createBoundaryAdapters();
    const originalOpen = adapters.db.open.bind(adapters.db);
    adapters.db.open = async () => {
      await originalOpen(':memory:');
    };

    try {
      window.history.replaceState({}, '', '/pos?seed=demo&keep=1');
      const services = await bootstrapPlatformAppServices({
        isNative: false,
        loadWebAdapters: () => Promise.resolve(adapters),
        envConfig: { forceDemoMode: false, appEnv: 'test', lowStockDefault: 1 },
      });

      const counts = await services.repos.settings.getLocalDiagnosticsCounts();
      expect(counts.productsCount).toBe(8);
      expect(window.location.search).toBe('?keep=1');

      const seenModes: string[] = [];
      const unsubscribe = subscribeAppServices((next) => {
        if (next) seenModes.push(next.dbMode);
      });
      const switchedDemo = await switchPlatformDatabaseMode('demo');
      expect(switchedDemo.dbMode).toBe('demo');
      expect(await switchedDemo.preferences.get('demo_mode')).toBe('true');
      const demoCounts = await switchedDemo.repos.settings.getLocalDiagnosticsCounts();
      expect(demoCounts.productsCount).toBe(8);

      const switchedProd = await switchPlatformDatabaseMode('prod');
      expect(switchedProd.dbMode).toBe('prod');
      expect(await switchedProd.preferences.get('demo_mode')).toBe('false');
      expect(seenModes).toEqual(['demo', 'prod']);
      unsubscribe();
      await switchedProd.db.close();
    } finally {
      window.history.replaceState({}, '', originalUrl);
    }
  });

  it('auto-siembra perfil portfolio con forceDemoMode sin ?seed=demo y reinicia solo en modo demo [SEC-07]', async () => {
    const originalUrl = window.location.href;
    const adapters = createBoundaryAdapters();
    const originalOpen = adapters.db.open.bind(adapters.db);
    adapters.db.open = async () => {
      await originalOpen(':memory:');
    };

    try {
      window.history.replaceState({}, '', '/pos');
      const services = await bootstrapPlatformAppServices({
        isNative: false,
        loadWebAdapters: () => Promise.resolve(adapters),
        envConfig: { forceDemoMode: true, appEnv: 'demo', lowStockDefault: 1 },
      });
      expect(services.dbMode).toBe('demo');
      const initialCounts = await services.repos.settings.getLocalDiagnosticsCounts();
      expect(initialCounts.productsCount).toBe(8);
      expect(initialCounts.archivedSessionsCount).toBe(1);
      expect(initialCounts.activeTicketsCount).toBe(1);

      // Reinicio con clearPersistedDb inyectado restaura el dataset
      const clearedKeys: string[] = [];
      const resetWeb = await resetDemoDatabase({
        isNative: false,
        profile: 'portfolio',
        clearPersistedDb: async (key) => {
          clearedKeys.push(key);
        },
      });
      expect(clearedKeys).toEqual([DEMO_DB_NAME]);
      expect((await resetWeb.repos.settings.getLocalDiagnosticsCounts()).productsCount).toBe(8);

      // Reinicio en ruta nativa limpia tablas en orden FK seguro y re-siembra
      const resetNative = await resetDemoDatabase({
        isNative: true,
        profile: 'portfolio',
      });
      expect((await resetNative.repos.settings.getLocalDiagnosticsCounts()).archivedSessionsCount).toBe(
        1,
      );

      // Guarda SEC-07: prohibido reiniciar si dbMode === 'prod'
      setAppServices(
        createAppServicesFromAdapters(adapters, { dbMode: 'prod', dbName: PROD_DB_NAME }),
      );
      await expect(resetDemoDatabase()).rejects.toMatchObject({ code: 'INVALID_AMOUNT' });
      await adapters.db.close();
    } finally {
      window.history.replaceState({}, '', originalUrl);
    }
  });
});
