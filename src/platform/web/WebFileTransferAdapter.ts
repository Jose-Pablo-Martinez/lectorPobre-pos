/**
 * @file WebFileTransferAdapter.ts
 * @description Adaptador Web/Playwright de archivos locales usando `<input type="file">`,
 * descargas Blob (`URL.revokeObjectURL`), miniaturas persistentes en IndexedDB (`lp-thumb:`)
 * sin Base64 en `sql.js` y registro virtual `lp-web-blob://` para respaldos offline.
 * @satisfies RF-03, RF-04, RF-16, RF-24, RF-25, RF-28..RF-30, RF-36, RNF-01, RNF-03, RNF-10
 */
import { AppError } from '@/core/domain';
import type {
  IFileTransferAdapter,
  PickedBinaryFile,
  PickedTextFile,
  ThumbnailCacheResult,
} from '@/core/ports';
import {
  executeThumbnailCachePipeline,
  pickBrowserFile,
  resizeImageBytes,
} from '@/platform/browserMediaHelpers';
import {
  isShareCancelledError,
  resolveImageMaxDimensionPx,
  sanitizePathSegment,
  uint8ArrayToBase64,
} from '@/platform/platformBinaryHelpers';
import type { DatabaseBlobStore } from './indexedDbBlobStore';
import { clearWebBlobs, readWebBlob, registerWebBlob } from './webBlobRegistry';
import { WebThumbnailStore, isWebThumbnailUri } from './webThumbnailStore';

/** Dependencias inyectables opcionales para pruebas deterministas sin red real. */
export interface WebFileTransferAdapterDeps {
  readonly blobStore?: DatabaseBlobStore;
  readonly fetchBytes?: (url: string) => Promise<Uint8Array | null>;
  readonly resizeImageBytes?: (
    bytes: Uint8Array,
    maxDimensionPx: number,
  ) => Promise<Uint8Array>;
}

function triggerBlobDownload(fileName: string, blob: Blob): void {
  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = objectUrl;
  anchor.download = fileName;
  anchor.style.display = 'none';
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
}

/** Implementación Web de `IFileTransferAdapter`. */
export class WebFileTransferAdapter implements IFileTransferAdapter {
  private readonly thumbnailCache = new Map<string, string>();
  private readonly thumbnailStore: WebThumbnailStore;
  private readonly customFetchBytes?: (url: string) => Promise<Uint8Array | null>;
  private readonly customResizeThumbnail?: (
    bytes: Uint8Array,
    maxDimensionPx: number,
  ) => Promise<Uint8Array>;

  constructor(deps: WebFileTransferAdapterDeps = {}) {
    this.thumbnailStore = new WebThumbnailStore(deps.blobStore);
    this.customFetchBytes = deps.fetchBytes;
    this.customResizeThumbnail = deps.resizeImageBytes;
  }

  public async pickCsvFile(): Promise<PickedTextFile | null> {
    const file = await pickBrowserFile('.csv,text/csv');
    if (!file) {
      return null;
    }
    return { name: file.name, content: await file.text(), sizeBytes: file.size };
  }

  public async pickDatabaseBackupFile(): Promise<PickedBinaryFile | null> {
    const file = await pickBrowserFile('.db,.sqlite,.sqlite3,application/octet-stream');
    if (!file) {
      return null;
    }
    const bytes = new Uint8Array(await file.arrayBuffer());
    const localUri = registerWebBlob(file.name, bytes, 'application/octet-stream');
    return { name: file.name, localUri, sizeBytes: bytes.byteLength };
  }

  public async pickImageFile(targetCacheKey: string): Promise<string | null> {
    const file = await pickBrowserFile('image/png,image/jpeg,image/webp');
    if (!file) {
      return null;
    }
    const rawBytes = new Uint8Array(await file.arrayBuffer());
    const maxDim = resolveImageMaxDimensionPx(targetCacheKey);
    const isQr = targetCacheKey.includes('transfer_qr');
    const format = isQr ? 'png' : 'jpeg';
    const resized = await resizeImageBytes(rawBytes, maxDim, format);
    const dataUrl = `data:image/${format};base64,${uint8ArrayToBase64(resized)}`;
    this.thumbnailCache.set(sanitizePathSegment(targetCacheKey, 'local-image'), dataUrl);
    return dataUrl;
  }

