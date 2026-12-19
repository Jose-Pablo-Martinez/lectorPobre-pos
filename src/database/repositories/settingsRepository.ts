/**
 * @file settingsRepository.ts
 * @description Repositorio parametrizado de ajustes locales (`app_settings`), datos offline de
 * transferencia bancaria (`RF-36`), tarifas de pago (`RF-35`) y diagnóstico local (`RF-24`..`RF-26`).
 * @satisfies RF-24, RF-25, RF-26, RF-35, RF-36, RNF-01, RNF-06
 */
import { AppError } from '@/core/domain';
import type { PaymentFeeConfig, PaymentMethodCode, TransferPaymentInfo } from '@/core/domain';
import type { IClock, IDatabaseAdapter } from '@/core/ports';
import { assertNonNegativeInt } from '@/core/services/money';
import { queryPaymentMethods, savePaymentMethodFees } from './paymentMethodOps';

const MAX_LOW_STOCK_THRESHOLD = 999;
const MIN_RETENTION_DAYS = 1;
const MAX_RETENTION_DAYS = 3650;
const CLABE_LENGTH = 18;
const DIGIT_PATTERN = /^\d{18}$/;

export interface LocalDiagnosticsCounts {
  readonly productsCount: number;
  readonly variantsCount: number;
  readonly activeTicketsCount: number;
  readonly archivedSessionsCount: number;
  readonly lastBackupAt: string | null;
}

/**
 * Crea el repositorio parametrizado de configuración operativa y diagnóstico offline.
 *
 * @param db - Adaptador SQLite activo.
 * @param clock - Reloj UTC inyectable.
 * @returns Lectura/escritura segura de `app_settings`, `payment_methods` y conteos locales.
 * @satisfies RF-24, RF-25, RF-26, RF-35, RF-36
 */
