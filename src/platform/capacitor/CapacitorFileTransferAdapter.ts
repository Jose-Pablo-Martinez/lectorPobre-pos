/**
 * @file CapacitorFileTransferAdapter.ts
 * @description Adaptador nativo de archivos locales, selección sin permisos `READ_MEDIA_IMAGES`,
 * miniaturas cacheadas `<= 240×240 px` y compartición vía hoja nativa Share de Android.
 * @satisfies RF-03, RF-04, RF-16, RF-24, RF-25, RF-28..RF-30, RF-36, RNF-03, RNF-10
 */
import { Capacitor, CapacitorHttp } from '@capacitor/core';
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { AppError } from '@/core/domain';
import type {
  IFileTransferAdapter,
  PickedBinaryFile,
  PickedTextFile,
  ThumbnailCacheResult,
} from '@/core/ports';
import {
  type ImageBinaryFetcher,
  type SelectedBrowserFile,
  executeThumbnailCachePipeline,
  pickBrowserFile,
  resizeImageBytes,
} from '@/platform/browserMediaHelpers';
import {
  type NativeHttpFacade,
  createCapacitorImageFetcher,
} from './capacitorHttpImageFetcher';
import {
  isShareCancelledError,
  resolveImageMaxDimensionPx,
  sanitizePathSegment,
  uint8ArrayToBase64,
} from '@/platform/platformBinaryHelpers';

export type { SelectedBrowserFile } from '@/platform/browserMediaHelpers';
export type { NativeHttpFacade } from './capacitorHttpImageFetcher';

/** Fachada mínima inyectable de `@capacitor/filesystem`. */
export interface FileTransferFilesystemFacade {
  writeFile(options: {
    path: string;
    data: string;
    directory: Directory;
    encoding?: Encoding;
    recursive?: boolean;
  }): Promise<{ uri: string }>;
  getUri(options: { path: string; directory: Directory }): Promise<{ uri: string }>;
  stat(options: { path: string; directory: Directory }): Promise<{ size: number }>;
  deleteFile?(options: { path: string; directory?: Directory }): Promise<void>;
  readdir?(options: { path: string; directory: Directory }): Promise<{
    files: readonly { name: string }[];
  }>;
  rmdir?(options: { path: string; directory: Directory; recursive?: boolean }): Promise<void>;
}

/** Fachada mínima inyectable de `@capacitor/share`. */
export interface ShareFacade {
  share(options: { title?: string; url?: string; dialogTitle?: string }): Promise<unknown>;
}

/** Dependencias inyectables opcionales para cubrir todas las ramas en pruebas unitarias. */
export interface CapacitorFileTransferAdapterDeps {
  readonly filesystem?: FileTransferFilesystemFacade;
  readonly share?: ShareFacade;
  readonly pickFile?: (accept: string) => Promise<SelectedBrowserFile | null>;
  readonly httpClient?: NativeHttpFacade;
  readonly fetchBytes?: (url: string) => Promise<Uint8Array | null>;
  readonly resizeImageBytes?: (
    bytes: Uint8Array,
    maxDimensionPx: number,
    format?: 'jpeg' | 'png',
  ) => Promise<Uint8Array>;
  readonly convertFileSrc?: (filePath: string) => string;
}

/** Implementación nativa Android de `IFileTransferAdapter` usando Filesystem + Share + SAF. */
export class CapacitorFileTransferAdapter implements IFileTransferAdapter {
  private readonly filesystem: FileTransferFilesystemFacade;
  private readonly share: ShareFacade;
  private readonly pickFile: (accept: string) => Promise<SelectedBrowserFile | null>;
  private readonly nativeImageFetcher: ImageBinaryFetcher;
  private readonly customFetchBytes?: (url: string) => Promise<Uint8Array | null>;
  private readonly customResizeImageBytes?: (
    bytes: Uint8Array,
    maxDimensionPx: number,
    format?: 'jpeg' | 'png',
  ) => Promise<Uint8Array>;
  private readonly resizeImageBytes: (
    bytes: Uint8Array,
    maxDimensionPx: number,
    format?: 'jpeg' | 'png',
  ) => Promise<Uint8Array>;
  private readonly convertFileSrc: (filePath: string) => string;

