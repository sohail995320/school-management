import type { FastifyRequest } from 'fastify';
import type { DB } from './db.js';
import type { Row, User } from '../shared/types.js';
import { assert, audit } from './security.js';
export function queryOf(req: FastifyRequest) {
  return (req.query ?? {}) as Record<string, string>;
}
export function pathId(req: FastifyRequest) {
  return (req.params as Record<string, string>).id;
}
export async function one(db: DB, table: string, id: string) {
  const [r] = await db.query(`SELECT * FROM ${table} WHERE id=$1`, [id]);
  assert(r, 'Record not found.', 404);
  return r;
}
export async function insert(db: DB, table: string, data: Row) {
  const keys = Object.keys(data);
  const [r] = await db.query(
    `INSERT INTO ${table}(${keys.join(',')}) VALUES(${keys.map((_, i) => `$${i + 1}`).join(',')}) RETURNING *`,
    Object.values(data),
  );
  return r;
}
export async function update(db: DB, table: string, id: string, data: Row) {
  const keys = Object.keys(data);
  const [r] = await db.query(
    `UPDATE ${table} SET ${keys.map((k, i) => `${k}=$${i + 2}`).join(',')} WHERE id=$1 RETURNING *`,
    [id, ...Object.values(data)],
  );
  assert(r, 'Record not found.', 404);
  return r;
}
export async function save(db: DB, user: User, table: string, data: Row, id?: string) {
  const before = id ? await one(db, table, id) : null;
  const result = id ? await update(db, table, id, data) : await insert(db, table, data);
  await audit(db, user, id ? 'update' : 'create', table, result.id, before, result);
  return result;
}
export async function page(
  db: DB,
  select: string,
  from: string,
  where: string,
  params: unknown[],
  q: Record<string, string>,
  order: string,
) {
  const page = Math.max(1, Math.min(100000, Number(q.page) || 1));
  const pageSize = Math.max(1, Math.min(100, Number(q.pageSize) || 25));
  const [{ count }] = await db.query(
    `SELECT count(*)::int AS count ${from} WHERE ${where}`,
    params,
  );
  const items = await db.query(
    `SELECT ${select} ${from} WHERE ${where} ORDER BY ${order} LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
    [...params, pageSize, (page - 1) * pageSize],
  );
  return { items, total: Number(count), page, pageSize };
}
export function filter(
  where: string[],
  params: unknown[],
  q: Record<string, string>,
  keys: Record<string, string>,
) {
  for (const [key, col] of Object.entries(keys))
    if (q[key]) {
      params.push(q[key]);
      where.push(`${col}=$${params.length}`);
    }
}
export function search(
  where: string[],
  params: unknown[],
  q: Record<string, string>,
  cols: string[],
) {
  if (q.search) {
    params.push(`%${q.search.slice(0, 150).replace(/[\\%_]/g, '\\$&')}%`);
    where.push(`(${cols.map((c) => `${c} ILIKE $${params.length}`).join(' OR ')})`);
  }
}
export const isoDay = (v: unknown) =>
  v instanceof Date ? v.toISOString().slice(0, 10) : String(v).slice(0, 10);
export async function today(db: DB) {
  const [r] = await db.query(
    "SELECT to_char(now() AT TIME ZONE timezone,'YYYY-MM-DD') AS date FROM school_settings WHERE id=1",
  );
  return r.date as string;
}
