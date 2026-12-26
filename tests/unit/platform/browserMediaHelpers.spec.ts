import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  computeScaledDimensions,
  fetchBinaryBytes,
  pickBrowserFile,
  resizeImageBytesToJpeg,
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
  });
});
