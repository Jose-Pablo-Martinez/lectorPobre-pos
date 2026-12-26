/**
 * @file onboardingGuideSteps.ts
 * @description Catálogo declarativo de los 8 pasos de la guía rápida inicial de LectorPobre POS,
 * reutilizando rutas e iconos oficiales de `navDestinations.ts` sin duplicación.
 * @satisfies RC-01, RC-02
 */
import { Compass } from '@lucide/vue';
import type { Component } from 'vue';
import { NAV_DESTINATIONS, type NavDestination } from './navDestinations';

/** Versión vigente de la guía rápida para reabrirla solo tras una actualización relevante. */
export const CURRENT_ONBOARDING_GUIDE_VERSION = '1';

/** Clave en `IPreferencesAdapter` con la última versión vista u omitida. */
export const ONBOARDING_SEEN_VERSION_PREF_KEY = 'onboarding_seen_version';

/** Clave en `IPreferencesAdapter` para desactivar permanentemente la apertura automática. */
export const ONBOARDING_DISABLED_PREF_KEY = 'onboarding_disabled';

/** Estructura inmutable de cada paso dentro del modal de guía rápida. */
export interface OnboardingGuideStep {
  readonly id: string;
  readonly shortTitle: string;
  readonly title: string;
  readonly summary: string;
  readonly highlights: readonly string[];
  readonly tip: string;
  readonly route: string | null;
  readonly routeLabel: string | null;
  readonly icon: Component;
}

/**
 * Resuelve un destino de navegación existente para evitar duplicar rutas e iconos.
 *
 * @param path - Ruta interna esperada.
 * @param destinations - Catálogo de destinos a consultar.
 * @returns Descriptor de navegación coincidente.
 */
export function resolveOnboardingNavDestination(
  path: string,
  destinations: readonly NavDestination[] = NAV_DESTINATIONS,
): NavDestination {
  const destination = destinations.find((item) => item.to === path);
  if (!destination) {
    throw new Error(`Destino de navegación no encontrado para la guía rápida: ${path}`);
  }
  return destination;
}

const posNav = resolveOnboardingNavDestination('/pos');
const inventoryNav = resolveOnboardingNavDestination('/inventory');
const promotionsNav = resolveOnboardingNavDestination('/promotions');
const partnersNav = resolveOnboardingNavDestination('/partners');
const sessionsNav = resolveOnboardingNavDestination('/sessions');
const csvSyncNav = resolveOnboardingNavDestination('/csv-sync');
const settingsNav = resolveOnboardingNavDestination('/settings');

