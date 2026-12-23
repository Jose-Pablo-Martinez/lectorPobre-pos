/**
 * @file session.ts
 * @description Entidades de sesiones de trabajo, cortes de caja inmutables con fondo inicial/arqueo,
 * datos offline de transferencia y snapshot de diagnóstico local.
 * @satisfies RF-17, RF-18, RF-19, RF-20, RF-21, RF-22, RF-23, RF-36, RF-37, RNF-06
 */
import type { PaymentMethodCode } from './ticket';

/** Clasificación de eventos u operación en tienda para `work_sessions.session_type`. */
export const WORK_SESSION_TYPES = [
  'bazar',
  'lucha_libre',
  'tsunami',
  'filey',
  'workshop',
  'other',
] as const;

export type WorkSessionType = (typeof WORK_SESSION_TYPES)[number];

/** Estado de la sesión de trabajo (`active` única concurrente vs `closed` archivada 60 días). */
export const WORK_SESSION_STATUSES = ['active', 'closed'] as const;

export type WorkSessionStatus = (typeof WORK_SESSION_STATUSES)[number];

/** Jornada o evento de venta presencial (`work_sessions`). */
export interface WorkSession {
  readonly id: string;
  readonly name: string;
  readonly sessionType: WorkSessionType;
  readonly location: string | null;
  readonly openingCashFloatCents: number;
  readonly status: WorkSessionStatus;
  readonly startedAt: string;
  readonly closedAt: string | null;
  readonly retentionExpiresAt: string | null;
  readonly notes: string | null;
}

/** Desglose bruto, comisión y neto por método de pago en `session_cut_breakdowns`. */
export interface SessionCutBreakdown {
  readonly cutId: string;
  readonly paymentMethodCode: PaymentMethodCode;
  readonly grossCents: number;
  readonly commissionCents: number;
  readonly netCents: number;
  readonly ticketsCount: number;
}

/** Resumen financiero inmutable al cierre de sesión (`session_cuts`). */
export interface SessionCut {
  readonly id: string;
  readonly sessionId: string;
  readonly openingCashFloatCents: number;
  readonly physicalCashGrossCents: number;
  readonly expectedPhysicalCashCents: number;
  readonly countedPhysicalCashCents: number | null;
  readonly cashDiscrepancyCents: number | null;
  readonly totalAllMethodsGrossCents: number;
  readonly totalDiscountCents: number;
  readonly totalCommissionCents: number;
  readonly totalProductionCostCents: number;
  readonly netProfitCents: number;
  readonly confirmedTicketsCount: number;
  readonly cancelledTicketsCount: number;
  readonly createdAt: string;
}

/** Entrada para ejecutar el corte y abrir la siguiente sesión limpia (`RF-18`, `RF-37`). */
export interface CloseSessionInput {
  readonly sessionId: string;
  readonly countedPhysicalCashCents: number | null;
  readonly nextSessionName: string;
  readonly nextSessionType: WorkSessionType;
  readonly nextSessionLocation?: string | null;
  readonly nextOpeningCashFloatCents?: number;
}

/** Datos bancarios y ruta local de QR mostrados sin conexión durante cobro por transferencia (`RF-36`). */
export interface TransferPaymentInfo {
  readonly bankName: string;
  readonly clabe: string;
  readonly beneficiary: string;
  readonly qrLocalPath: string;
}

/** Resumen técnico local exportable desde `Ajustes -> Diagnóstico` sin telemetría externa (`RNF-01`). */
export interface AppDiagnosticsSnapshot {
  readonly appVersion: string;
  readonly dbMode: 'prod' | 'demo';
  readonly dbSchemaVersion: number;
  readonly productsCount: number;
  readonly variantsCount: number;
  readonly activeTicketsCount: number;
  readonly lastBackupAt: string | null;
  readonly recentErrors: readonly {
    readonly code: string;
    readonly message: string;
    readonly occurredAt: string;
  }[];
}
