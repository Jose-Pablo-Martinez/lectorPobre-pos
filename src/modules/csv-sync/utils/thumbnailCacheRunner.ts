/**
 * @file thumbnailCacheRunner.ts
 * @description Ejecutor asíncrono no bloqueante (fuera de transacción SQLite) con concurrencia
 * acotada (`3` descargas simultáneas) para cachear miniaturas `<= 240×240 px`, limpiar rutas
 * obsoletas y reportar progreso incremental tolerando fallos de red/offline.
 * @satisfies RF-03, RNF-01, RNF-02, RNF-03
 */
import type {
  IFileTransferAdapter,
  ThumbnailCacheResult,
  ThumbnailFailureReason,
} from '@/core/ports';
import { buildThumbnailCacheKey, isCachedThumbnailPath } from '@/core/services/imageUrl';
import type {
  PendingThumbnailTarget,
  ThumbnailEntityScope,
} from '@/database/repositories/syncRepository';

/** Máximo de descargas simultáneas para proteger RAM y datos móviles (`RNF-02`). */
export const THUMBNAIL_DOWNLOAD_CONCURRENCY = 3;

/** Diagnóstico individual de fallo al descargar o guardar una miniatura. */
export interface ThumbnailDownloadFailure {
  readonly scope: ThumbnailEntityScope;
  readonly entityId: string;
  readonly displayName: string;
  readonly sku: string | null;
  readonly remoteUrl: string;
  readonly reason: ThumbnailFailureReason;
  readonly retryable: boolean;
  readonly httpStatus?: number;
  readonly detail: string;
}

/** Instantánea de progreso y resultado de una corrida de descarga de miniaturas. */
export interface ThumbnailSyncProgress {
  readonly total: number;
  readonly completed: number;
  readonly downloaded: number;
  readonly failed: number;
  readonly failures: readonly ThumbnailDownloadFailure[];
}

/** Opciones de ejecución para `runThumbnailCacheQueue`. */
export interface ThumbnailCacheQueueOptions {
  readonly targets: readonly PendingThumbnailTarget[];
  readonly fileTransfer: Pick<
    IFileTransferAdapter,
    'cacheThumbnail' | 'cacheThumbnailDetailed' | 'deleteLocalFile'
  >;
  readonly persistLocalPath: (target: PendingThumbnailTarget, localPath: string) => Promise<void>;
  readonly onProgress?: (progress: ThumbnailSyncProgress) => void;
  readonly signal?: AbortSignal;
  readonly concurrency?: number;
}

/**
 * Formatea la lista de fallos de miniaturas como texto plano listo para copiar y compartir.
 *
 * @param failures - Fallos registrados en la última corrida.
 * @returns Reporte multilínea legible con producto, SKU, motivo y URL.
 * @satisfies RF-03, RNF-03
 */
export function formatThumbnailFailuresReport(
  failures: readonly ThumbnailDownloadFailure[],
): string {
  return failures
    .map((failure) => {
      const scopeLabel = failure.scope === 'parent' ? 'Principal' : 'Variante';
      const skuPart = failure.sku ? ` [SKU: ${failure.sku}]` : '';
      const category = failure.retryable ? 'Red/Temporal' : 'Revisar CSV/imagen';
      return `${scopeLabel}: ${failure.displayName}${skuPart} | ${category} | ${failure.detail} | ${failure.remoteUrl}`;
    })
    .join('\n');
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

function buildFailureEntry(
  target: PendingThumbnailTarget,
  result: Extract<ThumbnailCacheResult, { readonly ok: false }>,
): ThumbnailDownloadFailure {
  return {
    scope: target.scope,
    entityId: target.entityId,
    displayName: target.displayName,
    sku: target.sku,
    remoteUrl: target.remoteUrl,
    reason: result.reason,
    retryable: result.retryable,
    httpStatus: result.httpStatus,
    detail: result.detail,
  };
}

async function cacheWithFallback(
  target: PendingThumbnailTarget,
  cacheKey: string,
  fileTransfer: ThumbnailCacheQueueOptions['fileTransfer'],
): Promise<ThumbnailCacheResult> {
  if (fileTransfer.cacheThumbnailDetailed) {
    return fileTransfer.cacheThumbnailDetailed(cacheKey, target.remoteUrl);
  }
  const savedPath = await fileTransfer.cacheThumbnail(cacheKey, target.remoteUrl);
  if (savedPath) {
    return { ok: true, localPath: savedPath };
  }
  return {
    ok: false,
    reason: 'http_error',
    retryable: true,
    detail: 'No fue posible descargar la imagen. Revisar conexión y reintentar.',
  };
}

async function processSingleTarget(
  target: PendingThumbnailTarget,
  options: ThumbnailCacheQueueOptions,
): Promise<{ readonly ok: true } | { readonly ok: false; readonly failure: ThumbnailDownloadFailure }> {
  try {
    const cacheKey = buildThumbnailCacheKey(target.scope, target.entityId, target.remoteUrl);
    const result = await cacheWithFallback(target, cacheKey, options.fileTransfer);
    if (!result.ok) {
      return { ok: false, failure: buildFailureEntry(target, result) };
    }
    await options.persistLocalPath(target, result.localPath);
    if (
      target.previousLocalPath &&
      target.previousLocalPath !== result.localPath &&
      isCachedThumbnailPath(target.previousLocalPath)
    ) {
      await cleanupObsoleteThumbnails([target.previousLocalPath], options.fileTransfer);
    }
    return { ok: true };
  } catch {
    return {
      ok: false,
      failure: buildFailureEntry(target, {
        ok: false,
        reason: 'storage_error',
        retryable: true,
        detail: 'No fue posible guardar la miniatura en el almacenamiento local.',
      }),
    };
  }
}

/**
 * Ejecuta en paralelo controlado la descarga post-commit de miniaturas pendientes.
 *
 * @param options - Objetivos, adaptador de archivos, persistencia y callbacks de progreso.
 * @returns Resumen final `{ total, completed, downloaded, failed, failures }`.
 * @satisfies RF-03, RNF-01, RNF-02, RNF-03
 */
export async function runThumbnailCacheQueue(
  options: ThumbnailCacheQueueOptions,
): Promise<ThumbnailSyncProgress> {
  const total = options.targets.length;
  if (total === 0) {
    const empty: ThumbnailSyncProgress = {
      total: 0,
      completed: 0,
      downloaded: 0,
      failed: 0,
      failures: [],
    };
    options.onProgress?.(empty);
    return empty;
  }

  let nextIndex = 0;
  let completed = 0;
  let downloaded = 0;
  let failed = 0;
  const failures: ThumbnailDownloadFailure[] = [];

  const emitProgress = (): void => {
    options.onProgress?.({
      total,
      completed,
      downloaded,
      failed,
      failures: [...failures],
    });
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
      const outcome = await processSingleTarget(target, options);
      if (outcome.ok) {
        downloaded += 1;
      } else {
        failed += 1;
        failures.push(outcome.failure);
      }
      completed += 1;
      emitProgress();
    }
  }

  await Promise.all(Array.from({ length: workerCount }, () => worker()));
  return { total, completed, downloaded, failed, failures: [...failures] };
}