  public async saveAndShareCsv(fileName: string, content: string): Promise<void> {
    const safeName = sanitizePathSegment(fileName, 'export.csv');
    const blob = new Blob([content], { type: 'text/csv;charset=utf-8' });
    await this.shareOrDownload(safeName, blob, safeName);
  }

  public async saveAndShareBinary(
    fileName: string,
    bytes: Uint8Array,
    mimeType: string,
    title: string,
  ): Promise<void> {
    const safeName = sanitizePathSegment(fileName, 'export.bin');
    const copy = new Uint8Array(bytes.byteLength);
    copy.set(bytes);
    const blob = new Blob([copy.buffer], { type: mimeType });
    await this.shareOrDownload(safeName, blob, title);
  }

  public async shareExistingFile(filePath: string, mimeType: string, title: string): Promise<void> {
    const entry = readWebBlob(filePath);
    if (!entry) {
      throw new AppError('FILE_TRANSFER_CANCELLED', 'El archivo solicitado ya no está disponible.');
    }
    const copy = new Uint8Array(entry.bytes.byteLength);
    copy.set(entry.bytes);
    await this.shareOrDownload(entry.name, new Blob([copy.buffer], { type: mimeType }), title);
  }

  public async cacheThumbnail(cacheKey: string, remoteUrl: string): Promise<string | null> {
    const result = await this.cacheThumbnailDetailed(cacheKey, remoteUrl);
    return result.ok ? result.localPath : null;
  }

  public cacheThumbnailDetailed(
    cacheKey: string,
    remoteUrl: string,
  ): Promise<ThumbnailCacheResult> {
    return executeThumbnailCachePipeline({
      cacheKey,
      remoteUrl,
      customFetchBytes: this.customFetchBytes,
      customResizeBytes: this.customResizeThumbnail,
      checkExisting: async (safeKey) => {
        const uri = this.thumbnailStore.toUri(safeKey);
        if (await this.thumbnailStore.has(uri)) {
          await this.thumbnailStore.resolveObjectUrl(uri);
          return uri;
        }
        return null;
      },
      persistBytes: (safeKey, bytes) => this.thumbnailStore.save(safeKey, bytes),
    });
  }

  public async localFileExists(localPath: string): Promise<boolean> {
    const cleanPath = localPath.trim();
    if (cleanPath.length === 0) {
      return false;
    }
    if (isWebThumbnailUri(cleanPath)) {
      return this.thumbnailStore.has(cleanPath);
    }
    return true;
  }

  public async deleteLocalFile(localPath: string): Promise<void> {
    const cleanPath = localPath.trim();
    if (cleanPath.length === 0) {
      return;
    }
    if (isWebThumbnailUri(cleanPath)) {
      await this.thumbnailStore.remove(cleanPath);
      return;
    }
    for (const [key, value] of this.thumbnailCache.entries()) {
      if (value === cleanPath) {
        this.thumbnailCache.delete(key);
      }
    }
  }

  public resolveDisplayUrl(localPath: string): string {
    const cleanPath = localPath.trim();
    if (isWebThumbnailUri(cleanPath)) {
      return this.thumbnailStore.getCachedObjectUrl(cleanPath) ?? '';
    }
    return cleanPath;
  }

  public async resolveDisplayUrlAsync(localPath: string): Promise<string | null> {
    const cleanPath = localPath.trim();
    if (cleanPath.length === 0) {
      return null;
    }
    if (isWebThumbnailUri(cleanPath)) {
      return this.thumbnailStore.resolveObjectUrl(cleanPath);
    }
    return cleanPath;
  }

  public clearTempFiles(): Promise<number> {
    return Promise.resolve(clearWebBlobs());
  }

  private async shareOrDownload(fileName: string, blob: Blob, title: string): Promise<void> {
    if (typeof File === 'function' && typeof navigator.share === 'function') {
      const file = new File([blob], fileName, { type: blob.type });
      if (navigator.canShare?.({ files: [file] })) {
        try {
          await navigator.share({ title, files: [file] });
          return;
        } catch (error) {
          if (isShareCancelledError(error)) {
            throw new AppError(
              'FILE_TRANSFER_CANCELLED',
              'La compartición del archivo fue cancelada por el operador.',
              error,
            );
          }
        }
      }
    }
    triggerBlobDownload(fileName, blob);
  }
}
