/**
 * @file formatMoney.ts
 * @description Wrappers de presentación monetaria MXN sobre centavos enteros y tasas en basis points (`bps`)
 * para garantizar formato uniforme `$XX.XX` con `tabular-nums` en toda la interfaz.
 * @satisfies RF-12, RF-16, RF-20, RF-35, RNF-06
 */
import { formatMxnCents } from '@/core/services/money';

const BPS_PER_PERCENT = 100;

/**
 * Formatea centavos enteros MXN a cadena legible (`$1,250.50` / `-$10.00`).
 *
 * @param cents - Importe entero en centavos MXN.
 * @returns Cadena monetaria consistente con dos decimales.
 * @satisfies RNF-06
 */
export function formatMoney(cents: number): string {
  return formatMxnCents(cents);
}

/**
 * Convierte basis points enteros (`0..10000`) a porcentaje compacto (`500` → `"5 %"`, `299` → `"2.99 %"`).
 *
 * @param bps - Tasa en basis points.
 * @returns Porcentaje legible en español con espacio previo al símbolo `%`.
 * @satisfies RF-35, RNF-06
 */
export function formatBpsPercent(bps: number): string {
  if (!Number.isSafeInteger(bps) || bps < 0) {
    return '0 %';
  }
  const whole = Math.floor(bps / BPS_PER_PERCENT);
  const remainder = bps % BPS_PER_PERCENT;
  if (remainder === 0) {
    return `${whole} %`;
  }
  const decimals = String(remainder).padStart(2, '0').replace(/0$/, '');
  return `${whole}.${decimals} %`;
}

/**
 * Resume una lista de precios en centavos para tarjetas de producto padre (`"$85.00"` o `"Desde $85.00"`).
 *
 * @param priceCentsList - Lista de precios en centavos MXN de las variantes activas.
 * @returns Texto compacto listo para renderizarse con `tabular-nums`.
 * @satisfies RF-07, RNF-06
 */
export function formatPriceRange(priceCentsList: readonly number[]): string {
  if (priceCentsList.length === 0) {
    return formatMxnCents(0);
  }
  let min = priceCentsList[0] ?? 0;
  let max = min;
  for (const price of priceCentsList) {
    if (price < min) {
      min = price;
    }
    if (price > max) {
      max = price;
    }
  }
  return min === max ? formatMxnCents(min) : `Desde ${formatMxnCents(min)}`;
}
