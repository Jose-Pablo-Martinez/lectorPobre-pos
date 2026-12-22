/**
 * @file ticketPdfBuilder.spec.ts
 * @description Pruebas unitarias de generación PDF sencillo para tickets de venta con
 * variantes congeladas, descuentos/cortesías y Pago Mixto (`UT-DOM-08`).
 * @satisfies RF-16, RF-34, RF-38
 */
import { describe, expect, it } from 'vitest';
import {
  PDF_LEGAL_FOOTER,
  PDF_STUDIO_HEADER,
  encodeWinAnsiPdfText,
} from '@/core/services/pdfPrimitives';
import {
  TICKET_PDF_LEGAL_DISCLAIMER,
  buildTicketPdf,
} from '@/core/services/ticketPdfBuilder';
import { expectAppError } from '../../factories/assertAppError';
import {
  makeTicket,
  makeTicketDiscount,
  makeTicketItem,
  makeTicketPayment,
} from '../../factories/ticketFactory';

describe('ticketPdfBuilder — comprobante PDF sencillo de ticket [UT-DOM-08]', () => {
  it('genera PDF %PDF-1.4 con producto simple, variante, descuentos y Pago Mixto [UT-DOM-08]', () => {
    const bytes = buildTicketPdf({
      ticket: makeTicket({
        folio: 'LP-20261218-0042',
        status: 'confirmed',
        customerLabel: 'Mesa Azul',
        confirmedAt: '2026-12-18T19:45:00.000Z',
      }),
      items: [
        makeTicketItem({
          id: 'ti-1',
          productNameSnapshot: 'Pin Luchador',
          variantLabelSnapshot: 'Estándar',
          unitPriceCentsSnapshot: 8000,
          quantity: 1,
        }),
        makeTicketItem({
          id: 'ti-2',
          variantId: 'var-2',
          productNameSnapshot: 'Sticker Dragón',
          variantLabelSnapshot: 'Grande · Holográfico',
          unitPriceCentsSnapshot: 5000,
          quantity: 2,
        }),
      ],
      discounts: [
        makeTicketDiscount({
          labelSnapshot: 'Descuento amigo',
          appliedAmountCents: 1000,
          reason: 'Cliente frecuente',
        }),
      ],
      payments: [
        makeTicketPayment({ id: 'p1', paymentMethodCode: 'cash', amountCents: 10000 }),
        makeTicketPayment({ id: 'p2', paymentMethodCode: 'terminal', amountCents: 7000 }),
      ],
      totals: {
        ticketId: 'tkt-1',
        sessionId: 'sess-1',
        status: 'confirmed',
        paymentMethodCode: 'mixed',
        paymentLegsCount: 2,
        subtotalCents: 18000,
        discountCents: 1000,
        grossTotalCents: 17000,
        paidCents: 17000,
        commissionCents: 350,
        productionCostCents: 6000,
      },
    });

    const pdfText = new TextDecoder('ascii').decode(bytes);
    expect(pdfText.startsWith('%PDF-1.4\n')).toBe(true);
    expect(pdfText).toContain('LP-20261218-0042');
    expect(pdfText).toContain('18/12/2026 19:45 UTC');
    expect(pdfText).toContain('Mesa Azul');
    expect(pdfText).toContain(encodeWinAnsiPdfText('2 x Sticker Dragón [Grande · Holográfico]'));
    expect(pdfText).toContain('Descuento amigo');
    expect(pdfText).toContain('Pago Mixto:');
    expect(pdfText).toContain('$170.00');
    expect(pdfText).toContain(encodeWinAnsiPdfText(PDF_STUDIO_HEADER));
    expect(PDF_STUDIO_HEADER).toBe('Lector Pobre - Taller de Arte');
    expect(PDF_LEGAL_FOOTER).toBe('Comprobante informativo sin efectos fiscales');
    expect(pdfText).toContain(encodeWinAnsiPdfText(PDF_LEGAL_FOOTER));
    expect(pdfText).toContain(encodeWinAnsiPdfText('y no constituye una factura'));
    expect(pdfText).toContain(encodeWinAnsiPdfText('electrónica (CFDI) conforme al Código Fiscal de la Federación.'));
    expect(TICKET_PDF_LEGAL_DISCLAIMER).not.toContain('Nota de venta informativa');
  });

  it('soporta ticket con pago único o sin tramos registrados', () => {
    const singlePaymentBytes = buildTicketPdf({
      ticket: makeTicket({ customerLabel: null }),
      items: [makeTicketItem()],
      discounts: [],
      payments: [makeTicketPayment({ paymentMethodCode: 'transfer', amountCents: 8500 })],
      totals: {
        ticketId: 'tkt-1',
        sessionId: 'sess-1',
        status: 'confirmed',
        paymentMethodCode: 'transfer',
        paymentLegsCount: 1,
        subtotalCents: 8500,
        discountCents: 0,
        grossTotalCents: 8500,
        paidCents: 8500,
        commissionCents: 0,
        productionCostCents: 2500,
      },
    });

    const noPaymentsBytes = buildTicketPdf({
      ticket: makeTicket({ customerLabel: null }),
      items: [makeTicketItem()],
      discounts: [],
      payments: [],
      totals: {
        ticketId: 'tkt-1',
        sessionId: 'sess-1',
        status: 'draft',
        paymentMethodCode: null,
        paymentLegsCount: 0,
        subtotalCents: 8500,
        discountCents: 0,
        grossTotalCents: 8500,
        paidCents: 0,
        commissionCents: 0,
        productionCostCents: 2500,
      },
    });

    expect(new TextDecoder('ascii').decode(singlePaymentBytes)).toContain(
      encodeWinAnsiPdfText('Método de pago: Transferencia ($85.00)'),
    );
    expect(new TextDecoder('ascii').decode(noPaymentsBytes)).toContain(
      encodeWinAnsiPdfText('Método de pago: Sin registro'),
    );
  });

  it('rechaza ticket vacío sin renglones con EMPTY_TICKET', () => {
    expectAppError(
      () =>
        buildTicketPdf({
          ticket: makeTicket(),
          items: [],
          discounts: [],
          payments: [],
          totals: {
            ticketId: 'tkt-1',
            sessionId: 'sess-1',
            status: 'draft',
            paymentMethodCode: null,
            paymentLegsCount: 0,
            subtotalCents: 0,
            discountCents: 0,
            grossTotalCents: 0,
            paidCents: 0,
            commissionCents: 0,
            productionCostCents: 0,
          },
        }),
      'EMPTY_TICKET',
    );
  });
});
