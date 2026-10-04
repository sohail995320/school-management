import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { Context } from './app.js';
import { principal, assert, audit, hashPassword, studentAccess, scopeSql } from './security.js';
import {
  studentSchema,
  teacherSchema,
  enrollmentSchema,
  id,
  password,
  email,
} from './validation.js';
import {
  one,
  save,
  insert,
  update,
  page,
  filter,
  search,
  queryOf,
  pathId,
  isoDay,
} from './helpers.js';
import { openYear } from './security.js';
import type { DB } from './db.js';
async function checkEnrollment(db: DB, b: z.infer<typeof enrollmentSchema>) {
  const y = await openYear(db, b.year_id);
  const c = await one(db, 'classes', b.class_id),
    s = await one(db, 'sections', b.section_id);
  assert(
    c.active && s.active && s.class_id === c.id,
    'Choose an active class and matching section.',
  );
  assert(
    b.started_on >= isoDay(y.start_date) && b.started_on <= isoDay(y.end_date),
    'Enrollment date must fall within the academic year.',
  );
  const student = await one(db, 'students', b.student_id);
  assert(b.started_on >= isoDay(student.admission_date), 'Enrollment cannot precede admission.');
}
export function registerPeople(app: FastifyInstance, { db, write }: Context) {
  app.get('/api/students', async (req) => {
    const q = queryOf(req),
      p: unknown[] = [],
      w = ['true'];
    const enrollmentScope = scopeSql(req.user, 'e', p);
    if (req.user.role !== 'PRINCIPAL')
      w.push(`EXISTS(SELECT 1 FROM enrollments e WHERE e.student_id=s.id AND ${enrollmentScope})`);
    filter(w, p, q, { status: 's.status' });
    search(w, p, q, ['s.name', 's.admission_no']);
    const ew: string[] = [];
    filter(ew, p, q, { year_id: 'e.year_id', class_id: 'e.class_id', section_id: 'e.section_id' });
    if (ew.length)
      w.push(`EXISTS(SELECT 1 FROM enrollments e WHERE e.student_id=s.id AND ${ew.join(' AND ')})`);
    const fields = req.user.role === 'TEACHER' ? 's.id,s.name,s.admission_no,s.status' : 's.*';
    return page(
      db,
      `${fields},ce.class_name,ce.section_name,ce.year_name`,
      `FROM students s LEFT JOIN LATERAL(SELECT c.name AS class_name,se.name AS section_name,y.name AS year_name FROM enrollments e JOIN classes c ON c.id=e.class_id JOIN sections se ON se.id=e.section_id JOIN academic_years y ON y.id=e.year_id WHERE e.student_id=s.id ORDER BY (e.year_id=(SELECT current_year_id FROM school_settings WHERE id=1)) DESC NULLS LAST,e.started_on DESC LIMIT 1) ce ON true`,
      w.join(' AND '),
      p,
      q,
      's.name,s.id',
    );
  });
  app.get('/api/students/:id', async (req) => {
    const sid = id.parse(pathId(req));
    await studentAccess(db, req.user, sid);
    const s = await one(db, 'students', sid);
    const p: unknown[] = [sid];
    const scope = scopeSql(req.user, 'e', p);
    const history = await db.query(
      `SELECT e.*,c.name AS class_name,se.name AS section_name,y.name AS year_name FROM enrollments e JOIN classes c ON c.id=e.class_id JOIN sections se ON se.id=e.section_id JOIN academic_years y ON y.id=e.year_id WHERE e.student_id=$1 AND ${scope} ORDER BY e.started_on DESC`,
      p,
    );
    return {
      student:
        req.user.role === 'TEACHER'
          ? { id: s.id, name: s.name, admission_no: s.admission_no, status: s.status }
          : s,
      history,
    };
  });
  app.post('/api/students', async (req) =>
    write(req, async (tx, u) => {
      principal(u);
      const b = studentSchema.parse(req.body);
      const body = req.body as Record<string, unknown>;
      assert(
        b.status !== 'active' || !!body.enrollment,
        'Provide an enrollment when activating a new admission.',
      );
      const dup = await tx.query(
        'SELECT id FROM students WHERE lower(trim(name))=lower(trim($1)) AND dob=$2',
        [b.name, b.dob],
      );
      assert(
        !dup.length,
        'A student with the same name and birth date already exists. Check the student register.',
        409,
      );
      const s = await save(tx, u, 'students', b);
      if (body.enrollment) {
        const e = enrollmentSchema.parse({ ...(body.enrollment as object), student_id: s.id });
        await checkEnrollment(tx, e);
        await save(tx, u, 'enrollments', e);
        if (b.status === 'pending') await update(tx, 'students', s.id, { status: 'active' });
      }
      return one(tx, 'students', s.id);
    }),
  );
  app.put('/api/students/:id', async (req) =>
    write(req, async (tx, u) => {
      principal(u);
      const b = studentSchema.parse(req.body),
        sid = id.parse(pathId(req)),
        old = await one(tx, 'students', sid);
      const [earliest] = await tx.query(
        'SELECT min(started_on)::text AS start FROM enrollments WHERE student_id=$1',
        [sid],
      );
      assert(
        !earliest?.start || b.admission_date <= earliest.start,
        'Admission date cannot be later than existing enrollment.',
      );
      if (b.status === 'active' && old.status !== 'active') {
        const [enrolled] = await tx.query(
          'SELECT id FROM enrollments WHERE student_id=$1 LIMIT 1',
          [sid],
        );
        assert(enrolled, 'Enroll the student before activation.');
      }
      const r = await save(tx, u, 'students', b, sid);
      if (old.user_id) {
        await tx.query('UPDATE users SET name=$1 WHERE id=$2', [b.name, old.user_id]);
        if (b.status !== old.status)
          await tx.query('UPDATE users SET active=$1 WHERE id=$2', [
            b.status === 'active',
            old.user_id,
          ]);
        if (b.status !== 'active')
          await tx.query('DELETE FROM sessions WHERE user_id=$1', [old.user_id]);
      }
      return r;
    }),
  );
  app.post('/api/enrollments', async (req) =>
    write(req, async (tx, u) => {
      principal(u);
      const b = enrollmentSchema.parse(req.body);
      await checkEnrollment(tx, b);
      const r = await save(tx, u, 'enrollments', b);
      await tx.query("UPDATE students SET status='active' WHERE id=$1", [b.student_id]);
      return r;
    }),
  );
  app.post('/api/enrollments/:id/progress', async (req) =>
    write(req, async (tx, u) => {
      principal(u);
      const b = z
        .object({
          outcome: z.enum(['promoted', 'repeated', 'transferred', 'left', 'inactive']),
          ended_on: z.iso.date(),
          year_id: id.optional(),
          class_id: id.optional(),
          section_id: id.optional(),
          started_on: z.iso.date().optional(),
        })
        .parse(req.body);
      const old = await one(tx, 'enrollments', id.parse(pathId(req)));
      assert(
        old.outcome === 'active' && !old.ended_on,
        'This enrollment has already been processed.',
        409,
      );
      const previousYear = await one(tx, 'academic_years', old.year_id);
      assert(
        b.ended_on >= isoDay(old.started_on) && b.ended_on <= isoDay(previousYear.end_date),
        'Exit date must fall within the enrollment and academic year.',
      );
      const [latest] = await tx.query(
        `SELECT greatest((SELECT max(date) FROM attendance WHERE enrollment_id=$1),(SELECT max(es.exam_date) FROM marks m JOIN exam_subjects es ON es.id=m.exam_subject_id WHERE m.enrollment_id=$1))::text AS date`,
        [old.id],
      );
      assert(
        !latest?.date || b.ended_on >= latest.date,
        'Exit date cannot precede existing attendance or examination marks.',
      );
      const before = await one(tx, 'students', old.student_id);
      if (['left', 'inactive'].includes(b.outcome)) {
        await update(tx, 'enrollments', old.id, { outcome: b.outcome, ended_on: b.ended_on });
        await update(tx, 'students', old.student_id, { status: b.outcome });
        if (before.user_id) {
          await tx.query('UPDATE users SET active=false WHERE id=$1', [before.user_id]);
          await tx.query('DELETE FROM sessions WHERE user_id=$1', [before.user_id]);
        }
        await audit(tx, u, b.outcome, 'enrollments', old.id, old, b);
        return { ok: true };
      }
      assert(before.status === 'active', 'Reactivate the student before promotion or transfer.');
      const target = enrollmentSchema.parse({ ...b, student_id: old.student_id });
      assert(
        target.started_on > b.ended_on,
        'New enrollment must start after the previous enrollment ends.',
      );
      assert(
        b.outcome === 'transferred'
          ? target.year_id === old.year_id
          : target.year_id !== old.year_id,
        'Transfers stay within a year. Promotions and repeats require a new academic year.',
      );
      if (b.outcome === 'repeated')
        assert(target.class_id === old.class_id, 'Repeat must use the same class.');
      await checkEnrollment(tx, target);
      await update(tx, 'enrollments', old.id, { ended_on: b.ended_on, outcome: b.outcome });
      const r = await insert(tx, 'enrollments', { ...target, source_id: old.id });
      await audit(tx, u, b.outcome, 'enrollments', old.id, old, { ...b, new_enrollment_id: r.id });
      return r;
    }),
  );
  app.get('/api/teachers', async (req) => {
    const q = queryOf(req),
      p: unknown[] = [],
      w = ['true'];
    assert(req.user.role !== 'STUDENT', 'This information is restricted.', 403);
    if (req.user.role === 'TEACHER') {
      p.push(req.user.teacher_id);
      w.push('t.id=$1');
    }
    search(w, p, q, ['t.name', 't.employee_no']);
    filter(w, p, q, { active: 't.active' });
    return page(db, 't.*', 'FROM teachers t', w.join(' AND '), p, q, 't.name');
  });
  app.post('/api/teachers', async (req) =>
    write(req, async (tx, u) => {
      principal(u);
      return save(tx, u, 'teachers', teacherSchema.parse(req.body));
    }),
  );
  app.put('/api/teachers/:id', async (req) =>
    write(req, async (tx, u) => {
      principal(u);
      const b = teacherSchema.parse(req.body),
        tid = id.parse(pathId(req)),
        old = await one(tx, 'teachers', tid);
      const r = await save(tx, u, 'teachers', b, tid);
      if (!b.active && old.active) {
        await tx.query('UPDATE teacher_assignments SET active=false WHERE teacher_id=$1', [tid]);
        await audit(tx, u, 'teaching_assignments_deactivated', 'teachers', tid);
      }
      if (old.user_id) {
        await tx.query('UPDATE users SET name=$1 WHERE id=$2', [b.name, old.user_id]);
        if (b.active !== old.active)
          await tx.query('UPDATE users SET active=$1 WHERE id=$2', [b.active, old.user_id]);
        if (!b.active) await tx.query('DELETE FROM sessions WHERE user_id=$1', [old.user_id]);
      }
      return r;
    }),
  );
  app.get('/api/users', async (req) => {
    principal(req.user);
    const q = queryOf(req),
      p: unknown[] = [],
      w = ['true'];
    search(w, p, q, ['u.name', 'u.email']);
    filter(w, p, q, { role: 'u.role', active: 'u.active' });
    return page(
      db,
      'u.id,u.name,u.email,u.role,u.active,u.must_change_password,u.created_at',
      'FROM users u',
      w.join(' AND '),
      p,
      q,
      'u.name',
    );
  });
  app.post('/api/users', async (req) =>
    write(req, async (tx, u) => {
      principal(u);
      const b = z
        .object({ role: z.enum(['TEACHER', 'STUDENT']), entity_id: id, email, password })
        .parse(req.body);
      const table = b.role === 'TEACHER' ? 'teachers' : 'students',
        entity = await one(tx, table, b.entity_id);
      assert(!entity.user_id, 'This person already has an account.');
      assert(
        b.role === 'TEACHER' ? entity.active : entity.status === 'active',
        'Activate the person before creating an account.',
      );
      const account = await insert(tx, 'users', {
        name: entity.name,
        email: b.email,
        role: b.role,
        password_hash: await hashPassword(b.password),
      });
      await update(tx, table, entity.id, { user_id: account.id });
      await audit(tx, u, 'account_created', 'users', account.id, null, {
        email: b.email,
        role: b.role,
        person: entity.name,
      });
      return { id: account.id, email: account.email };
    }),
  );
  app.post('/api/users/:id/status', async (req) =>
    write(req, async (tx, u) => {
      principal(u);
      const uid = id.parse(pathId(req));
      const b = z.object({ active: z.boolean() }).parse(req.body);
      assert(uid !== u.id, 'You cannot deactivate your own account.');
      const account = await one(tx, 'users', uid);
      assert(
        account.role !== 'PRINCIPAL',
        'Principal accounts are managed through the secure setup process.',
      );
      if (b.active) {
        const [person] = await tx.query(
          `SELECT * FROM ${account.role === 'TEACHER' ? 'teachers' : 'students'} WHERE user_id=$1`,
          [uid],
        );
        assert(
          person && (account.role === 'TEACHER' ? person.active : person.status === 'active'),
          'Activate the teacher or student record first.',
        );
      }
      await update(tx, 'users', uid, b);
      if (!b.active) await tx.query('DELETE FROM sessions WHERE user_id=$1', [uid]);
      await audit(tx, u, 'account_status', 'users', uid, { active: account.active }, b);
      return { ok: true };
    }),
  );
  app.post('/api/users/:id/password', async (req) =>
    write(req, async (tx, u) => {
      principal(u);
      const uid = id.parse(pathId(req));
      const b = z.object({ password }).parse(req.body);
      const account = await one(tx, 'users', uid);
      assert(account.role !== 'PRINCIPAL', 'Use Change password for your Principal account.');
      await update(tx, 'users', uid, {
        password_hash: await hashPassword(b.password),
        must_change_password: true,
      });
      await tx.query('DELETE FROM sessions WHERE user_id=$1', [uid]);
      await audit(tx, u, 'password_reset', 'users', uid);
      return { ok: true };
    }),
  );
}
