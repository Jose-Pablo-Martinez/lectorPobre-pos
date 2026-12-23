/**
 * @file partnerCalculator.spec.ts
 * @description Pruebas unitarias contables para liquidaciones de consignación y notas de compra
 * en firme con terceros (`UT-DOM-09`).
 * @satisfies RF-29, RF-30, RNF-06
 */
import { describe, expect, it } from 'vitest';
import {
  calculateConsignmentSettlement,
  calculateWholesaleNoteTotals,
} from '@/core/services/partnerCalculator';
import { expectAppError } from '../../factories/assertAppError';

describe('partnerCalculator — liquidación en consignación y compra en firme [UT-DOM-09]', () => {
  it('calcula bruto, comisión pactada en bps, pago neto y ganancia neta en consignación [UT-DOM-09]', () => {
    // 3 piezas a $100.00, costo $35.00, comisión Casa Esmeralda 20 % (2000 bps)
    const summary = calculateConsignmentSettlement(
      [{ quantitySold: 3, unitPriceCents: 10000, unitCostCents: 3500 }],
      2000,
    );

    expect(summary).toEqual({
      totalUnitsSold: 3,
      grossSalesCents: 30000,
      partnerCommissionCents: 6000,
      netPayoutCents: 24000,
      totalProductionCostCents: 10500,
      netProfitCents: 13500,
    });
  });

  it('soporta modo markup_on_base cuando el aliado suma el porcentaje arriba del precio base', () => {
    // 1 pieza a $100.00 base, costo $35.00, recargo del aliado 15 % -> vende en $115.00, recibimos $100.00
    const summary = calculateConsignmentSettlement(
      [{ quantitySold: 1, unitPriceCents: 10000, unitCostCents: 3500 }],
      1500,
      'markup_on_base',
    );

    expect(summary).toEqual({
      totalUnitsSold: 1,
      grossSalesCents: 11500,
      partnerCommissionCents: 1500,
      netPayoutCents: 10000,
      totalProductionCostCents: 3500,
      netProfitCents: 6500,
    });
  });

  it('calcula totales de nota de compra en firme', () => {
    const totals = calculateWholesaleNoteTotals([
      { quantity: 5, unitPriceCents: 6000, unitCostCents: 2000 },
      { quantity: 2, unitPriceCents: 8000, unitCostCents: 3000 },
    ]);

    expect(totals).toEqual({
      totalUnits: 7,
      grossTotalCents: 46000,
      totalProductionCostCents: 16000,
      estimatedProfitCents: 30000,
    });
  });

  it('rechaza notas vacías con EMPTY_INVENTORY_NOTE y montos o cantidades inválidas con INVALID_AMOUNT', () => {
    expectAppError(() => calculateConsignmentSettlement([], 2000), 'EMPTY_INVENTORY_NOTE');
    expectAppError(() => calculateWholesaleNoteTotals([]), 'EMPTY_INVENTORY_NOTE');
    expectAppError(
      () =>
        calculateConsignmentSettlement(
          [{ quantitySold: 0, unitPriceCents: 100, unitCostCents: 50 }],
          2000,
        ),
      'INVALID_AMOUNT',
    );
    expectAppError(
      () =>
        calculateConsignmentSettlement(
          [{ quantitySold: 1, unitPriceCents: 100, unitCostCents: 50 }],
          10001,
        ),
      'INVALID_AMOUNT',
    );
  });
});
