/**
 * @file webFileTransferAdapter.spec.ts
 * @description Pruebas unitarias de `WebFileTransferAdapter`, `WebThumbnailStore` y eliminación
 * en `InMemoryDatabaseBlobStore`: persistencia `lp-thumb:` sin Base64 en SQLite, hidratación
 * fría asíncrona, hit de caché sin re-descarga, normalización Sanity CDN y revocación de `blob:`.
 * @satisfies RF-03, RNF-03, RNF-07, RNF-10
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { InMemoryDatabaseBlobStore } from '@/platform/web/indexedDbBlobStore';
import { WebFileTransferAdapter } from '@/platform/web/WebFileTransferAdapter';
import { WebThumbnailStore, isWebThumbnailUri } from '@/platform/web/webThumbnailStore';

describe('WebFileTransferAdapter y WebThumbnailStore — caché IndexedDB sin BLOBs en SQLite', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('guarda miniaturas como lp-thumb: sin Base64, reutiliza caché y revoca blob al eliminar', async () => {
    let seq = 1;
    const createSpy = vi.spyOn(URL, 'createObjectURL').mockImplementation(() => `blob:lp-${seq++}`);
    const revokeSpy = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);

    const blobStore = new InMemoryDatabaseBlobStore();
    const fetchBytes = vi.fn().mockResolvedValue(new Uint8Array([10, 20, 30]));
    const resizeImageBytes = vi.fn((bytes: Uint8Array) => Promise.resolve(bytes));
    const adapter = new WebFileTransferAdapter({ blobStore, fetchBytes, resizeImageBytes });

    // URL insegura no toca red ni store
    expect(await adapter.cacheThumbnail('bad', 'http://cdn.sanity.io/a.jpg')).toBeNull();
    expect(fetchBytes).not.toHaveBeenCalled();

    // Descarga y normaliza Sanity CDN a 240 px JPEG
    const uri = await adapter.cacheThumbnail(
      'parent_p1_a1b2c3d4',
      'https://cdn.sanity.io/images/demo/prod/pin.png?w=1000',
    );
    expect(uri).toBe('lp-thumb:parent_p1_a1b2c3d4');
    expect(isWebThumbnailUri(uri!)).toBe(true);
    expect(fetchBytes).toHaveBeenCalledWith(
      'https://cdn.sanity.io/images/demo/prod/pin.png?w=240&h=240&fit=max&fm=jpg&q=82',
    );
    expect(adapter.resolveDisplayUrl(uri!)).toBe('blob:lp-1');

    // Hit en caché: no vuelve a descargar
    expect(
      await adapter.cacheThumbnail(
        'parent_p1_a1b2c3d4',
        'https://cdn.sanity.io/images/demo/prod/pin.png?w=500',
      ),
    ).toBe(uri);
    expect(fetchBytes).toHaveBeenCalledTimes(1);

    // Simula recarga en frío: nueva instancia sobre el mismo blobStore
    const coldAdapter = new WebFileTransferAdapter({ blobStore, fetchBytes, resizeImageBytes });
    expect(coldAdapter.resolveDisplayUrl(uri!)).toBe('');
    expect(await coldAdapter.resolveDisplayUrlAsync(uri!)).toBe('blob:lp-2');
    expect(coldAdapter.resolveDisplayUrl(uri!)).toBe('blob:lp-2');

    // Rutas normales y vacías en resolveDisplayUrlAsync
    expect(await coldAdapter.resolveDisplayUrlAsync('   ')).toBeNull();
    expect(await coldAdapter.resolveDisplayUrlAsync('https://example.com/a.jpg')).toBe(
      'https://example.com/a.jpg',
    );

    // Eliminar lp-thumb: revoca blob: y borra de blobStore
    await coldAdapter.deleteLocalFile(uri!);
    expect(revokeSpy).toHaveBeenCalledWith('blob:lp-2');
    expect(await coldAdapter.resolveDisplayUrlAsync(uri!)).toBeNull();

    // Fallo offline devuelve null
    fetchBytes.mockResolvedValueOnce(null);
    expect(await coldAdapter.cacheThumbnail('offline_key', 'https://example.com/off.jpg')).toBeNull();
    expect(createSpy).toHaveBeenCalledTimes(2);
  });

  it('reemplaza blob previo al sobreescribir clave y limpia URLs en memoria con clearInMemoryUrls', async () => {
    let seq = 1;
    vi.spyOn(URL, 'createObjectURL').mockImplementation(() => `blob:store-${seq++}`);
    const revokeSpy = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);

    const store = new WebThumbnailStore(new InMemoryDatabaseBlobStore());
    const uri = await store.save('k1', new Uint8Array([1, 2]));
    await store.save('k1', new Uint8Array([3, 4]));
    expect(revokeSpy).toHaveBeenCalledWith('blob:store-1');
    expect(await store.has(uri)).toBe(true);
    expect(await store.has('lp-thumb:missing')).toBe(false);

    store.clearInMemoryUrls();
    expect(revokeSpy).toHaveBeenCalledWith('blob:store-2');
    expect(store.getCachedObjectUrl(uri)).toBeNull();
  });

  it('verifica existencia real de lp-thumb: mediante localFileExists', async () => {
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:exists-1');
    const blobStore = new InMemoryDatabaseBlobStore();
    const adapter = new WebFileTransferAdapter({
      blobStore,
      fetchBytes: vi.fn().mockResolvedValue(new Uint8Array([1, 2, 3])),
      resizeImageBytes: (bytes) => Promise.resolve(bytes),
    });

    const uri = await adapter.cacheThumbnail('exists_k', 'https://cdn.sanity.io/a.jpg');
    expect(await adapter.localFileExists('   ')).toBe(false);
    expect(await adapter.localFileExists('data:image/png;base64,AAAA')).toBe(true);
    expect(await adapter.localFileExists(uri!)).toBe(true);
    expect(await adapter.localFileExists('lp-thumb:missing')).toBe(false);
  });
});
