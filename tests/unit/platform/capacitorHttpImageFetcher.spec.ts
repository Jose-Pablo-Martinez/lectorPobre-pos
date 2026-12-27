/**
 * @file capacitorHttpImageFetcher.spec.ts
 * @description Pruebas unitarias del descargador nativo `CapacitorHttp.get()` para miniaturas
 * en Android: Base64 multilínea, binarios directos, validación MIME/URL, códigos HTTP reales,
 * timeouts nativos y estado offline sin depender de CORS del WebView.
 * @satisfies RF-03, RNF-01, RNF-03, RNF-05, RNF-10
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  type NativeHttpFacade,
  createCapacitorImageFetcher,
} from '@/platform/capacitor/capacitorHttpImageFetcher';
import { uint8ArrayToBase64 } from '@/platform/platformBinaryHelpers';

function createMockHttp(
  impl: NativeHttpFacade['get'],
): NativeHttpFacade {
  return { get: vi.fn(impl) };
}

describe('createCapacitorImageFetcher — descarga nativa Android sin CORS', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('decodifica Base64 multilínea (Base64.DEFAULT) y encabezados sin distinguir mayúsculas', async () => {
    const sample = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4, 250]);
    const b64 = uint8ArrayToBase64(sample);
    const multiline = `${b64.slice(0, 4)}\n${b64.slice(4, 8)}\r\n${b64.slice(8)}\n`;
    const httpClient = createMockHttp(async () => ({
      status: 200,
      headers: { 'Content-Type': 'image/jpeg; charset=binary' },
      data: multiline,
    }));

    vi.stubGlobal('navigator', { onLine: true });
    const fetchOnce = createCapacitorImageFetcher(httpClient);
    const result = await fetchOnce('https://cdn.sanity.io/images/demo/prod/pic.jpg?w=240', 8_000);

    expect(result).toEqual({
      ok: true,
      bytes: sample,
      contentType: 'image/jpeg; charset=binary',
    });
    expect(httpClient.get).toHaveBeenCalledWith({
      url: 'https://cdn.sanity.io/images/demo/prod/pic.jpg?w=240',
      responseType: 'arraybuffer',
      connectTimeout: 8_000,
      readTimeout: 8_000,
      shouldEncodeUrlParams: false,
    });
  });

  it('acepta respuestas binarias directas en Uint8Array y ArrayBuffer', async () => {
    const raw = new Uint8Array([10, 20, 30]);
    const httpClient = createMockHttp(vi.fn());
    vi.mocked(httpClient.get)
      .mockResolvedValueOnce({
        status: 200,
        headers: { 'content-type': 'image/png' },
        data: raw,
      })
      .mockResolvedValueOnce({
        status: 200,
        headers: { 'CONTENT-TYPE': 'image/webp' },
        data: raw.buffer.slice(0),
      });

    vi.stubGlobal('navigator', { onLine: true });
    const fetchOnce = createCapacitorImageFetcher(httpClient);

    expect(await fetchOnce('https://cdn.sanity.io/a.png', 5_000)).toEqual({
      ok: true,
      bytes: raw,
      contentType: 'image/png',
    });
    expect(await fetchOnce('https://cdn.sanity.io/b.webp', 5_000)).toEqual({
      ok: true,
      bytes: raw,
      contentType: 'image/webp',
    });
  });

  it('rechaza URLs no-HTTPS y corta en estado offline sin invocar CapacitorHttp.get', async () => {
    const httpClient = createMockHttp(async () => ({ status: 200, data: '' }));
    const fetchOnce = createCapacitorImageFetcher(httpClient);

    vi.stubGlobal('navigator', { onLine: true });
    expect(await fetchOnce('http://cdn.sanity.io/a.jpg', 5_000)).toMatchObject({
      ok: false,
      reason: 'invalid_url',
      retryable: false,
    });

    vi.stubGlobal('navigator', { onLine: false });
    expect(await fetchOnce('https://cdn.sanity.io/a.jpg', 5_000)).toMatchObject({
      ok: false,
      reason: 'offline',
      retryable: true,
    });
    expect(httpClient.get).not.toHaveBeenCalled();
  });

  it('preserva códigos HTTP reales (400/403/404/415 no reintentables; 429/503 reintentables)', async () => {
    const httpClient = createMockHttp(vi.fn());
    const statuses: readonly [number, boolean][] = [
      [400, false],
      [403, false],
      [404, false],
      [415, false],
      [429, true],
      [503, true],
    ];
    vi.stubGlobal('navigator', { onLine: true });
    const fetchOnce = createCapacitorImageFetcher(httpClient);

    for (const [status, retryable] of statuses) {
      vi.mocked(httpClient.get).mockResolvedValueOnce({ status, data: 'err' });
      const res = await fetchOnce('https://cdn.sanity.io/test.jpg', 5_000);
      expect(res).toMatchObject({
        ok: false,
        reason: 'http_error',
        httpStatus: status,
        retryable,
      });
    }
  });

  it('clasifica JSON no-imagen, cuerpo vacío, Base64 corrupto y tipos inválidos como invalid_content', async () => {
    const httpClient = createMockHttp(vi.fn());
    vi.mocked(httpClient.get)
      .mockResolvedValueOnce({
        status: 200,
        headers: { 'Content-Type': 'application/json' },
        data: { error: 'not an image' },
      })
      .mockResolvedValueOnce({
        status: 200,
        headers: { 'Content-Type': 'image/jpeg' },
        data: '   ',
      })
      .mockResolvedValueOnce({
        status: 200,
        headers: { 'Content-Type': 'image/jpeg' },
        data: '@@@not-base64@@@',
      })
      .mockResolvedValueOnce({
        status: 200,
        data: 12345,
      });

    vi.stubGlobal('navigator', { onLine: true });
    const fetchOnce = createCapacitorImageFetcher(httpClient);

    const jsonRes = await fetchOnce('https://cdn.sanity.io/json.jpg', 5_000);
    expect(jsonRes).toMatchObject({ ok: false, reason: 'invalid_content', retryable: false });
    if (!jsonRes.ok) {
      expect(jsonRes.detail).toContain('application/json');
    }

    expect(await fetchOnce('https://cdn.sanity.io/empty.jpg', 5_000)).toMatchObject({
      ok: false,
      reason: 'invalid_content',
      retryable: false,
    });
    expect(await fetchOnce('https://cdn.sanity.io/bad-b64.jpg', 5_000)).toMatchObject({
      ok: false,
      reason: 'invalid_content',
      retryable: false,
    });
    expect(await fetchOnce('https://cdn.sanity.io/number.jpg', 5_000)).toMatchObject({
      ok: false,
      reason: 'invalid_content',
      retryable: false,
    });
  });

  it('mapea SocketTimeoutException, AbortError, offline en catch y errores genéricos de red', async () => {
    const httpClient = createMockHttp(vi.fn());
    const abortError = new Error('Canceled');
    abortError.name = 'AbortError';

    vi.mocked(httpClient.get)
      .mockRejectedValueOnce({ code: 'SocketTimeoutException', message: 'connect failed' })
      .mockRejectedValueOnce(new Error('Read timed out'))
      .mockRejectedValueOnce(abortError)
      .mockRejectedValueOnce('unknown error')
      .mockRejectedValueOnce(new Error('UnknownHostException'));

    vi.stubGlobal('navigator', { onLine: true });
    const fetchOnce = createCapacitorImageFetcher(httpClient);

    expect(await fetchOnce('https://cdn.sanity.io/t1.jpg', 12_000)).toMatchObject({
      ok: false,
      reason: 'timeout',
      retryable: true,
    });
    expect(await fetchOnce('https://cdn.sanity.io/t2.jpg', 12_000)).toMatchObject({
      ok: false,
      reason: 'timeout',
      retryable: true,
    });
    expect(await fetchOnce('https://cdn.sanity.io/t3.jpg', 12_000)).toMatchObject({
      ok: false,
      reason: 'timeout',
      retryable: true,
    });
    expect(await fetchOnce('https://cdn.sanity.io/unknown.jpg', 12_000)).toMatchObject({
      ok: false,
      reason: 'http_error',
      retryable: true,
    });
    expect(await fetchOnce('https://cdn.sanity.io/dns.jpg', 12_000)).toMatchObject({
      ok: false,
      reason: 'http_error',
      retryable: true,
    });

    // Simula pérdida de red justo durante la llamada nativa
    vi.mocked(httpClient.get).mockImplementationOnce(async () => {
      vi.stubGlobal('navigator', { onLine: false });
      throw new Error('Network unreachable');
    });
    expect(await fetchOnce('https://cdn.sanity.io/offline.jpg', 12_000)).toMatchObject({
      ok: false,
      reason: 'offline',
      retryable: true,
    });
  });
});
