import 'dotenv/config';

import pg from 'pg';
import { readFile, readdir, mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import type { Row } from '../shared/types.js';
// A SQL DATE is a calendar date, not a local-time instant that should shift with the host timezone.
pg.types.setTypeParser(1082, (value) => value);
function normalizedRows(result: { rows: Row[]; fields: { name: string; dataTypeID: number }[] }) {
  const dates = result.fields.filter((f) => f.dataTypeID === 1082).map((f) => f.name);
  for (const row of result.rows)
    for (const key of dates)
      if (row[key] != null)
        row[key] =
          row[key] instanceof Date
            ? row[key].toISOString().slice(0, 10)
            : String(row[key]).slice(0, 10);
  return result.rows;
}
export interface DB {
  query<T = Row>(sql: string, params?: unknown[]): Promise<T[]>;
  transaction<T>(fn: (tx: DB) => Promise<T>): Promise<T>;
  close(): Promise<void>;
}
export async function connectDatabase(
  options: { memory?: boolean; url?: string } = {},
): Promise<DB> {
  const url = options.url ?? process.env.DATABASE_URL;
  if (url && !options.memory) {
    const pool = new pg.Pool({
      connectionString: url,
      max: 10,
      connectionTimeoutMillis: 10000,
      idleTimeoutMillis: 30000,
      ssl:
        process.env.DATABASE_SSL === 'true'
          ? {
              rejectUnauthorized: true,
              ...(process.env.DATABASE_CA_FILE
                ? { ca: await readFile(process.env.DATABASE_CA_FILE, 'utf8') }
                : {}),
            }
          : undefined,
    });
    const wrap = (client: pg.Pool | pg.PoolClient): DB => ({
      query: async <T = Row>(sql: string, params: unknown[] = []) =>
        normalizedRows(await client.query(sql, params)) as T[],
      transaction: async (fn) => {
        const c = await pool.connect();
        try {
          await c.query('BEGIN');
          const result = await fn(wrap(c));
          await c.query('COMMIT');
          return result;
        } catch (e) {
          await c.query('ROLLBACK');
          throw e;
        } finally {
          c.release();
        }
      },
      close: () => pool.end(),
    });
    return wrap(pool);
  }
  if (process.env.NODE_ENV === 'production' && !options.memory)
    throw new Error('Production requires DATABASE_URL pointing to PostgreSQL.');
  const dir = options.memory ? undefined : resolve(process.env.LOCAL_DB_DIR || '.data/school');
  if (dir) await mkdir(dir, { recursive: true });
  const { PGlite } = await import('@electric-sql/pglite');
  const lite = new PGlite(dir);
  const wrap = (client: any): DB => ({
    query: async <T = Row>(sql: string, params: unknown[] = []) =>
      normalizedRows(await client.query(sql, params)) as T[],
    transaction: (fn) => lite.transaction((tx) => fn(wrap(tx))),
    close: () => lite.close(),
  });
  return wrap(lite);
}
export async function migrate(db: DB) {
  const [schema] = await db.query("SELECT to_regclass('schema_migrations') AS table_name");
  if (!schema.table_name)
    await db.query(
      'CREATE TABLE schema_migrations(version text PRIMARY KEY,applied_at timestamptz NOT NULL DEFAULT now())',
    );
  for (const filename of (await readdir(resolve('migrations')))
    .filter((f) => f.endsWith('.sql'))
    .sort()) {
    const version = filename.replace('.sql', '');
    if (
      (await db.query('SELECT version FROM schema_migrations WHERE version=$1', [version])).length
    )
      continue;
    const sql = await readFile(resolve('migrations', filename), 'utf8');
    // PostgreSQL accepts a SQL script through its simple-query protocol; PGlite exec does too.
    await db.transaction(async (tx) => {
      for (const statement of splitSql(sql)) await tx.query(statement);
    });
  }
}
export function splitSql(sql: string) {
  const out: string[] = [];
  let start = 0,
    quoted = false,
    dollar = false;
  for (let i = 0; i < sql.length; i++) {
    if (!quoted && sql.slice(i, i + 2) === '$$') {
      dollar = !dollar;
      i++;
      continue;
    }
    if (!dollar && sql[i] === "'") {
      if (quoted && sql[i + 1] === "'") {
        i++;
        continue;
      }
      quoted = !quoted;
    }
    if (sql[i] === ';' && !quoted && !dollar) {
      const part = sql.slice(start, i).trim();
      if (part) out.push(part);
      start = i + 1;
    }
  }
  const last = sql.slice(start).trim();
  if (last) out.push(last);
  return out;
}

