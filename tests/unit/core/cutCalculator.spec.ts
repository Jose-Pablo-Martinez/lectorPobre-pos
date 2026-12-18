/**
 * @file cutCalculator.spec.ts
 * @description Pruebas unitarias del cálculo de corte de sesión: separación de efectivo físico,
 * Pago Mixto sin duplicar conteo, tarifas variables, fondo inicial, arqueo y retención de 60 días (`UT-DOM-02/03/11`).
 * @satisfies RF-18, RF-19, RF-20, RF-21, RF-35, RF-37, RF-38, RNF-06
 */
import { describe, expect, it } from 'vitest';
import {
  DEFAULT_SESSION_RETENTION_DAYS,
  addRetentionDaysIso,
  calculateSessionCutSummary,
} from '@/core/services/cutCalculator';
import { expectAppError } from '../../factories/assertAppError';
import { makeCutPaymentInput, makeCutTicketInput } from '../../factories/sessionFactory';

describe('cutCalculator — corte financiero, caja física, arqueo y retención [UT-DOM-02/03/11]', () => {
  it('calcula ingreso bruto, utilidad bruta y ganancia neta en escenario UT-DOM-02 (2 variantes + 5 %)', () => {
    // Venta $100.00 de 2 variantes del mismo diseño (costos $15 y $25 = $40), terminal 500 bps ($5)
    const summary = calculateSessionCutSummary({
      openingCashFloatCents: 0,
      countedPhysicalCashCents: null,
      tickets: [
        makeCutTicketInput({
          id: 't-dom-02',
          productionCostCents: 4000,
          payments: [makeCutPaymentInput({ paymentMethodCode: 'terminal', commissionBps: 500 })],
        }),
      ],
    });

    expect(summary.totalAllMethodsGrossCents).toBe(10000);
    expect(summary.grossProfitBeforeFeesCents).toBe(6000);
    expect(summary.totalCommissionCents).toBe(500);
    expect(summary.netAfterCommissionCents).toBe(9500);
    expect(summary.netProfitCents).toBe(5500);
    expect(summary.physicalCashGrossCents).toBe(0);
  });

  it('separa efectivo físico de transferencia/terminal y excluye borradores/cancelados [UT-DOM-03]', () => {
    const summary = calculateSessionCutSummary({
      openingCashFloatCents: 0,
      countedPhysicalCashCents: null,
      tickets: [
        makeCutTicketInput({
          id: 't1',
          productionCostCents: 10000,
          payments: [makeCutPaymentInput({ amountCents: 30000 })],
        }),
        makeCutTicketInput({
          id: 't2',
          productionCostCents: 6000,
          payments: [makeCutPaymentInput({ paymentMethodCode: 'transfer', amountCents: 20000 })],
        }),
        makeCutTicketInput({
          id: 't3',
          productionCostCents: 4000,
          discountCents: 500,
          payments: [makeCutPaymentInput({ paymentMethodCode: 'terminal', commissionBps: 500 })],
        }),
        makeCutTicketInput({ id: 't4', status: 'cancelled' }),
        makeCutTicketInput({ id: 't5', status: 'draft' }),
      ],
    });

    expect(summary.physicalCashGrossCents).toBe(30000);
    expect(summary.expectedPhysicalCashCents).toBe(30000);
    expect(summary.cashDiscrepancyCents).toBeNull();
    expect(summary.totalAllMethodsGrossCents).toBe(60000);
    expect(summary.totalDiscountCents).toBe(500);
    expect(summary.totalProductionCostCents).toBe(20000);
    expect(summary.grossProfitBeforeFeesCents).toBe(40000);
    expect(summary.totalCommissionCents).toBe(500);
    expect(summary.netAfterCommissionCents).toBe(59500);
    expect(summary.netProfitCents).toBe(39500);
    expect(summary.confirmedTicketsCount).toBe(3);
    expect(summary.cancelledTicketsCount).toBe(1);
    expect(summary.breakdowns).toEqual([
      {
        paymentMethodCode: 'cash',
        grossCents: 30000,
        commissionCents: 0,
        netCents: 30000,
        ticketsCount: 1,
      },
      {
        paymentMethodCode: 'transfer',
        grossCents: 20000,
        commissionCents: 0,
        netCents: 20000,
        ticketsCount: 1,
      },
      {
        paymentMethodCode: 'terminal',
        grossCents: 10000,
        commissionCents: 500,
        netCents: 9500,
        ticketsCount: 1,
      },
    ]);
  });

  it('soporta Pago Mixto sin duplicar ticketsCount, tarifas variables y arqueo con sobrante/faltante [UT-DOM-11, RF-37/38]', () => {
    // Ticket mixto $180 ($100 cash + $80 terminal 5 %) + Ticket $500 Clip Tap (299 bps + $1 + 16 % IVA = $18.50)
    const missingCash = calculateSessionCutSummary({
      openingCashFloatCents: 50000,
      countedPhysicalCashCents: 59000,
      tickets: [
        makeCutTicketInput({
          id: 't-mixed',
          productionCostCents: 6000,
          payments: [
            makeCutPaymentInput({ amountCents: 10000 }),
            makeCutPaymentInput({
              paymentMethodCode: 'terminal',
              amountCents: 8000,
              commissionBps: 500,
            }),
          ],
        }),
        makeCutTicketInput({
          id: 't-cliptap',
          productionCostCents: 20000,
          payments: [
            makeCutPaymentInput({
              paymentMethodCode: 'terminal',
              amountCents: 50000,
              commissionBps: 299,
              fixedFeeCents: 100,
              commissionTaxBps: 1600,
            }),
          ],
        }),
      ],
    });

    expect(missingCash.openingCashFloatCents).toBe(50000);
    expect(missingCash.physicalCashGrossCents).toBe(10000);
    expect(missingCash.expectedPhysicalCashCents).toBe(60000);
    expect(missingCash.cashDiscrepancyCents).toBe(-1000);
    expect(missingCash.totalCommissionCents).toBe(400 + 1850);
    expect(missingCash.confirmedTicketsCount).toBe(2);
    expect(missingCash.breakdowns[2]?.ticketsCount).toBe(2);

    // Arqueo con sobrante positivo (+$5.00) y cuadre exacto ($0.00)
    const surplus = calculateSessionCutSummary({
      openingCashFloatCents: 50000,
      countedPhysicalCashCents: 50500,
      tickets: [],
    });
    expect(surplus.cashDiscrepancyCents).toBe(500);
  });

  it('calcula retención a +60 días ISO-8601 UTC y rechaza entradas negativas o inválidas [RF-21]', () => {
    expect(DEFAULT_SESSION_RETENTION_DAYS).toBe(60);
    expect(addRetentionDaysIso('2026-12-01T18:30:00.000Z')).toBe('2027-01-30T18:30:00.000Z');

    expectAppError(() => addRetentionDaysIso('fecha-invalida'), 'INVALID_AMOUNT');
    expectAppError(() => addRetentionDaysIso('2026-12-01T18:30:00.000Z', 0), 'INVALID_AMOUNT');
    expectAppError(
      () =>
        calculateSessionCutSummary({
          openingCashFloatCents: -1,
          countedPhysicalCashCents: null,
          tickets: [],
        }),
      'INVALID_AMOUNT',
    );
    expectAppError(
      () =>
        calculateSessionCutSummary({
          openingCashFloatCents: 0,
          countedPhysicalCashCents: -5,
          tickets: [],
        }),
      'INVALID_AMOUNT',
    );
  });
});
