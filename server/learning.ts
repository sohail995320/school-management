import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { Context } from './app.js';
import type { DB } from './db.js';
import { principal, assert, audit, openYear, academicAccess, studentAccess } from './security.js';
import {
  examSchema,
  examSubjectSchema,
  homeworkSchema,
  noticeSchema,
  id,
  markNumber,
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
import { gradeFor, type Row } from '../shared/types.js';
async function completeMarks(db: DB, exam: Row) {
  const subjects = await db.query('SELECT * FROM exam_subjects WHERE exam_id=$1', [exam.id]);
  assert(subjects.length, 'Add at least one exam subject.');
  const missing = await db.query(
    `SELECT s.name,s.admission_no,es.id FROM exam_subjects es JOIN enrollments e ON e.year_id=es.year_id AND e.class_id=es.class_id AND e.started_on<=es.exam_date AND (e.ended_on IS NULL OR e.ended_on>=es.exam_date) JOIN students s ON s.id=e.student_id LEFT JOIN marks m ON m.exam_subject_id=es.id AND m.enrollment_id=e.id WHERE es.exam_id=$1 AND m.id IS NULL LIMIT 5`,
    [exam.id],
  );
  assert(
    !missing.length,
    `Marks are incomplete${missing.length ? ': ' + missing.map((s) => s.name).join(', ') : ''}. Enter marks or mark the student absent.`,
  );
  const [{ count }] = await db.query(
    'SELECT count(*)::int AS count FROM marks m JOIN exam_subjects es ON es.id=m.exam_subject_id WHERE es.exam_id=$1',
    [exam.id],
  );
  assert(count > 0, 'There are no student marks to publish.');
  return subjects;
}
export function registerLearning(app: FastifyInstance, { db, write }: Context) {
  app.get('/api/examinations', async (req) => {
    const q = queryOf(req),
      p: unknown[] = [],
      w = ['true'];
    filter(w, p, q, { year_id: 'e.year_id', class_id: 'e.class_id', status: 'e.status' });
    if (req.user.role === 'TEACHER') {
      p.push(req.user.teacher_id);
      w.push(
        `EXISTS(SELECT 1 FROM teacher_assignments a WHERE a.teacher_id=$${p.length} AND a.year_id=e.year_id AND a.class_id=e.class_id AND a.active=true)`,
      );
    }
    if (req.user.role === 'STUDENT') {
      p.push(req.user.student_id);
      w.push(
        `e.status='published' AND EXISTS(SELECT 1 FROM result_snapshots r WHERE r.exam_id=e.id AND r.student_id=$${p.length})`,
      );
    }
    return page(
      db,
      `e.*,c.name AS class_name,y.name AS year_name,(SELECT min(exam_date) FROM exam_subjects WHERE exam_id=e.id) AS first_date,(SELECT count(*)::int FROM exam_subjects WHERE exam_id=e.id) AS subject_count`,
      'FROM examinations e JOIN classes c ON c.id=e.class_id JOIN academic_years y ON y.id=e.year_id',
      w.join(' AND '),
      p,
      q,
      'y.start_date DESC,e.name',
    );
  });
  for (const editing of [false, true])
    app.route({
      method: editing ? 'PUT' : 'POST',
      url: `/api/examinations${editing ? '/:id' : ''}`,
      handler: async (req) =>
        write(req, async (tx, u) => {
          principal(u);
          const b = examSchema.parse(req.body);
          await openYear(tx, b.year_id);
          const eid = editing ? id.parse(pathId(req)) : undefined;
          if (eid) {
            const old = await one(tx, 'examinations', eid);
            assert(old.status === 'draft', 'Only draft examinations can be edited.');
            assert(
              old.year_id === b.year_id && old.class_id === b.class_id,
              'Year and class cannot be changed. Create another examination.',
            );
          }
          return save(
            tx,
            u,
            'examinations',
            { ...b, grade_rules: JSON.stringify(b.grade_rules) },
            eid,
          );
        }),
    });
  app.get('/api/examinations/:id/subjects', async (req) => {
    const exam = await one(db, 'examinations', id.parse(pathId(req)));
    const p: unknown[] = [exam.id];
    let w = 'es.exam_id=$1';
    if (req.user.role === 'STUDENT') {
      assert(exam.status === 'published', 'Results are not published.', 403);
      const [r] = await db.query(
        'SELECT id FROM result_snapshots WHERE exam_id=$1 AND student_id=$2',
        [exam.id, req.user.student_id],
      );
      assert(r, 'This examination is not available to you.', 403);
    }
    if (req.user.role === 'TEACHER') {
      p.push(req.user.teacher_id);
      w +=
        ' AND EXISTS(SELECT 1 FROM teacher_assignments a WHERE a.teacher_id=$2 AND a.year_id=es.year_id AND a.class_id=es.class_id AND a.subject_id=es.subject_id AND a.active=true)';
    }
    return {
      exam,
      items: await db.query(
        `SELECT es.*,s.name AS subject_name FROM exam_subjects es JOIN subjects s ON s.id=es.subject_id WHERE ${w} ORDER BY es.exam_date,s.name`,
        p,
      ),
    };
  });
  for (const editing of [false, true])
    app.route({
      method: editing ? 'PUT' : 'POST',
      url: `/api/exam-subjects${editing ? '/:id' : ''}`,
      handler: async (req) =>
        write(req, async (tx, u) => {
          principal(u);
          const b = examSubjectSchema.parse(req.body),
            exam = await one(tx, 'examinations', b.exam_id);
          const year = await openYear(tx, exam.year_id);
          assert(exam.status === 'draft', 'Examination is locked.');
          assert(
            b.exam_date >= isoDay(year.start_date) && b.exam_date <= isoDay(year.end_date),
            'Exam date must fall within the academic year.',
          );
          const sid = editing ? id.parse(pathId(req)) : undefined;
          if (sid) {
            const old = await one(tx, 'exam_subjects', sid);
            assert(
              old.exam_id === b.exam_id && old.subject_id === b.subject_id,
              'Subject relationships cannot be changed.',
            );
            const [{ count }] = await tx.query(
              'SELECT count(*)::int AS count FROM marks WHERE exam_subject_id=$1',
              [sid],
            );
            assert(!count, 'Marks already exist. Exam schedule and limits are now fixed.');
          }
          return save(
            tx,
            u,
            'exam_subjects',
            { ...b, year_id: exam.year_id, class_id: exam.class_id },
            sid,
          );
        }),
    });
  app.get('/api/marks/roster', async (req) => {
    const q = z.object({ exam_subject_id: id, section_id: id }).parse(queryOf(req)),
      es = await one(db, 'exam_subjects', q.exam_subject_id);
    await academicAccess(db, req.user, es.year_id, es.class_id, q.section_id, es.subject_id);
    const exam = await one(db, 'examinations', es.exam_id);
    const items = await db.query(
      `SELECT en.id AS enrollment_id,s.name,s.admission_no,m.obtained,m.absent,m.version FROM enrollments en JOIN students s ON s.id=en.student_id LEFT JOIN marks m ON m.enrollment_id=en.id AND m.exam_subject_id=$1 WHERE en.year_id=$2 AND en.class_id=$3 AND en.section_id=$4 AND en.started_on<=$5 AND (en.ended_on IS NULL OR en.ended_on>=$5) ORDER BY s.name LIMIT 251`,
      [es.id, es.year_id, es.class_id, q.section_id, es.exam_date],
    );
    assert(items.length <= 250, 'Split this section before bulk marks entry.');
    return { items, subject: es, exam };
  });
  app.post('/api/marks', async (req) =>
    write(req, async (tx, u) => {
      const b = z
        .object({
          exam_subject_id: id,
          section_id: id,
          records: z
            .array(
              z.object({
                enrollment_id: id,
                obtained: markNumber,
                absent: z.boolean(),
                version: z.number().int().positive().nullable(),
              }),
            )
            .min(1)
            .max(250),
        })
        .parse(req.body);
      const es = await one(tx, 'exam_subjects', b.exam_subject_id),
        exam = await one(tx, 'examinations', es.exam_id);
      await academicAccess(tx, u, es.year_id, es.class_id, b.section_id, es.subject_id);
      await openYear(tx, es.year_id);
      assert(exam.status === 'draft', 'Marks are locked. Ask the Principal to reopen the review.');
      assert(
        new Set(b.records.map((r) => r.enrollment_id)).size === b.records.length,
        'Duplicate student in marks.',
      );
      for (const r of b.records) {
        const e = await one(tx, 'enrollments', r.enrollment_id);
        assert(
          e.year_id === es.year_id &&
            e.class_id === es.class_id &&
            e.section_id === b.section_id &&
            isoDay(e.started_on) <= isoDay(es.exam_date) &&
            (!e.ended_on || isoDay(e.ended_on) >= isoDay(es.exam_date)),
          'This student is not enrolled for the selected exam subject.',
        );
        assert(r.obtained <= Number(es.max_marks), 'Obtained marks cannot exceed maximum marks.');
        assert(!r.absent || r.obtained === 0, 'Absent students must have zero marks.');
        const [old] = await tx.query(
          'SELECT * FROM marks WHERE enrollment_id=$1 AND exam_subject_id=$2',
          [e.id, es.id],
        );
        assert(
          (old?.version ?? null) === r.version,
          'Marks were changed by another user. Reload and try again.',
          409,
        );
        const data = {
          exam_subject_id: es.id,
          enrollment_id: e.id,
          year_id: e.year_id,
          class_id: e.class_id,
          section_id: e.section_id,
          obtained: r.obtained,
          absent: r.absent,
          recorded_by: u.id,
        };
        const result = old
          ? await update(tx, 'marks', old.id, {
              ...data,
              version: old.version + 1,
              updated_at: new Date(),
            })
          : await insert(tx, 'marks', data);
        await audit(
          tx,
          u,
          old ? 'marks_updated' : 'marks_recorded',
          'marks',
          result.id,
          old ?? null,
          result,
        );
      }
      return { saved: b.records.length };
    }),
  );
  app.post('/api/examinations/:id/status', async (req) =>
    write(req, async (tx, u) => {
      principal(u);
      const b = z.object({ status: z.enum(['draft', 'ready', 'published']) }).parse(req.body),
        exam = await one(tx, 'examinations', id.parse(pathId(req)));
      await openYear(tx, exam.year_id);
      assert(
        exam.status !== 'published',
        'Published results are immutable. Create a corrected examination if necessary.',
      );
      assert(exam.status !== b.status, 'This examination already has that status.');
      if (b.status !== 'draft') await completeMarks(tx, exam);
      if (b.status === 'published') {
        assert(
          exam.status === 'ready',
          'Review and mark this examination ready before publication.',
        );
        const [school] = await tx.query(
          'SELECT name,address,phone,logo,report_note FROM school_settings WHERE id=1',
        );
        const marks = await tx.query(
          `SELECT m.*,es.max_marks,es.pass_marks,es.exam_date,su.name AS subject_name,s.id AS student_id,s.name AS student_name,s.admission_no,c.name AS class_name,se.name AS section_name,y.name AS year_name FROM marks m JOIN exam_subjects es ON es.id=m.exam_subject_id JOIN subjects su ON su.id=es.subject_id JOIN enrollments en ON en.id=m.enrollment_id JOIN students s ON s.id=en.student_id JOIN classes c ON c.id=en.class_id JOIN sections se ON se.id=en.section_id JOIN academic_years y ON y.id=en.year_id WHERE es.exam_id=$1 ORDER BY s.name,su.name`,
          [exam.id],
        );
        const groups = new Map<string, Row[]>();
        for (const m of marks) {
          groups.set(m.student_id, [...(groups.get(m.student_id) || []), m]);
        }
        for (const [studentId, rows] of groups) {
          const obtained = rows.reduce((n, r) => n + Math.round(Number(r.obtained) * 100), 0) / 100,
            maximum = rows.reduce((n, r) => n + Math.round(Number(r.max_marks) * 100), 0) / 100,
            percentage = Math.round((obtained / maximum) * 10000) / 100;
          const result = {
            school,
            student: {
              id: studentId,
              name: rows[0].student_name,
              admission_no: rows[0].admission_no,
              class_name: rows[0].class_name,
              section_name: rows[0].section_name,
              section_id: rows[0].section_id,
              year_name: rows[0].year_name,
            },
            examination: exam.name,
            subjects: rows.map((r) => ({
              name: r.subject_name,
              obtained: Number(r.obtained),
              maximum: Number(r.max_marks),
              passing: Number(r.pass_marks),
              absent: r.absent,
              passed: !r.absent && Number(r.obtained) >= Number(r.pass_marks),
            })),
            obtained,
            maximum,
            percentage,
            grade: gradeFor(percentage, exam.grade_rules),
            passed: rows.every((r) => !r.absent && Number(r.obtained) >= Number(r.pass_marks)),
          };
          await insert(tx, 'result_snapshots', {
            exam_id: exam.id,
            student_id: studentId,
            data: JSON.stringify(result),
          });
        }
      }
      await update(tx, 'examinations', exam.id, {
        status: b.status,
        ...(b.status === 'published' ? { published_at: new Date() } : {}),
      });
      await audit(tx, u, `result_${b.status}`, 'examinations', exam.id, { status: exam.status }, b);
      return { ok: true };
    }),
  );
  app.get('/api/results', async (req) => {
    const q = queryOf(req),
      p: unknown[] = [],
      w = ["ex.status='published'"];
    filter(w, p, q, {
      year_id: 'ex.year_id',
      class_id: 'ex.class_id',
      section_id: "r.data->'student'->>'section_id'",
      student_id: 'r.student_id',
      exam_id: 'r.exam_id',
    });
    if (req.user.role === 'STUDENT') {
      p.push(req.user.student_id);
      w.push(`r.student_id=$${p.length}`);
    }
    if (req.user.role === 'TEACHER') {
      p.push(req.user.teacher_id);
      w.push(
        `EXISTS(SELECT 1 FROM teacher_assignments a WHERE a.teacher_id=$${p.length} AND a.active=true AND a.year_id=ex.year_id AND a.class_id=ex.class_id AND a.section_id::text=r.data->'student'->>'section_id')`,
      );
    }
    return page(
      db,
      `r.id,r.exam_id,r.student_id,r.published_at,r.data->'student' AS student,r.data->>'examination' AS examination,r.data->>'percentage' AS percentage,r.data->>'grade' AS grade,r.data->>'passed' AS passed`,
      'FROM result_snapshots r JOIN examinations ex ON ex.id=r.exam_id',
      w.join(' AND '),
      p,
      q,
      'r.published_at DESC,r.id',
    );
  });
  app.get('/api/results/:id', async (req) => {
    const result = await one(db, 'result_snapshots', id.parse(pathId(req)));
    await studentAccess(db, req.user, result.student_id);
    if (req.user.role === 'TEACHER') {
      const ex = await one(db, 'examinations', result.exam_id);
      await academicAccess(db, req.user, ex.year_id, ex.class_id, result.data.student.section_id);
    }
    return result;
  });
  app.get('/api/homework', async (req) => {
    const q = queryOf(req),
      p: unknown[] = [],
      w = ['true'];
    filter(w, p, q, {
      year_id: 'a.year_id',
      class_id: 'a.class_id',
      section_id: 'a.section_id',
      status: 'h.status',
    });
    if (req.user.role === 'TEACHER') {
      p.push(req.user.teacher_id);
      w.push(`a.teacher_id=$${p.length}`);
    }
    if (req.user.role === 'STUDENT') {
      p.push(req.user.student_id);
      w.push(
        `EXISTS(SELECT 1 FROM enrollments en WHERE en.student_id=$${p.length} AND en.year_id=a.year_id AND en.class_id=a.class_id AND en.section_id=a.section_id AND en.started_on<=h.due_date AND (en.ended_on IS NULL OR en.ended_on>=h.due_date))`,
      );
    }
    return page(
      db,
      'h.*,a.class_id,a.section_id,a.year_id,a.subject_id,s.name AS subject_name,c.name AS class_name,se.name AS section_name,t.name AS teacher_name',
      'FROM homework h JOIN teacher_assignments a ON a.id=h.assignment_id JOIN subjects s ON s.id=a.subject_id JOIN classes c ON c.id=a.class_id JOIN sections se ON se.id=a.section_id JOIN teachers t ON t.id=a.teacher_id',
      w.join(' AND '),
      p,
      q,
      'h.due_date DESC,h.created_at DESC',
    );
  });
  for (const editing of [false, true])
    app.route({
      method: editing ? 'PUT' : 'POST',
      url: `/api/homework${editing ? '/:id' : ''}`,
      handler: async (req) =>
        write(req, async (tx, u) => {
          assert(u.role !== 'STUDENT', 'Students cannot modify assignments.', 403);
          const b = homeworkSchema.parse(req.body),
            a = await one(tx, 'teacher_assignments', b.assignment_id);
          await openYear(tx, a.year_id);
          assert(a.active, 'This teacher assignment is inactive.');
          if (u.role === 'TEACHER')
            assert(a.teacher_id === u.teacher_id, 'You can manage only your own assignments.', 403);
          const hid = editing ? id.parse(pathId(req)) : undefined;
          if (hid) {
            const old = await one(tx, 'homework', hid);
            if (u.role === 'TEACHER')
              assert(old.created_by === u.id, 'Only the author can edit this assignment.', 403);
            assert(
              old.assignment_id === b.assignment_id,
              'Create a new assignment for another teaching group.',
            );
          }
          return save(tx, u, 'homework', { ...b, ...(!editing ? { created_by: u.id } : {}) }, hid);
        }),
    });
  app.get('/api/notices', async (req) => {
    const q = queryOf(req),
      p: unknown[] = [],
      w = ['true'];
    if (req.user.role !== 'PRINCIPAL') {
      p.push(await today(db));
      w.push(
        "n.status='published' AND n.publish_date<=$1 AND (n.expiry_date IS NULL OR n.expiry_date>=$1)",
      );
      if (req.user.role === 'TEACHER') {
        p.push(req.user.teacher_id);
        w.push(
          "(n.audience IN ('all','teachers') OR (n.audience='class' AND EXISTS(SELECT 1 FROM teacher_assignments a WHERE a.teacher_id=$2 AND a.active=true AND a.year_id=n.year_id AND a.class_id=n.class_id AND (n.section_id IS NULL OR a.section_id=n.section_id))))",
        );
      } else {
        p.push(req.user.student_id);
        w.push(
          "(n.audience IN ('all','students') OR (n.audience='class' AND EXISTS(SELECT 1 FROM enrollments e WHERE e.student_id=$2 AND e.year_id=n.year_id AND e.class_id=n.class_id AND e.ended_on IS NULL AND (n.section_id IS NULL OR e.section_id=n.section_id))))",
        );
      }
    }
    return page(
      db,
      'n.*,c.name AS class_name,s.name AS section_name',
      'FROM notices n LEFT JOIN classes c ON c.id=n.class_id LEFT JOIN sections s ON s.id=n.section_id',
      w.join(' AND '),
      p,
      q,
      'n.publish_date DESC,n.created_at DESC',
    );
  });
  for (const editing of [false, true])
    app.route({
      method: editing ? 'PUT' : 'POST',
      url: `/api/notices${editing ? '/:id' : ''}`,
      handler: async (req) =>
        write(req, async (tx, u) => {
          principal(u);
          const b = noticeSchema.parse(req.body);
          return save(
            tx,
            u,
            'notices',
            { ...b, ...(!editing ? { created_by: u.id } : {}) },
            editing ? id.parse(pathId(req)) : undefined,
          );
        }),
    });
}
