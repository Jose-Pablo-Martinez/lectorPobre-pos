/**
 * @file index.ts
 * @description Barril público de modelos, constantes y errores del núcleo de dominio puro.
 * @satisfies RF-01..RF-38, RNF-10
 */

export { APP_ERROR_CODES, AppError, isAppError, isAppErrorCode } from './errors';
export type { AppErrorCode } from './errors';

export { PRODUCT_SCOPES, STOCK_STATUSES } from './product';
export type {
  Category,
  Product,
  ProductScope,
  ProductVariant,
  ProductWithVariants,
  StockStatus,
  Subcategory,
  VariantAttribute,
  VariantStockAvailability,
} from './product';

export {
  DISCOUNT_KINDS,
  DISCOUNT_SOURCE_TYPES,
  PAYMENT_METHOD_CODES,
  TICKET_STATUSES,
} from './ticket';
export type {
  ConfirmTicketInput,
  ConfirmTicketPaymentInput,
  DiscountKind,
  DiscountSourceType,
  PaymentFeeConfig,
  PaymentMethod,
  PaymentMethodCode,
  Ticket,
  TicketDetail,
  TicketDiscount,
  TicketItem,
  TicketPayment,
  TicketPaymentSummaryCode,
  TicketStatus,
  TicketTotals,
} from './ticket';

export { PROMO_SCOPE_TYPES, PROMO_TARGET_TYPES, PROMO_TYPES } from './promotion';
export type {
  EvaluatedPromoDiscount,
  ManualDiscountInput,
  Promotion,
  PromotionTarget,
  PromotionWithTargets,
  PromoScopeType,
  PromoTargetType,
  PromoType,
} from './promotion';

export { WORK_SESSION_STATUSES, WORK_SESSION_TYPES } from './session';
export type {
  AppDiagnosticsSnapshot,
  CloseSessionInput,
  SessionCut,
  SessionCutBreakdown,
  TransferPaymentInfo,
  WorkSession,
  WorkSessionStatus,
  WorkSessionType,
} from './session';

export { MOVEMENT_TYPES } from './inventory';
export type { InventoryMovement, MovementType, StockAdjustInput } from './inventory';

export {
  INVENTORY_NOTE_SOURCES,
  INVENTORY_NOTE_TYPES,
  PARTNER_BUSINESS_MODELS,
  WHOLESALE_PAYMENT_STATUSES,
} from './partner';
export type {
  InventoryNote,
  InventoryNoteItem,
  InventoryNoteSource,
  InventoryNoteType,
  PartnerBusinessModel,
  PartnerConsignmentBalance,
  PartnerLocation,
  PartnerSettlement,
  PartnerSettlementItem,
  WholesalePaymentStatus,
} from './partner';

export { CSV_IMPORT_ACTIONS, CSV_IMPORT_MODES } from './csv';
export type {
  CsvDeltaRow,
  CsvExportVariantRow,
  CsvImportAction,
  CsvImportMode,
  CsvImportPlan,
  CsvPreviewRow,
  CsvSetColumnFlags,
  CsvStockRow,
} from './csv';
