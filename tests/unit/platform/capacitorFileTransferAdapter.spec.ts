import { describe, expect, it, vi } from 'vitest';
import {
  CapacitorFileTransferAdapter,
  type FileTransferFilesystemFacade,
  type NativeHttpFacade,
  type SelectedBrowserFile,
  type ShareFacade,
} from '@/platform/capacitor/CapacitorFileTransferAdapter';
import { uint8ArrayToBase64 } from '@/platform/platformBinaryHelpers';

function createFakeSelectedFile(name: string, content: string): SelectedBrowserFile {
  const bytes = new TextEncoder().encode(content);
  return {
    name,
    size: bytes.byteLength,
    text: () => Promise.resolve(content),
    arrayBuffer: () => Promise.resolve(bytes.buffer),
  };
}

function createFakeFsAndShare(existingPaths: string[] = []) {
  const existing = new Set(existingPaths);
  const written = new Map<string, string>();
  const deleted: string[] = [];
  const filesystem: FileTransferFilesystemFacade = {
    writeFile: vi.fn(({ path, data, directory }) => {
      const key = `${directory}/${path}`;
      written.set(key, data);
      existing.add(key);
      return Promise.resolve({ uri: `file://${key}` });
    }),
    getUri: vi.fn(({ path, directory }) => Promise.resolve({ uri: `file://${directory}/${path}` })),
    stat: vi.fn(({ path, directory }) => {
      const key = `${directory}/${path}`;
      if (!existing.has(key)) {
        return Promise.reject(new Error('ENOENT'));
      }
      return Promise.resolve({ size: 128 });
    }),
    deleteFile: vi.fn(({ path }) => {
      if (path === 'fail://missing') {
        return Promise.reject(new Error('ENOENT'));
      }
      deleted.push(path);
      return Promise.resolve();
    }),
  };
  const share: ShareFacade = {
    share: vi.fn().mockResolvedValue(undefined),
  };
  return { filesystem, share, written, deleted };
}

