/**
 * @file partnerRepository.ts
 * @description Repositorio 3FN ACID de puntos de venta terceros (`partner_locations`),
 * saldos vigentes (`v_partner_consignment_stock`) y liquidaciones (`LIQ-`) aisladas de
 * `product_variants.stock` y de los cortes de caja (`session_cuts`).
 * @satisfies RF-29, RF-30, RF-31, RNF-05, RNF-06
 */
import { AppError } from '@/core/domain';
import type {
  PartnerBusinessModel,
  PartnerConsignmentBalance,
  PartnerLocation,
  PartnerSettlement,
} from '@/core/domain';
import type { IClock, IDatabaseAdapter } from '@/core/ports';
import type { PartnerSettlementPdfDetail } from '@/core/services/inventoryNotePdfBuilder';
import { assertBpsRange } from '@/core/services/money';
import { validateNoteItems } from './inventoryNoteOps';
import {
  type PartnerConsignmentDbRow,
  type PartnerLocationDbRow,
  type PartnerSettlementDbRow,
  mapPartnerConsignmentBalanceRow,
  mapPartnerLocationRow,
  mapPartnerSettlementRow,
} from './partnerRowMappers';
import {
  type SettleConsignmentInput,
  executeSettleConsignmentInTx,
  hydratePartnerSettlementDetail,
} from './partnerSettlementExecutor';
import { resolveActiveFlag, resolvePatchValue } from './patchHelper';
import { generateEntityId } from './sequenceHelper';

export type {
  SettleConsignmentInput,
  SettleConsignmentLineInput,
} from './partnerSettlementExecutor';

const MIN_PARTNER_NAME_LEN = 2;
const MAX_PARTNER_NAME_LEN = 100;

interface PartnerMutableFields {
  readonly businessModel?: PartnerBusinessModel;
  readonly defaultCommissionBps?: number;
  readonly contactName?: string | null;
  readonly contactPhone?: string | null;
  readonly address?: string | null;
  readonly notes?: string | null;
  readonly isActive?: boolean;
}

export interface CreatePartnerInput extends PartnerMutableFields {
  readonly id?: string;
  readonly name: string;
}

export interface UpdatePartnerInput extends PartnerMutableFields {
  readonly name?: string;
}

export interface ListPartnerSettlementsFilter {
  readonly partnerId?: string;
  readonly fromIso?: string;
  readonly toIso?: string;
}

function validatePartnerName(rawName: string): string {
  const trimmed = rawName.trim();
  if (trimmed.length < MIN_PARTNER_NAME_LEN || trimmed.length > MAX_PARTNER_NAME_LEN) {
    throw new AppError(
      'INVALID_AMOUNT',
      `El nombre del aliado debe tener entre ${MIN_PARTNER_NAME_LEN} y ${MAX_PARTNER_NAME_LEN} caracteres.`,
    );
  }
  return trimmed;
}

/**
 * Crea el repositorio parametrizado de puntos de venta terceros y liquidaciones `LIQ-`.
 *
 * @param db - Adaptador SQLite activo.
 * @param clock - Reloj UTC inyectable.
 * @returns API CRUD de aliados, consulta de saldos en consignación y liquidaciones ACID.
 * @satisfies RF-29, RF-30, RF-31
 */
