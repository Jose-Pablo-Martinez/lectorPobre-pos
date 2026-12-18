/**
 * @file sessionFactory.ts
 * @description Fábricas tipadas para sesiones de trabajo, cortes y entradas de cálculo en tests.
 * @satisfies RF-17..RF-23, RF-37, RF-38
 */
import type { SessionCut, SessionCutBreakdown, WorkSession } from '@/core/domain';
import type { CutTicketInput, CutTicketPaymentInput } from '@/core/services/cutCalculator';

const DEFAULT_TIME = '2026-12-18T12:00:00.000Z';

export function makeWorkSession(overrides: Partial<WorkSession> = {}): WorkSession {
  return {
    id: 'sess-1',
    name: 'Bazar Centro Mérida',
    sessionType: 'bazar',
    location: 'Parque Santa Ana',
    openingCashFloatCents: 50000,
    status: 'active',
    startedAt: DEFAULT_TIME,
    closedAt: null,
    retentionExpiresAt: null,
    notes: null,
    ...overrides,
  };
}

export function makeSessionCut(overrides: Partial<SessionCut> = {}): SessionCut {
  return {
    id: 'cut-1',
    sessionId: 'sess-1',
    openingCashFloatCents: 50000,
    physicalCashGrossCents: 30000,
    expectedPhysicalCashCents: 80000,
    countedPhysicalCashCents: 80000,
    cashDiscrepancyCents: 0,
    totalAllMethodsGrossCents: 60000,
    totalDiscountCents: 0,
    totalCommissionCents: 500,
    totalProductionCostCents: 20000,
    netProfitCents: 39500,
    confirmedTicketsCount: 3,
    cancelledTicketsCount: 0,
    createdAt: DEFAULT_TIME,
    ...overrides,
  };
}

export function makeSessionCutBreakdown(
  overrides: Partial<SessionCutBreakdown> = {},
): SessionCutBreakdown {
  return {
    cutId: 'cut-1',
    paymentMethodCode: 'cash',
    grossCents: 30000,
    commissionCents: 0,
    netCents: 30000,
    ticketsCount: 1,
    ...overrides,
  };
}

export function makeCutPaymentInput(
  overrides: Partial<CutTicketPaymentInput> = {},
): CutTicketPaymentInput {
  return {
    paymentMethodCode: 'cash',
    amountCents: 10000,
    commissionBps: 0,
    fixedFeeCents: 0,
    commissionTaxBps: 0,
    ...overrides,
  };
}

export function makeCutTicketInput(overrides: Partial<CutTicketInput> = {}): CutTicketInput {
  return {
    id: 'tkt-1',
    status: 'confirmed',
    discountCents: 0,
    productionCostCents: 2500,
    payments: [makeCutPaymentInput()],
    ...overrides,
  };
}
