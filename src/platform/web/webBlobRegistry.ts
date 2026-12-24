/**
 * @file webBlobRegistry.ts
 * @description Registro temporal en memoria para asociar URIs virtuales `lp-web-blob://` con
 * respaldos `.db` y archivos binarios en entorno Web/Playwright sin filesystem nativo.
 * @satisfies RF-24, RF-25, RNF-01
 */

/** Entrada binaria asociada a una URI virtual dentro del runtime Web. */
export interface WebRegisteredBlob {
  readonly name: string;
  readonly bytes: Uint8Array;
  readonly mimeType: string;
}

const VIRTUAL_URI_PREFIX = 'lp-web-blob://';
const blobRegistry = new Map<string, WebRegisteredBlob>();
let nextBlobSequence = 1;

/**
 * Registra un conjunto de bytes en memoria y devuelve su URI virtual `lp-web-blob://`.
 *
 * @param name - Nombre lógico del archivo.
 * @param bytes - Contenido binario (se guarda una copia defensiva).
 * @param mimeType - Tipo MIME asociado.
 * @returns URI virtual reutilizable en `WebSqlJsDatabaseAdapter` y `WebFileTransferAdapter`.
 * @satisfies RF-24, RF-25
 */
export function registerWebBlob(name: string, bytes: Uint8Array, mimeType: string): string {
  const id = `blob-${nextBlobSequence}`;
  nextBlobSequence += 1;
  const uri = `${VIRTUAL_URI_PREFIX}${id}`;
  blobRegistry.set(uri, { name, bytes: bytes.slice(), mimeType });
  return uri;
}

/**
 * Recupera los datos registrados para una URI virtual `lp-web-blob://`.
 *
 * @param uri - URI devuelta previamente por `registerWebBlob`.
 * @returns Copia de la entrada o `null` si no existe.
 * @satisfies RF-25
 */
export function readWebBlob(uri: string): WebRegisteredBlob | null {
  const entry = blobRegistry.get(uri);
  if (!entry) {
    return null;
  }
  return { name: entry.name, bytes: entry.bytes.slice(), mimeType: entry.mimeType };
}

/**
 * Elimina todos los blobs temporales registrados en memoria (`exports`/`imports` virtuales).
 *
 * @returns Cantidad de entradas temporales eliminadas.
 * @satisfies RNF-03
 */
export function clearWebBlobs(): number {
  const count = blobRegistry.size;
  blobRegistry.clear();
  return count;
}
