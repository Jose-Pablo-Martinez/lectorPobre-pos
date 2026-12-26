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
  promoActivated: 'Promoción activada',
  promoDeactivated: 'Promoción desactivada',
  promoDeleted: 'Promoción eliminada',
  amountCopied: 'Monto copiado',
  clabeCopied: 'CLABE copiada',
  copyFailed: 'No fue posible copiar',
  ticketCleared: 'Ticket vaciado',
  itemRemoved: 'Artículo quitado',
  discountApplied: 'Descuento aplicado',
  promoApplied: 'Promoción aplicada',
  courtesyApplied: 'Cortesía aplicada',
  discountRemoved: 'Descuento quitado',
  saleConfirmed: 'Venta registrada',
  pdfShared: 'Comprobante PDF generado',
  comboTargetAdded: 'Objetivo agregado',
  comboTargetRemoved: 'Objetivo quitado',
  productCreated: 'Producto creado',
  productUpdated: 'Producto actualizado',
  productDeleted: 'Producto eliminado',
  productDeactivatedWithHistory:
    'Producto con historial desactivado para conservar registros',
  stockAdjusted: 'Existencias actualizadas',
  entryNoteCreated: 'Entrada registrada',
  stockPdfShared: 'Reporte PDF generado',
  entryPdfShared: 'Nota de entrada PDF generada',
  photoUpdated: 'Imagen actualizada',
  photoRemoved: 'Imagen quitada',
  filtersCleared: 'Filtros restablecidos',
  variantRemoved: 'Variante quitada',
  variantDeactivatedWithHistory:
    'Variante con historial desactivada para conservar registros',
  attributeAdded: 'Atributo agregado',
  attributeRemoved: 'Atributo quitado',
  entryItemAdded: (name: string, qty: number): string => `${name} agregado (${qty} en la nota)`,
  partnerCreated: 'Aliado registrado',
  partnerUpdated: 'Aliado actualizado',
  dispatchNoteCreated: 'Remisión registrada',
  returnNoteCreated: 'Devolución registrada',
  wholesaleMarkedPaid: 'Compra marcada como pagada',
  settlementCreated: 'Liquidación registrada',
  remissionPdfShared: 'Nota de remisión PDF generada',
  settlementPdfShared: 'Comprobante de liquidación PDF generado',
  partnerItemAdded: (name: string, qty: number): string => `${name} agregado (${qty} en la nota)`,
  sessionUpdated: 'Sesión actualizada',
  ticketCancelledRestore: 'Ticket cancelado y piezas devueltas al inventario',
  ticketCancelledNoRestore: 'Ticket cancelado sin devolver piezas al inventario',
  sessionCutExecuted: 'Corte realizado y nueva sesión iniciada',
  sessionPurged: 'Sesión archivada eliminada',
  csvImportApplied: 'Importación CSV aplicada',
  csvExportShared: 'Archivo CSV P6.5-C generado',
  thumbnailsUpToDate: 'Miniaturas al día para uso sin conexión',
  thumbnailsSyncResult: (downloaded: number, failed: number): string => {
    if (downloaded > 0 && failed > 0) {
      return `${downloaded} descargadas · ${failed} pendientes (sin red)`;
    }
    if (downloaded === 1) {
      return '1 miniatura descargada';
    }
    if (downloaded > 1) {
      return `${downloaded} miniaturas descargadas`;
    }
    return 'No fue posible descargar miniaturas (sin red)';
  },
  lowStockSaved: 'Umbral de existencias actualizado',
  paymentFeesSaved: 'Comisiones actualizadas para ventas futuras',
  transferInfoSaved: 'Datos de transferencia guardados',
  transferQrUpdated: 'Imagen QR actualizada',
  transferQrRemoved: 'Imagen QR quitada',
  backupCreated: 'Respaldo local generado',
  backupRestored: 'Respaldo restaurado',
  demoModeEnabled: 'Modo Demo activado',
  demoModeDisabled: 'Modo Demo desactivado',
  unsavedSettingsWarning: 'Guarda o corrige los cambios resaltados antes de salir',
  tempCacheCleared: (count: number): string => {
    if (count === 0) {
      return 'Sin archivos temporales por limpiar';
    }
    if (count === 1) {
      return '1 archivo temporal eliminado';
    }
    return `${count} archivos temporales eliminados`;
  },
} as const;
