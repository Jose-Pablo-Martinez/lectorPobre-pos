/**
 * @file migrationRunner.ts
 * @description Ejecutor incremental (*forward-only*) de migraciones SQLite 3FN controlado
 * por `PRAGMA user_version`, con separador seguro de sentencias que respeta triggers `BEGIN...END;`.
 * @satisfies RNF-03, RNF-07
 */
import { AppError } from '@/core/domain';
import type { IDatabaseAdapter } from '@/core/ports';
import { type DatabaseMigration, INITIAL_MIGRATIONS } from './migrations';

function endsWithSqlEndKeyword(trimmed: string): boolean {
  const upper = trimmed.toUpperCase();
  if (!upper.endsWith('END')) {
    return false;
  }
  const prevChar = upper.at(-4);
  return prevChar === undefined || prevChar <= ' ';
}

function isIncompleteTriggerStatement(trimmed: string): boolean {
  const upper = trimmed.toUpperCase();
  return upper.startsWith('CREATE TRIGGER') && !endsWithSqlEndKeyword(trimmed);
}

function skipLineComment(sql: string, startIndex: number): number {
  let cursor = startIndex;
  while (cursor < sql.length && sql[cursor] !== '\n') {
    cursor += 1;
  }
  return cursor;
}

function tryFlushStatement(current: string, statements: string[]): string | null {
  const trimmed = current.trim();
  if (trimmed.length === 0) {
    return '';
  }
  if (isIncompleteTriggerStatement(trimmed)) {
    return null;
  }
  statements.push(trimmed);
  return '';
}

/**
 * Divide un script SQLite en sentencias ejecutables preservando bloques `CREATE TRIGGER ... BEGIN ... END;`
 * y omitiendo comentarios `--` fuera de literales de texto sin usar regexes con backtracking (`S5852`).
 *
 * @param sql - Contenido crudo del archivo `.sql` de migración.
 * @returns Arreglo ordenado de sentencias SQL individuales listas para `execute()`.
 * @satisfies RNF-05, RNF-07
 */
export function splitSqlStatements(sql: string): readonly string[] {
  const statements: string[] = [];
  let current = '';
  let inSingleQuote = false;

  let index = 0;
  while (index < sql.length) {
    const char = sql[index]!;
    if (!inSingleQuote && char === '-' && sql[index + 1] === '-') {
      index = skipLineComment(sql, index) + 1;
      continue;
    }
    if (char === "'") {
      inSingleQuote = !inSingleQuote;
    }
    if (!inSingleQuote && char === ';') {
      const nextBuffer = tryFlushStatement(current, statements);
      if (nextBuffer !== null) {
        current = nextBuffer;
        index += 1;
        continue;
      }
    }
    current += char;
    index += 1;
  }

  const tail = current.trim();
  if (tail.length > 0) {
    statements.push(tail);
  }
  return statements;
}

function shouldExecuteInMigrationTransaction(statement: string): boolean {
  const upper = statement.trim().toUpperCase();
  return !upper.startsWith('PRAGMA USER_VERSION') && !upper.startsWith('PRAGMA FOREIGN_KEYS');
}

/**
 * Aplica los pragmas operativos estándar de SQLite (`foreign_keys`, `WAL`, `NORMAL`, `busy_timeout`).
 * En bases nuevas (`user_version === 0`), `auto_vacuum = INCREMENTAL` debe ejecutarse en `open()`
 * antes de `WAL` y fuera de transacción.
 *
 * @param db - Adaptador SQLite ya abierto.
 * @satisfies RNF-03, RNF-07
 */
export async function ensureDatabasePragmas(db: IDatabaseAdapter): Promise<void> {
  await db.execute('PRAGMA foreign_keys = ON');
  await db.execute('PRAGMA journal_mode = WAL');
  await db.execute('PRAGMA synchronous = NORMAL');
  await db.execute('PRAGMA busy_timeout = 5000');
}

async function verifyForeignKeysAfterMigration(
  db: IDatabaseAdapter,
  migrationName: string,
): Promise<void> {
  await db.execute('PRAGMA foreign_keys = ON');
  const fkViolations = await db.query('PRAGMA foreign_key_check');
  if (fkViolations.length > 0) {
    throw new AppError(
      'MIGRATION_FAILED',
      `La migración "${migrationName}" dejó referencias foráneas inválidas.`,
    );
  }
}

async function applySingleMigration(
  db: IDatabaseAdapter,
  migration: DatabaseMigration,
): Promise<void> {
  const statements = splitSqlStatements(migration.sql).filter(shouldExecuteInMigrationTransaction);
  try {
    if (migration.disableForeignKeys) {
      await db.execute('PRAGMA foreign_keys = OFF');
    }
    await db.runTransaction(async (tx) => {
      for (const statement of statements) {
        await tx.execute(statement);
      }
    });
    if (migration.disableForeignKeys) {
      await verifyForeignKeysAfterMigration(db, migration.name);
    }
    await db.setUserVersion(migration.version);
  } catch (error) {
    if (error instanceof AppError && error.code === 'MIGRATION_FAILED') {
      throw error;
    }
    throw new AppError(
      'MIGRATION_FAILED',
      `Fallo al aplicar la migración "${migration.name}" (v${migration.version}).`,
      error,
    );
  } finally {
    if (migration.disableForeignKeys) {
      await db.execute('PRAGMA foreign_keys = ON');
    }
  }
}

/**
 * Ejecuta en secuencia todas las migraciones pendientes según `PRAGMA user_version`,
 * conservando intactos los datos de versiones anteriores (`RNF-07`).
 *
 * @param db - Adaptador SQLite abierto.
 * @param migrations - Lista versionada de migraciones (por defecto `INITIAL_MIGRATIONS`).
 * @returns Versión final alcanzada en `PRAGMA user_version`.
 * @throws {AppError} `MIGRATION_FAILED` si alguna sentencia SQL o actualización de versión falla.
 * @satisfies RNF-03, RNF-07
 */
export async function runDatabaseMigrations(
  db: IDatabaseAdapter,
  migrations: readonly DatabaseMigration[] = INITIAL_MIGRATIONS,
): Promise<number> {
  await ensureDatabasePragmas(db);
  let currentVersion = await db.getUserVersion();
  const pending = migrations
    .filter((migration) => migration.version > currentVersion)
    .toSorted((left, right) => left.version - right.version);

  for (const migration of pending) {
    await applySingleMigration(db, migration);
    currentVersion = migration.version;
  }

  return currentVersion;
}
