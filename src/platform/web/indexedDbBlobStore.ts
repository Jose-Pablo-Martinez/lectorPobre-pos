/**
 * @file indexedDbBlobStore.ts
 * @description Persistencia ligera en IndexedDB para snapshots binarios de `WebSqlJsDatabaseAdapter`,
 * manteniendo aislamiento por nombre de base (`lectorpobre_prod.db` vs `lectorpobre_demo.db`) con
 * fallback en memoria cuando `indexedDB` no está disponible.
 * @satisfies RNF-03, RNF-07, RC-07
 */

const STORE_DB_NAME = 'lectorpobre-pos-sqlite-store';
const OBJECT_STORE_NAME = 'databases';
const STORE_VERSION = 1;

/** Contrato mínimo de persistencia de snapshots binarios por clave `dbName` o `lp-thumb:`. */
export interface DatabaseBlobStore {
  load(key: string): Promise<Uint8Array | null>;
  save(key: string, bytes: Uint8Array): Promise<void>;
  remove?(key: string): Promise<void>;
}

/** Implementación en memoria usada como respaldo o para pruebas aisladas. */
export class InMemoryDatabaseBlobStore implements DatabaseBlobStore {
  private readonly entries = new Map<string, Uint8Array>();

  public load(key: string): Promise<Uint8Array | null> {
    const existing = this.entries.get(key);
    return Promise.resolve(existing ? existing.slice() : null);
  }

  public save(key: string, bytes: Uint8Array): Promise<void> {
    this.entries.set(key, bytes.slice());
    return Promise.resolve();
  }

  public remove(key: string): Promise<void> {
    this.entries.delete(key);
    return Promise.resolve();
  }
}

function openIndexedDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = globalThis.indexedDB.open(STORE_DB_NAME, STORE_VERSION);
    request.addEventListener('upgradeneeded', () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(OBJECT_STORE_NAME)) {
        db.createObjectStore(OBJECT_STORE_NAME);
      }
    });
    request.addEventListener('success', () => resolve(request.result));
    request.addEventListener('error', () =>
      reject(request.error ?? new Error('No fue posible abrir IndexedDB.')),
    );
  });
}

/** Almacén de snapshots `Uint8Array` sobre IndexedDB con fallback silencioso en memoria. */
export class IndexedDbBlobStore implements DatabaseBlobStore {
  private readonly fallback = new InMemoryDatabaseBlobStore();

  public async load(key: string): Promise<Uint8Array | null> {
    if (globalThis.indexedDB === undefined) {
      return this.fallback.load(key);
    }
    try {
      const db = await openIndexedDb();
      return await new Promise<Uint8Array | null>((resolve, reject) => {
        const tx = db.transaction(OBJECT_STORE_NAME, 'readonly');
        const request = tx.objectStore(OBJECT_STORE_NAME).get(key);
        request.addEventListener('success', () => {
          const result: unknown = request.result;
          db.close();
          if (result instanceof Uint8Array) {
            resolve(result.slice());
            return;
          }
          resolve(null);
        });
        request.addEventListener('error', () => {
          db.close();
          reject(request.error ?? new Error('Error al leer snapshot SQLite en IndexedDB.'));
        });
      });
    } catch {
      return this.fallback.load(key);
    }
  }

  public async save(key: string, bytes: Uint8Array): Promise<void> {
    if (globalThis.indexedDB === undefined) {
      await this.fallback.save(key, bytes);
      return;
    }
    try {
      const db = await openIndexedDb();
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(OBJECT_STORE_NAME, 'readwrite');
        tx.objectStore(OBJECT_STORE_NAME).put(bytes.slice(), key);
        tx.addEventListener('complete', () => {
          db.close();
          resolve();
        });
        tx.addEventListener('error', () => {
          db.close();
          reject(tx.error ?? new Error('Error al guardar snapshot SQLite en IndexedDB.'));
        });
      });
    } catch {
      await this.fallback.save(key, bytes);
    }
  }

  public async remove(key: string): Promise<void> {
    if (globalThis.indexedDB === undefined) {
      await this.fallback.remove(key);
      return;
    }
    try {
      const db = await openIndexedDb();
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(OBJECT_STORE_NAME, 'readwrite');
        tx.objectStore(OBJECT_STORE_NAME).delete(key);
        tx.addEventListener('complete', () => {
          db.close();
          resolve();
        });
        tx.addEventListener('error', () => {
          db.close();
          reject(tx.error ?? new Error('Error al eliminar binario en IndexedDB.'));
        });
      });
    } catch {
      await this.fallback.remove(key);
    }
  }
}
