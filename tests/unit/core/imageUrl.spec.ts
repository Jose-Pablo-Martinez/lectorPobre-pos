/**
 * @file imageUrl.spec.ts
 * @description Pruebas unitarias puras para validación, normalización y equivalencia de URLs
 * remotas de imagen (Sanity CDN) y detección de rutas de caché automática frente a fotos manuales.
 * @satisfies RF-03, RF-07, RNF-03, RNF-10
 */
import { describe, expect, it } from 'vitest';
import {
  areRemoteImageUrlsEquivalent,
  buildSanityThumbnailDownloadUrl,
  buildThumbnailCacheKey,
  computeShortUrlHash,
  getComparableImageKey,
  isCachedThumbnailPath,
  normalizeRemoteImageUrl,
} from '@/core/services/imageUrl';
import { shouldReuseParentImage } from '@/core/services/stockRules';

describe('imageUrl — normalización y equivalencia de imágenes remotas', () => {
  it('acepta únicamente URLs https válidas y descarta vacías, http o malformadas', () => {
    expect(normalizeRemoteImageUrl(null)).toBeNull();
    expect(normalizeRemoteImageUrl('   ')).toBeNull();
    expect(normalizeRemoteImageUrl('http://cdn.sanity.io/a.jpg')).toBeNull();
    expect(normalizeRemoteImageUrl('no-es-una-url')).toBeNull();
    expect(normalizeRemoteImageUrl('  https://cdn.sanity.io/images/p/prod/a.jpg  ')).toBe(
      'https://cdn.sanity.io/images/p/prod/a.jpg',
    );
  });

  it('compara activos de Sanity CDN ignorando parámetros de transformación', () => {
    const base = 'https://cdn.sanity.io/images/demo/production/gato-123.png?w=400&auto=format';
    const thumb =
      'https://cdn.sanity.io/images/demo/production/gato-123.png?w=240&h=240&fit=max&fm=jpg&q=82';
    const other = 'https://cdn.sanity.io/images/demo/production/gato-456.png?w=240';

    expect(getComparableImageKey(base)).toBe(
      'https://cdn.sanity.io/images/demo/production/gato-123.png',
    );
    expect(areRemoteImageUrlsEquivalent(base, thumb)).toBe(true);
    expect(areRemoteImageUrlsEquivalent(base, other)).toBe(false);
    expect(areRemoteImageUrlsEquivalent(null, '')).toBe(true);
    expect(areRemoteImageUrlsEquivalent(base, null)).toBe(false);

    // En hosts externos a Sanity conserva la URL completa con query params
    expect(
      areRemoteImageUrlsEquivalent(
        'https://example.com/img.jpg?v=1',
        'https://example.com/img.jpg?v=2',
      ),
    ).toBe(false);
    expect(
      areRemoteImageUrlsEquivalent(
        'https://example.com/img.jpg?v=1',
        'https://example.com/img.jpg?v=1',
      ),
    ).toBe(true);
  });

  it('construye la URL optimizada de 240 px para Sanity CDN y deja intactos otros hosts https', () => {
    expect(buildSanityThumbnailDownloadUrl('http://cdn.sanity.io/a.jpg')).toBeNull();
    expect(
      buildSanityThumbnailDownloadUrl(
        'https://cdn.sanity.io/images/demo/production/pin.png?w=1200',
      ),
    ).toBe(
      'https://cdn.sanity.io/images/demo/production/pin.png?w=240&h=240&fit=max&fm=jpg&q=82',
    );
    expect(buildSanityThumbnailDownloadUrl('https://assets.example.org/p.jpg?t=1')).toBe(
      'https://assets.example.org/p.jpg?t=1',
    );
  });

  it('distingue rutas de caché automática frente a fotos locales manuales', () => {
    expect(isCachedThumbnailPath(null)).toBe(false);
    expect(isCachedThumbnailPath('')).toBe(false);
    expect(isCachedThumbnailPath('file:///data/user/0/app/files/thumbnails/prod_1.jpg')).toBe(true);
    expect(isCachedThumbnailPath('lp-thumb:parent_abc')).toBe(true);
    expect(isCachedThumbnailPath('file:///data/user/0/app/files/images/manual_1.jpg')).toBe(false);
  });

  it('calcula hash FNV-1a estable para claves de caché y reutiliza imagen padre con query params distintos', () => {
    const urlA = 'https://cdn.sanity.io/images/demo/production/gato.png?w=400';
    const urlB = 'https://cdn.sanity.io/images/demo/production/gato.png?w=240&fm=jpg&q=82';
    const urlOther = 'https://cdn.sanity.io/images/demo/production/perro.png?w=240';

    expect(computeShortUrlHash('abc')).toMatch(/^[0-9a-f]{8}$/);
    const keyA = buildThumbnailCacheKey('parent', 'prod-1', urlA);
    const keyB = buildThumbnailCacheKey('parent', 'prod-1', urlB);
    const keyOther = buildThumbnailCacheKey('parent', 'prod-1', urlOther);
    const keyInvalid = buildThumbnailCacheKey('variant', 'var-1', 'no-url');

    expect(keyA).toBe(keyB);
    expect(keyA).toMatch(/^parent_prod-1_[0-9a-f]{8}$/);
    expect(keyOther).not.toBe(keyA);
    expect(keyInvalid).toMatch(/^variant_var-1_[0-9a-f]{8}$/);

    expect(shouldReuseParentImage(urlA, urlB)).toBe(true);
    expect(shouldReuseParentImage(urlA, urlOther)).toBe(false);
    expect(shouldReuseParentImage(urlA, '')).toBe(true);
  });
});
