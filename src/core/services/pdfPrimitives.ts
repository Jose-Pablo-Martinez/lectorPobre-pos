/**
 * @file pdfPrimitives.ts
 * @description Constructor minimalista 100 % puro en TypeScript de documentos `%PDF-1.4`
 * válidos (sin DOM ni librerías pesadas), codificación WinAnsi segura para acentos en español,
 * paginación automática y tabla de offsets `xref` exacta.
 * @satisfies RF-16, RF-28, RF-29, RF-30, RNF-01
 */

export const PDF_PAGE_WIDTH = 595;
export const PDF_PAGE_HEIGHT = 842;
export const PDF_MARGIN_X = 48;
export const PDF_MARGIN_TOP = 56;
export const PDF_MARGIN_BOTTOM = 64;
export const PDF_FOOTER_Y = 32;
export const PDF_DEFAULT_FONT_SIZE = 10;
export const PDF_TITLE_FONT_SIZE = 14;
export const PDF_SUBTITLE_FONT_SIZE = 11;
export const PDF_FOOTER_FONT_SIZE = 8;
export const PDF_LINE_HEIGHT_FACTOR = 1.45;
export const PDF_STUDIO_HEADER = 'Lector Pobre - Taller de Arte';
export const PDF_LEGAL_FOOTER = 'Comprobante informativo sin efectos fiscales';

const FIRST_ASCII_PRINTABLE = 32;
const LAST_ASCII_PRINTABLE = 126;
const FIRST_LATIN1_WINANSI = 160;
const LAST_LATIN1_WINANSI = 255;
const OCTAL_RADIX = 8;
const XREF_OFFSET_PAD = 10;
const FOOTER_COLUMN_CHARS = 78;

const WINANSI_SPECIAL_MAP: Readonly<Record<string, number>> = {
  '—': 0x97,
  '–': 0x96,
  '•': 0x95,
  '“': 0x93,
  '”': 0x94,
  '‘': 0x91,
  '’': 0x92,
  '€': 0x80,
};

/** Línea lógica de texto a renderizar dentro de un documento PDF simple. */
export interface PdfTextLine {
  readonly text: string;
  readonly bold?: boolean;
  readonly size?: number;
  readonly spaceBefore?: number;
}

/** Especificación completa de entrada para `buildSimplePdf`. */
export interface PdfDocumentSpec {
  readonly documentTitle: string;
  readonly lines: readonly PdfTextLine[];
  /**
   * Texto legal opcional del pie de página.
   * - `undefined`: conserva `PDF_LEGAL_FOOTER` por defecto (tickets/notas).
   * - `null` o cadena vacía: muestra únicamente la numeración de página.
   */
  readonly footerText?: string | null;
}

interface PositionedLine {
  readonly text: string;
  readonly bold: boolean;
  readonly size: number;
  readonly y: number;
}

/**
 * Codifica una cadena UTF-16 a literal PDF compatible con `/WinAnsiEncoding` en ASCII puro,
 * escapando paréntesis/barras y emitiendo secuencias octales `\ddd` para acentos y signos españoles.
 *
 * @param text - Texto en español a incrustar en un operador `Tj`.
 * @returns Cadena ASCII segura lista para `( ... ) Tj`.
 * @satisfies RF-16, RNF-05
 */
export function encodeWinAnsiPdfText(text: string): string {
  let out = '';
  for (const char of text) {
    if (char === '(' || char === ')' || char === '\\') {
      out += `\\${char}`;
      continue;
    }
    const code = char.codePointAt(0) ?? FIRST_ASCII_PRINTABLE;
    if (code >= FIRST_ASCII_PRINTABLE && code <= LAST_ASCII_PRINTABLE) {
      out += char;
      continue;
    }
    const mapped =
      WINANSI_SPECIAL_MAP[char] ??
      (code >= FIRST_LATIN1_WINANSI && code <= LAST_LATIN1_WINANSI ? code : null);
    if (mapped !== null) {
      out += `\\${mapped.toString(OCTAL_RADIX).padStart(3, '0')}`;
    } else {
      out += '?';
    }
  }
  return out;
}

function splitLongWord(word: string, maxChars: number): readonly string[] {
  const chunks: string[] = [];
  for (let start = 0; start < word.length; start += maxChars) {
    chunks.push(word.slice(start, start + maxChars));
  }
  return chunks;
}

function appendWordToLines(
  wrapped: string[],
  current: string,
  word: string,
  limit: number,
): string {
  const candidate = current.length === 0 ? word : `${current} ${word}`;
  if (candidate.length <= limit) {
    return candidate;
  }
  // `splitLongWord` garantiza `word.length <= limit`, así que `current` siempre es no vacío aquí.
  wrapped.push(current);
  return word;
}

/**
 * Ajusta un párrafo en múltiples renglones sin exceder `maxChars` por línea ni partir palabras cortas.
 *
 * @param text - Texto original de una línea.
 * @param maxChars - Capacidad máxima de caracteres según el tamaño de fuente.
 * @returns Arreglo de líneas ajustadas (al menos 1 elemento si es línea separadora vacía).
 * @satisfies RF-16, RF-28
 */
