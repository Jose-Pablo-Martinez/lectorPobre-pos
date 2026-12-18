/**
 * @file paymentMethodOps.ts
 * @description Consultas y edición de tarifas (`bps`, fija e IVA) sobre `payment_methods`
 * compartidas por `sessionRepository.ts` y `settingsRepository.ts` para evitar acoplamiento lateral.
 * @satisfies RF-35, RF-38
 */
import type { PaymentFeeConfig, PaymentMethod, PaymentMethodCode } from '@/core/domain';
import type { IDatabaseAdapter } from '@/core/ports';
import { validatePaymentFeeConfig } from '@/core/services/money';
import { type PaymentMethodDbRow, mapPaymentMethodRow } from './promotionRowMappers';

/** Consulta los métodos de pago ordenados alfabéticamente por código. */
export async function queryPaymentMethods(
  db: Pick<IDatabaseAdapter, 'query'>,
): Promise<readonly PaymentMethod[]> {
  const rows = await db.query<PaymentMethodDbRow>(
    'SELECT * FROM payment_methods ORDER BY code ASC',
  );
  return rows.map(mapPaymentMethodRow);
}

/** Actualiza las tarifas (`bps`, cuota fija e IVA) de un método de pago validando cotas. */
export async function savePaymentMethodFees(
  db: IDatabaseAdapter,
  code: PaymentMethodCode,
  feeConfig: PaymentFeeConfig,
): Promise<PaymentMethod> {
  validatePaymentFeeConfig(feeConfig);
  await db.execute(
    `UPDATE payment_methods
     SET commission_bps = ?, fixed_fee_cents = ?, commission_tax_bps = ?
     WHERE code = ?`,
    [feeConfig.commissionBps, feeConfig.fixedFeeCents, feeConfig.commissionTaxBps, code],
  );
  const rows = await db.query<PaymentMethodDbRow>('SELECT * FROM payment_methods WHERE code = ?', [
    code,
  ]);
  return mapPaymentMethodRow(rows[0]!);
}
