/**
 * @file sessionRepository.ts
 * @description Repositorio 3FN ACID para sesiones de trabajo (`work_sessions`), fondo inicial,
 * tarifas de `payment_methods`, corte inmutable (`session_cuts`), memoria archivada de 60 días y purga.
 * @satisfies RF-17, RF-18, RF-19, RF-20, RF-21, RF-22, RF-23, RF-35, RF-37, RNF-03
 */
import { AppError } from '@/core/domain';
import type {
  CloseSessionInput,
  PaymentFeeConfig,
  PaymentMethod,
  PaymentMethodCode,
  SessionCut,
  SessionCutBreakdown,
  Ticket,
  WorkSession,
  WorkSessionType,
} from '@/core/domain';
import type { IClock, IDatabaseAdapter } from '@/core/ports';
import { assertNonNegativeInt } from '@/core/services/money';
import { queryPaymentMethods, savePaymentMethodFees } from './paymentMethodOps';
import { resolvePatchValue } from './patchHelper';
import { generateEntityId } from './sequenceHelper';
import { executeCloseSessionWithCut } from './sessionCutExecutor';
import {
  type SessionCutBreakdownDbRow,
  type SessionCutDbRow,
  type WorkSessionDbRow,
  mapSessionCutBreakdownRow,
  mapSessionCutRow,
  mapWorkSessionRow,
} from './sessionRowMappers';
import { type TicketDbRow, mapTicketRow } from './ticketRowMappers';

const MIN_SESSION_NAME_LENGTH = 2;

export interface StartWorkSessionDefaults {
  readonly name?: string;
  readonly sessionType?: WorkSessionType;
  readonly location?: string | null;
  readonly openingCashFloatCents?: number;
}

export interface UpdateSessionMetadataInput {
  readonly name?: string;
  readonly sessionType?: WorkSessionType;
  readonly location?: string | null;
  readonly openingCashFloatCents?: number;
}

export interface CloseSessionResult {
  readonly closedSession: WorkSession;
  readonly cut: SessionCut;
  readonly breakdowns: readonly SessionCutBreakdown[];
  readonly nextSession: WorkSession;
}

export interface ArchivedSessionDetail {
  readonly session: WorkSession;
  readonly cut: SessionCut | null;
  readonly breakdowns: readonly SessionCutBreakdown[];
  readonly tickets: readonly Ticket[];
}

/**
 * Crea el repositorio parametrizado de sesiones, cortes de caja y tarifas configurables.
 *
 * @param db - Adaptador SQLite activo.
 * @param clock - Reloj UTC inyectable.
 * @returns Operaciones de sesión activa, corte ACID, archivo de 60 días y purga compactada.
 * @satisfies RF-17..RF-23, RF-35, RF-37, RNF-03
 */
