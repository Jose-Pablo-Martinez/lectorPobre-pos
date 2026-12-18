/**
 * @file index.ts
 * @description Registro ordenado de migraciones SQLite 3FN *forward-only* para `lectorpobre-pos`.
 * @satisfies RNF-03, RNF-07
 */
import initialSchemaSql from './001_initial_schema.sql?raw';

/** Descriptor inmutable de una migración versionada mediante `PRAGMA user_version`. */
export interface DatabaseMigration {
  readonly version: number;
  readonly name: string;
  readonly sql: string;
}

/** Catálogo inicial de migraciones (`v1`: esquema 3FN de 25 tablas, 3 vistas y 3 triggers). */
export const INITIAL_MIGRATIONS: readonly DatabaseMigration[] = [
  {
    version: 1,
    name: '001_initial_schema',
    sql: initialSchemaSql,
  },
];