export function createSettingsRepository(db: IDatabaseAdapter, clock: IClock) {
  async function getSetting(key: string): Promise<string | null> {
    const rows = await db.query<{ readonly value: string }>(
      'SELECT value FROM app_settings WHERE key = ?',
      [key],
    );
    return rows[0]?.value ?? null;
  }

  async function setSetting(key: string, value: string): Promise<void> {
    const nowIso = clock.nowIso();
    await db.execute(
      `INSERT INTO app_settings (key, value, updated_at) VALUES (?, ?, ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
      [key, value, nowIso],
    );
  }

  async function getLowStockThreshold(): Promise<number> {
    const raw = await getSetting('low_stock_threshold');
    return Number(raw!);
  }

  async function setLowStockThreshold(threshold: number): Promise<void> {
    assertNonNegativeInt(threshold, 'El umbral de stock bajo');
    if (threshold > MAX_LOW_STOCK_THRESHOLD) {
      throw new AppError(
        'INVALID_AMOUNT',
        `El umbral de stock bajo no puede superar ${MAX_LOW_STOCK_THRESHOLD}.`,
      );
    }
    await setSetting('low_stock_threshold', String(threshold));
  }

  async function getSessionRetentionDays(): Promise<number> {
    const raw = await getSetting('session_retention_days');
    return Number(raw!);
  }

  async function setSessionRetentionDays(days: number): Promise<void> {
    if (!Number.isSafeInteger(days) || days < MIN_RETENTION_DAYS || days > MAX_RETENTION_DAYS) {
      throw new AppError(
        'INVALID_AMOUNT',
        `La retención de sesiones debe estar entre ${MIN_RETENTION_DAYS} y ${MAX_RETENTION_DAYS} días.`,
      );
    }
    await setSetting('session_retention_days', String(days));
  }

  async function isDemoModeEnabled(): Promise<boolean> {
    return (await getSetting('demo_mode')) === 'true';
  }

  async function setDemoModeEnabled(enabled: boolean): Promise<void> {
    await setSetting('demo_mode', enabled ? 'true' : 'false');
  }

  async function getTransferPaymentInfo(): Promise<TransferPaymentInfo> {
    const rows = await db.query<{ readonly key: string; readonly value: string }>(
      "SELECT key, value FROM app_settings WHERE key IN ('transfer_bank_name', 'transfer_clabe', 'transfer_beneficiary', 'transfer_qr_local_path')",
    );
    const lookup = new Map(rows.map((row) => [row.key, row.value]));
    return {
      bankName: lookup.get('transfer_bank_name')!,
      clabe: lookup.get('transfer_clabe')!,
      beneficiary: lookup.get('transfer_beneficiary')!,
      qrLocalPath: lookup.get('transfer_qr_local_path')!,
    };
  }

  async function updateTransferPaymentInfo(
    info: TransferPaymentInfo,
  ): Promise<TransferPaymentInfo> {
    const cleanClabe = info.clabe.trim();
    if (cleanClabe.length > 0 && !DIGIT_PATTERN.test(cleanClabe)) {
      throw new AppError(
        'INVALID_AMOUNT',
        `La CLABE interbancaria debe tener exactamente ${CLABE_LENGTH} dígitos numéricos.`,
      );
    }
    const cleanInfo: TransferPaymentInfo = {
      bankName: info.bankName.trim(),
      clabe: cleanClabe,
      beneficiary: info.beneficiary.trim(),
      qrLocalPath: info.qrLocalPath.trim(),
    };
    const nowIso = clock.nowIso();

    await db.runTransaction(async (tx) => {
      const pairs: readonly [string, string][] = [
        ['transfer_bank_name', cleanInfo.bankName],
        ['transfer_clabe', cleanInfo.clabe],
        ['transfer_beneficiary', cleanInfo.beneficiary],
        ['transfer_qr_local_path', cleanInfo.qrLocalPath],
      ];
      for (const [key, value] of pairs) {
        await tx.execute(
          `INSERT INTO app_settings (key, value, updated_at) VALUES (?, ?, ?)
           ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
          [key, value, nowIso],
        );
      }
    });
    return cleanInfo;
  }

  async function getLastBackupAt(): Promise<string | null> {
    const value = await getSetting('last_backup_at');
    return value && value.length > 0 ? value : null;
  }

  async function recordLastBackupAt(iso?: string): Promise<string> {
    const stamp = iso ?? clock.nowIso();
    await setSetting('last_backup_at', stamp);
    return stamp;
  }

  async function getLocalDiagnosticsCounts(): Promise<LocalDiagnosticsCounts> {
    const [productsRows, variantsRows, activeTicketsRows, archivedRows, lastBackupAt] =
      await Promise.all([
        db.query<{ readonly total: number }>('SELECT COUNT(*) AS total FROM products'),
        db.query<{ readonly total: number }>('SELECT COUNT(*) AS total FROM product_variants'),
        db.query<{ readonly total: number }>(
          "SELECT COUNT(*) AS total FROM tickets WHERE status = 'draft'",
        ),
        db.query<{ readonly total: number }>(
          "SELECT COUNT(*) AS total FROM work_sessions WHERE status = 'closed'",
        ),
        getLastBackupAt(),
      ]);

    return {
      productsCount: productsRows[0]!.total,
      variantsCount: variantsRows[0]!.total,
      activeTicketsCount: activeTicketsRows[0]!.total,
      archivedSessionsCount: archivedRows[0]!.total,
      lastBackupAt,
    };
  }

  return {
    getSetting,
    setSetting,
    getLowStockThreshold,
    setLowStockThreshold,
    getSessionRetentionDays,
    setSessionRetentionDays,
    isDemoModeEnabled,
    setDemoModeEnabled,
    getTransferPaymentInfo,
    updateTransferPaymentInfo,
    getLastBackupAt,
    recordLastBackupAt,
    listPaymentMethods: () => queryPaymentMethods(db),
    updatePaymentMethodFees: (code: PaymentMethodCode, feeConfig: PaymentFeeConfig) =>
      savePaymentMethodFees(db, code, feeConfig),
    getLocalDiagnosticsCounts,
  };
}
