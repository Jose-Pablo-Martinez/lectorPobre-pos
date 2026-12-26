/**
 * @file thumbnailCacheRunner.ts
 * @description Ejecutor asíncrono no bloqueante (fuera de transacción SQLite) con concurrencia
 * acotada (`3` descargas simultáneas) para cachear miniaturas `<= 240×240 px`, limpiar rutas
 * obsoletas y reportar progreso incremental tolerando fallos de red/offline.
 * @satisfies RF-03, RNF-01, RNF-02, RNF-03
 */
import type { IFileTransferAdapter } from '@/core/ports';
import { buildThumbnailCacheKey, isCachedThumbnailPath } from '@/core/services/imageUrl';
import type { PendingThumbnailTarget } from '@/database/repositories/syncRepository';

/** Máximo de descargas simultáneas para proteger RAM y datos móviles (`RNF-02`). */
export const THUMBNAIL_DOWNLOAD_CONCURRENCY = 3;

/** Instantánea de progreso y resultado de una corrida de descarga de miniaturas. */
export interface ThumbnailSyncProgress {
  readonly total: number;
  readonly completed: number;
  readonly downloaded: number;
  readonly failed: number;
}

/** Opciones de ejecución para `runThumbnailCacheQueue`. */
export interface ThumbnailCacheQueueOptions {
  readonly targets: readonly PendingThumbnailTarget[];
  readonly fileTransfer: Pick<IFileTransferAdapter, 'cacheThumbnail' | 'deleteLocalFile'>;
  readonly persistLocalPath: (target: PendingThumbnailTarget, localPath: string) => Promise<void>;
  readonly onProgress?: (progress: ThumbnailSyncProgress) => void;
  readonly signal?: AbortSignal;
  readonly concurrency?: number;
}

/**
 * Elimina archivos o entradas locales obsoletas que pertenezcan exclusivamente a la caché
 * automática (`thumbnails/` o `lp-thumb:`), protegiendo fotos manuales (`images/`).
 *
 * @param paths - Rutas locales invalidadas tras un sync CSV `set`.
 * @param fileTransfer - Adaptador de archivos del runtime activo.
 * @satisfies RF-03, RNF-03
 */
export async function cleanupObsoleteThumbnails(
  paths: readonly string[],
  fileTransfer: Pick<IFileTransferAdapter, 'deleteLocalFile'>,
): Promise<void> {
  const uniquePaths = new Set(paths);
  for (const rawPath of uniquePaths) {
    if (!isCachedThumbnailPath(rawPath)) {
      continue;
    }
    try {
      await fileTransfer.deleteLocalFile(rawPath);
    } catch {
      // Limpieza higiénica no bloqueante.
    }
  }
}

async function processSingleTarget(
  target: PendingThumbnailTarget,
  options: ThumbnailCacheQueueOptions,
): Promise<boolean> {
  try {
    const cacheKey = buildThumbnailCacheKey(target.scope, target.entityId, target.remoteUrl);
    const savedPath = await options.fileTransfer.cacheThumbnail(cacheKey, target.remoteUrl);
    if (!savedPath) {
      return false;
    }
    await options.persistLocalPath(target, savedPath);
    if (
      target.previousLocalPath &&
      target.previousLocalPath !== savedPath &&
      isCachedThumbnailPath(target.previousLocalPath)
    ) {
      await cleanupObsoleteThumbnails([target.previousLocalPath], options.fileTransfer);
    }
    return true;
  } catch {
    return false;
  }
}

/**
 * Ejecuta en paralelo controlado la descarga post-commit de miniaturas pendientes.
 *
 * @param options - Objetivos, adaptador de archivos, persistencia y callbacks de progreso.
 * @returns Resumen final `{ total, completed, downloaded, failed }`.
 * @satisfies RF-03, RNF-01, RNF-02, RNF-03
 */
export async function runThumbnailCacheQueue(
  options: ThumbnailCacheQueueOptions,
): Promise<ThumbnailSyncProgress> {
  const total = options.targets.length;
  if (total === 0) {
    const empty: ThumbnailSyncProgress = { total: 0, completed: 0, downloaded: 0, failed: 0 };
    options.onProgress?.(empty);
    return empty;
  }

  let nextIndex = 0;
  let completed = 0;
  let downloaded = 0;
  let failed = 0;

  const emitProgress = (): void => {
    options.onProgress?.({ total, completed, downloaded, failed });
  };
  emitProgress();

  const workerCount = Math.max(
    1,
    Math.min(options.concurrency ?? THUMBNAIL_DOWNLOAD_CONCURRENCY, total),
  );

  async function worker(): Promise<void> {
    while (nextIndex < total && !options.signal?.aborted) {
      const currentIndex = nextIndex;
      nextIndex += 1;
      const target = options.targets[currentIndex];
      if (!target) {
        continue;
      }
      const ok = await processSingleTarget(target, options);
      if (ok) {
        downloaded += 1;
      } else {
        failed += 1;
      }
      completed += 1;
      emitProgress();
    }
  }

  await Promise.all(Array.from({ length: workerCount }, () => worker()));
  return { total, completed, downloaded, failed };
}