describe('CapacitorFileTransferAdapter — SAF, miniaturas cacheadas y Share nativo', () => {
  it('selecciona CSV, respaldo binario e imagen local sin permisos READ_MEDIA_IMAGES', async () => {
    const { filesystem, share, written } = createFakeFsAndShare();
    const resizeSpy = vi.fn((bytes: Uint8Array) => Promise.resolve(bytes.slice(0, 4)));
    const adapter = new CapacitorFileTransferAdapter({
      filesystem,
      share,
      resizeImageBytes: resizeSpy,
      pickFile: vi
        .fn()
        .mockResolvedValueOnce(createFakeSelectedFile('catalogo.csv', 'a,b\n1,2'))
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce(createFakeSelectedFile('backup.db', 'SQLite format 3\0'))
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce(createFakeSelectedFile('qr.png', '12345678'))
        .mockResolvedValueOnce(null),
    });

    const csv = await adapter.pickCsvFile();
    expect(csv?.name).toBe('catalogo.csv');
    expect(await adapter.pickCsvFile()).toBeNull();

    const backup = await adapter.pickDatabaseBackupFile();
    expect(backup?.localUri).toContain('imports/backup.db');
    expect(await adapter.pickDatabaseBackupFile()).toBeNull();

    const imageUri = await adapter.pickImageFile('transfer_qr');
    expect(imageUri).toContain('images/transfer_qr.png');
    expect(resizeSpy).toHaveBeenCalledWith(expect.any(Uint8Array), 512, 'png');
    expect(written.size).toBe(2);
    expect(await adapter.pickImageFile('transfer_qr')).toBeNull();
  });

  it('exporta CSV y binarios vía Share y mapea cancelación a FILE_TRANSFER_CANCELLED', async () => {
    const { filesystem, share } = createFakeFsAndShare();
    const adapter = new CapacitorFileTransferAdapter({ filesystem, share });

    await adapter.saveAndShareCsv('p65c.csv', 'sanity_id\n1');
    await adapter.saveAndShareBinary(
      'ticket.pdf',
      new Uint8Array([37, 80, 68, 70]),
      'application/pdf',
      'Ticket POS',
    );
    expect(share.share).toHaveBeenCalledTimes(2);

    vi.mocked(share.share).mockRejectedValueOnce(new Error('User canceled share sheet'));
    await expect(
      adapter.shareExistingFile('file:///exports/ticket.pdf', 'application/pdf', 'Ticket POS'),
    ).rejects.toMatchObject({ code: 'FILE_TRANSFER_CANCELLED' });

    vi.mocked(share.share).mockRejectedValueOnce(new Error('Hardware failure'));
    await expect(
      adapter.shareExistingFile('file:///exports/ticket.pdf', 'application/pdf', 'Ticket POS'),
    ).rejects.toThrow('Hardware failure');
  });

  it('reutiliza miniaturas cacheadas sin volver a descargar y tolera modo offline', async () => {
    const { filesystem, share } = createFakeFsAndShare(['DATA/thumbnails/llavero-gato.jpg']);
    const fetchSpy = vi.fn().mockResolvedValue(new Uint8Array([1, 2, 3]));
    const adapter = new CapacitorFileTransferAdapter({
      filesystem,
      share,
      fetchBytes: fetchSpy,
      resizeImageBytes: (bytes) => Promise.resolve(bytes),
    });

    const cached = await adapter.cacheThumbnail('llavero-gato', 'https://example.invalid/cat.jpg');
    expect(cached).toContain('thumbnails/llavero-gato.jpg');
    expect(fetchSpy).not.toHaveBeenCalled();

    // Rechaza URLs no-HTTPS antes de tocar filesystem o red
    expect(
      await adapter.cacheThumbnail('insegura', 'http://cdn.sanity.io/images/d/p/cat.jpg'),
    ).toBeNull();

    // Normaliza Sanity CDN a 240 px JPEG y respeta invalidación por clave con hash distinto
    const downloaded = await adapter.cacheThumbnail(
      'parent_1_aaaa1111',
      'https://cdn.sanity.io/images/demo/prod/fox.png?w=1200',
    );
    expect(downloaded).toContain('thumbnails/parent_1_aaaa1111.jpg');
    expect(fetchSpy).toHaveBeenCalledWith(
      'https://cdn.sanity.io/images/demo/prod/fox.png?w=240&h=240&fit=max&fm=jpg&q=82',
    );

    const refreshed = await adapter.cacheThumbnail(
      'parent_1_bbbb2222',
      'https://cdn.sanity.io/images/demo/prod/fox-v2.png?w=1200',
    );
    expect(refreshed).toContain('thumbnails/parent_1_bbbb2222.jpg');
    expect(fetchSpy).toHaveBeenCalledTimes(2);

    fetchSpy.mockResolvedValueOnce(null);
    expect(
      await adapter.cacheThumbnail('pin-offline', 'https://example.invalid/pin.jpg'),
    ).toBeNull();

    // Adaptador sin custom resizeImageBytes ejercita validateAndResizeThumbnailBytes por defecto
    const defaultResizeAdapter = new CapacitorFileTransferAdapter({
      filesystem,
      share,
      fetchBytes: vi.fn().mockResolvedValue(new Uint8Array([4, 5, 6])),
    });
    const defaultRes = await defaultResizeAdapter.cacheThumbnailDetailed(
      'default_resize_key',
      'https://example.invalid/default.jpg',
    );
    expect(defaultRes).toMatchObject({ ok: false, reason: 'invalid_content', retryable: false });
    expect(new CapacitorFileTransferAdapter()).toBeInstanceOf(CapacitorFileTransferAdapter);
  });

  it('elimina archivos locales huérfanos de forma no bloqueante', async () => {
    const { filesystem, share, deleted } = createFakeFsAndShare();
    const adapter = new CapacitorFileTransferAdapter({ filesystem, share });

    await adapter.deleteLocalFile('   ');
    await adapter.deleteLocalFile('file:///data/images/old.jpg');
    await adapter.deleteLocalFile('thumbnails/old_thumb.jpg');
    await adapter.deleteLocalFile('fail://missing');

    expect(deleted).toEqual(['file:///data/images/old.jpg', 'thumbnails/old_thumb.jpg']);
    expect(filesystem.deleteFile).toHaveBeenCalledWith({
      path: 'thumbnails/old_thumb.jpg',
      directory: 'DATA',
    });
  });

  it('convierte URIs file:// y content:// con convertFileSrc sin alterar data/https', () => {
    const { filesystem, share } = createFakeFsAndShare();
    const convertFileSrc = vi.fn((path: string) => `https://localhost/_capacitor_file_/${path}`);
    const adapter = new CapacitorFileTransferAdapter({ filesystem, share, convertFileSrc });

    expect(adapter.resolveDisplayUrl('   ')).toBe('');
    expect(adapter.resolveDisplayUrl('data:image/jpeg;base64,abc')).toBe(
      'data:image/jpeg;base64,abc',
    );
    expect(adapter.resolveDisplayUrl('https://cdn.example.com/a.jpg')).toBe(
      'https://cdn.example.com/a.jpg',
    );
    expect(adapter.resolveDisplayUrl('file:///data/user/0/app/files/img.jpg')).toContain(
      'https://localhost/_capacitor_file_/file:///data/user/0/app/files/img.jpg',
    );
    expect(adapter.resolveDisplayUrl('/data/user/0/app/files/img.jpg')).toContain(
      'https://localhost/_capacitor_file_//data/user/0/app/files/img.jpg',
    );
    expect(convertFileSrc).toHaveBeenCalledTimes(2);
  });

  it('limpia carpetas temporales exports e imports en Directory.Cache sin afectar Directory.Data', async () => {
    const { filesystem, share } = createFakeFsAndShare();
    filesystem.readdir = vi
      .fn()
      .mockResolvedValueOnce({ files: [{ name: 'a.csv' }, { name: 'b.pdf' }] })
      .mockRejectedValueOnce(new Error('ENOENT'));
    filesystem.rmdir = vi.fn().mockResolvedValue(undefined);

    const adapter = new CapacitorFileTransferAdapter({ filesystem, share });
    const removed = await adapter.clearTempFiles();
    expect(removed).toBe(2);
    expect(filesystem.rmdir).toHaveBeenCalledTimes(1);
  });

  it('verifica existencia física con localFileExists solo sobre rutas thumbnails/', async () => {
    const { filesystem, share } = createFakeFsAndShare(['DATA/thumbnails/present.jpg']);
    const adapter = new CapacitorFileTransferAdapter({ filesystem, share });

    expect(await adapter.localFileExists('   ')).toBe(false);
    expect(await adapter.localFileExists('file:///data/images/manual.jpg')).toBe(true);
    expect(
      await adapter.localFileExists('file:///data/user/0/app/files/thumbnails/present.jpg'),
    ).toBe(true);
    expect(
      await adapter.localFileExists('file:///data/user/0/app/files/thumbnails/missing.jpg'),
    ).toBe(false);
  });

  it('descarga vía CapacitorHttp nativo preservando fallback Sanity 400, reintento 503 y error 404', async () => {
    const { filesystem, share } = createFakeFsAndShare();
    const rawBytes = new Uint8Array([0xff, 0xd8, 0xff, 0xd9, 1, 2, 3, 4]);
    const b64 = uint8ArrayToBase64(rawBytes);
    const multilineB64 = `${b64.slice(0, 4)}\n${b64.slice(4)}\n`;
    const httpClient: NativeHttpFacade = {
      get: vi
        .fn()
        // Caso 1: Sanity CDN rechaza parámetros transformados (400) -> fallback a URL original
        .mockResolvedValueOnce({ status: 400, data: 'bad params' })
        .mockResolvedValueOnce({
          status: 200,
          headers: { 'Content-Type': 'image/jpeg' },
          data: multilineB64,
        })
        // Caso 2: HTTP 503 -> reintento automático exitoso
        .mockResolvedValueOnce({ status: 503, data: 'busy' })
        .mockResolvedValueOnce({
          status: 200,
          headers: { 'Content-Type': 'image/png' },
          data: b64,
        })
        // Caso 3: HTTP 404 -> fallo permanente sin reintento
        .mockResolvedValueOnce({ status: 404, data: 'not found' }),
    };
    const adapter = new CapacitorFileTransferAdapter({
      filesystem,
      share,
      httpClient,
      resizeImageBytes: (bytes) => Promise.resolve(bytes),
    });

    const sanityRes = await adapter.cacheThumbnailDetailed(
      'native_sanity_1',
      'https://cdn.sanity.io/images/demo/prod/fox.png?w=1200',
    );
    expect(sanityRes.ok).toBe(true);
    expect(httpClient.get).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        url: 'https://cdn.sanity.io/images/demo/prod/fox.png?w=240&h=240&fit=max&fm=jpg&q=82',
        responseType: 'arraybuffer',
      }),
    );
    expect(httpClient.get).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        url: 'https://cdn.sanity.io/images/demo/prod/fox.png?w=1200',
      }),
    );

    const retryRes = await adapter.cacheThumbnailDetailed(
      'native_retry_503',
      'https://example.invalid/flaky.png',
    );
    expect(retryRes.ok).toBe(true);

    const missingRes = await adapter.cacheThumbnailDetailed(
      'native_missing_404',
      'https://example.invalid/missing.png',
    );
    expect(missingRes).toMatchObject({
      ok: false,
      reason: 'http_error',
      httpStatus: 404,
      retryable: false,
    });
    expect(httpClient.get).toHaveBeenCalledTimes(5);
  });
});
