/**
 * @file toastMessages.ts
 * @description Catálogo centralizado de notificaciones breves in-app (`ToastRegion`) en español
 * impersonal con duración corta para confirmar acciones sin interrumpir el ritmo en caja.
 * @satisfies RF-32, RF-36, RC-02
 */

/** Duración estándar en milisegundos para confirmaciones rápidas de éxito. */
export const TOAST_DURATION_SHORT_MS = 2200;

/** Textos breves y consistentes de notificaciones in-app. */
export const TOAST_MESSAGES = {
  promoCreated: 'Promoción creada',
  promoUpdated: 'Promoción actualizada',
  promoDeleted: 'Promoción eliminada',
  amountCopied: 'Monto copiado',
  clabeCopied: 'CLABE copiada',
} as const;
