/**
 * @file partnerCalculator.ts
 * @description Cálculos contables puros para liquidaciones de consignación (comisión en bps,
 * pago neto y ganancia real) y notas de venta en firme con terceros (`RF-29`, `RF-30`).
 * @satisfies RF-29, RF-30, RNF-06
 */
import { AppError } from '../domain';
import { assertBpsRange, assertNonNegativeInt, assertPositiveInt, roundBpsCents } from './money';

/** Modo de cálculo de comisión en consignación: descontar del precio base o recargo del aliado. */
export type ConsignmentCommissionMode = 'deduct_from_base' | 'markup_on_base';

/** Renglón de venta reportado por un aliado para liquidación de consignación. */
export interface ConsignmentSettlementItemInput {
  readonly quantitySold: number;
  readonly unitPriceCents: number;
  readonly unitCostCents: number;
}

/** Resumen financiero completo de una liquidación de consignación (`partner_settlements`). */
export interface ConsignmentSettlementSummary {
  readonly totalUnitsSold: number;
  readonly grossSalesCents: number;
  readonly partnerCommissionCents: number;
  readonly netPayoutCents: number;
  readonly totalProductionCostCents: number;
  readonly netProfitCents: number;
}

/** Renglón de una nota de compra en firme con aliado comercial. */
export interface WholesaleNoteItemInput {
  readonly quantity: number;
  readonly unitPriceCents: number;
  readonly unitCostCents: number;
}

/** Totales calculados para una nota de compra en firme (`partner_wholesale_out`). */
export interface WholesaleNoteTotals {
  readonly totalUnits: number;
  readonly grossTotalCents: number;
  readonly totalProductionCostCents: number;
  readonly estimatedProfitCents: number;
}

interface PricedQuantityTotals {
  readonly totalUnits: number;
  readonly grossCents: number;
  readonly costCents: number;
}

function sumPricedItems(
  items: readonly {
    readonly quantity: number;
    readonly unitPriceCents: number;
    readonly unitCostCents: number;
  }[],
  contextLabel: string,
): PricedQuantityTotals {
  let totalUnits = 0;
  let grossCents = 0;
  let costCents = 0;

  for (const item of items) {
    assertPositiveInt(item.quantity, `La cantidad en ${contextLabel}`);
    assertNonNegativeInt(item.unitPriceCents, `El precio unitario en ${contextLabel}`);
    assertNonNegativeInt(item.unitCostCents, `El costo unitario en ${contextLabel}`);
    totalUnits += item.quantity;
    grossCents += item.quantity * item.unitPriceCents;
    costCents += item.quantity * item.unitCostCents;
  }

  return { totalUnits, grossCents, costCents };
}

/**
 * Calcula venta bruta, comisión retenida por el aliado, pago neto recibido y ganancia neta
 * de producción para una liquidación de consignación (`RF-30`).
 *
 * @param items - Piezas vendidas reportadas por variante (debe tener `>= 1` renglón).
 * @param partnerCommissionBps - Comisión pactada del aliado en basis points (`0..10000`).
 * @param commissionMode - `'deduct_from_base'` (descuenta % del precio base) o `'markup_on_base'` (el aliado suma % arriba del precio base).
 * @returns Resumen contable en centavos enteros MXN listo para `partner_settlements`.
 * @throws {AppError} `EMPTY_INVENTORY_NOTE` si no hay ítems o `INVALID_AMOUNT` ante datos negativos.
 * @satisfies RF-30, RNF-06
 */
export function calculateConsignmentSettlement(
  items: readonly ConsignmentSettlementItemInput[],
  partnerCommissionBps: number,
  commissionMode: ConsignmentCommissionMode = 'deduct_from_base',
): ConsignmentSettlementSummary {
  if (items.length === 0) {
    throw new AppError(
      'EMPTY_INVENTORY_NOTE',
      'La liquidación de consignación debe incluir al menos un artículo vendido.',
    );
  }
  assertBpsRange(partnerCommissionBps, 'La comisión del aliado');

  const totals = sumPricedItems(
    items.map((item) => ({
      quantity: item.quantitySold,
      unitPriceCents: item.unitPriceCents,
      unitCostCents: item.unitCostCents,
    })),
    'consignación',
  );
  const partnerCommissionCents = roundBpsCents(totals.grossCents, partnerCommissionBps);
  const grossSalesCents =
    commissionMode === 'markup_on_base'
      ? totals.grossCents + partnerCommissionCents
      : totals.grossCents;
  const netPayoutCents =
    commissionMode === 'markup_on_base'
      ? totals.grossCents
      : totals.grossCents - partnerCommissionCents;

  return {
    totalUnitsSold: totals.totalUnits,
    grossSalesCents,
    partnerCommissionCents,
    netPayoutCents,
    totalProductionCostCents: totals.costCents,
    netProfitCents: netPayoutCents - totals.costCents,
  };
}

/**
 * Calcula los importes totales y utilidad estimada de una nota de compra en firme (`RF-29`).
 *
 * @param items - Renglones de la nota de venta al aliado (`>= 1`).
 * @returns Totales de piezas, monto bruto, costo y margen en centavos MXN.
 * @throws {AppError} `EMPTY_INVENTORY_NOTE` si la lista está vacía o `INVALID_AMOUNT`.
 * @satisfies RF-29, RNF-06
 */
export function calculateWholesaleNoteTotals(
  items: readonly WholesaleNoteItemInput[],
): WholesaleNoteTotals {
  if (items.length === 0) {
    throw new AppError(
      'EMPTY_INVENTORY_NOTE',
      'La nota de compra en firme debe contener al menos un artículo.',
    );
  }

  const totals = sumPricedItems(items, 'compra en firme');

  return {
    totalUnits: totals.totalUnits,
    grossTotalCents: totals.grossCents,
    totalProductionCostCents: totals.costCents,
    estimatedProfitCents: totals.grossCents - totals.costCents,
  };
}
