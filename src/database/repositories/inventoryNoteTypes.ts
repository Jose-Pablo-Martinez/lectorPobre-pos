/**
 * @file inventoryNoteTypes.ts
 * @description Contratos tipados de entrada y filtros cronológicos para notas de entrada (`ENT-`)
 * y remisiones a puntos de venta terceros (`REM-`) en `inventoryNoteRepository.ts`.
 * @satisfies RF-28, RF-29, RF-30, RF-31
 */
import type { InventoryNoteType, PaymentMethodCode, WholesalePaymentStatus } from '@/core/domain';
import type { InventoryNoteLineInput } from './inventoryNoteOps';

export interface CreateEntryNoteInput {
  readonly items: readonly InventoryNoteLineInput[];
  readonly notes?: string | null;
}

export interface CreatePartnerDispatchNoteInput {
  readonly noteType: Extract<
    InventoryNoteType,
    'partner_consignment_out' | 'partner_wholesale_out'
  >;
  readonly partnerId: string;
  readonly items: readonly InventoryNoteLineInput[];
  readonly paymentStatus?: Extract<WholesalePaymentStatus, 'pending' | 'paid'>;
  readonly paymentMethodCode?: PaymentMethodCode | null;
  readonly notes?: string | null;
}

export interface CreatePartnerReturnNoteInput {
  readonly partnerId: string;
  readonly items: readonly InventoryNoteLineInput[];
  readonly notes?: string | null;
}

export interface ListInventoryNotesFilter {
  readonly noteType?: InventoryNoteType;
  readonly partnerId?: string;
  readonly fromIso?: string;
  readonly toIso?: string;
}

export interface WholesalePaymentResolution {
  readonly paymentStatus: WholesalePaymentStatus;
  readonly paymentMethodCode: PaymentMethodCode | null;
  readonly paidAt: string | null;
}
