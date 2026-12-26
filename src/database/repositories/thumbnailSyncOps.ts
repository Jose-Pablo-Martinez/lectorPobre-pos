/**
 * @file thumbnailSyncOps.ts
 * @description Consultas y actualizaciones parametrizadas 3FN de miniaturas pendientes de
 * descarga offline-first, respetando la herencia padre → variante (`shouldReuseParentImage`).
 * @satisfies RF-03, RF-07, RNF-03, RNF-05
 */
import type { IClock, IDatabaseAdapter } from '@/core/ports';
import { normalizeRemoteImageUrl } from '@/core/services/imageUrl';
import { shouldReuseParentImage } from '@/core/services/stockRules';

/** Ámbito lógico de una miniatura en SQLite. */
export type ThumbnailEntityScope = 'parent' | 'variant';

/** Objetivo individual pendiente de descarga y caché local. */
export interface PendingThumbnailTarget {
  readonly scope: ThumbnailEntityScope;
  readonly entityId: string;
  readonly remoteUrl: string;
  readonly previousLocalPath: string | null;
}

interface ParentThumbnailRow {
  readonly id: string;
  readonly remote_image_url: string;
  readonly local_image_path: string | null;
}

interface VariantThumbnailRow {
  readonly id: string;
  readonly remote_image_url: string;
  readonly local_image_path: string | null;
  readonly parent_remote_image_url: string | null;
}

/**
 * Lista padres y variantes con URL remota `https:` válida y sin `local_image_path` cacheado,
 * omitiendo variantes cuya imagen equivale a la del padre para no duplicar archivos (`RNF-03`).
 *
 * @param db - Adaptador SQLite activo.
 * @returns Objetivos pendientes listos para la cola de descarga post-commit.
 * @satisfies RF-03, RNF-03
 */
export async function listPendingThumbnailTargets(
  db: IDatabaseAdapter,
): Promise<readonly PendingThumbnailTarget[]> {
  const [parentRows, variantRows] = await Promise.all([
    db.query<ParentThumbnailRow>(
      `SELECT id, remote_image_url, local_image_path
       FROM products
       WHERE remote_image_url IS NOT NULL
         AND trim(remote_image_url) != ''
         AND (local_image_path IS NULL OR trim(local_image_path) = '')`,
    ),
    db.query<VariantThumbnailRow>(
      `SELECT pv.id, pv.remote_image_url, pv.local_image_path,
              p.remote_image_url AS parent_remote_image_url
       FROM product_variants pv
       JOIN products p ON p.id = pv.product_id
       WHERE pv.remote_image_url IS NOT NULL
         AND trim(pv.remote_image_url) != ''
         AND (pv.local_image_path IS NULL OR trim(pv.local_image_path) = '')`,
    ),
  ]);

  const targets: PendingThumbnailTarget[] = [];
  for (const row of parentRows) {
    const normalized = normalizeRemoteImageUrl(row.remote_image_url);
    if (normalized) {
      targets.push({
        scope: 'parent',
        entityId: row.id,
        remoteUrl: normalized,
        previousLocalPath: row.local_image_path,
      });
    }
  }
  for (const row of variantRows) {
    const normalized = normalizeRemoteImageUrl(row.remote_image_url);
    if (normalized && !shouldReuseParentImage(row.parent_remote_image_url, normalized)) {
      targets.push({
        scope: 'variant',
        entityId: row.id,
        remoteUrl: normalized,
        previousLocalPath: row.local_image_path,
      });
    }
  }
  return targets;
}

/**
 * Cuenta cuántas miniaturas siguen pendientes de descarga local.
 *
 * @param db - Adaptador SQLite activo.
 * @returns Conteo exacto de objetivos elegibles.
 * @satisfies RNF-03
 */
export async function countPendingThumbnails(db: IDatabaseAdapter): Promise<number> {
  return (await listPendingThumbnailTargets(db)).length;
}

/**
 * Persiste `local_image_path` en `products` o `product_variants` de forma parametrizada.
 *
 * @param db - Adaptador SQLite activo.
 * @param clock - Reloj UTC inyectable.
 * @param input - Ámbito, entidad y ruta local (o `null` para limpiar ruta huérfana).
 * @satisfies RNF-03, RNF-05
 */
export async function updateEntityLocalImagePath(
  db: IDatabaseAdapter,
  clock: IClock,
  input: {
    readonly scope: ThumbnailEntityScope;
    readonly entityId: string;
    readonly localPath: string | null;
  },
): Promise<void> {
  const tableSql = input.scope === 'parent' ? 'products' : 'product_variants';
  await db.execute(
    `UPDATE ${tableSql} SET local_image_path = ?, updated_at = ? WHERE id = ?`,
    [input.localPath, clock.nowIso(), input.entityId],
  );
}

/**
 * Limpia una ruta local huérfana (`local_image_path = NULL`) para permitir su redescarga o fallback.
 *
 * @param db - Adaptador SQLite activo.
 * @param clock - Reloj UTC inyectable.
 * @param target - Ámbito e identificador de la entidad afectada.
 * @satisfies RNF-03
 */
export function clearOrphanThumbnailPath(
  db: IDatabaseAdapter,
  clock: IClock,
  target: { readonly scope: ThumbnailEntityScope; readonly entityId: string },
): Promise<void> {
  return updateEntityLocalImagePath(db, clock, {
    scope: target.scope,
    entityId: target.entityId,
    localPath: null,
  });
}
