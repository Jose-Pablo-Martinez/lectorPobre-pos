/**
 * @file sessionCutExecutor.ts
 * @description Ejecutor transaccional ACID del cierre/corte de sesión de caja, generando
 * snapshots inmutables en `session_cuts` y `session_cut_breakdowns` y abriendo nueva sesión.
 * @satisfies RF-18, RF-19, RF-20, RF-21, RF-37, RNF-06
 */
import { AppError } from '@/core/domain';
import type { CloseSessionInput, Ticket } from '@/core/domain';
import type { IDatabaseTransaction } from '@/core/ports';
import {
  type CutTicketInput,
  type CutTicketPaymentInput,
  DEFAULT_SESSION_RETENTION_DAYS,
  addRetentionDaysIso,
  calculateSessionCutSummary,
} from '@/core/services/cutCalculator';
import { resetSessionTicketNumber } from './sequenceHelper';
import { type WorkSessionDbRow } from './sessionRowMappers';
import { type TicketPaymentDbRow } from './ticketRowMappers';

interface SessionTicketCutRow {
  readonly id: string;
  readonly status: Ticket['status'];
  readonly discount_cents: number;
  readonly production_cost_cents: number;
}

function buildCutTicketInputs(
  ticketRows: readonly SessionTicketCutRow[],
  paymentRows: readonly TicketPaymentDbRow[],
): readonly CutTicketInput[] {
  const paymentsByTicket = new Map<string, CutTicketPaymentInput[]>();
  for (const leg of paymentRows) {
    const entry: CutTicketPaymentInput = {
      paymentMethodCode: leg.payment_method_code,
      amountCents: leg.amount_cents,
      commissionBps: leg.applied_commission_bps,
      fixedFeeCents: leg.applied_fixed_fee_cents,
      commissionTaxBps: leg.applied_commission_tax_bps,
    };
    const list = paymentsByTicket.get(leg.ticket_id);
    if (list) {
      list.push(entry);
    } else {
      paymentsByTicket.set(leg.ticket_id, [entry]);
    }
  }

  return ticketRows.map((ticket) => ({
    id: ticket.id,
    status: ticket.status,
    discountCents: ticket.discount_cents,
    productionCostCents: ticket.production_cost_cents,
    payments: paymentsByTicket.get(ticket.id) ?? [],
  }));
}

/**
 * Ejecuta dentro de `BEGIN IMMEDIATE` el corte financiero de la sesión activa, descartando
 * borradores inconclusos, fijando retención de 60 días e iniciando la siguiente sesión limpia.
 *
 * @param tx - Transacción SQLite activa.
 * @param input - Arqueo opcional y metadatos de apertura para la nueva sesión.
 * @param ids - Identificadores pre-generados para corte y siguiente sesión.
 * @param nowIso - Marca temporal ISO-8601 UTC.
 * @throws {AppError} `SESSION_ALREADY_CLOSED` si la sesión no existe o no está `'active'`.
 */
export async function executeCloseSessionWithCut(
  tx: IDatabaseTransaction,
  input: CloseSessionInput,
  ids: { readonly cutId: string; readonly nextSessionId: string; readonly nextFloatCents: number },
  nowIso: string,
): Promise<void> {
  const sessionRows = await tx.query<WorkSessionDbRow>('SELECT * FROM work_sessions WHERE id = ?', [
    input.sessionId,
  ]);
  const active = sessionRows[0];
  if (active?.status !== 'active') {
    throw new AppError(
      'SESSION_ALREADY_CLOSED',
      'La sesión indicada ya fue cerrada anteriormente o no existe.',
    );
  }

  const [ticketRows, paymentRows] = await Promise.all([
    tx.query<SessionTicketCutRow>(
      `SELECT t.id, t.status, COALESCE(vt.discount_cents, 0) AS discount_cents,
              COALESCE(vt.production_cost_cents, 0) AS production_cost_cents
       FROM tickets t
       LEFT JOIN v_ticket_totals vt ON vt.ticket_id = t.id
       WHERE t.session_id = ?`,
      [input.sessionId],
    ),
    tx.query<TicketPaymentDbRow>(
      `SELECT tp.*
       FROM ticket_payments tp
       JOIN tickets t ON t.id = tp.ticket_id
       WHERE t.session_id = ? AND t.status = 'confirmed'`,
      [input.sessionId],
    ),
  ]);

  const cutTickets = buildCutTicketInputs(ticketRows, paymentRows);
  const summary = calculateSessionCutSummary({
    openingCashFloatCents: active.opening_cash_float_cents,
    countedPhysicalCashCents: input.countedPhysicalCashCents,
    tickets: cutTickets,
  });

  await tx.execute(
    `INSERT INTO session_cuts (
      id, session_id, opening_cash_float_cents, physical_cash_gross_cents,
      expected_physical_cash_cents, counted_physical_cash_cents, cash_discrepancy_cents,
      total_all_methods_gross_cents, total_discount_cents, total_commission_cents,
      total_production_cost_cents, net_profit_cents, confirmed_tickets_count,
      cancelled_tickets_count, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      ids.cutId,
      input.sessionId,
      summary.openingCashFloatCents,
      summary.physicalCashGrossCents,
      summary.expectedPhysicalCashCents,
      summary.countedPhysicalCashCents,
      summary.cashDiscrepancyCents,
      summary.totalAllMethodsGrossCents,
      summary.totalDiscountCents,
      summary.totalCommissionCents,
      summary.totalProductionCostCents,
      summary.netProfitCents,
      summary.confirmedTicketsCount,
      summary.cancelledTicketsCount,
      nowIso,
    ],
  );

  for (const breakdown of summary.breakdowns) {
    await tx.execute(
      `INSERT INTO session_cut_breakdowns (
        cut_id, payment_method_code, gross_cents, commission_cents, net_cents, tickets_count
      ) VALUES (?, ?, ?, ?, ?, ?)`,
      [
        ids.cutId,
        breakdown.paymentMethodCode,
        breakdown.grossCents,
        breakdown.commissionCents,
        breakdown.netCents,
        breakdown.ticketsCount,
      ],
    );
  }

  // Al cerrar la jornada se descartan borradores no confirmados antes de abrir tablero limpio.
  await tx.execute("DELETE FROM tickets WHERE session_id = ? AND status = 'draft'", [
    input.sessionId,
  ]);

  const retentionExpiresAt = addRetentionDaysIso(nowIso, DEFAULT_SESSION_RETENTION_DAYS);
  await tx.execute(
    "UPDATE work_sessions SET status = 'closed', closed_at = ?, retention_expires_at = ? WHERE id = ?",
    [nowIso, retentionExpiresAt, input.sessionId],
  );

  await tx.execute(
    `INSERT INTO work_sessions (
      id, name, session_type, location, opening_cash_float_cents, status, started_at
    ) VALUES (?, ?, ?, ?, ?, 'active', ?)`,
    [
      ids.nextSessionId,
      input.nextSessionName.trim(),
      input.nextSessionType,
      input.nextSessionLocation ?? null,
      ids.nextFloatCents,
      nowIso,
    ],
  );
  await resetSessionTicketNumber(tx, nowIso);
}
