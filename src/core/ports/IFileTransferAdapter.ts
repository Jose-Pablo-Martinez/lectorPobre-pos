/**
 * @file IFileTransferAdapter.ts
 * @description Puerto de transferencia de archivos locales, selección segura de imágenes
 * (sin permisos amplios de almacenamiento), miniaturas cacheadas y compartición nativa.
 * @satisfies RF-03, RF-04, RF-16, RF-24, RF-25, RF-28..RF-30, RF-36, RNF-03, RNF-10
 */

/** Archivo de texto UTF-8 seleccionado por el operador (importación CSV v2). */
export interface PickedTextFile {
  readonly name: string;
  readonly content: string;
  readonly sizeBytes: number;
}

/** Archivo binario seleccionado por el operador (respaldo `.db` a restaurar). */
export interface PickedBinaryFile {
  readonly name: string;
  readonly localUri: string;
  readonly sizeBytes: number;
}

/** Contrato del adaptador de archivos, miniaturas cacheadas y hoja Share del sistema. */
export interface IFileTransferAdapter {
  pickCsvFile(): Promise<PickedTextFile | null>;
  pickDatabaseBackupFile(): Promise<PickedBinaryFile | null>;
  pickImageFile(targetCacheKey: string): Promise<string | null>;
  saveAndShareCsv(fileName: string, content: string): Promise<void>;
  saveAndShareBinary(
    fileName: string,
    bytes: Uint8Array,
    mimeType: string,
    title: string,
  ): Promise<void>;
  shareExistingFile(filePath: string, mimeType: string, title: string): Promise<void>;
  cacheThumbnail(cacheKey: string, remoteUrl: string): Promise<string | null>;
  deleteLocalFile(localPath: string): Promise<void>;
  resolveDisplayUrl(localPath: string): string;
  resolveDisplayUrlAsync?(localPath: string): Promise<string | null>;
  clearTempFiles?(): Promise<number>;
}
