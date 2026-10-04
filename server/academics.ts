import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { Context } from './app.js';
import { principal, assert, audit, openYear, academicAccess, scopeSql } from './security.js';
import {
  yearSchema,
  classSchema,
  sectionSchema,
  subjectSchema,
  assignmentSchema,
  timetableSchema,
  settingsSchema,
  id,
  date,
} from './validation.js';
import {
  one,
  save,
  insert,
  update,
  page,
  filter,
  queryOf,
  pathId,
  isoDay,
  today,
} from './helpers.js';
export function registerAcademics(app: FastifyInstance, { db, write }: Context) {
  for (const [route, table, schema] of [
    ['years', 'academic_years', yearSchema],
    ['classes', 'classes', classSchema],
    ['sections', 'sections', sectionSchema],
    ['subjects', 'subjects', subjectSchema],
  ] as const) {
    for (const editing of [false, true])
      app.route({
        method: editing ? 'PUT' : 'POST',
        url: `/api/${route}${editing ? '/:id' : ''}`,
        handler: async (req) =>
          write(req, async (tx, u) => {
            principal(u);
            const b = schema.parse(req.body) as Record<string, any>;
            const rid = editing ? id.parse(pathId(req)) : undefined;
            if (route === 'years' && rid) {
              const [bounds] = await tx.query(
                'SELECT min(started_on)::text AS first,max(COALESCE(ended_on,started_on))::text AS last FROM enrollments WHERE year_id=$1',
                [rid],
              );
              assert(
                !bounds?.first || (b.start_date <= bounds.first && b.end_date >= bounds.last),
                'Year dates cannot exclude existing enrollment history.',
              );
              const [settings] = await tx.query(
                'SELECT current_year_id FROM school_settings WHERE id=1',
              );
              assert(
                b.status !== 'closed' || settings.current_year_id !== rid,
                'Select a different current year before closing this year.',
              );
            }
            if (route === 'sections' && rid) {
              const old = await one(tx, table, rid);
              assert(
                old.class_id === b.class_id,
                'A section cannot be moved to another class. Create a new section.',
              );
            }
            return save(tx, u, table, b, rid);
          }),
      });
  }
  app.put('/api/settings', async (req) =>
    write(req, async (tx, u) => {
      principal(u);
      const b = settingsSchema.parse(req.body);
      if (b.current_year_id) await openYear(tx, b.current_year_id);
      const before = await one(tx, 'school_settings', '1');
      if (before.currency !== b.currency) {
        const [{ count }] = await tx.query('SELECT count(*)::int AS count FROM fee_obligations');
        assert(count === 0, 'Currency cannot be changed after fees have been issued.');
      }
      await update(tx, 'school_settings', '1', b);
      await audit(
        tx,
        u,
        'settings_changed',
        'school_settings',
        '1',
        { ...before, logo: before.logo ? '[image]' : '' },
        { ...b, logo: b.logo ? '[image]' : '' },
      );
      return b;
    }),
  );
  app.post('/api/class-subjects', async (req) =>
    write(req, async (tx, u) => {
      principal(u);
      const b = z.object({ year_id: id, class_id: id, subject_id: id }).parse(req.body);
      await openYear(tx, b.year_id);
      assert(
        (await one(tx, 'classes', b.class_id)).active &&
          (await one(tx, 'subjects', b.subject_id)).active,
        'Class and subject must be active.',
      );
      return save(tx, u, 'class_subjects', b);
    }),
  );
  app.get('/api/teacher-assignments', async (req) => {
    const q = queryOf(req),
      p: unknown[] = [],
      w = ['true'];
    filter(w, p, q, {
      year_id: 'a.year_id',
      class_id: 'a.class_id',
      section_id: 'a.section_id',
      teacher_id: 'a.teacher_id',
    });
    if (req.user.role === 'TEACHER') {
      p.push(req.user.teacher_id);
      w.push(`a.teacher_id=$${p.length}`);
    } else if (req.user.role === 'STUDENT') {
      p.push(req.user.student_id);
      w.push(
        `EXISTS(SELECT 1 FROM enrollments e WHERE e.student_id=$${p.length} AND e.year_id=a.year_id AND e.class_id=a.class_id AND e.section_id=a.section_id)`,
      );
    }
    return page(
      db,
      'a.*,t.name AS teacher_name,c.name AS class_name,s.name AS section_name,su.name AS subject_name,y.name AS year_name',
      'FROM teacher_assignments a JOIN teachers t ON t.id=a.teacher_id JOIN classes c ON c.id=a.class_id JOIN sections s ON s.id=a.section_id JOIN subjects su ON su.id=a.subject_id JOIN academic_years y ON y.id=a.year_id',
      w.join(' AND '),
      p,
      q,
      'y.start_date DESC,c.sort_order,c.name,s.name,su.name',
    );
  });
  for (const editing of [false, true])
    app.route({
      method: editing ? 'PUT' : 'POST',
      url: `/api/teacher-assignments${editing ? '/:id' : ''}`,
      handler: async (req) =>
        write(req, async (tx, u) => {
          principal(u);
          const b = assignmentSchema.parse(req.body);
          await openYear(tx, b.year_id);
          assert((await one(tx, 'teachers', b.teacher_id)).active, 'This teacher is inactive.');
          const aid = editing ? id.parse(pathId(req)) : undefined;
          if (aid) {
            const old = await one(tx, 'teacher_assignments', aid);
            for (const k of [
              'teacher_id',
              'year_id',
              'class_id',
              'section_id',
              'subject_id',
            ] as const)
              assert(
                old[k] === b[k],
                'Assignment relationships are historical. Deactivate this assignment and create another.',
              );
          }
          return save(tx, u, 'teacher_assignments', b, aid);
        }),
    });
  app.get('/api/attendance/roster', async (req) => {
    const q = z.object({ year_id: id, class_id: id, section_id: id, date }).parse(queryOf(req));
    await academicAccess(db, req.user, q.year_id, q.class_id, q.section_id);
    const items = await db.query(
      `SELECT e.id AS enrollment_id,s.id AS student_id,s.name,s.admission_no,a.status,a.version,a.updated_at FROM enrollments e JOIN students s ON s.id=e.student_id LEFT JOIN attendance a ON a.enrollment_id=e.id AND a.date=$4 WHERE e.year_id=$1 AND e.class_id=$2 AND e.section_id=$3 AND e.started_on<=$4 AND (e.ended_on IS NULL OR e.ended_on>=$4) ORDER BY s.name LIMIT 251`,
      [q.year_id, q.class_id, q.section_id, q.date],
    );
    assert(
      items.length <= 250,
      'This section exceeds 250 students. Split the section before using bulk attendance.',
    );
    return { items };
  });
  app.post('/api/attendance', async (req) =>
    write(req, async (tx, u) => {
      const b = z
        .object({
          year_id: id,
          class_id: id,
          section_id: id,
          date,
          records: z
            .array(
              z.object({
                enrollment_id: id,
                status: z.enum(['Present', 'Absent', 'Late', 'Leave']),
                version: z.number().int().positive().nullable(),
              }),
            )
            .min(1)
            .max(250),
        })
        .parse(req.body);
      await academicAccess(tx, u, b.year_id, b.class_id, b.section_id);
      const y = await openYear(tx, b.year_id),
        now = await today(tx);
      assert(
        b.date >= isoDay(y.start_date) && b.date <= isoDay(y.end_date) && b.date <= now,
        'Attendance date must be within the academic year and cannot be in the future.',
      );
      if (u.role === 'TEACHER') {
        const [settings] = await tx.query(
          'SELECT attendance_edit_days FROM school_settings WHERE id=1',
        );
        assert(
          (Date.parse(now) - Date.parse(b.date)) / 86400000 <= settings.attendance_edit_days,
          'This date is locked for teachers. Ask the Principal to correct it.',
          403,
        );
      }
      assert(
        new Set(b.records.map((r) => r.enrollment_id)).size === b.records.length,
        'A student appears more than once.',
      );
      for (const r of b.records) {
        const e = await one(tx, 'enrollments', r.enrollment_id);
        assert(
          e.year_id === b.year_id &&
            e.class_id === b.class_id &&
            e.section_id === b.section_id &&
            isoDay(e.started_on) <= b.date &&
            (!e.ended_on || isoDay(e.ended_on) >= b.date),
          'A student does not belong to this attendance session.',
        );
        const [before] = await tx.query(
          'SELECT * FROM attendance WHERE enrollment_id=$1 AND date=$2',
          [r.enrollment_id, b.date],
        );
        assert(
          (before?.version ?? null) === r.version,
          'Attendance was changed by another user. Reload the register and try again.',
          409,
        );
        const values = {
          enrollment_id: r.enrollment_id,
          date: b.date,
          status: r.status,
          recorded_by: u.id,
        };
        const result = before
          ? await update(tx, 'attendance', before.id, {
              ...values,
              version: before.version + 1,
              updated_at: new Date(),
            })
          : await insert(tx, 'attendance', values);
        await audit(
          tx,
          u,
          before ? 'attendance_updated' : 'attendance_recorded',
          'attendance',
          result.id,
          before ?? null,
          result,
        );
      }
      return { saved: b.records.length };
    }),
  );
  app.get('/api/attendance', async (req) => {
    const q = queryOf(req),
      p: unknown[] = [],
      w = [scopeSql(req.user, 'e', p)];
    filter(w, p, q, {
      year_id: 'e.year_id',
      class_id: 'e.class_id',
      section_id: 'e.section_id',
      student_id: 'e.student_id',
      status: 'a.status',
    });
    if (q.from) {
      p.push(date.parse(q.from));
      w.push(`a.date>=$${p.length}`);
    }
    if (q.to) {
      p.push(date.parse(q.to));
      w.push(`a.date<=$${p.length}`);
    }
    return page(
      db,
      'a.*,s.name AS student_name,s.admission_no,c.name AS class_name,se.name AS section_name',
      'FROM attendance a JOIN enrollments e ON e.id=a.enrollment_id JOIN students s ON s.id=e.student_id JOIN classes c ON c.id=e.class_id JOIN sections se ON se.id=e.section_id',
      w.join(' AND '),
      p,
      q,
      'a.date DESC,s.name',
    );
  });
  app.get('/api/timetable', async (req) => {
    const q = queryOf(req),
      p: unknown[] = [],
      w = ['a.active=true'];
    filter(w, p, q, {
      year_id: 'a.year_id',
      class_id: 'a.class_id',
      section_id: 'a.section_id',
      day: 'tt.day',
    });
    if (req.user.role === 'TEACHER') {
      p.push(req.user.teacher_id);
      w.push(`a.teacher_id=$${p.length}`);
    }
    if (req.user.role === 'STUDENT') {
      p.push(req.user.student_id);
      w.push(
        `EXISTS(SELECT 1 FROM enrollments e WHERE e.student_id=$${p.length} AND e.year_id=a.year_id AND e.class_id=a.class_id AND e.section_id=a.section_id AND e.ended_on IS NULL)`,
      );
    }
    return page(
      db,
      'tt.*,a.year_id,a.class_id,a.section_id,a.teacher_id,c.name AS class_name,se.name AS section_name,s.name AS subject_name,t.name AS teacher_name',
      'FROM timetable tt JOIN teacher_assignments a ON a.id=tt.assignment_id JOIN subjects s ON s.id=a.subject_id JOIN teachers t ON t.id=a.teacher_id JOIN classes c ON c.id=a.class_id JOIN sections se ON se.id=a.section_id',
      w.join(' AND '),
      p,
      q,
      'tt.day,tt.start_time,c.name',
    );
  });
  for (const editing of [false, true])
    app.route({
      method: editing ? 'PUT' : 'POST',
      url: `/api/timetable${editing ? '/:id' : ''}`,
      handler: async (req) =>
        write(req, async (tx, u) => {
          principal(u);
          const b = timetableSchema.parse(req.body);
          const a = await one(tx, 'teacher_assignments', b.assignment_id);
          await openYear(tx, a.year_id);
          assert(a.active, 'Choose an active teacher assignment.');
          const tid = editing ? id.parse(pathId(req)) : null;
          const conflicts = await tx.query(
            `SELECT tt.id FROM timetable tt JOIN teacher_assignments ta ON ta.id=tt.assignment_id WHERE ta.active=true AND ta.year_id=$1 AND tt.day=$2 AND tt.start_time<$4 AND tt.end_time>$3 AND ($5::uuid IS NULL OR tt.id<>$5) AND (ta.teacher_id=$6 OR (ta.class_id=$7 AND ta.section_id=$8))`,
            [
              a.year_id,
              b.day,
              b.start_time,
              b.end_time,
              tid,
              a.teacher_id,
              a.class_id,
              a.section_id,
            ],
          );
          assert(
            !conflicts.length,
            'Time conflict: this teacher or class already has a lesson during that time.',
            409,
          );
          return save(tx, u, 'timetable', b, tid ?? undefined);
        }),
    });
  app.delete('/api/timetable/:id', async (req) =>
    write(req, async (tx, u) => {
      principal(u);
      const tid = id.parse(pathId(req)),
        old = await one(tx, 'timetable', tid);
      const a = await one(tx, 'teacher_assignments', old.assignment_id);
      await openYear(tx, a.year_id);
      await tx.query('DELETE FROM timetable WHERE id=$1', [tid]);
      await audit(tx, u, 'lesson_removed', 'timetable', tid, old);
      return { ok: true };
    }),
  );
}