export function createPartnerRepository(db: IDatabaseAdapter, clock: IClock) {
  async function getPartnerById(partnerId: string): Promise<PartnerLocation | null> {
    const rows = await db.query<PartnerLocationDbRow>(
      'SELECT * FROM partner_locations WHERE id = ?',
      [partnerId],
    );
    return rows[0] ? mapPartnerLocationRow(rows[0]) : null;
  }

  async function listPartners(includeInactive = false): Promise<readonly PartnerLocation[]> {
    const sql = includeInactive
      ? 'SELECT * FROM partner_locations ORDER BY name ASC'
      : 'SELECT * FROM partner_locations WHERE is_active = 1 ORDER BY name ASC';
    const rows = await db.query<PartnerLocationDbRow>(sql);
    return rows.map(mapPartnerLocationRow);
  }

  async function createPartner(input: CreatePartnerInput): Promise<PartnerLocation> {
    const cleanName = validatePartnerName(input.name);
    const commissionBps = input.defaultCommissionBps ?? 0;
    assertBpsRange(commissionBps, 'La comisión base del aliado');
    const partnerId = input.id ?? generateEntityId();
    const nowIso = clock.nowIso();

    await db.execute(
      `INSERT INTO partner_locations (
        id, name, business_model, default_commission_bps, contact_name,
        contact_phone, address, notes, is_active, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        partnerId,
        cleanName,
        input.businessModel ?? 'consignment',
        commissionBps,
        input.contactName ?? null,
        input.contactPhone ?? null,
        input.address ?? null,
        input.notes ?? null,
        input.isActive === false ? 0 : 1,
        nowIso,
        nowIso,
      ],
    );
    const created = await getPartnerById(partnerId);
    return created!;
  }

  async function updatePartner(
    partnerId: string,
    patch: UpdatePartnerInput,
  ): Promise<PartnerLocation> {
    const nowIso = clock.nowIso();
    await db.runTransaction(async (tx) => {
      const rows = await tx.query<PartnerLocationDbRow>(
        'SELECT * FROM partner_locations WHERE id = ?',
        [partnerId],
      );
      const current = rows[0];
      if (!current) {
        throw new AppError('PARTNER_NOT_FOUND', `No existe el aliado "${partnerId}".`);
      }
      const nextName = patch.name !== undefined ? validatePartnerName(patch.name) : current.name;
      const nextBps = patch.defaultCommissionBps ?? current.default_commission_bps;
      assertBpsRange(nextBps, 'La comisión base del aliado');

      await tx.execute(
        `UPDATE partner_locations
         SET name = ?, business_model = ?, default_commission_bps = ?, contact_name = ?,
             contact_phone = ?, address = ?, notes = ?, is_active = ?, updated_at = ?
         WHERE id = ?`,
        [
          nextName,
          patch.businessModel ?? current.business_model,
          nextBps,
          resolvePatchValue(patch.contactName, current.contact_name),
          resolvePatchValue(patch.contactPhone, current.contact_phone),
          resolvePatchValue(patch.address, current.address),
          resolvePatchValue(patch.notes, current.notes),
          resolveActiveFlag(patch.isActive, current.is_active),
          nowIso,
          partnerId,
        ],
      );
    });
    const updated = await getPartnerById(partnerId);
    return updated!;
  }

  async function getPartnerConsignmentBalances(
    partnerId: string,
    includeZero = false,
  ): Promise<readonly PartnerConsignmentBalance[]> {
    const filterZero = includeZero ? '' : 'AND current_consignment_stock > 0';
    const rows = await db.query<PartnerConsignmentDbRow>(
      `SELECT * FROM v_partner_consignment_stock
       WHERE partner_id = ? ${filterZero}
       ORDER BY variant_id ASC`,
      [partnerId],
    );
    return rows.map(mapPartnerConsignmentBalanceRow);
  }

  function getPartnerSettlementDetail(
    settlementId: string,
  ): Promise<PartnerSettlementPdfDetail | null> {
    return hydratePartnerSettlementDetail(db, settlementId);
  }

  async function settleConsignment(
    input: SettleConsignmentInput,
  ): Promise<PartnerSettlementPdfDetail> {
    validateNoteItems(
      input.items.map((item) => ({ variantId: item.variantId, quantity: item.quantitySold })),
    );
    const nowIso = clock.nowIso();
    const settlementId = generateEntityId();
    await db.runTransaction((tx) => executeSettleConsignmentInTx(tx, settlementId, input, nowIso));
    const detail = await getPartnerSettlementDetail(settlementId);
    return detail!;
  }

  async function listPartnerSettlements(
    filters?: ListPartnerSettlementsFilter,
  ): Promise<readonly PartnerSettlement[]> {
    const conditions: string[] = [];
    const params: unknown[] = [];

    if (filters?.partnerId) {
      conditions.push('partner_id = ?');
      params.push(filters.partnerId);
    }
    if (filters?.fromIso) {
      conditions.push('settled_at >= ?');
      params.push(filters.fromIso);
    }
    if (filters?.toIso) {
      conditions.push('settled_at <= ?');
      params.push(filters.toIso);
    }
    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const rows = await db.query<PartnerSettlementDbRow>(
      `SELECT * FROM partner_settlements ${whereClause} ORDER BY settled_at DESC, id DESC`,
      params,
    );
    return rows.map(mapPartnerSettlementRow);
  }

  return {
    createPartner,
    updatePartner,
    getPartnerById,
    listPartners,
    getPartnerConsignmentBalances,
    settleConsignment,
    listPartnerSettlements,
    getPartnerSettlementDetail,
  };
}
