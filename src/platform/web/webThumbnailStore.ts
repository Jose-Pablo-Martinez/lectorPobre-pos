/**
 * @file webThumbnailStore.ts
 * @description Almacén persistente de miniaturas para entorno Web respaldado por IndexedDB
 * (`lp-thumb:<safeKey>`), evitando persistir cadenas Base64 dentro de `sql.js` y gestionando
 * de forma segura los `blob:` URLs en memoria.
 * @satisfies RNF-03, RNF-07, RNF-10
 */
import { type DatabaseBlobStore, IndexedDbBlobStore } from './indexedDbBlobStore';

/** Prefijo lógico persistido en SQLite para referenciar miniaturas en IndexedDB. */
export const WEB_THUMBNAIL_URI_PREFIX = 'lp-thumb:';

/**
 * Indica si una ruta local corresponde a una miniatura persistida en `WebThumbnailStore`.
 *
 * @param value - Ruta local candidata.
 * @returns `true` cuando inicia con `lp-thumb:`.
 * @satisfies RNF-03
 */
export function isWebThumbnailUri(value: string): boolean {
  return value.startsWith(WEB_THUMBNAIL_URI_PREFIX);
}

function createJpegObjectUrl(bytes: Uint8Array): string {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return URL.createObjectURL(new Blob([copy.buffer], { type: 'image/jpeg' }));
}

/** Almacén de miniaturas binarias JPEG en IndexedDB con caché de `blob:` URLs en memoria. */
export class WebThumbnailStore {
  private readonly blobStore: DatabaseBlobStore;
  private readonly objectUrls = new Map<string, string>();

  constructor(blobStore: DatabaseBlobStore = new IndexedDbBlobStore()) {
    this.blobStore = blobStore;
  }

  public toUri(safeKey: string): string {
    return `${WEB_THUMBNAIL_URI_PREFIX}${safeKey}`;
  }

  public async save(safeKey: string, bytes: Uint8Array): Promise<string> {
    const uri = this.toUri(safeKey);
    await this.blobStore.save(uri, bytes);
    const previousUrl = this.objectUrls.get(uri);
    if (previousUrl) {
      URL.revokeObjectURL(previousUrl);
    }
    this.objectUrls.set(uri, createJpegObjectUrl(bytes));
    return uri;
  }

  public async has(uri: string): Promise<boolean> {
    if (this.objectUrls.has(uri)) {
      return true;
    }
    const existing = await this.blobStore.load(uri);
    return existing !== null;
  }

  public getCachedObjectUrl(uri: string): string | null {
    return this.objectUrls.get(uri) ?? null;
  }

  public async resolveObjectUrl(uri: string): Promise<string | null> {
    const cached = this.objectUrls.get(uri);
    if (cached) {
      return cached;
    }
    const bytes = await this.blobStore.load(uri);
    if (!bytes) {
      return null;
    }
    const objectUrl = createJpegObjectUrl(bytes);
    this.objectUrls.set(uri, objectUrl);
    return objectUrl;
  }

  public async remove(uri: string): Promise<void> {
    const cached = this.objectUrls.get(uri);
    if (cached) {
      URL.revokeObjectURL(cached);
      this.objectUrls.delete(uri);
    }
    if (this.blobStore.remove) {
      await this.blobStore.remove(uri);
    }
  }

  public clearInMemoryUrls(): void {
    for (const objectUrl of this.objectUrls.values()) {
      URL.revokeObjectURL(objectUrl);
    }
    this.objectUrls.clear();
  }
}
