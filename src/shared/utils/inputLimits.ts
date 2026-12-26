/**
 * @file inputLimits.ts
 * @description Límites compartidos de longitud de entrada para campos numéricos, monetarios,
 * porcentajes, buscadores y notas operativas reutilizados entre módulos sin acoplarlos entre sí.
 * @satisfies RF-01..RF-39, RC-01, RC-02, RNF-06
 */

/** Longitud máxima para importes MXN editables (ej. `999999.99`). */
export const MXN_INPUT_MAX_LENGTH = 10;

/** Longitud máxima para porcentajes editables (ej. `100.00`). */
export const PERCENT_INPUT_MAX_LENGTH = 6;

/** Longitud máxima para existencias/cantidades enteras (tope `99,999`). */
export const STOCK_INPUT_MAX_LENGTH = 5;

/** Longitud máxima para umbral global de existencias bajas (tope `999`). */
export const LOW_STOCK_THRESHOLD_MAX_LENGTH = 3;

/** Longitud máxima para buscadores de listas e historiales. */
export const SEARCH_INPUT_MAX_LENGTH = 60;

/** Longitud máxima unificada para notas breves de `ENT-`, `REM-`, `DEV-`, `LIQ-` y CSV. */
export const OPERATIONAL_NOTE_MAX_LENGTH = 120;
