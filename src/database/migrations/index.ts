/**
 * @file index.ts
 * @description Registro ordenado de migraciones SQLite 3FN *forward-only* para `lectorpobre-pos`.
 * @satisfies RNF-03, RNF-07
 */
import initialSchemaSql from './001_initial_schema.sql?raw';
import sessionTypesAndSeqSql from './002_session_types_and_ticket_seq.sql?raw';

/** Descriptor inmutable de una migración versionada mediante `PRAGMA user_version`. */
export interface DatabaseMigration {
  readonly version: number;
  readonly name: string;
  readonly sql: string;
  readonly disableForeignKeys?: boolean;
}

/** Catálogo ordenado de migraciones (`v1` esquema base 3FN, `v2` eventos y consecutivo por sesión). */
export const INITIAL_MIGRATIONS: readonly DatabaseMigration[] = [
  {
    version: 1,
    name: '001_initial_schema',
    sql: initialSchemaSql,
  },
  {
    version: 2,
    name: '002_session_types_and_ticket_seq',
    sql: sessionTypesAndSeqSql,
    disableForeignKeys: true,
  },
];
