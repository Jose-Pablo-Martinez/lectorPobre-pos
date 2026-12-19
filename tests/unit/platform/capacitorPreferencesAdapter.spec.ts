import { describe, expect, it, vi } from 'vitest';
import { CapacitorPreferencesAdapter } from '@/platform/capacitor/CapacitorPreferencesAdapter';

describe('CapacitorPreferencesAdapter — preferencias locales ligeras', () => {
  it('lee, guarda y elimina claves devolviendo null cuando no existen', async () => {
    const store = new Map<string, string>();
    const facade = {
      get: vi.fn(({ key }: { key: string }) => Promise.resolve({ value: store.get(key) ?? null })),
      set: vi.fn(({ key, value }: { key: string; value: string }) => {
        store.set(key, value);
        return Promise.resolve();
      }),
      remove: vi.fn(({ key }: { key: string }) => {
        store.delete(key);
        return Promise.resolve();
      }),
    };

    const adapter = new CapacitorPreferencesAdapter(facade);
    expect(await adapter.get('demo_mode')).toBeNull();
    await adapter.set('demo_mode', 'true');
    expect(await adapter.get('demo_mode')).toBe('true');
    await adapter.remove('demo_mode');
    expect(await adapter.get('demo_mode')).toBeNull();
  });
});
