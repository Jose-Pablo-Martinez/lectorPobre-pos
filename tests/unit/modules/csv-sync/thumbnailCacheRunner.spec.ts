/**
 * @file thumbnailCacheRunner.spec.ts
 * @description Pruebas unitarias de `thumbnailCacheRunner.ts`: concurrencia máxima `<= 3`,
 * progreso incremental, tolerancia a fallos parciales offline, limpieza higiénica de rutas
 * obsoletas y cancelación limpia con `AbortSignal`.
 * @satisfies RF-03, RNF-01, RNF-02, RNF-03
 */
import { describe, expect, it, vi } from 'vitest';
import type { PendingThumbnailTarget } from '@/database/repositories/syncRepository';
import {
  THUMBNAIL_DOWNLOAD_CONCURRENCY,
  cleanupObsoleteThumbnails,
  runThumbnailCacheQueue,
} from '@/modules/csv-sync/utils/thumbnailCacheRunner';

function makeTarget(index: number, previousLocalPath: string | null = null): PendingThumbnailTarget {
  return {
    scope: index % 2 === 0 ? 'parent' : 'variant',
    entityId: `id-${index}`,
    remoteUrl: `https://cdn.sanity.io/images/demo/prod/item-${index}.png`,
    previousLocalPath,
  };
}

describe('thumbnailCacheRunner — cola post-commit acotada y limpieza obsoleta', () => {
  it('devuelve vacío de inmediato cuando no hay objetivos pendientes', async () => {
    const onProgress = vi.fn();
    const res = await runThumbnailCacheQueue({
      targets: [],
      fileTransfer: { cacheThumbnail: vi.fn(), deleteLocalFile: vi.fn() },
      persistLocalPath: vi.fn(),
      onProgress,
    });
    expect(res).toEqual({ total: 0, completed: 0, downloaded: 0, failed: 0 });
    expect(onProgress).toHaveBeenCalledWith(res);
  });

  it('respeta concurrencia máxima 3, reporta progreso, tolera fallos y borra caché previa', async () => {
    let active = 0;
    let maxActive = 0;
    const deleted: string[] = [];
    const persisted: string[] = [];
    const progressSnapshots: number[] = [];

    const targets = [
      makeTarget(0, 'thumbnails/old_0.jpg'),
      makeTarget(1),
      makeTarget(2, 'images/manual_keep.jpg'),
      makeTarget(3),
      makeTarget(4),
      makeTarget(5),
    ];

    const result = await runThumbnailCacheQueue({
      targets,
      fileTransfer: {
        cacheThumbnail: async (cacheKey) => {
          active += 1;
          maxActive = Math.max(maxActive, active);
          await new Promise((resolve) => setTimeout(resolve, 10));
          active -= 1;
          if (cacheKey.includes('id-1')) {
            return null;
          }
          if (cacheKey.includes('id-3')) {
            throw new Error('network error');
          }
          return `thumbnails/${cacheKey}.jpg`;
        },
        deleteLocalFile: (localPath) => {
          deleted.push(localPath);
          return Promise.resolve();
        },
      },
      persistLocalPath: (target, localPath) => {
        persisted.push(`${target.entityId}:${localPath}`);
        return Promise.resolve();
      },
      onProgress: (p) => progressSnapshots.push(p.completed),
    });

    expect(maxActive).toBeLessThanOrEqual(THUMBNAIL_DOWNLOAD_CONCURRENCY);
    expect(result).toEqual({ total: 6, completed: 6, downloaded: 4, failed: 2 });
    expect(persisted).toHaveLength(4);
    expect(deleted).toEqual(['thumbnails/old_0.jpg']);
    expect(progressSnapshots.at(-1)).toBe(6);
  });

  it('detiene el consumo de nuevos objetivos al abortar signal y protege fotos manuales en cleanup', async () => {
    const controller = new AbortController();
    const cacheThumbnail = vi.fn(async (cacheKey: string) => {
      controller.abort();
      return `thumbnails/${cacheKey}.jpg`;
    });

    const result = await runThumbnailCacheQueue({
      targets: [makeTarget(0), makeTarget(1), makeTarget(2), makeTarget(3)],
      concurrency: 1,
      signal: controller.signal,
      fileTransfer: { cacheThumbnail, deleteLocalFile: vi.fn() },
      persistLocalPath: vi.fn().mockResolvedValue(undefined),
    });

    expect(result.completed).toBe(1);
    expect(cacheThumbnail).toHaveBeenCalledTimes(1);

    const deleteSpy = vi
      .fn()
      .mockRejectedValueOnce(new Error('ENOENT'))
      .mockResolvedValue(undefined);
    await cleanupObsoleteThumbnails(
      [
        'thumbnails/a.jpg',
        'thumbnails/a.jpg',
        'lp-thumb:parent_2',
        'file:///data/images/manual.jpg',
      ],
      { deleteLocalFile: deleteSpy },
    );
    expect(deleteSpy).toHaveBeenCalledTimes(2);
  });
});
