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
    title: 'Cómo funciona el día a día',
    summary: 'Todo funciona sin internet y se guarda al instante en este dispositivo.',
    highlights: [
      'Primero se prepara el catálogo, luego se cobra en caja y al final se hace el corte.',
      'Esta guía puede omitirse o consultarse de nuevo en Ajustes.',
    ],
    route: null,
    routeLabel: null,
    icon: Compass,
  },
  {
    id: 'pos',
    shortTitle: posNav.shortLabel,
    title: 'Punto de venta',
    summary: 'Espacio principal para cobrar rápido y atender a varios clientes al mismo tiempo.',
    highlights: [
      'Basta un toque para sumar un producto o elegir su modelo disponible.',
      'Acepta efectivo, transferencia o tarjeta, incluso combinados en un mismo pago.',
    ],
    route: posNav.to,
    routeLabel: 'Ir a Punto de venta',
    icon: posNav.icon,
  },
  {
    id: 'inventory',
    shortTitle: inventoryNav.shortLabel,
    title: 'Catálogo e inventario',
    summary: 'Listado de todos los productos, sus modelos, precios y piezas disponibles.',
    highlights: [
      'Permite sumar mercancía nueva, ajustar piezas y consultar el historial de cambios.',
      'Avisa cuando quedan pocas piezas y evita vender productos agotados.',
    ],
    route: inventoryNav.to,
    routeLabel: 'Ir a Catálogo',
    icon: inventoryNav.icon,
  },
  {
    id: 'promotions',
    shortTitle: promotionsNav.shortLabel,
    title: 'Promociones',
    summary: 'Descuentos y paquetes especiales que se aplican solos al cobrar.',
    highlights: [
      'Incluye paquetes de precio fijo, descuentos por porcentaje o por monto.',
      'Se pueden limitar a una categoría, un producto o a ciertas fechas.',
    ],
    route: promotionsNav.to,
    routeLabel: 'Ir a Promociones',
    icon: promotionsNav.icon,
  },
  {
    id: 'partners',
    shortTitle: partnersNav.shortLabel,
    title: 'Aliados y tiendas',
    summary: 'Control de la mercancía que se entrega a otras tiendas o puntos de venta.',
    highlights: [
      'Registra entregas, devoluciones, comisiones y pagos con comprobante en PDF.',
      'Lleva sus cuentas aparte para no mezclarlas con la caja del día.',
    ],
    route: partnersNav.to,
    routeLabel: 'Ir a Aliados',
    icon: partnersNav.icon,
  },
  {
    id: 'sessions',
    shortTitle: sessionsNav.shortLabel,
    title: 'Cortes y ventas del día',
    summary: 'Resumen de lo vendido en cada jornada, con historial de tickets y ganancias.',
    highlights: [
      'Muestra cuánto efectivo debe haber en caja, cuánto se cobró por método y la ganancia real.',
      'Permite cancelar un ticket, compartir comprobantes en PDF y consultar cierres pasados.',
    ],
    route: sessionsNav.to,
    routeLabel: 'Ir a Cortes',
    icon: sessionsNav.icon,
  },
  {
    id: 'csv-sync',
    shortTitle: csvSyncNav.shortLabel,
    title: 'Archivos y tienda web',
    summary: 'Herramienta para traer cambios desde la tienda web o llevar existencias de regreso.',
    highlights: [
      'Muestra una vista previa de todos los cambios antes de guardarlos.',
      'Descarga las fotos de los productos para verlas después sin internet.',
    ],
    route: csvSyncNav.to,
    routeLabel: 'Ir a Archivos',
    icon: csvSyncNav.icon,
  },
  {
    id: 'settings',
    shortTitle: settingsNav.shortLabel,
    title: 'Ajustes y respaldos',
    summary: 'Opciones para adaptar la aplicación, proteger la información y probar sin riesgo.',
    highlights: [
      'Permite cambiar entre modo claro u oscuro, editar comisiones y guardar datos de transferencia.',
      'Incluye copias de seguridad, Modo Demo para practicar y el control de esta guía.',
    ],
    route: settingsNav.to,
    routeLabel: 'Ir a Ajustes',
    icon: settingsNav.icon,
  },
];
