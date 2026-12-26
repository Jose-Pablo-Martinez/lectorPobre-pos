/**
 * @file index.ts
 * @description Barril público de contratos de puertos hexagonales (`src/core/ports/`).
 * @satisfies RNF-10
 */

export type { IDatabaseAdapter, IDatabaseTransaction, SqlRunResult } from './IDatabaseAdapter';
export type {
  IFileTransferAdapter,
  PickedBinaryFile,
  PickedTextFile,
  ThumbnailCacheResult,
  ThumbnailFailureReason,
} from './IFileTransferAdapter';
export type { HapticImpact, IDeviceFeedbackAdapter } from './IDeviceFeedbackAdapter';
export type { IPreferencesAdapter } from './IPreferencesAdapter';
export { SystemClock } from './IClock';
export type { IClock } from './IClock';
export type { IAppLifecycleAdapter, StatusBarTheme, UnsubscribeFn } from './IAppLifecycleAdapter';
