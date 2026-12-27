/**
 * @file demoThumbnails.ts
 * @description Rutas de fotografías reales de licencia libre (CC0 / PDM) empaquetadas en
 * `public/demo-images/` para el Modo Demo y el portafolio web (`RC-07`).
 * Cero URLs externas en tiempo de ejecución y resolución compatible con subrutas (`BASE_URL`).
 * @satisfies RF-07, RNF-03, RC-07, SEC-01
 */

/** Identificadores tipados de miniaturas del catálogo de demostración. */
export type DemoProductThumbnailKey =
  | 'stickerPeriquito'
  | 'stickerGato'
  | 'stickerAjolote'
  | 'llaveroDragon'
  | 'llaveroFantasma'
  | 'pinZorro'
  | 'pinLuna'
  | 'printJardin';

/** Nombres de archivo de las fotografías reales ubicadas en `public/demo-images/`. */
export const DEMO_PRODUCT_THUMBNAIL_FILES: Readonly<Record<DemoProductThumbnailKey, string>> = {
  stickerPeriquito: 'sticker-periquito.jpg',
  stickerGato: 'sticker-gato.jpg',
  stickerAjolote: 'sticker-ajolote.jpg',
  llaveroDragon: 'llavero-dragon.jpg',
  llaveroFantasma: 'llavero-fantasma.jpg',
  pinZorro: 'pin-zorro.jpg',
  pinLuna: 'pin-luna.jpg',
  printJardin: 'print-jardin.jpg',
};

function resolveDemoImagePath(fileName: string): string {
  const baseUrl = import.meta.env.BASE_URL ?? '/';
  const normalizedBase = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;
  return `${normalizedBase}demo-images/${fileName}`;
}

/** Mapa determinista de miniaturas fotográficas locales para los 8 productos del catálogo demo. */
export const DEMO_PRODUCT_THUMBNAILS: Readonly<Record<DemoProductThumbnailKey, string>> = {
  stickerPeriquito: resolveDemoImagePath(DEMO_PRODUCT_THUMBNAIL_FILES.stickerPeriquito),
  stickerGato: resolveDemoImagePath(DEMO_PRODUCT_THUMBNAIL_FILES.stickerGato),
  stickerAjolote: resolveDemoImagePath(DEMO_PRODUCT_THUMBNAIL_FILES.stickerAjolote),
  llaveroDragon: resolveDemoImagePath(DEMO_PRODUCT_THUMBNAIL_FILES.llaveroDragon),
  llaveroFantasma: resolveDemoImagePath(DEMO_PRODUCT_THUMBNAIL_FILES.llaveroFantasma),
  pinZorro: resolveDemoImagePath(DEMO_PRODUCT_THUMBNAIL_FILES.pinZorro),
  pinLuna: resolveDemoImagePath(DEMO_PRODUCT_THUMBNAIL_FILES.pinLuna),
  printJardin: resolveDemoImagePath(DEMO_PRODUCT_THUMBNAIL_FILES.printJardin),
};