  constructor(deps: CapacitorFileTransferAdapterDeps = {}) {
    this.filesystem = deps.filesystem ?? Filesystem;
    this.share = deps.share ?? Share;
    this.pickFile = deps.pickFile ?? pickBrowserFile;
    this.nativeImageFetcher = createCapacitorImageFetcher(deps.httpClient ?? CapacitorHttp);
    this.customFetchBytes = deps.fetchBytes;
    this.customResizeImageBytes = deps.resizeImageBytes;
    this.resizeImageBytes = deps.resizeImageBytes ?? resizeImageBytes;
    this.convertFileSrc = deps.convertFileSrc ?? ((filePath) => Capacitor.convertFileSrc(filePath));
  }

  public async pickCsvFile(): Promise<PickedTextFile | null> {
    const file = await this.pickFile('.csv,text/csv');
    if (!file) {
      return null;
    }
    const content = await file.text();
    return { name: file.name, content, sizeBytes: file.size };
  }

  public async pickDatabaseBackupFile(): Promise<PickedBinaryFile | null> {
    const file = await this.pickFile('.db,.sqlite,.sqlite3,application/octet-stream');
    if (!file) {
      return null;
    }
    const bytes = new Uint8Array(await file.arrayBuffer());
    const safeName = sanitizePathSegment(file.name, 'backup.db');
    const path = `imports/${safeName}`;
    await this.filesystem.writeFile({
      path,
      data: uint8ArrayToBase64(bytes),
      directory: Directory.Cache,
      recursive: true,
    });
    const { uri } = await this.filesystem.getUri({ path, directory: Directory.Cache });
    return { name: file.name, localUri: uri, sizeBytes: bytes.byteLength };
  }

  public async pickImageFile(targetCacheKey: string): Promise<string | null> {
    const file = await this.pickFile('image/png,image/jpeg,image/webp');
    if (!file) {
      return null;
    }
    const rawBytes = new Uint8Array(await file.arrayBuffer());
    const maxDim = resolveImageMaxDimensionPx(targetCacheKey);
    const isQr = targetCacheKey.includes('transfer_qr');
    const resized = await this.resizeImageBytes(rawBytes, maxDim, isQr ? 'png' : 'jpeg');
    const safeKey = sanitizePathSegment(targetCacheKey, 'local-image');
    const path = `images/${safeKey}.${isQr ? 'png' : 'jpg'}`;
    await this.filesystem.writeFile({
      path,
      data: uint8ArrayToBase64(resized),
      directory: Directory.Data,
      recursive: true,
    });
    const { uri } = await this.filesystem.getUri({ path, directory: Directory.Data });
    return uri;
  }

  public async saveAndShareCsv(fileName: string, content: string): Promise<void> {
    const safeName = sanitizePathSegment(fileName, 'export.csv');
    const path = `exports/${safeName}`;
    await this.filesystem.writeFile({
      path,
      data: content,
      directory: Directory.Cache,
      encoding: Encoding.UTF8,
      recursive: true,
    });
    const { uri } = await this.filesystem.getUri({ path, directory: Directory.Cache });
    await this.shareExistingFile(uri, 'text/csv', safeName);
  }

  public async saveAndShareBinary(
    fileName: string,
    bytes: Uint8Array,
    mimeType: string,
    title: string,
  ): Promise<void> {
    const safeName = sanitizePathSegment(fileName, 'export.bin');
    const path = `exports/${safeName}`;
    await this.filesystem.writeFile({
      path,
      data: uint8ArrayToBase64(bytes),
      directory: Directory.Cache,
      recursive: true,
    });
    const { uri } = await this.filesystem.getUri({ path, directory: Directory.Cache });
    await this.shareExistingFile(uri, mimeType, title);
  }

