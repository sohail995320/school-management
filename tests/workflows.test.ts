import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { connectDatabase, migrate, type DB } from '../server/db';
import { buildApp } from '../server/app';
import { insert } from '../server/helpers';
import { attendanceSummary, moneyToCents, gradeFor } from '../shared/types';
import { csvText } from '../server/views';
import { seedFixture, login, client, testPassword, testOrigin, shiftDate } from './helpers';
process.env.APP_ORIGIN = testOrigin;
process.env.NODE_ENV = 'test';
let db: DB, app: Awaited<ReturnType<typeof buildApp>>, f: Awaited<ReturnType<typeof seedFixture>>;
let exam: any, es: any, fee: any, payment: any, result: any;
before(async () => {
  db = await connectDatabase({
    memory: !process.env.TEST_DATABASE_URL,
    url: process.env.TEST_DATABASE_URL,
  });
  await migrate(db);
  app = await buildApp(db, { testing: true });
  f = await seedFixture(db, app);
});
after(async () => {
  await app?.close();
  await db?.close();
});
test('authentication: valid login persists a secure server session', async () => {
  const headers = await login(app, 'principal@school.test');
  const me = await client(app, headers)('GET', 'auth/me');
  assert.equal(me.user.role, 'PRINCIPAL');
  assert.equal(me.user.password_hash, undefined);
  const sessions = await db.query('SELECT * FROM sessions');
  assert(sessions.every((s) => s.token_hash.length === 64 && s.token_hash !== headers.cookie));
});
test('authentication: wrong credentials, anonymous routes and untrusted origin are rejected', async () => {
  let r = await app.inject({
    method: 'POST',
    url: '/api/auth/login',
    headers: { origin: testOrigin, 'content-type': 'application/json' },
    payload: { email: 'principal@school.test', password: 'incorrect' },
  });
  assert.equal(r.statusCode, 401);
  r = await app.inject({ url: '/api/students' });
  assert.equal(r.statusCode, 401);
  r = await app.inject({
    method: 'POST',
    url: '/api/auth/login',
    headers: { origin: 'https://attacker.invalid', 'content-type': 'application/json' },
    payload: { email: 'principal@school.test', password: testPassword },
  });
  assert.equal(r.statusCode, 403);
});
test('authentication: missing CSRF token is rejected', async () => {
  const r = await app.inject({
    method: 'POST',
    url: '/api/classes',
    headers: { cookie: f.pHeaders.cookie, origin: testOrigin, 'content-type': 'application/json' },
    payload: { name: 'Bypass' },
  });
  assert.equal(r.statusCode, 403);
});
test('permissions: students and teachers cannot call Principal endpoints', async () => {
  await f.s('POST', 'classes', { name: 'Forbidden' }, 403);
  await f.t('POST', 'students', { name: 'Forbidden' }, 403);
  await f.t('GET', 'users', undefined, 403);
  await f.s('GET', 'audit', undefined, 403);
  await f.t('GET', 'fees', undefined, 403);
  await f.s('GET', 'reports/payments', undefined, 403);
});
test('privacy: student lists, profiles and histories are scoped to self', async () => {
  const list = await f.s('GET', 'students');
  assert.equal(list.total, 1);
  assert.equal(list.items[0].id, f.students[0].id);
  await f.s('GET', `students/${f.students[1].id}`, undefined, 403);
  const forged = await f.s('GET', `students?search=${encodeURIComponent(f.students[1].name)}`);
  assert.equal(forged.total, 0);
});
test('privacy: teacher roster is assigned-only and excludes private contacts', async () => {
  const list = await f.t('GET', 'students');
  assert.equal(list.total, 2);
  assert(
    list.items.every(
      (s: any) => s.phone === undefined && s.address === undefined && s.dob === undefined,
    ),
  );
  await f.t('GET', `students/${f.students[2].id}`, undefined, 403);
});
test('student management: unique admission, duplicate identity, edit and search', async () => {
  const original = f.students[0];
  await f.p(
    'POST',
    'students',
    { ...original, status: 'pending', name: 'Duplicate Number', dob: `${f.year - 11}-01-01` },
    409,
  );
  await f.p(
    'POST',
    'students',
    { ...original, status: 'pending', admission_no: 'NEW-NUMBER' },
    409,
  );
  const edited = await f.p('PUT', `students/${original.id}`, { ...original, phone: '03001234567' });
  assert.equal(edited.phone, '03001234567');
  const found = await f.p('GET', 'students?search=ADM-001');
  assert.equal(found.total, 1);
  assert.equal(found.items[0].name, original.name);
});
test('enrollment: mismatched section and duplicate enrollment are rejected atomically', async () => {
  await f.p(
    'POST',
    'enrollments',
    {
      student_id: f.students[0].id,
      year_id: f.academic.id,
      class_id: f.cls.id,
      section_id: f.otherSection.id,
      started_on: f.first,
    },
    400,
  );
  await f.p(
    'POST',
    'enrollments',
    {
      student_id: f.students[0].id,
      year_id: f.academic.id,
      class_id: f.cls.id,
      section_id: f.section.id,
      started_on: f.first,
    },
    409,
  );
  const e = await db.query('SELECT * FROM enrollments WHERE student_id=$1', [f.students[0].id]);
  assert.equal(e.length, 1);
});
test('attendance: bulk create, existing values, update and stale-write rejection', async () => {
  const query = `year_id=${f.academic.id}&class_id=${f.cls.id}&section_id=${f.section.id}&date=${f.day}`;
  const roster = await f.t('GET', 'attendance/roster?' + query);
  assert.equal(roster.items.length, 2);
  const body = {
    year_id: f.academic.id,
    class_id: f.cls.id,
    section_id: f.section.id,
    date: f.day,
    records: roster.items.map((r: any, i: number) => ({
      enrollment_id: r.enrollment_id,
      status: i ? 'Absent' : 'Present',
      version: null,
    })),
  };
  await f.t('POST', 'attendance', body);
  await f.t('POST', 'attendance', body, 409);
  const saved = await f.t('GET', 'attendance/roster?' + query);
  assert.equal(saved.items[0].version, 1);
  await f.t('POST', 'attendance', {
    ...body,
    records: saved.items.map((r: any) => ({
      enrollment_id: r.enrollment_id,
      status: 'Late',
      version: r.version,
    })),
  });
  const rows = await db.query('SELECT * FROM attendance WHERE date=$1', [f.day]);
  assert.equal(rows.length, 2);
  assert(rows.every((r) => r.status === 'Late' && r.version === 2));
});
test('attendance: unassigned teacher, future date and old teacher edits rejected', async () => {
  await f.ot(
    'GET',
    `attendance/roster?year_id=${f.academic.id}&class_id=${f.cls.id}&section_id=${f.section.id}&date=${f.day}`,
    undefined,
    403,
  );
  const en = f.enrollments.find((e: any) => e.student_id === f.students[0].id)!;
  const body = {
    year_id: f.academic.id,
    class_id: f.cls.id,
    section_id: f.section.id,
    date: shiftDate(f.day, 1),
    records: [{ enrollment_id: en.id, status: 'Present', version: null }],
  };
  await f.t('POST', 'attendance', body, 400);
  const old = shiftDate(f.day, -10);
  if (old >= f.first) await f.t('POST', 'attendance', { ...body, date: old }, 403);
});
test('attendance: invalid student rolls back the whole bulk operation', async () => {
  const own = f.enrollments.find((e: any) => e.student_id === f.students[0].id)!,
    other = f.enrollments.find((e: any) => e.student_id === f.students[2].id)!;
  const day = shiftDate(f.day, -1);
  if (day < f.first) return;
  await f.p(
    'POST',
    'attendance',
    {
      year_id: f.academic.id,
      class_id: f.cls.id,
      section_id: f.section.id,
      date: day,
      records: [
        { enrollment_id: own.id, status: 'Present', version: null },
        { enrollment_id: other.id, status: 'Present', version: null },
      ],
    },
    400,
  );
  const rows = await db.query('SELECT * FROM attendance WHERE date=$1', [day]);
  assert.equal(rows.length, 0);
});
test('timetable: overlap detection includes class and teacher conflicts', async () => {
  await f.p('POST', 'timetable', {
    assignment_id: f.ta.id,
    day: 1,
    period: '1',
    start_time: '08:00',
    end_time: '08:40',
  });
  await f.p(
    'POST',
    'timetable',
    { assignment_id: f.ta.id, day: 1, period: '2', start_time: '08:30', end_time: '09:10' },
    409,
  );
  await f.p('POST', 'timetable', {
    assignment_id: f.ta.id,
    day: 1,
    period: '2',
    start_time: '08:40',
    end_time: '09:20',
  });
  const rows = await f.t('GET', 'timetable');
  assert.equal(rows.total, 2);
  const other = await f.ot('GET', 'timetable');
  assert.equal(other.total, 0);
});
test('examinations: create a scheduled exam and reject invalid grading thresholds', async () => {
  await f.p(
    'POST',
    'examinations',
    {
      name: 'Invalid',
      year_id: f.academic.id,
      class_id: f.cls.id,
      grade_rules: [
        { min: 60, grade: 'A' },
        { min: 60, grade: 'B' },
      ],
    },
    400,
  );
  exam = await f.p('POST', 'examinations', {
    name: 'Midterm',
    year_id: f.academic.id,
    class_id: f.cls.id,
    grade_rules: [
      { min: 80, grade: 'A' },
      { min: 40, grade: 'Pass' },
      { min: 0, grade: 'F' },
    ],
  });
  es = await f.p('POST', 'exam-subjects', {
    exam_id: exam.id,
    subject_id: f.subject.id,
    exam_date: f.day,
    max_marks: 100,
    pass_marks: 40,
  });
  await f.p('POST', `examinations/${exam.id}/status`, { status: 'ready' }, 400);
});
test('marks: negative, over-maximum and unauthorized requests fail', async () => {
  const roster = await f.t(
    'GET',
    `marks/roster?exam_subject_id=${es.id}&section_id=${f.section.id}`,
  );
  const body = {
    exam_subject_id: es.id,
    section_id: f.section.id,
    records: [
      { enrollment_id: roster.items[0].enrollment_id, obtained: 101, absent: false, version: null },
    ],
  };
  await f.t('POST', 'marks', body, 400);
  await f.t('POST', 'marks', { ...body, records: [{ ...body.records[0], obtained: -1 }] }, 400);
  await f.ot('POST', 'marks', { ...body, records: [{ ...body.records[0], obtained: 80 }] }, 403);
  await f.s(
    'GET',
    `marks/roster?exam_subject_id=${es.id}&section_id=${f.section.id}`,
    undefined,
    403,
  );
});
test('marks: valid bulk entry, absent handling and optimistic concurrency', async () => {
  const roster = await f.t(
    'GET',
    `marks/roster?exam_subject_id=${es.id}&section_id=${f.section.id}`,
  );
  const body = {
    exam_subject_id: es.id,
    section_id: f.section.id,
    records: roster.items.map((r: any, i: number) => ({
      enrollment_id: r.enrollment_id,
      obtained: i ? 0 : 85,
      absent: !!i,
      version: null,
    })),
  };
  await f.t('POST', 'marks', body);
  await f.t('POST', 'marks', body, 409);
  const updated = await f.t(
    'GET',
    `marks/roster?exam_subject_id=${es.id}&section_id=${f.section.id}`,
  );
  assert.equal(updated.items[0].version, 1);
  assert(updated.items.some((r: any) => r.absent));
});
test('results: students cannot access drafts and teachers cannot publish', async () => {
  const exams = await f.s('GET', 'examinations');
  assert.equal(exams.total, 0);
  await f.s('GET', `examinations/${exam.id}/subjects`, undefined, 403);
  await f.t('POST', `examinations/${exam.id}/status`, { status: 'ready' }, 403);
  await f.p('POST', `examinations/${exam.id}/status`, { status: 'published' }, 400);
});
test('results: review locks marks; publish creates accurate private immutable report cards', async () => {
  await f.p('POST', `examinations/${exam.id}/status`, { status: 'ready' });
  const roster = await f.t(
    'GET',
    `marks/roster?exam_subject_id=${es.id}&section_id=${f.section.id}`,
  );
  await f.t(
    'POST',
    'marks',
    {
      exam_subject_id: es.id,
      section_id: f.section.id,
      records: [
        { enrollment_id: roster.items[0].enrollment_id, obtained: 90, absent: false, version: 1 },
      ],
    },
    400,
  );
  await f.p('POST', `examinations/${exam.id}/status`, { status: 'published' });
  const list = await f.s('GET', 'results');
  assert.equal(list.total, 1);
  result = await f.s('GET', `results/${list.items[0].id}`);
  assert.equal(result.data.percentage, 85);
  assert.equal(result.data.grade, 'A');
  assert.equal(result.data.passed, true);
  const all = await f.p('GET', 'results');
  const other = all.items.find((r: any) => r.student_id !== f.students[0].id);
  await f.s('GET', `results/${other.id}`, undefined, 403);
  await f.p('POST', `examinations/${exam.id}/status`, { status: 'draft' }, 400);
  await assert.rejects(() =>
    db.query('UPDATE result_snapshots SET data=$1 WHERE id=$2', [
      JSON.stringify({ tampered: true }),
      result.id,
    ]),
  );
});
test('fees: issue obligations with a concession and skip duplicate generation', async () => {
  fee = await f.p('POST', 'fee-structures', {
    name: 'Tuition',
    year_id: f.academic.id,
    class_id: f.cls.id,
    amount_cents: 100000,
  });
  const body = {
    structure_id: fee.id,
    period: 'October',
    due_date: f.day,
    concession_cents: 10000,
  };
  const first = await f.p('POST', 'fee-obligations', body);
  assert.equal(first.created, 2);
  const duplicate = await f.p('POST', 'fee-obligations', body);
  assert.equal(duplicate.skipped, 2);
  const mine = await f.s('GET', 'fees');
  assert.equal(mine.total, 1);
  assert.equal(mine.items[0].balance_cents, 90000);
  fee = { ...fee, obligation: mine.items[0] };
});
test('payments: partial payment updates balance and retry returns same receipt', async () => {
  const body = {
    obligation_id: fee.obligation.id,
    amount_cents: 30000,
    payment_date: f.day,
    method: 'Cash',
    idempotency_key: randomUUID(),
  };
  payment = await f.p('POST', 'payments', body);
  const repeated = await f.p('POST', 'payments', body);
  assert.equal(payment.id, repeated.id);
  assert.equal(payment.receipt_no, repeated.receipt_no);
  const mine = await f.s('GET', 'fees');
  assert.equal(mine.items[0].paid_cents, 30000);
  assert.equal(mine.items[0].balance_cents, 60000);
  assert.equal(mine.items[0].status, 'Partial');
  const receipt = await f.s('GET', `payments/${payment.id}`);
  assert.equal(receipt.receipt_data.balance_after_cents, 60000);
  await f.p('POST', 'payments', { ...body, amount_cents: 25000 }, 409);
});
test('payments: overpayment and parallel attempts cannot consume the same balance twice', async () => {
  await f.p(
    'POST',
    'payments',
    {
      obligation_id: fee.obligation.id,
      amount_cents: 60001,
      payment_date: f.day,
      method: 'Cash',
      idempotency_key: randomUUID(),
    },
    400,
  );
  const requests = [1, 2].map(() =>
    app.inject({
      method: 'POST',
      url: '/api/payments',
      headers: f.pHeaders,
      payload: {
        obligation_id: fee.obligation.id,
        amount_cents: 60000,
        payment_date: f.day,
        method: 'Cash',
        idempotency_key: randomUUID(),
      },
    }),
  );
  const outcomes = await Promise.all(requests);
  assert.deepEqual(outcomes.map((r) => r.statusCode).sort(), [200, 400]);
  const mine = await f.s('GET', 'fees');
  assert.equal(mine.items[0].balance_cents, 0);
  assert.equal(mine.items[0].status, 'Paid');
});
test('payment reversal: traceable, restores balance once, cannot be repeated', async () => {
  await f.p('POST', `payments/${payment.id}/reverse`, { reason: 'Incorrect payment entry' });
  await f.p('POST', `payments/${payment.id}/reverse`, { reason: 'Repeat' }, 409);
  const mine = await f.s('GET', 'fees');
  assert.equal(mine.items[0].balance_cents, 30000);
  const receipt = await f.s('GET', `payments/${payment.id}`);
  assert(receipt.reversed_at);
  assert.equal(receipt.reversal_reason, 'Incorrect payment entry');
  await assert.rejects(() => db.query('DELETE FROM payments WHERE id=$1', [payment.id]));
  await f.p(
    'POST',
    `fees/${fee.obligation.id}/concession`,
    { concession_cents: 50000, reason: 'Too much' },
    400,
  );
});
test('privacy: another student cannot retrieve a receipt or other student’s fees', async () => {
  const other = client(app, await login(app, 'otherstudent@school.test'));
  await other('GET', `payments/${payment.id}`, undefined, 403);
  const rows = await other('GET', `fees?student_id=${f.students[0].id}`);
  assert.equal(rows.total, 0);
});
test('homework and notices: assigned audiences only, scheduled notices are hidden', async () => {
  await f.t('POST', 'homework', {
    assignment_id: f.ta.id,
    title: 'Algebra review',
    description: 'Complete questions 1–5.',
    due_date: f.day,
  });
  await f.t(
    'POST',
    'homework',
    { assignment_id: f.ota.id, title: 'Outside scope', description: 'Invalid', due_date: f.day },
    403,
  );
  assert.equal((await f.s('GET', 'homework')).total, 1);
  await f.p('POST', 'notices', {
    title: 'Teacher meeting',
    content: 'Staff only.',
    audience: 'teachers',
    publish_date: f.day,
  });
  await f.p('POST', 'notices', {
    title: 'All school',
    content: 'Welcome.',
    audience: 'all',
    publish_date: f.day,
  });
  await f.p('POST', 'notices', {
    title: 'Future',
    content: 'Not yet.',
    audience: 'all',
    publish_date: shiftDate(f.day, 1),
  });
  const studentNotices = await f.s('GET', 'notices');
  assert.deepEqual(
    studentNotices.items.map((n: any) => n.title),
    ['All school'],
  );
  assert.equal((await f.t('GET', 'notices')).total, 2);
});
test('reports: all report types return scoped data and reliable CSV', async () => {
  for (const kind of [
    'students',
    'teachers',
    'attendance',
    'attendance-summary',
    'results',
    'class-performance',
    'payments',
    'outstanding',
  ]) {
    const report = await f.p('GET', `reports/${kind}?year_id=${f.academic.id}`);
    assert(Array.isArray(report.items));
  }
  const csv = await f.p('GET', 'reports/payments?format=csv');
  assert.equal(typeof csv, 'string');
  assert(csv.includes('net_collection'));
  assert(csvText([{ name: '=HYPERLINK("bad")' }]).includes("'=HYPERLINK"));
  assert(csvText([{ name: '  =1+1' }]).includes("'  =1+1"));
  const performance = await f.p('GET', `reports/class-performance?section_id=${f.section.id}`);
  assert.equal(performance.total, 1);
  assert.equal(performance.items[0].students, 2);
  assert.equal(performance.items[0].passed + performance.items[0].failed, 2);
  const results = await f.p('GET', `results?section_id=${f.section.id}`);
  assert.equal(results.total, 2);
  assert.equal((await f.p('GET', `results?section_id=${f.otherSection.id}`)).total, 0);
});
test('dashboard: aggregates actual records rather than constants', async () => {
  const dashboard = await f.p('GET', 'dashboard');
  assert.equal(dashboard.stats.students, 3);
  assert.equal(dashboard.stats.teachers, 2);
  assert.equal(dashboard.attendance.late, 2);
  const mine = await f.s('GET', 'dashboard');
  assert.equal(mine.stats.results, 1);
  assert.equal(mine.stats.outstanding_cents, '30000');
});
test('promotion: keeps history, marks and fees; prevents double processing', async () => {
  const nextYear = await f.p('POST', 'years', {
    name: `${f.year + 1} Academic Year`,
    start_date: `${f.year + 1}-01-01`,
    end_date: `${f.year + 1}-12-31`,
  });
  const source = f.enrollments.find((e: any) => e.student_id === f.students[0].id)!;
  const b = {
    outcome: 'promoted',
    ended_on: f.last,
    year_id: nextYear.id,
    class_id: f.otherClass.id,
    section_id: f.otherSection.id,
    started_on: `${f.year + 1}-01-01`,
  };
  await f.p('POST', `enrollments/${source.id}/progress`, b);
  await f.p('POST', `enrollments/${source.id}/progress`, b, 409);
  const profile = await f.p('GET', `students/${f.students[0].id}`);
  assert.equal(profile.history.length, 2);
  assert(profile.history.some((e: any) => e.year_id === f.academic.id && e.outcome === 'promoted'));
  const oldMarks = await db.query('SELECT * FROM marks WHERE enrollment_id=$1', [source.id]);
  assert.equal(oldMarks.length, 1);
  assert.equal((await f.s('GET', 'fees')).items[0].balance_cents, 30000);
});
test('archive year: current year cannot close; changing it preserves old records', async () => {
  await f.p('PUT', `years/${f.academic.id}`, { ...f.academic, status: 'closed' }, 400);
  const settings = (await f.p('GET', 'bootstrap')).settings;
  const next = (await db.query('SELECT * FROM academic_years WHERE id<>$1', [f.academic.id]))[0];
  await f.p('PUT', 'settings', { ...settings, current_year_id: next.id });
  await f.p('PUT', `years/${f.academic.id}`, { ...f.academic, status: 'closed' });
  assert.equal((await f.p('GET', `attendance?year_id=${f.academic.id}`)).total, 2);
});
test('account reset: forces password change and revokes existing sessions', async () => {
  await f.p('POST', `users/${f.otherTeacherAccount.id}/password`, {
    password: 'NewTemporary2026!',
  });
  await f.ot('GET', 'dashboard', undefined, 401);
  const h = await login(app, 'otherteacher@school.test', 'NewTemporary2026!'),
    c = client(app, h);
  await c('GET', 'dashboard', undefined, 403);
  const me = await c('GET', 'auth/me');
  assert.equal(me.user.must_change_password, true);
  await c('POST', 'auth/password', { current: 'NewTemporary2026!', password: 'MyNewPrivate2026!' });
  assert.equal((await c('GET', 'auth/me')).user.must_change_password, false);
});
test('login response includes the student profile and teacher identity immediately', async () => {
  for (const [email, key, expected] of [
    ['student@school.test', 'student_id', f.students[0].id],
    ['teacher@school.test', 'teacher_id', f.teacher.id],
  ]) {
    const r = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      headers: { origin: testOrigin, 'content-type': 'application/json' },
      payload: { email, password: testPassword },
    });
    assert.equal(r.statusCode, 200);
    assert.equal(r.json().user[key], expected);
  }
});
test('financial configuration: currency locks after fee issuance and receipt snapshots are immutable', async () => {
  const settings = (await f.p('GET', 'bootstrap')).settings;
  await f.p('PUT', 'settings', { ...settings, currency: 'USD' }, 400);
  await assert.rejects(() =>
    db.query('UPDATE payments SET receipt_data=$1 WHERE id=$2', [
      JSON.stringify({ tampered: true }),
      payment.id,
    ]),
  );
});
test('enrollment history cannot be cut off before existing attendance and marks', async () => {
  const source = f.enrollments.find((e: any) => e.student_id === f.students[1].id)!;
  await f.p(
    'POST',
    `enrollments/${source.id}/progress`,
    { outcome: 'left', ended_on: shiftDate(f.day, -1) },
    400,
  );
});
test('deactivation: existing sessions stop and self-disable is denied', async () => {
  await f.p('POST', `users/${f.principal.id}/status`, { active: false }, 400);
  await f.p('POST', `users/${f.teacherAccount.id}/status`, { active: false });
  await f.t('GET', 'dashboard', undefined, 401);
  const loginResponse = await app.inject({
    method: 'POST',
    url: '/api/auth/login',
    headers: { origin: testOrigin, 'content-type': 'application/json' },
    payload: { email: 'teacher@school.test', password: testPassword },
  });
  assert.equal(loginResponse.statusCode, 401);
});
test('profile edits cannot silently reactivate a disabled account', async () => {
  const teacher = (await f.p('GET', 'teachers?search=T-001')).items[0];
  await f.p('PUT', `teachers/${teacher.id}`, { ...teacher, phone: '03009990000' });
  const [account] = await db.query('SELECT active FROM users WHERE id=$1', [f.teacherAccount.id]);
  assert.equal(account.active, false);
});
test('audit logs are present, append-only and omit passwords', async () => {
  const r = await f.p('GET', 'audit?pageSize=100');
  assert(r.total > 20);
  const logs = await db.query('SELECT * FROM audit_logs');
  assert(logs.some((l) => l.action === 'payment_reversed'));
  assert(logs.some((l) => l.action === 'result_published'));
  assert(!JSON.stringify(logs).includes(testPassword));
  assert(!JSON.stringify(logs).includes('password_hash'));
  await assert.rejects(() =>
    db.query('UPDATE audit_logs SET action=$1 WHERE id=$2', ['tampered', logs[0].id]),
  );
});
test('data integrity: foreign keys and relational constraints reject orphans', async () => {
  await assert.rejects(() =>
    insert(db, 'enrollments', {
      student_id: randomUUID(),
      year_id: f.academic.id,
      class_id: f.cls.id,
      section_id: f.section.id,
      started_on: f.first,
    }),
  );
  await assert.rejects(() => insert(db, 'sections', { name: 'Orphan', class_id: randomUUID() }));
});
test('calculation utilities handle decimals, grades and leave correctly', () => {
  assert.equal(moneyToCents('123.45'), 12345);
  assert.equal(moneyToCents('0.01'), 1);
  assert.throws(() => moneyToCents('1.001'));
  assert.equal(
    gradeFor(70, [
      { min: 0, grade: 'F' },
      { min: 60, grade: 'B' },
      { min: 80, grade: 'A' },
    ]),
    'B',
  );
  assert.equal(
    attendanceSummary([
      { status: 'Present' },
      { status: 'Late' },
      { status: 'Absent' },
      { status: 'Leave' },
    ]).percentage,
    66.7,
  );
  assert.equal(attendanceSummary([{ status: 'Leave' }]).percentage, null);
});