export function createSessionRepository(db: IDatabaseAdapter, clock: IClock) {
  async function getActiveSession(): Promise<WorkSession | null> {
    const rows = await db.query<WorkSessionDbRow>(
      "SELECT * FROM work_sessions WHERE status = 'active' LIMIT 1",
    );
    return rows[0] ? mapWorkSessionRow(rows[0]) : null;
  }

  async function getOrCreateActiveSession(
    defaults?: StartWorkSessionDefaults,
  ): Promise<WorkSession> {
    const openingFloat = defaults?.openingCashFloatCents ?? 0;
    assertNonNegativeInt(openingFloat, 'El fondo inicial de caja');
    const existing = await getActiveSession();
    if (existing) {
      return existing;
    }

    const sessionId = generateEntityId();
    const nowIso = clock.nowIso();
    await db.execute(
      `INSERT INTO work_sessions (
        id, name, session_type, location, opening_cash_float_cents, status, started_at
      ) VALUES (?, ?, ?, ?, ?, 'active', ?)`,
      [
        sessionId,
        defaults?.name?.trim() || 'Sesión Bazar',
        defaults?.sessionType ?? 'bazar',
        defaults?.location ?? null,
        openingFloat,
        nowIso,
      ],
    );
    const created = await db.query<WorkSessionDbRow>('SELECT * FROM work_sessions WHERE id = ?', [
      sessionId,
    ]);
    return mapWorkSessionRow(created[0]!);
  }

  async function updateOpeningCashFloat(
    sessionId: string,
    openingCashFloatCents: number,
  ): Promise<WorkSession> {
    assertNonNegativeInt(openingCashFloatCents, 'El fondo inicial de caja');
    const result = await db.execute(
      "UPDATE work_sessions SET opening_cash_float_cents = ? WHERE id = ? AND status = 'active'",
      [openingCashFloatCents, sessionId],
    );
    if (result.changes === 0) {
      throw new AppError(
        'SESSION_ALREADY_CLOSED',
        'La sesión ya fue cerrada y no permite cambiar su fondo inicial.',
      );
    }
    const rows = await db.query<WorkSessionDbRow>('SELECT * FROM work_sessions WHERE id = ?', [
      sessionId,
    ]);
    return mapWorkSessionRow(rows[0]!);
  }

  async function updateActiveSessionMetadata(
    sessionId: string,
    patch: UpdateSessionMetadataInput,
  ): Promise<WorkSession> {
    if (patch.openingCashFloatCents !== undefined) {
      assertNonNegativeInt(patch.openingCashFloatCents, 'El fondo inicial de caja');
    }
    if (patch.name !== undefined && patch.name.trim().length < MIN_SESSION_NAME_LENGTH) {
      throw new AppError(
        'INVALID_AMOUNT',
        `El nombre de la sesión debe tener al menos ${MIN_SESSION_NAME_LENGTH} caracteres.`,
      );
    }

    await db.runTransaction(async (tx) => {
      const currentRows = await tx.query<WorkSessionDbRow>(
        'SELECT * FROM work_sessions WHERE id = ?',
        [sessionId],
      );
      const current = currentRows[0];
      if (current?.status !== 'active') {
        throw new AppError(
          'SESSION_ALREADY_CLOSED',
          'La sesión ya fue cerrada y no permite editar sus datos.',
        );
      }

      await tx.execute(
        `UPDATE work_sessions
         SET name = ?, session_type = ?, location = ?, opening_cash_float_cents = ?
         WHERE id = ? AND status = 'active'`,
        [
          patch.name !== undefined ? patch.name.trim() : current.name,
          patch.sessionType ?? current.session_type,
          resolvePatchValue(patch.location, current.location),
          patch.openingCashFloatCents ?? current.opening_cash_float_cents,
          sessionId,
        ],
      );
    });

    const rows = await db.query<WorkSessionDbRow>('SELECT * FROM work_sessions WHERE id = ?', [
      sessionId,
    ]);
    return mapWorkSessionRow(rows[0]!);
  }

  function listPaymentMethods(): Promise<readonly PaymentMethod[]> {
    return queryPaymentMethods(db);
  }

  function updatePaymentMethodFees(
    code: PaymentMethodCode,
    feeConfig: PaymentFeeConfig,
  ): Promise<PaymentMethod> {
    return savePaymentMethodFees(db, code, feeConfig);
  }

  async function closeSessionWithCut(input: CloseSessionInput): Promise<CloseSessionResult> {
    const nextFloatCents = input.nextOpeningCashFloatCents ?? 0;
    assertNonNegativeInt(nextFloatCents, 'El fondo inicial de la siguiente sesión');
    const nowIso = clock.nowIso();
    const cutId = generateEntityId();
    const nextSessionId = generateEntityId();

    await db.runTransaction((tx) =>
      executeCloseSessionWithCut(tx, input, { cutId, nextSessionId, nextFloatCents }, nowIso),
    );

    const [closedRows, cutRows, breakdownRows, nextRows] = await Promise.all([
      db.query<WorkSessionDbRow>('SELECT * FROM work_sessions WHERE id = ?', [input.sessionId]),
      db.query<SessionCutDbRow>('SELECT * FROM session_cuts WHERE id = ?', [cutId]),
      db.query<SessionCutBreakdownDbRow>('SELECT * FROM session_cut_breakdowns WHERE cut_id = ?', [
        cutId,
      ]),
      db.query<WorkSessionDbRow>('SELECT * FROM work_sessions WHERE id = ?', [nextSessionId]),
    ]);

    return {
      closedSession: mapWorkSessionRow(closedRows[0]!),
      cut: mapSessionCutRow(cutRows[0]!),
      breakdowns: breakdownRows.map(mapSessionCutBreakdownRow),
      nextSession: mapWorkSessionRow(nextRows[0]!),
    };
  }

  async function listArchivedSessions(): Promise<readonly WorkSession[]> {
    const rows = await db.query<WorkSessionDbRow>(
      "SELECT * FROM work_sessions WHERE status = 'closed' ORDER BY closed_at DESC",
    );
    return rows.map(mapWorkSessionRow);
  }

  async function getArchivedSessionDetail(
    sessionId: string,
  ): Promise<ArchivedSessionDetail | null> {
    const sessionRows = await db.query<WorkSessionDbRow>(
      'SELECT * FROM work_sessions WHERE id = ?',
      [sessionId],
    );
    const sessionRow = sessionRows[0];
    if (!sessionRow) {
      return null;
    }

    const [cutRows, ticketRows] = await Promise.all([
      db.query<SessionCutDbRow>('SELECT * FROM session_cuts WHERE session_id = ?', [sessionId]),
      db.query<TicketDbRow>('SELECT * FROM tickets WHERE session_id = ? ORDER BY created_at DESC', [
        sessionId,
      ]),
    ]);
    const cutRow = cutRows[0] ?? null;
    const breakdownRows = cutRow
      ? await db.query<SessionCutBreakdownDbRow>(
          'SELECT * FROM session_cut_breakdowns WHERE cut_id = ? ORDER BY payment_method_code ASC',
          [cutRow.id],
        )
      : [];

    return {
      session: mapWorkSessionRow(sessionRow),
      cut: cutRow ? mapSessionCutRow(cutRow) : null,
      breakdowns: breakdownRows.map(mapSessionCutBreakdownRow),
      tickets: ticketRows.map(mapTicketRow),
    };
  }

  async function purgeArchivedSession(sessionId: string): Promise<void> {
    await db.runTransaction(async (tx) => {
      const deleted = await tx.execute(
        "DELETE FROM work_sessions WHERE id = ? AND status = 'closed'",
        [sessionId],
      );
      if (deleted.changes === 0) {
        throw new AppError(
          'SESSION_ALREADY_CLOSED',
          'Solo es posible depurar sesiones previamente cerradas en memoria archivada.',
        );
      }
    });
    // Compactación incremental fuera de transacción para devolver espacio al sistema de archivos.
    await db.execute('PRAGMA incremental_vacuum');
    await db.checkpointWalTruncate();
  }

  return {
    getActiveSession,
    getOrCreateActiveSession,
    updateOpeningCashFloat,
    updateActiveSessionMetadata,
    listPaymentMethods,
    updatePaymentMethodFees,
    closeSessionWithCut,
    listArchivedSessions,
    getArchivedSessionDetail,
    purgeArchivedSession,
  };
}
