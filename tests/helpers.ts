import { randomUUID } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import type { DB } from '../server/db';
import { hashPassword } from '../server/security';
import { insert } from '../server/helpers';
export const testPassword = 'SchoolTest2026!';
export const testOrigin = 'http://localhost:5173';
export const shiftDate = (day: string, offset: number) => {
  const d = new Date(day + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() + offset);
  return d.toISOString().slice(0, 10);
};
export const currentDay = () =>
  new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Karachi',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
export async function login(app: FastifyInstance, email: string, password = testPassword) {
  const r = await app.inject({
    method: 'POST',
    url: '/api/auth/login',
    headers: { origin: testOrigin, 'content-type': 'application/json' },
    payload: { email, password },
  });
  if (r.statusCode !== 200) throw new Error(`Login: ${r.statusCode} ${r.body}`);
  const body = r.json();
  return {
    cookie: `school_session=${r.cookies.find((c) => c.name === 'school_session')!.value}`,
    'x-csrf-token': body.csrf,
    origin: testOrigin,
    'content-type': 'application/json',
  };
}
export function client(app: FastifyInstance, headers: Record<string, string>) {
  return async (method: string, path: string, body?: unknown, status = 200) => {
    const r = await app.inject({
      method: method as any,
      url: `/api/${path}`,
      headers,
      payload: body as any,
    });
    if (r.statusCode !== status)
      throw new Error(`${method} ${path}: expected ${status}, received ${r.statusCode} ${r.body}`);
    return r.headers['content-type']?.includes('application/json') ? r.json() : r.body;
  };
}
export async function seedFixture(db: DB, app: FastifyInstance) {
  const day = currentDay(),
    year = Number(day.slice(0, 4)),
    first = `${year}-01-01`,
    last = `${year}-12-31`;
  const principal = await insert(db, 'users', {
    email: 'principal@school.test',
    name: 'Ayesha Rahman',
    role: 'PRINCIPAL',
    password_hash: await hashPassword(testPassword),
    must_change_password: false,
  });
  const pHeaders = await login(app, 'principal@school.test'),
    p = client(app, pHeaders);
  const academic = await p('POST', 'years', {
    name: `${year} Academic Year`,
    start_date: first,
    end_date: last,
  });
  const cls = await p('POST', 'classes', { name: 'Grade 7', sort_order: 7 }),
    otherClass = await p('POST', 'classes', { name: 'Grade 8', sort_order: 8 });
  const section = await p('POST', 'sections', { name: 'A', class_id: cls.id }),
    otherSection = await p('POST', 'sections', { name: 'A', class_id: otherClass.id });
  const subject = await p('POST', 'subjects', { name: 'Mathematics', code: 'MATH' }),
    science = await p('POST', 'subjects', { name: 'Science', code: 'SCI' });
  await p('POST', 'class-subjects', {
    year_id: academic.id,
    class_id: cls.id,
    subject_id: subject.id,
  });
  await p('POST', 'class-subjects', {
    year_id: academic.id,
    class_id: otherClass.id,
    subject_id: science.id,
  });
  const teacher = await p('POST', 'teachers', {
      employee_no: 'T-001',
      name: 'Sara Ahmed',
      joining_date: first,
      qualification: 'MSc Mathematics',
    }),
    otherTeacher = await p('POST', 'teachers', {
      employee_no: 'T-002',
      name: 'Omar Hassan',
      joining_date: first,
    });
  const ta = await p('POST', 'teacher-assignments', {
    teacher_id: teacher.id,
    year_id: academic.id,
    class_id: cls.id,
    section_id: section.id,
    subject_id: subject.id,
  });
  const ota = await p('POST', 'teacher-assignments', {
    teacher_id: otherTeacher.id,
    year_id: academic.id,
    class_id: otherClass.id,
    section_id: otherSection.id,
    subject_id: science.id,
  });
  const students = [];
  for (const [i, name] of ['Ali Khan', 'Fatima Noor', 'Zain Ahmed'].entries()) {
    const s = await p('POST', 'students', {
      admission_no: `ADM-00${i + 1}`,
      name,
      dob: `${year - 12}-03-${12 + i}`,
      gender: i === 1 ? 'Female' : 'Male',
      admission_date: first,
      status: 'active',
      enrollment: {
        year_id: academic.id,
        class_id: i === 2 ? otherClass.id : cls.id,
        section_id: i === 2 ? otherSection.id : section.id,
        started_on: first,
      },
    });
    students.push(s);
  }
  const teacherAccount = await p('POST', 'users', {
    role: 'TEACHER',
    entity_id: teacher.id,
    email: 'teacher@school.test',
    password: testPassword,
  });
  const otherTeacherAccount = await p('POST', 'users', {
    role: 'TEACHER',
    entity_id: otherTeacher.id,
    email: 'otherteacher@school.test',
    password: testPassword,
  });
  const studentAccount = await p('POST', 'users', {
    role: 'STUDENT',
    entity_id: students[0].id,
    email: 'student@school.test',
    password: testPassword,
  });
  const otherStudentAccount = await p('POST', 'users', {
    role: 'STUDENT',
    entity_id: students[1].id,
    email: 'otherstudent@school.test',
    password: testPassword,
  });
  // Fixture accounts bypass first-login change; the dedicated authentication test covers it separately.
  await db.query('UPDATE users SET must_change_password=false');
  const tHeaders = await login(app, 'teacher@school.test'),
    sHeaders = await login(app, 'student@school.test'),
    otHeaders = await login(app, 'otherteacher@school.test');
  const settings = (await p('GET', 'bootstrap')).settings;
  await p('PUT', 'settings', {
    ...settings,
    name: 'Greenwood Academy',
    address: 'School Road, Timergara',
    phone: '+92 300 0000000',
    current_year_id: academic.id,
  });
  const enrollments = await db.query('SELECT * FROM enrollments ORDER BY student_id');
  return {
    day,
    year,
    first,
    last,
    principal,
    pHeaders,
    tHeaders,
    sHeaders,
    otHeaders,
    p,
    t: client(app, tHeaders),
    s: client(app, sHeaders),
    ot: client(app, otHeaders),
    academic,
    cls,
    otherClass,
    section,
    otherSection,
    subject,
    science,
    teacher,
    otherTeacher,
    ta,
    ota,
    students,
    enrollments,
    teacherAccount,
    otherTeacherAccount,
    studentAccount,
    otherStudentAccount,
  };
}