  public async shareExistingFile(
    filePath: string,
    _mimeType: string,
    title: string,
  ): Promise<void> {
    try {
      await this.share.share({ title, url: filePath, dialogTitle: title });
    } catch (error) {
      if (isShareCancelledError(error)) {
        throw new AppError(
          'FILE_TRANSFER_CANCELLED',
          'La compartición del archivo fue cancelada por el operador.',
          error,
        );
      }
      throw error;
    }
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
      // Usa descarga HTTP nativa en Android para omitir CORS del WebView sin tocar Sanity.
      fetchOnce: this.nativeImageFetcher,
      customFetchBytes: this.customFetchBytes,
      customResizeBytes: this.customResizeImageBytes
        ? (bytes, maxDim) => this.customResizeImageBytes!(bytes, maxDim, 'jpeg')
        : undefined,
      checkExisting: async (safeKey) => {
        const path = `thumbnails/${safeKey}.jpg`;
        try {
          await this.filesystem.stat({ path, directory: Directory.Data });
          const existing = await this.filesystem.getUri({ path, directory: Directory.Data });
          return existing.uri;
        } catch {
          return null;
        }
      },
      persistBytes: async (safeKey, bytes) => {
        const path = `thumbnails/${safeKey}.jpg`;
        await this.filesystem.writeFile({
          path,
          data: uint8ArrayToBase64(bytes),
          directory: Directory.Data,
          recursive: true,
        });
        const { uri } = await this.filesystem.getUri({ path, directory: Directory.Data });
        return uri;
      },
    });
  }

  public async localFileExists(localPath: string): Promise<boolean> {
    const cleanPath = localPath.trim();
    if (cleanPath.length === 0) {
      return false;
    }
    const match = /thumbnails\/[^/\\?]+$/i.exec(cleanPath);
    if (!match) {
      return true;
    }
    try {
      await this.filesystem.stat({ path: match[0], directory: Directory.Data });
      return true;
    } catch {
      return false;
    }
  }

  public async deleteLocalFile(localPath: string): Promise<void> {
    const cleanPath = localPath.trim();
    if (cleanPath.length === 0 || !this.filesystem.deleteFile) {
      return;
    }
    try {
      const isRelative =
        !cleanPath.startsWith('file://') &&
        !cleanPath.startsWith('content://') &&
        !cleanPath.startsWith('/');
      await this.filesystem.deleteFile(
        isRelative ? { path: cleanPath, directory: Directory.Data } : { path: cleanPath },
      );
    } catch {
      // Higiene no bloqueante: el archivo puede haber sido eliminado previamente por el sistema.
    }
  }

  public resolveDisplayUrl(localPath: string): string {
    const cleanPath = localPath.trim();
    if (cleanPath.length === 0) {
      return '';
    }
    if (
      cleanPath.startsWith('data:') ||
      cleanPath.startsWith('blob:') ||
      cleanPath.startsWith('https://') ||
      cleanPath.startsWith('http://') ||
      (cleanPath.startsWith('/') && !cleanPath.startsWith('/data/'))
    ) {
      return cleanPath;
    }
    return this.convertFileSrc(cleanPath);
  }

  public async clearTempFiles(): Promise<number> {
    let removedCount = 0;
    const folders = ['exports', 'imports'] as const;
    for (const folder of folders) {
      try {
        if (this.filesystem.readdir) {
          const listing = await this.filesystem.readdir({ path: folder, directory: Directory.Cache });
          removedCount += listing.files.length;
        }
        if (this.filesystem.rmdir) {
          await this.filesystem.rmdir({ path: folder, directory: Directory.Cache, recursive: true });
        }
      } catch {
        // Las carpetas temporales pueden no existir si aún no se ha exportado o restaurado nada.
      }
    }
    return removedCount;
  }
}