export function wrapPdfText(text: string, maxChars = FOOTER_COLUMN_CHARS): readonly string[] {
  const clean = text.trim();
  if (clean.length === 0) {
    return [''];
  }
  const safeLimit = Math.max(12, maxChars);
  const pieces = clean
    .split(/\s+/)
    .flatMap((word) => (word.length > safeLimit ? splitLongWord(word, safeLimit) : [word]));

  const wrapped: string[] = [];
  let current = '';
  for (const word of pieces) {
    current = appendWordToLines(wrapped, current, word, safeLimit);
  }
  wrapped.push(current);
  return wrapped;
}

function paginateLines(lines: readonly PdfTextLine[]): readonly (readonly PositionedLine[])[] {
  const pages: PositionedLine[][] = [];
  let currentPage: PositionedLine[] = [];
  let cursorY = PDF_PAGE_HEIGHT - PDF_MARGIN_TOP;

  for (const line of lines) {
    const size = line.size ?? PDF_DEFAULT_FONT_SIZE;
    const bold = line.bold ?? false;
    const maxChars = Math.floor(FOOTER_COLUMN_CHARS * (PDF_DEFAULT_FONT_SIZE / size));
    const wrapped = wrapPdfText(line.text, maxChars);
    const stepY = Math.ceil(size * PDF_LINE_HEIGHT_FACTOR);
    cursorY -= line.spaceBefore ?? 0;

    for (const chunk of wrapped) {
      if (cursorY < PDF_MARGIN_BOTTOM) {
        pages.push(currentPage);
        currentPage = [];
        cursorY = PDF_PAGE_HEIGHT - PDF_MARGIN_TOP;
      }
      currentPage.push({ text: chunk, bold, size, y: cursorY });
      cursorY -= stepY;
    }
  }

  pages.push(currentPage);
  return pages;
}

function renderPageContentStream(
  pageLines: readonly PositionedLine[],
  pageNumber: number,
  totalPages: number,
  footerTextOverride?: string | null,
): string {
  const ops: string[] = ['BT'];
  for (const line of pageLines) {
    const fontKey = line.bold ? 'F2' : 'F1';
    ops.push(
      `/${fontKey} ${line.size} Tf`,
      `1 0 0 1 ${PDF_MARGIN_X} ${line.y} Tm`,
      `(${encodeWinAnsiPdfText(line.text)}) Tj`,
    );
  }
  const resolvedFooter = footerTextOverride === undefined ? PDF_LEGAL_FOOTER : (footerTextOverride ?? '').trim();
  const pageLabel = `Página ${pageNumber} de ${totalPages}`;
  const footerText = resolvedFooter.length > 0 ? `${resolvedFooter}   ·   ${pageLabel}` : pageLabel;
  ops.push(
    `/F1 ${PDF_FOOTER_FONT_SIZE} Tf`,
    `1 0 0 1 ${PDF_MARGIN_X} ${PDF_FOOTER_Y} Tm`,
    `(${encodeWinAnsiPdfText(footerText)}) Tj`,
    'ET',
  );
  return ops.join('\n');
}

function assemblePdfBinary(objects: readonly string[]): Uint8Array {
  const encoder = new TextEncoder();
  const chunks: string[] = ['%PDF-1.4\n'];
  const offsets: number[] = [0];
  let byteLength = encoder.encode(chunks[0]).byteLength;

  objects.forEach((body, index) => {
    const serialized = `${index + 1} 0 obj\n${body}\nendobj\n`;
    offsets.push(byteLength);
    chunks.push(serialized);
    byteLength += encoder.encode(serialized).byteLength;
  });

  const xrefOffset = byteLength;
  const xrefLines = [`xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`];
  for (let index = 1; index < offsets.length; index += 1) {
    const offset = String(offsets[index] ?? 0).padStart(XREF_OFFSET_PAD, '0');
    xrefLines.push(`${offset} 00000 n \n`);
  }

  chunks.push(
    ...xrefLines,
    `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`,
  );
  return encoder.encode(chunks.join(''));
}

/**
 * Construye un documento PDF (`%PDF-1.4`) autocontenido, multi-página y sin dependencias
 * del navegador, garantizando firma, codificación WinAnsi y tabla `xref` exacta (`RF-16`, `RF-28`..`RF-30`).
 *
 * @param spec - Título descriptivo del documento y arreglo secuencial de líneas.
 * @returns Bytes binarios del PDF listo para guardar o compartir vía `IFileTransferAdapter`.
 * @satisfies RF-16, RF-28, RF-29, RF-30, RNF-01
 */
export function buildSimplePdf(spec: PdfDocumentSpec): Uint8Array {
  const pages = paginateLines(spec.lines);
  const totalPages = pages.length;
  const pageRefs: string[] = [];
  const pageObjects: string[] = [];
  const firstPageObjId = 5;

  pages.forEach((pageLines, pageIndex) => {
    const contentObjId = firstPageObjId + pageIndex * 2;
    const pageObjId = contentObjId + 1;
    const stream = renderPageContentStream(pageLines, pageIndex + 1, totalPages, spec.footerText);
    const streamBytesLength = new TextEncoder().encode(stream).byteLength;

    pageRefs.push(`${pageObjId} 0 R`);
    pageObjects.push(
      `<< /Length ${streamBytesLength} >>\nstream\n${stream}\nendstream`,
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PDF_PAGE_WIDTH} ${PDF_PAGE_HEIGHT}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentObjId} 0 R >>`,
    );
  });

  const objects: string[] = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    `<< /Type /Pages /Kids [${pageRefs.join(' ')}] /Count ${totalPages} >>`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>',
    ...pageObjects,
  ];

  return assemblePdfBinary(objects);
}
