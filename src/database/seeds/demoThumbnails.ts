/**
 * @file demoThumbnails.ts
 * @description Miniaturas vectoriales SVG sintéticas 100 % offline (`< 2 KB` cada una) con la
 * paleta oficial *Taller Urbano Neo-Pop* para el Modo Demo y el portafolio web (`RC-07`).
 * Cero URLs externas, cero scripts embebidos y buen contraste tanto en Modo Claro como Oscuro.
 * @satisfies RF-07, RNF-03, RC-07, SEC-01
 */

/** Identificadores tipados de miniaturas SVG del catálogo de demostración. */
export type DemoProductThumbnailKey =
  | 'stickerPeriquito'
  | 'stickerGato'
  | 'stickerAjolote'
  | 'llaveroDragon'
  | 'llaveroFantasma'
  | 'pinZorro'
  | 'pinLuna'
  | 'printJardin';

function encodeSvgDataUri(innerSvg: string, background: string): string {
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96">` +
    `<rect x="2" y="2" width="92" height="92" rx="16" fill="${background}" stroke="#18181b" stroke-width="3"/>` +
    `${innerSvg}</svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

/** Mapa determinista de ilustraciones SVG offline para los 8 productos del catálogo demo. */
export const DEMO_PRODUCT_THUMBNAILS: Readonly<Record<DemoProductThumbnailKey, string>> = {
  stickerPeriquito: encodeSvgDataUri(
    '<circle cx="48" cy="48" r="28" fill="#ffd000" stroke="#18181b" stroke-width="3"/>' +
      '<ellipse cx="48" cy="54" rx="16" ry="20" fill="#0073a8" stroke="#18181b" stroke-width="3"/>' +
      '<circle cx="48" cy="37" r="12" fill="#edf8f1" stroke="#18181b" stroke-width="3"/>' +
      '<circle cx="44" cy="35" r="2.5" fill="#18181b"/>' +
      '<circle cx="52" cy="35" r="2.5" fill="#18181b"/>' +
      '<path d="M44 40 L52 40 L48 47 Z" fill="#e4007c" stroke="#18181b" stroke-width="2"/>',
    '#edf8f1',
  ),
  stickerGato: encodeSvgDataUri(
    '<rect x="24" y="42" width="48" height="32" rx="10" fill="#0073a8" stroke="#18181b" stroke-width="3"/>' +
      '<path d="M72 48 h8 a6 6 0 0 1 0 12 h-8" fill="none" stroke="#18181b" stroke-width="3"/>' +
      '<path d="M32 42 L34 26 L44 38 L52 38 L62 26 L64 42 Z" fill="#ffd000" stroke="#18181b" stroke-width="3"/>' +
      '<circle cx="41" cy="54" r="3" fill="#ffffff"/>' +
      '<circle cx="55" cy="54" r="3" fill="#ffffff"/>' +
      '<path d="M45 61 Q48 64 51 61" fill="none" stroke="#ffd000" stroke-width="3" stroke-linecap="round"/>',
    '#fff8db',
  ),
  stickerAjolote: encodeSvgDataUri(
    '<path d="M24 34 L12 28 M24 44 L10 44 M24 54 L12 60" stroke="#e4007c" stroke-width="5" stroke-linecap="round"/>' +
      '<path d="M72 34 L84 28 M72 44 L86 44 M72 54 L84 60" stroke="#e4007c" stroke-width="5" stroke-linecap="round"/>' +
      '<ellipse cx="48" cy="48" rx="25" ry="20" fill="#ffd6e8" stroke="#18181b" stroke-width="3"/>' +
      '<circle cx="38" cy="45" r="3" fill="#18181b"/>' +
      '<circle cx="58" cy="45" r="3" fill="#18181b"/>' +
      '<path d="M41 55 Q48 60 55 55" fill="none" stroke="#18181b" stroke-width="3" stroke-linecap="round"/>',
    '#f1f5f9',
  ),
  llaveroDragon: encodeSvgDataUri(
    '<circle cx="48" cy="20" r="8" fill="none" stroke="#18181b" stroke-width="3.5"/>' +
      '<path d="M48 28 v6" stroke="#18181b" stroke-width="3"/>' +
      '<path d="M30 42 L48 30 L66 42 L60 72 L36 72 Z" fill="#0073a8" stroke="#18181b" stroke-width="3"/>' +
      '<path d="M38 42 L48 34 L58 42 L53 60 L43 60 Z" fill="#e4007c" stroke="#18181b" stroke-width="2.5"/>' +
      '<circle cx="43" cy="46" r="2.5" fill="#ffd000"/>' +
      '<circle cx="53" cy="46" r="2.5" fill="#ffd000"/>',
    '#e0f2fe',
  ),
  llaveroFantasma: encodeSvgDataUri(
    '<circle cx="48" cy="18" r="7" fill="none" stroke="#18181b" stroke-width="3"/>' +
      '<path d="M28 74 V44 a20 20 0 0 1 40 0 v30 l-10 -8 l-10 8 l-10 -8 Z" fill="#ffffff" stroke="#18181b" stroke-width="3"/>' +
      '<circle cx="41" cy="46" r="3" fill="#18181b"/>' +
      '<circle cx="55" cy="46" r="3" fill="#18181b"/>' +
      '<ellipse cx="48" cy="56" rx="5" ry="3.5" fill="#e4007c"/>',
    '#fdf2f8',
  ),
  pinZorro: encodeSvgDataUri(
    '<path d="M22 30 L34 22 L42 36 H54 L62 22 L74 30 L68 58 L48 76 L28 58 Z" fill="#ffd000" stroke="#18181b" stroke-width="3"/>' +
      '<path d="M28 58 L48 76 L68 58 Q56 60 48 52 Q40 60 28 58 Z" fill="#ffffff" stroke="#18181b" stroke-width="2.5"/>' +
      '<circle cx="38" cy="48" r="3" fill="#18181b"/>' +
      '<circle cx="58" cy="48" r="3" fill="#18181b"/>' +
      '<circle cx="48" cy="70" r="3.5" fill="#18181b"/>',
    '#fef3c7',
  ),
  pinLuna: encodeSvgDataUri(
    '<circle cx="48" cy="48" r="30" fill="#0073a8" stroke="#18181b" stroke-width="3"/>' +
      '<path d="M56 26 a22 22 0 1 0 12 38 a17 17 0 1 1 -12 -38 Z" fill="#ffd000" stroke="#18181b" stroke-width="2.5"/>' +
      '<circle cx="62" cy="36" r="3" fill="#ffffff"/>' +
      '<circle cx="68" cy="46" r="2" fill="#e4007c"/>',
    '#e0f2fe',
  ),
  printJardin: encodeSvgDataUri(
    '<rect x="20" y="14" width="56" height="68" rx="4" fill="#edf8f1" stroke="#18181b" stroke-width="3"/>' +
      '<circle cx="36" cy="32" r="9" fill="#ffd000" stroke="#18181b" stroke-width="2.5"/>' +
      '<path d="M22 68 Q38 48 54 60 T74 52 V80 H22 Z" fill="#0073a8" stroke="#18181b" stroke-width="2.5"/>' +
      '<circle cx="62" cy="36" r="7" fill="#e4007c" stroke="#18181b" stroke-width="2.5"/>' +
      '<path d="M48 76 V54 M48 64 L40 58 M48 60 L56 54" stroke="#18181b" stroke-width="2.5" stroke-linecap="round"/>',
    '#ffffff',
  ),
};
