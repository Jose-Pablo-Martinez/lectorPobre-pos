/**
 * @file pdfPrimitives.spec.ts
 * @description Pruebas unitarias del motor puro `%PDF-1.4`: codificación WinAnsi española,
 * ajuste de palabras, paginación automática y estructura binaria `xref` / `startxref` / `%%EOF`.
 * @satisfies RF-16, RF-28, RNF-01
 */
import { describe, expect, it } from 'vitest';
import { formatPdfUtcTimestamp } from '@/core/services/pdfDocumentLayout';
import {
  PDF_LEGAL_FOOTER,
  buildSimplePdf,
  encodeWinAnsiPdfText,
  wrapPdfText,
} from '@/core/services/pdfPrimitives';

describe('pdfPrimitives — generación pura %PDF-1.4, WinAnsi y paginación', () => {
  it('codifica caracteres españoles en WinAnsi octal ASCII-seguro y escapa paréntesis', () => {
    const encoded = encodeWinAnsiPdfText('Llavero (Dragón — Niño) \\ 100 % ✨');

    expect(encoded).toContain('\\(Drag\\363n \\227 Ni\\361o\\) \\\\ 100 % ?');
  });

  it('ajusta párrafos largos y divide palabras extensas sin exceder límite de columna', () => {
    expect(wrapPdfText('   ', 40)).toEqual(['']);
    expect(wrapPdfText('Llavero acrílico edición especial bazar Mérida', 20)).toEqual([
      'Llavero acrílico',
      'edición especial',
      'bazar Mérida',
    ]);
    expect(wrapPdfText('ABCDEFGHIJKLMNOPQRSTUVWXYZ', 12)).toEqual([
      'ABCDEFGHIJKL',
      'MNOPQRSTUVWX',
      'YZ',
    ]);
  });

  it('formatea timestamps UTC válidos y conserva cadenas no ISO como respaldo', () => {
    expect(formatPdfUtcTimestamp('2026-12-18T18:05:00.000Z')).toBe('18/12/2026 18:05 UTC');
    expect(formatPdfUtcTimestamp('fecha-raw')).toBe('fecha-raw');
  });

  it('emite binario %PDF-1.4 válido con múltiples páginas, offsets xref y pie informativo', () => {
    const manyLines = Array.from({ length: 65 }, (_, index) => ({
      text: `Artículo artesanal número ${index + 1} — Edición Lector Pobre`,
    }));

    const bytes = buildSimplePdf({
      documentTitle: 'Documento multipágina',
      lines: manyLines,
    });
    const text = new TextDecoder('ascii').decode(bytes);

    expect(text.startsWith('%PDF-1.4\n')).toBe(true);
    expect(text).toContain('/Type /Catalog');
    expect(text).toContain('/Count 2');
    expect(text).toContain('/Encoding /WinAnsiEncoding');
    expect(text).toContain('xref\n0 9\n');
    expect(text).toContain('startxref\n');
    expect(text.trimEnd().endsWith('%%EOF')).toBe(true);
    expect(text).toContain(encodeWinAnsiPdfText(PDF_LEGAL_FOOTER));
    expect(text).toContain(encodeWinAnsiPdfText('Página 1 de 2'));
    expect(text).toContain(encodeWinAnsiPdfText('Página 2 de 2'));

    // Documento sin líneas aún genera 1 página válida con el pie legal
    const emptyBytes = buildSimplePdf({ documentTitle: 'Vacío', lines: [] });
    const emptyText = new TextDecoder('ascii').decode(emptyBytes);
    expect(emptyText).toContain('/Count 1');
    expect(emptyText).toContain(encodeWinAnsiPdfText('Página 1 de 1'));
  });
});
