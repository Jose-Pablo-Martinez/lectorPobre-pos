import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  classifyHttpFailure,
  computeScaledDimensions,
  downloadThumbnailWithFallback,
  executeThumbnailCachePipeline,
  fetchBinaryBytes,
  fetchImageBinaryOnce,
  fetchImageBinaryWithDiagnostics,
  pickBrowserFile,
  resizeImageBytesToJpeg,
  validateAndResizeThumbnailBytes,
} from '@/platform/browserMediaHelpers';

describe('browserMediaHelpers — utilidades compartidas de archivos, red y miniaturas', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('calcula dimensiones proporcionales respetando el tope máximo sin agrandar imágenes pequeñas', () => {
    expect(computeScaledDimensions(480, 240, 240)).toEqual({ width: 240, height: 120 });
    expect(computeScaledDimensions(120, 480, 240)).toEqual({ width: 60, height: 240 });
    expect(computeScaledDimensions(100, 80, 240)).toEqual({ width: 100, height: 80 });
  });

  it('gestiona selección y cancelación de archivos vía input efímero sin permisos amplios', async () => {
    const originalCreateElement = document.createElement.bind(document);
    let dispatchMode: 'cancel' | 'change' = 'cancel';
    vi.spyOn(document, 'createElement').mockImplementation((tagName: string) => {
      const element = originalCreateElement(tagName);
      if (tagName === 'input') {
        Object.defineProperty(element, 'click', {
          value: () => element.dispatchEvent(new Event(dispatchMode)),
        });
      }
      return element;
    });

    expect(await pickBrowserFile('.csv')).toBeNull();
    dispatchMode = 'change';
    expect(await pickBrowserFile('.csv')).toBeNull();
  });

  it('descarga bytes binarios y devuelve null ante error HTTP o fallo de red offline', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValueOnce({
          ok: true,
          arrayBuffer: () => Promise.resolve(new Uint8Array([1, 2, 3]).buffer),
        })
        .mockResolvedValueOnce({ ok: false })
        .mockRejectedValueOnce(new Error('offline')),
    );

    expect(await fetchBinaryBytes('https://example.invalid/ok.png')).toEqual(
      new Uint8Array([1, 2, 3]),
    );
    expect(await fetchBinaryBytes('https://example.invalid/404.png')).toBeNull();
    expect(await fetchBinaryBytes('https://example.invalid/down.png')).toBeNull();
    expect(await fetchBinaryBytes('http://insecure.invalid/img.png')).toBeNull();
    expect(await fetchBinaryBytes('file:///etc/passwd')).toBeNull();
    expect(await fetchBinaryBytes('not-a-url')).toBeNull();
  });

  it('aborta fetchBinaryBytes al vencer timeoutMs sin dejar timers activos', async () => {
    vi.useFakeTimers();
    try {
      vi.stubGlobal(
        'fetch',
        vi.fn((_url: string, init?: RequestInit) => {
          return new Promise<Response>((_resolve, reject) => {
            init?.signal?.addEventListener('abort', () => {
              reject(new Error('AbortError'));
            });
          });
        }),
      );

      const pending = fetchBinaryBytes('https://cdn.sanity.io/images/demo/prod/slow.jpg', 50);
      await vi.advanceTimersByTimeAsync(60);
      expect(await pending).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it('redimensiona a <= 240 px y devuelve bytes originales si falta createImageBitmap o contexto 2D', async () => {
    const raw = new Uint8Array([9, 8, 7]);
    vi.stubGlobal('createImageBitmap', undefined);
    expect(await resizeImageBytesToJpeg(raw)).toEqual(raw);

    const drawImage = vi.fn();
    const closeBitmap = vi.fn();
    vi.stubGlobal(
      'createImageBitmap',
      vi.fn().mockResolvedValue({ width: 480, height: 240, close: closeBitmap }),
    );
    const originalCreateElement = document.createElement.bind(document);
    vi.spyOn(document, 'createElement').mockImplementation((tagName: string) => {
      const element = originalCreateElement(tagName);
      if (tagName === 'canvas') {
        Object.defineProperty(element, 'getContext', { value: () => ({ drawImage }) });
        Object.defineProperty(element, 'toDataURL', { value: () => 'data:image/jpeg;base64,AQID' });
      }
      return element;
    });

    expect(await resizeImageBytesToJpeg(raw, 240)).toEqual(new Uint8Array([1, 2, 3]));
    expect(drawImage).toHaveBeenCalledWith(expect.anything(), 0, 0, 240, 120);
    expect(closeBitmap).toHaveBeenCalledOnce();

    vi.spyOn(document, 'createElement').mockImplementation((tagName: string) => {
      const element = originalCreateElement(tagName);
      if (tagName === 'canvas') {
        Object.defineProperty(element, 'getContext', { value: () => null });
      }
      return element;
    });
    expect(await resizeImageBytesToJpeg(raw, 240)).toEqual(raw);

    vi.stubGlobal('createImageBitmap', vi.fn().mockRejectedValue(new Error('unsupported codec')));
    expect(await resizeImageBytesToJpeg(raw, 240)).toEqual(raw);
    expect(await validateAndResizeThumbnailBytes(raw, 240)).toEqual({
      ok: false,
      detail: 'El archivo descargado está dañado o no es una imagen válida.',
    });
  });

  it('clasifica errores HTTP, detecta offline/MIME inválido/archivo vacío y aplica retry + fallback Sanity', async () => {
    expect(classifyHttpFailure(404).retryable).toBe(false);
    expect(classifyHttpFailure(403).retryable).toBe(false);
    expect(classifyHttpFailure(400).retryable).toBe(false);
    expect(classifyHttpFailure(415).retryable).toBe(false);
    expect(classifyHttpFailure(429).retryable).toBe(true);
    expect(classifyHttpFailure(503).retryable).toBe(true);
    expect(classifyHttpFailure(418).retryable).toBe(false);

    // Offline inmediato sin llamar fetch
    vi.stubGlobal('navigator', { onLine: false });
    const offlineFetch = vi.fn();
    vi.stubGlobal('fetch', offlineFetch);
    const offlineRes = await fetchImageBinaryOnce('https://cdn.sanity.io/a.jpg');
    expect(offlineRes.ok).toBe(false);
    if (!offlineRes.ok) {
      expect(offlineRes.reason).toBe('offline');
      expect(offlineRes.retryable).toBe(true);
    }
    expect(offlineFetch).not.toHaveBeenCalled();

    // MIME no imagen y cuerpo vacío
    vi.stubGlobal('navigator', { onLine: true });
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValueOnce({
          ok: true,
          headers: new Headers({ 'content-type': 'text/html; charset=utf-8' }),
          arrayBuffer: () => Promise.resolve(new Uint8Array([1, 2]).buffer),
        })
        .mockResolvedValueOnce({
          ok: true,
          headers: new Headers({ 'content-type': 'image/jpeg' }),
          arrayBuffer: () => Promise.resolve(new Uint8Array(0).buffer),
        })
        .mockResolvedValueOnce({
          ok: false,
          status: 500,
        })
        .mockResolvedValueOnce({
          ok: true,
          headers: new Headers({ 'content-type': 'image/jpeg' }),
          arrayBuffer: () => Promise.resolve(new Uint8Array([9, 9]).buffer),
        }),
    );

    const htmlRes = await fetchImageBinaryOnce('https://cdn.sanity.io/html.jpg');
    expect(htmlRes.ok).toBe(false);
    if (!htmlRes.ok) {
      expect(htmlRes.reason).toBe('invalid_content');
      expect(htmlRes.retryable).toBe(false);
    }

    const emptyRes = await fetchImageBinaryOnce('https://cdn.sanity.io/empty.jpg');
    expect(emptyRes.ok).toBe(false);
    if (!emptyRes.ok) {
      expect(emptyRes.reason).toBe('invalid_content');
    }

    // Retry automático ante HTTP 500
    const retried = await fetchImageBinaryWithDiagnostics('https://cdn.sanity.io/flaky.jpg', {
      retryDelayMs: 0,
    });
    expect(retried.ok).toBe(true);

    // Fallback Sanity ante HTTP 400 en parámetros de transformación
    const fallbackFetch = vi
      .fn()
      .mockResolvedValueOnce({ ok: false, status: 400 })
      .mockResolvedValueOnce({
        ok: true,
        headers: new Headers({ 'content-type': 'image/png' }),
        arrayBuffer: () => Promise.resolve(new Uint8Array([5, 6]).buffer),
      });
    vi.stubGlobal('fetch', fallbackFetch);
    const sanityRes = await downloadThumbnailWithFallback(
      'https://cdn.sanity.io/images/d/p/orig.png?w=1200',
      { retryDelayMs: 0 },
    );
    expect(sanityRes.ok).toBe(true);
    expect(fallbackFetch).toHaveBeenNthCalledWith(
      2,
      'https://cdn.sanity.io/images/d/p/orig.png?w=1200',
      expect.anything(),
    );

    // URL inválida en downloadThumbnailWithFallback
    const badUrl = await downloadThumbnailWithFallback('http://insecure/a.png');
    expect(badUrl.ok).toBe(false);
    if (!badUrl.ok) {
      expect(badUrl.reason).toBe('invalid_url');
    }

    // Pipeline reporta storage_error si persistBytes falla y invalid_content si está corrupta
    vi.stubGlobal('createImageBitmap', vi.fn().mockRejectedValue(new Error('corrupt')));
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        headers: new Headers({ 'content-type': 'image/jpeg' }),
        arrayBuffer: () => Promise.resolve(new Uint8Array([1, 2]).buffer),
      }),
    );
    const corruptPipe = await executeThumbnailCachePipeline({
      cacheKey: 'k-corrupt',
      remoteUrl: 'https://cdn.sanity.io/images/d/p/corrupt.jpg',
      checkExisting: async () => null,
      persistBytes: async () => 'thumbnails/k-corrupt.jpg',
      retryDelayMs: 0,
    });
    expect(corruptPipe).toMatchObject({ ok: false, reason: 'invalid_content', retryable: false });

    vi.stubGlobal('createImageBitmap', undefined);
    const storagePipe = await executeThumbnailCachePipeline({
      cacheKey: 'k-storage',
      remoteUrl: 'https://cdn.sanity.io/images/d/p/ok.jpg',
      checkExisting: async () => null,
      persistBytes: async () => {
        throw new Error('ENOSPC');
      },
      retryDelayMs: 0,
    });
    expect(storagePipe).toMatchObject({ ok: false, reason: 'storage_error', retryable: true });
  });
});
