import { randomBytes, scrypt as scryptCallback, timingSafeEqual, createHash } from 'node:crypto';
import { promisify } from 'node:util';
import type { DB } from './db.js';
import type { User, Row } from '../shared/types.js';
const scrypt = promisify(scryptCallback);
export class AppError extends Error {
  constructor(
    public statusCode: number,
    message: string,
  ) {
    super(message);
  }
}
export function assert(condition: unknown, message: string, statusCode = 400): asserts condition {
  if (!condition) throw new AppError(statusCode, message);
}
export async function hashPassword(password: string) {
  const salt = randomBytes(16).toString('hex');
  const hash = (await scrypt(password, salt, 64)) as Buffer;
  return `${salt}:${hash.toString('hex')}`;
}
export async function checkPassword(password: string, encoded: string) {
  const [salt, stored] = encoded.split(':');
  const actual = (await scrypt(password, salt, 64)) as Buffer;
  const expected = Buffer.from(stored ?? '', 'hex');
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}
export const digest = (token: string) => createHash('sha256').update(token).digest('hex');
export const token = () => randomBytes(32).toString('hex');
export function principal(user: User) {
  assert(user.role === 'PRINCIPAL', 'This action is available to the Principal only.', 403);
}
export async function audit(
  db: DB,
  user: User | null,
  action: string,
  entity: string,
  id: string,
  before: unknown = null,
  after: unknown = null,
) {
  await db.query(
    'INSERT INTO audit_logs(actor_id,action,entity_type,entity_id,before_data,after_data) VALUES($1,$2,$3,$4,$5,$6)',
    [
      user?.id ?? null,
      action,
      entity,
      id,
      before == null ? null : JSON.stringify(before),
      after == null ? null : JSON.stringify(after),
    ],
  );
}
export async function currentUser(db: DB, tokenHash: string) {
  const [u] = await db.query<User & { csrf_token: string }>(
    `SELECT u.id,u.email,u.name,u.role,u.active,u.must_change_password,t.id AS teacher_id,s.id AS student_id,se.csrf_token FROM sessions se JOIN users u ON u.id=se.user_id LEFT JOIN teachers t ON t.user_id=u.id LEFT JOIN students s ON s.user_id=u.id WHERE se.token_hash=$1 AND se.expires_at>now() AND u.active=true`,
    [tokenHash],
  );
  return u;
}
export async function academicAccess(
  db: DB,
  user: User,
  year: string,
  cls: string,
  section: string,
  subject?: string,
) {
  if (user.role === 'PRINCIPAL') return;
  assert(user.role === 'TEACHER' && user.teacher_id, 'Teacher access required.', 403);
  const rows = await db.query(
    `SELECT a.id FROM teacher_assignments a JOIN teachers t ON t.id=a.teacher_id WHERE a.teacher_id=$1 AND a.year_id=$2 AND a.class_id=$3 AND a.section_id=$4 AND a.active=true AND t.active=true ${subject ? 'AND a.subject_id=$5' : ''}`,
    [user.teacher_id, year, cls, section, ...(subject ? [subject] : [])],
  );
  assert(rows.length, 'You are not assigned to this class or subject.', 403);
}
export async function openYear(db: DB, year: string) {
  const [y] = await db.query('SELECT * FROM academic_years WHERE id=$1', [year]);
  assert(y, 'Academic year not found.', 404);
  assert(y.status === 'open', 'This academic year is closed. Reopen it before making changes.');
  return y;
}
export async function studentAccess(db: DB, user: User, studentId: string) {
  if (user.role === 'PRINCIPAL') return;
  if (user.role === 'STUDENT') {
    assert(user.student_id === studentId, 'You can view only your own records.', 403);
    return;
  }
  const r = await db.query(
    `SELECT e.id FROM enrollments e JOIN teacher_assignments a ON a.year_id=e.year_id AND a.class_id=e.class_id AND a.section_id=e.section_id WHERE e.student_id=$1 AND a.teacher_id=$2 AND a.active=true`,
    [studentId, user.teacher_id],
  );
  assert(r.length, 'This student is outside your assigned classes.', 403);
}
export function scopeSql(
  user: User,
  alias: string,
  params: unknown[],
  options: { studentColumn?: string; teacherSubject?: string } = {},
) {
  if (user.role === 'PRINCIPAL') return 'true';
  if (user.role === 'STUDENT') {
    params.push(user.student_id);
    return `${alias}.${options.studentColumn ?? 'student_id'}=$${params.length}`;
  }
  params.push(user.teacher_id);
  return `EXISTS(SELECT 1 FROM teacher_assignments permission WHERE permission.teacher_id=$${params.length} AND permission.active=true AND permission.year_id=${alias}.year_id AND permission.class_id=${alias}.class_id AND permission.section_id=${alias}.section_id ${options.teacherSubject ? `AND permission.subject_id=${options.teacherSubject}` : ''})`;
}
export const safeUser = (u: Row) => ({
  id: u.id,
  name: u.name,
  email: u.email,
  role: u.role,
  active: u.active,
  must_change_password: u.must_change_password,
  student_id: u.student_id,
  teacher_id: u.teacher_id,
});
