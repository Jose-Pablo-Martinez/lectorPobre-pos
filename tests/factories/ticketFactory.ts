/**
 * @file ticketFactory.ts
 * @description Fábricas tipadas para métodos de pago, tickets multi-borrador, renglones y descuentos.
 * @satisfies RF-08..RF-14, RF-35, RF-38
 */
import type {
  PaymentMethod,
  Ticket,
  TicketDiscount,
  TicketItem,
  TicketPayment,
} from '@/core/domain';

const DEFAULT_TIME = '2026-12-18T12:00:00.000Z';

export function makePaymentMethod(overrides: Partial<PaymentMethod> = {}): PaymentMethod {
  return {
    code: 'cash',
    displayName: 'Efectivo',
    commissionBps: 0,
    fixedFeeCents: 0,
    commissionTaxBps: 0,
    countsAsPhysicalCash: true,
    isActive: true,
    ...overrides,
  };
}

export function makeTicket(overrides: Partial<Ticket> = {}): Ticket {
  return {
    id: 'tkt-1',
    folio: 'LP-20261218-0001',
    sessionId: 'sess-1',
    customerLabel: 'Cliente 1',
    status: 'draft',
    notes: null,
    createdAt: DEFAULT_TIME,
    updatedAt: DEFAULT_TIME,
    confirmedAt: null,
    cancelledAt: null,
    stockRestoredOnCancel: null,
    cancelReason: null,
    ...overrides,
  };
}

export function makeTicketItem(overrides: Partial<TicketItem> = {}): TicketItem {
  return {
    id: 'ti-1',
    ticketId: 'tkt-1',
    variantId: 'var-default-1',
    productNameSnapshot: 'Llavero Dragón Cósmico',
    variantLabelSnapshot: 'Estándar',
    unitPriceCentsSnapshot: 8500,
    unitCostCentsSnapshot: 2500,
    quantity: 1,
    ...overrides,
  };
}

export function makeTicketPayment(overrides: Partial<TicketPayment> = {}): TicketPayment {
  return {
    id: 'pay-1',
    ticketId: 'tkt-1',
    paymentMethodCode: 'cash',
    amountCents: 8500,
    appliedCommissionBps: 0,
    appliedFixedFeeCents: 0,
    appliedCommissionTaxBps: 0,
    createdAt: DEFAULT_TIME,
    ...overrides,
  };
}

export function makeTicketDiscount(overrides: Partial<TicketDiscount> = {}): TicketDiscount {
  return {
    id: 'disc-1',
    ticketId: 'tkt-1',
    ticketItemId: null,
    promotionId: null,
    sourceType: 'house_discount',
    discountKind: 'fixed_cents',
    labelSnapshot: 'Descuento de la casa',
    discountBps: null,
    appliedAmountCents: 500,
    reason: 'Cortesía parcial en bazar',
    createdAt: DEFAULT_TIME,
    ...overrides,
  };
}
