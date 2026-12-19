/**
 * @file navDestinations.ts
 * @description Definición única de los destinos de navegación del shell adaptativo para
 * compartirlos entre *Bottom Tab Bar*, *Navigation Rail* y *Navigation Drawer* sin duplicación.
 * @satisfies RC-01, RNF-10
 */
import {
  CalendarClock,
  FileSpreadsheet,
  Handshake,
  Package,
  Settings,
  ShoppingBag,
} from '@lucide/vue';
import type { Component } from 'vue';

/** Descriptor inmutable de un destino de navegación principal. */
export interface NavDestination {
  readonly to: string;
  readonly label: string;
  readonly shortLabel: string;
  readonly icon: Component;
  readonly mobileVisible: boolean;
}

/** Los 6 destinos operativos completos (Navigation Rail y Drawer horizontal). */
export const NAV_DESTINATIONS: readonly NavDestination[] = [
  {
    to: '/pos',
    label: 'Punto de venta',
    shortLabel: 'POS',
    icon: ShoppingBag,
    mobileVisible: true,
  },
  {
    to: '/inventory',
    label: 'Inventario',
    shortLabel: 'Stock',
    icon: Package,
    mobileVisible: true,
  },
  {
    to: '/partners',
    label: 'Aliados',
    shortLabel: 'Aliados',
    icon: Handshake,
    mobileVisible: false,
  },
  {
    to: '/sessions',
    label: 'Sesiones',
    shortLabel: 'Sesiones',
    icon: CalendarClock,
    mobileVisible: true,
  },
  {
    to: '/csv-sync',
    label: 'Sincronización CSV',
    shortLabel: 'CSV',
    icon: FileSpreadsheet,
    mobileVisible: true,
  },
  { to: '/settings', label: 'Ajustes', shortLabel: 'Ajustes', icon: Settings, mobileVisible: true },
];

/** Subconjunto de 5 destinos mostrados en la *Bottom Tab Bar* de celular vertical. */
export const MOBILE_NAV_DESTINATIONS: readonly NavDestination[] = NAV_DESTINATIONS.filter(
  (item) => item.mobileVisible,
);
