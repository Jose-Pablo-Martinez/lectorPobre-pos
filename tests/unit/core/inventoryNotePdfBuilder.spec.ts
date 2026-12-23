/**
 * @file inventoryNotePdfBuilder.spec.ts
 * @description Pruebas unitarias de generación PDF sencillo para Notas de Entrada (`ENT-`),
 * Remisiones/Consignación/Compra en firme (`REM-`) y Liquidaciones (`LIQ-`) (`UT-DOM-10`).
 * @satisfies RF-28, RF-29, RF-30
 */
import { describe, expect, it } from 'vitest';
import {
  buildInventoryNotePdf,
  buildPartnerSettlementPdf,
} from '@/core/services/inventoryNotePdfBuilder';
import { PDF_LEGAL_FOOTER, encodeWinAnsiPdfText } from '@/core/services/pdfPrimitives';
import { expectAppError } from '../../factories/assertAppError';
import {
  makeInventoryNote,
  makeInventoryNoteItem,
  makePartnerLocation,
  makePartnerSettlement,
  makePartnerSettlementItem,
} from '../../factories/partnerFactory';

describe('inventoryNotePdfBuilder — PDFs de entradas, terceros y liquidaciones [UT-DOM-10]', () => {
  it('genera PDF de Nota de Entrada (ENT-) manual o desde CSV delta [UT-DOM-10]', () => {
    const bytes = buildInventoryNotePdf({
      note: makeInventoryNote({
        folio: 'ENT-20261218-0003',
        noteType: 'entry',
        partnerId: null,
        source: 'csv_delta',
        notes: 'Reposición de stickers navideños',
      }),
      items: [
        makeInventoryNoteItem({
          productNameSnapshot: 'Sticker Gatito',
          variantLabelSnapshot: 'Chico',
          skuSnapshot: 'LP-STK-CH',
          quantity: 12,
          unitPriceCentsSnapshot: 2000,
        }),
      ],
    });

    const text = new TextDecoder('ascii').decode(bytes);
    expect(text.startsWith('%PDF-1.4\n')).toBe(true);
    expect(text).toContain('ENT-20261218-0003');
    expect(text).toContain(encodeWinAnsiPdfText('Importado desde CSV'));
    expect(text).toContain('Total de piezas: 12');
    expect(text).toContain('$240.00');
    expect(text).toContain(encodeWinAnsiPdfText(PDF_LEGAL_FOOTER));
  });

  it('genera PDF de Remisión en Consignación y Venta Compra en Firme (pending/paid) [UT-DOM-10]', () => {
    const consignmentBytes = buildInventoryNotePdf({
      note: makeInventoryNote({
        folio: 'REM-20261218-0005',
        noteType: 'partner_consignment_out',
      }),
      partner: makePartnerLocation({ name: 'Casa Esmeralda' }),
      items: [makeInventoryNoteItem({ quantity: 6, unitPriceCentsSnapshot: 10000 })],
    });
    const wholesalePaidBytes = buildInventoryNotePdf({
      note: makeInventoryNote({
        folio: 'REM-20261218-0006',
        noteType: 'partner_wholesale_out',
        paymentStatus: 'paid',
        paymentMethodCode: 'transfer',
      }),
      partner: makePartnerLocation({ name: 'Casa Esmeralda', businessModel: 'wholesale' }),
      items: [makeInventoryNoteItem({ quantity: 4, unitPriceCentsSnapshot: 8000 })],
    });
    const wholesalePendingBytes = buildInventoryNotePdf({
      note: makeInventoryNote({
        folio: 'REM-20261218-0007',
        noteType: 'partner_wholesale_out',
        paymentStatus: 'pending',
        paymentMethodCode: null,
      }),
      partner: makePartnerLocation({ name: 'Casa Esmeralda', businessModel: 'wholesale' }),
      items: [makeInventoryNoteItem({ quantity: 2, unitPriceCentsSnapshot: 8000 })],
    });

    expect(new TextDecoder('ascii').decode(consignmentBytes)).toContain('Casa Esmeralda');
    expect(new TextDecoder('ascii').decode(wholesalePaidBytes)).toContain(
      encodeWinAnsiPdfText('Nota de Venta — Confirmar Compra'),
    );
    expect(new TextDecoder('ascii').decode(wholesalePaidBytes)).toContain(
      encodeWinAnsiPdfText('Pagada (Transferencia)'),
    );
    expect(new TextDecoder('ascii').decode(wholesalePendingBytes)).toContain('Pendiente de cobro');
  });

  it('genera PDF de Liquidación sin rango de fechas ni notas y nota de devolución sin notas', () => {
    const returnBytes = buildInventoryNotePdf({
      note: makeInventoryNote({
        folio: 'REM-20261218-0008',
        noteType: 'partner_consignment_return',
        notes: null,
      }),
      partner: makePartnerLocation({ name: 'Casa Esmeralda' }),
      items: [makeInventoryNoteItem({ variantLabelSnapshot: '', skuSnapshot: null, quantity: 2 })],
    });
    const noPeriodSettlement = buildPartnerSettlementPdf({
      settlement: makePartnerSettlement({
        periodStartAt: null,
        periodEndAt: null,
        notes: null,
      }),
      partner: makePartnerLocation({ name: 'Casa Esmeralda' }),
      items: [makePartnerSettlementItem({ variantLabelSnapshot: '' })],
    });
    const openEndSettlement = buildPartnerSettlementPdf({
      settlement: makePartnerSettlement({
        periodStartAt: '2026-12-01T00:00:00.000Z',
        periodEndAt: null,
        notes: null,
      }),
      partner: makePartnerLocation({ name: 'Casa Esmeralda' }),
      items: [makePartnerSettlementItem()],
    });
    const openStartSettlement = buildPartnerSettlementPdf({
      settlement: makePartnerSettlement({
        periodStartAt: null,
        periodEndAt: '2026-12-15T23:59:59.000Z',
        notes: null,
      }),
      partner: makePartnerLocation({ name: 'Casa Esmeralda' }),
      items: [makePartnerSettlementItem()],
    });

    expect(new TextDecoder('ascii').decode(returnBytes)).toContain(
      encodeWinAnsiPdfText('Nota de Devolución desde Consignación'),
    );
    expect(new TextDecoder('ascii').decode(noPeriodSettlement)).not.toContain('Periodo liquidado');
    expect(new TextDecoder('ascii').decode(openEndSettlement)).toContain(
      '01/12/2026 00:00 UTC - Cierre',
    );
    expect(new TextDecoder('ascii').decode(openStartSettlement)).toContain(
      'Inicio - 15/12/2026 23:59 UTC',
    );
  });

  it('genera Comprobante PDF de Liquidación de Consignación (LIQ-) con comisión y neto [UT-DOM-10]', () => {
    const bytes = buildPartnerSettlementPdf({
      settlement: makePartnerSettlement({
        folio: 'LIQ-20261218-0001',
        appliedPartnerCommissionBps: 2000,
        grossSalesCents: 30000,
        partnerCommissionCents: 6000,
        netPayoutCents: 24000,
        totalProductionCostCents: 10500,
        netProfitCents: 13500,
        periodStartAt: '2026-12-01T00:00:00.000Z',
        periodEndAt: '2026-12-15T23:59:59.000Z',
        notes: 'Liquidación quincenal en Mérida',
      }),
      partner: makePartnerLocation({ name: 'Casa Esmeralda' }),
      items: [makePartnerSettlementItem({ quantitySold: 3, unitPriceCentsSnapshot: 10000 })],
    });

    const text = new TextDecoder('ascii').decode(bytes);
    expect(text.startsWith('%PDF-1.4\n')).toBe(true);
    expect(text).toContain('LIQ-20261218-0001');
    expect(text).toContain('Casa Esmeralda');
    expect(text).toContain('20.00 %');
    expect(text).toContain('$300.00');
    expect(text).toContain('$240.00');
    expect(text).toContain('$135.00');
    expect(text).toContain(encodeWinAnsiPdfText(PDF_LEGAL_FOOTER));
  });

  it('rechaza notas o liquidaciones vacías con EMPTY_INVENTORY_NOTE', () => {
    expectAppError(
      () =>
        buildInventoryNotePdf({
          note: makeInventoryNote(),
          items: [],
        }),
      'EMPTY_INVENTORY_NOTE',
    );
    expectAppError(
      () =>
        buildPartnerSettlementPdf({
          settlement: makePartnerSettlement(),
          partner: makePartnerLocation(),
          items: [],
        }),
      'EMPTY_INVENTORY_NOTE',
    );
  });
});