/** Los 8 pasos ordenados del recorrido rápido por la aplicación. */
export const ONBOARDING_GUIDE_STEPS: readonly OnboardingGuideStep[] = [
  {
    id: 'workflow',
    shortTitle: 'Inicio',
    title: 'Flujo diario de operación',
    summary:
      'LectorPobre POS opera de forma local en cuatro etapas: preparar catálogo, vender, realizar cortes y sincronizar archivos.',
    highlights: [
      'Todos los datos se guardan al instante en SQLite local sin requerir conexión a internet.',
      'La navegación permite saltar directamente a cualquier paso o módulo desde el índice.',
      'La guía permanece disponible en Ajustes para consultarla en cualquier momento.',
    ],
    tip: 'Cada módulo conserva las existencias y folios sincronizados entre ventas, inventario y cortes.',
    route: null,
    routeLabel: null,
    icon: Compass,
  },
  {
    id: 'pos',
    shortTitle: posNav.shortLabel,
    title: posNav.label,
    summary:
      'Registro ágil de ventas desde el selector visual con miniaturas, múltiples tickets en espera y cobro guiado.',
    highlights: [
      'Productos simples se agregan con un toque y variantes en tres toques o menos.',
      'Soporte de varios tickets borrador con reserva automática de existencias.',
      'Pago único o mixto (Efectivo, Transferencia y Tarjeta) con pulsación sostenida de 2 s al cobrar.',
    ],
    tip: 'Las calculadoras de cambio, los datos de transferencia y la copia rápida de monto funcionan sin red.',
    route: posNav.to,
    routeLabel: `Ir a ${posNav.label}`,
    icon: posNav.icon,
  },
  {
    id: 'inventory',
    shortTitle: inventoryNav.shortLabel,
    title: 'Catálogo e inventario',
    summary:
      'Control centralizado de productos padre, variantes con atributos, ajustes trazables y notas de entrada.',
    highlights: [
      'Semáforo de existencias visibles en todo el catálogo: disponibles, existencias bajas y agotado.',
      'Cada ajuste manual queda registrado en el Kardex con fecha y motivo.',
      'Notas de entrada con folio ENT- y generación de reportes PDF de existencias.',
    ],
    tip: 'Los productos creados de forma manual nacen como Solo POS y no se incluyen en exportaciones hacia la web.',
    route: inventoryNav.to,
    routeLabel: `Ir a ${inventoryNav.label}`,
    icon: inventoryNav.icon,
  },
  {
    id: 'promotions',
    shortTitle: promotionsNav.shortLabel,
    title: 'Promociones locales',
    summary:
      'Reglas de descuento automáticas o manuales evaluadas localmente dentro del ticket activo.',
    highlights: [
      'Modalidades disponibles: paquete de precio fijo, porcentaje y monto fijo.',
      'Alcance configurable por todo el ticket, categoría, subcategoría o variante.',
      'Vigencia opcional por rango de fechas para campañas o bazares específicos.',
    ],
    tip: 'Las promociones locales no se exportan en el archivo CSV P6.5-C hacia el catálogo web.',
    route: promotionsNav.to,
    routeLabel: `Ir a ${promotionsNav.label}`,
    icon: promotionsNav.icon,
  },
  {
    id: 'partners',
    shortTitle: partnersNav.shortLabel,
    title: 'Aliados y terceros',
    summary:
      'Seguimiento de puntos de venta externos bajo consignación, compra en firme o ambos modelos.',
    highlights: [
      'Registro de remisiones de salida, devoluciones y compras confirmadas.',
      'Liquidaciones con cálculo de comisión configurable y comprobante PDF.',
      'Libro operativo aislado que no altera el efectivo ni los cortes de caja.',
    ],
    tip: 'Las entregas y devoluciones a aliados actualizan automáticamente las existencias del catálogo.',
    route: partnersNav.to,
    routeLabel: `Ir a ${partnersNav.label}`,
    icon: partnersNav.icon,
  },
  {
    id: 'sessions',
    shortTitle: sessionsNav.shortLabel,
    title: 'Sesiones y cortes',
    summary:
      'Organización de ventas por jornada, arqueo de caja física y consulta histórica de tickets.',
    highlights: [
      'Cálculo exacto de efectivo esperado, ingreso bruto, comisiones y ganancia neta.',
      'Cancelación controlada de tickets confirmados eligiendo si las piezas regresan al inventario.',
      'Historial de sesiones cerradas con retención de 60 días y exportación PDF.',
    ],
    tip: 'Los borradores vacíos se descartan de forma automática al ejecutar el corte de jornada.',
    route: sessionsNav.to,
    routeLabel: `Ir a ${sessionsNav.label}`,
    icon: sessionsNav.icon,
  },
  {
    id: 'csv-sync',
    shortTitle: csvSyncNav.shortLabel,
    title: 'Sincronización CSV y miniaturas',
    summary:
      'Intercambio desacoplado de catálogo con la web mediante archivos CSV UTF-8 validados antes de escribir.',
    highlights: [
      'Importación con vista previa Dry-Run en modo reemplazo (set) o ajuste incremental (delta).',
      'Descarga automática y manual de miniaturas locales para consulta sin conexión.',
      'Exportación P6.5-C exclusiva de variantes vinculadas con la web (web_sync).',
    ],
    tip: 'Las imágenes se actualizan de la web hacia el dispositivo; las fotos locales no se envían por CSV.',
    route: csvSyncNav.to,
    routeLabel: `Ir a ${csvSyncNav.label}`,
    icon: csvSyncNav.icon,
  },
  {
    id: 'settings',
    shortTitle: settingsNav.shortLabel,
    title: 'Ajustes, respaldos y Modo Demo',
    summary:
      'Configuración global del dispositivo, apariencia visual, respaldo local y preferencias de esta guía.',
    highlights: [
      'Selector de tema Claro, Oscuro o Sistema con contraste optimizado para exteriores.',
      'Comisiones de terminal, datos y QR local de transferencia offline.',
      'Respaldo y restauración local (.db), Modo Demo aislado y control permanente de la guía rápida.',
    ],
    tip: 'La preferencia de desactivar la guía se conserva entre respaldos, Modo Demo y actualizaciones.',
    route: settingsNav.to,
    routeLabel: `Ir a ${settingsNav.label}`,
    icon: settingsNav.icon,
  },
];
