import type { FastifyInstance } from 'fastify';
import type { Context } from './app.js';
import { principal, assert, scopeSql } from './security.js';
import { page, filter, search, queryOf, today } from './helpers.js';
import { date } from './validation.js';
import { attendanceSummary } from '../shared/types.js';
export function csvText(rows: Record<string, unknown>[]) {
  if (!rows.length) return '';
  const columns = Object.keys(rows[0]);
  const cell = (value: unknown) => {
    let s = value == null ? '' : value instanceof Date ? value.toISOString() : String(value);
    if (/^\s*[=+@\-]|^[\t\r\n]/.test(s)) s = "'" + s;
    return '"' + s.replaceAll('"', '""') + '"';
  };
  return (
    '\uFEFF' +
    [
      columns.map(cell).join(','),
      ...rows.map((r) => columns.map((c) => cell(r[c])).join(',')),
    ].join('\r\n')
  );
}
export function registerViews(app: FastifyInstance, { db }: Context) {
  app.get('/api/bootstrap', async (req) => {
    const [settings] = await db.query('SELECT * FROM school_settings WHERE id=1');
    const [years, classes, sections, subjects] = await Promise.all([
      db.query('SELECT * FROM academic_years ORDER BY start_date DESC LIMIT 100'),
      db.query('SELECT * FROM classes ORDER BY sort_order,name LIMIT 500'),
      db.query('SELECT * FROM sections ORDER BY name LIMIT 500'),
      db.query('SELECT * FROM subjects ORDER BY name LIMIT 500'),
    ]);
    let enrollment = null;
    if (req.user.role === 'STUDENT') {
      [enrollment] = await db.query(
        `SELECT e.*,c.name AS class_name,s.name AS section_name,st.admission_no,st.name FROM enrollments e JOIN classes c ON c.id=e.class_id JOIN sections s ON s.id=e.section_id JOIN students st ON st.id=e.student_id WHERE e.student_id=$1 ORDER BY (e.year_id=(SELECT current_year_id FROM school_settings WHERE id=1)) DESC NULLS LAST,e.started_on DESC LIMIT 1`,
        [req.user.student_id],
      );
    }
    return {
      settings,
      years,
      classes,
      sections,
      subjects,
      enrollment,
      mode: process.env.DATABASE_URL ? 'cloud' : 'local',
      today: await today(db),
    };
  });
  app.get('/api/class-subjects', async (req) => {
    const q = queryOf(req),
      p: unknown[] = [],
      w = ['true'];
    filter(w, p, q, { year_id: 'cs.year_id', class_id: 'cs.class_id' });
    return page(
      db,
      'cs.*,s.name AS subject_name,c.name AS class_name',
      'FROM class_subjects cs JOIN subjects s ON s.id=cs.subject_id JOIN classes c ON c.id=cs.class_id',
      w.join(' AND '),
      p,
      q,
      'c.name,s.name',
    );
  });
  app.get('/api/dashboard', async (req) => {
    const u = req.user,
      day = await today(db),
      [{ current_year_id: year }] = await db.query(
        'SELECT current_year_id FROM school_settings WHERE id=1',
      );
    const p: unknown[] = [day, year];
    const scope = scopeSql(u, 'e', p);
    const attendanceRows = await db.query(
      `SELECT a.status,count(*)::int AS count FROM attendance a JOIN enrollments e ON e.id=a.enrollment_id WHERE a.date=$1 AND ($2::uuid IS NULL OR e.year_id=$2) AND ${scope} GROUP BY a.status`,
      p,
    );
    const histP: unknown[] = [year];
    const histScope = scopeSql(u, 'e', histP);
    const history = await db.query(
      `SELECT a.status,count(*)::int AS count FROM attendance a JOIN enrollments e ON e.id=a.enrollment_id WHERE ($1::uuid IS NULL OR e.year_id=$1) AND ${histScope} GROUP BY a.status`,
      histP,
    );
    const daily = await db.query(
      `SELECT a.date,a.status,count(*)::int AS count FROM attendance a JOIN enrollments e ON e.id=a.enrollment_id WHERE a.date BETWEEN $1::date-6 AND $1::date AND ($2::uuid IS NULL OR e.year_id=$2) AND ${scope} GROUP BY a.date,a.status ORDER BY a.date`,
      p,
    );
    let stats: Record<string, unknown> = {};
    if (u.role === 'PRINCIPAL') {
      const [counts] = await db.query(
        `SELECT (SELECT count(*)::int FROM students WHERE status='active') AS students,(SELECT count(*)::int FROM students WHERE status='pending') AS pending,(SELECT count(*)::int FROM teachers WHERE active=true) AS teachers,(SELECT count(*)::int FROM classes WHERE active=true) AS classes,(SELECT COALESCE(sum(balance_cents),0)::text FROM fee_balances) AS outstanding_cents,(SELECT COALESCE(sum(amount_cents),0)::text FROM payments WHERE reversed_at IS NULL AND payment_date>=$1::date-date_part('day',$1::date)::int+1 AND payment_date<=$1::date) AS collected_cents`,
        [day],
      );
      stats = counts;
    } else if (u.role === 'TEACHER') {
      const [counts] = await db.query(
        `SELECT count(DISTINCT(class_id,section_id))::int AS classes,count(DISTINCT subject_id)::int AS subjects FROM teacher_assignments WHERE teacher_id=$1 AND active=true AND ($2::uuid IS NULL OR year_id=$2)`,
        [u.teacher_id, year],
      );
      stats = counts;
    } else {
      const [counts] = await db.query(
        `SELECT (SELECT COALESCE(sum(balance_cents),0)::text FROM fee_balances WHERE student_id=$1) AS outstanding_cents,(SELECT count(*)::int FROM result_snapshots WHERE student_id=$1) AS results`,
        [u.student_id],
      );
      stats = counts;
    }
    let upcomingWhere = 'es.exam_date>=$1';
    const ep: unknown[] = [day];
    if (u.role === 'TEACHER') {
      ep.push(u.teacher_id);
      upcomingWhere +=
        ' AND EXISTS(SELECT 1 FROM teacher_assignments a WHERE a.teacher_id=$2 AND a.active=true AND a.year_id=e.year_id AND a.class_id=e.class_id AND a.subject_id=es.subject_id)';
    }
    if (u.role === 'STUDENT') {
      ep.push(u.student_id);
      upcomingWhere +=
        " AND e.status='published' AND EXISTS(SELECT 1 FROM result_snapshots r WHERE r.exam_id=e.id AND r.student_id=$2)";
    }
    const upcoming = await db.query(
      `SELECT es.exam_date,e.name,s.name AS subject_name,c.name AS class_name FROM exam_subjects es JOIN examinations e ON e.id=es.exam_id JOIN subjects s ON s.id=es.subject_id JOIN classes c ON c.id=e.class_id WHERE ${upcomingWhere} ORDER BY es.exam_date LIMIT 5`,
      ep,
    );
    const activity =
      u.role === 'PRINCIPAL'
        ? await db.query(
            'SELECT a.action,a.entity_type,a.created_at,u.name FROM audit_logs a LEFT JOIN users u ON u.id=a.actor_id ORDER BY a.id DESC LIMIT 5',
          )
        : [];
    return {
      stats,
      attendance: attendanceSummary(attendanceRows as { status: string; count: number }[]),
      history: attendanceSummary(history as { status: string; count: number }[]),
      daily,
      upcoming,
      activity,
      date: day,
    };
  });
  app.get('/api/audit', async (req) => {
    principal(req.user);
    const q = queryOf(req),
      p: unknown[] = [],
      w = ['true'];
    search(w, p, q, ['a.action', 'a.entity_type', 'u.name']);
    if (q.from) {
      p.push(date.parse(q.from));
      w.push(`a.created_at>=$${p.length}::date`);
    }
    if (q.to) {
      p.push(date.parse(q.to));
      w.push(`a.created_at<$${p.length}::date+1`);
    }
    return page(
      db,
      'a.*,u.name AS actor_name',
      'FROM audit_logs a LEFT JOIN users u ON u.id=a.actor_id',
      w.join(' AND '),
      p,
      q,
      'a.id DESC',
    );
  });
  app.get('/api/reports/:kind', async (req, reply) => {
    principal(req.user);
    const kind = (req.params as { kind: string }).kind,
      q = queryOf(req),
      p: unknown[] = [],
      w = ['true'];
    let select = '',
      from = '',
      order = '',
      dateColumn = '';
    const keys: Record<string, string> = {};
    if (kind === 'students') {
      select =
        's.admission_no,s.name,s.gender,s.phone,s.status,y.name AS academic_year,c.name AS class,se.name AS section,e.started_on,e.ended_on,e.outcome';
      from =
        'FROM students s LEFT JOIN enrollments e ON e.student_id=s.id LEFT JOIN academic_years y ON y.id=e.year_id LEFT JOIN classes c ON c.id=e.class_id LEFT JOIN sections se ON se.id=e.section_id';
      order = 's.name,e.started_on DESC';
      dateColumn = 's.admission_date';
      Object.assign(keys, {
        year_id: 'e.year_id',
        class_id: 'e.class_id',
        section_id: 'e.section_id',
      });
      search(w, p, q, ['s.name', 's.admission_no']);
    } else if (kind === 'teachers') {
      select = 't.employee_no,t.name,t.phone,t.email,t.qualification,t.joining_date,t.active';
      from = 'FROM teachers t';
      order = 't.name';
      dateColumn = 't.joining_date';
      search(w, p, q, ['t.name', 't.employee_no']);
    } else if (kind === 'attendance') {
      select = 'a.date,s.admission_no,s.name,c.name AS class,se.name AS section,a.status';
      from =
        'FROM attendance a JOIN enrollments e ON e.id=a.enrollment_id JOIN students s ON s.id=e.student_id JOIN classes c ON c.id=e.class_id JOIN sections se ON se.id=e.section_id';
      order = 'a.date DESC,s.name';
      dateColumn = 'a.date';
      Object.assign(keys, {
        year_id: 'e.year_id',
        class_id: 'e.class_id',
        section_id: 'e.section_id',
        student_id: 'e.student_id',
      });
      search(w, p, q, ['s.name', 's.admission_no']);
    } else if (kind === 'attendance-summary') {
      select =
        's.admission_no,s.name,c.name AS class,se.name AS section,x.present,x.late,x.absent,x.leave,round(100.0*(x.present+x.late)/nullif(x.present+x.late+x.absent,0),1) AS attendance_percentage';
      const pp: unknown[] = [];
      const aw = ['true'];
      if (q.from) {
        pp.push(date.parse(q.from));
        aw.push(`date>=$${pp.length}`);
      }
      if (q.to) {
        pp.push(date.parse(q.to));
        aw.push(`date<=$${pp.length}`);
      }
      p.push(...pp);
      from = `FROM (SELECT enrollment_id,count(*) FILTER(WHERE status='Present') AS present,count(*) FILTER(WHERE status='Late') AS late,count(*) FILTER(WHERE status='Absent') AS absent,count(*) FILTER(WHERE status='Leave') AS leave FROM attendance WHERE ${aw.join(' AND ')} GROUP BY enrollment_id) x JOIN enrollments e ON e.id=x.enrollment_id JOIN students s ON s.id=e.student_id JOIN classes c ON c.id=e.class_id JOIN sections se ON se.id=e.section_id`;
      order = 's.name';
      Object.assign(keys, {
        year_id: 'e.year_id',
        class_id: 'e.class_id',
        section_id: 'e.section_id',
        student_id: 'e.student_id',
      });
      search(w, p, q, ['s.name', 's.admission_no']);
    } else if (kind === 'results') {
      select =
        "r.data->'student'->>'admission_no' AS admission_no,r.data->'student'->>'name' AS name,r.data->'student'->>'class_name' AS class,r.data->'student'->>'section_name' AS section,ex.name AS exam,r.data->>'obtained' AS obtained,r.data->>'maximum' AS maximum,r.data->>'percentage' AS percentage,r.data->>'grade' AS grade,r.data->>'passed' AS passed";
      from = 'FROM result_snapshots r JOIN examinations ex ON ex.id=r.exam_id';
      order = 'ex.name,r.student_id';
      dateColumn = 'r.published_at';
      Object.assign(keys, {
        year_id: 'ex.year_id',
        class_id: 'ex.class_id',
        section_id: "r.data->'student'->>'section_id'",
        exam_id: 'ex.id',
        student_id: 'r.student_id',
      });
      search(w, p, q, ["r.data->'student'->>'name'", "r.data->'student'->>'admission_no'"]);
    } else if (kind === 'class-performance') {
      select =
        'x.academic_year,x.class,x.section,x.exam,x.students,x.passed,x.failed,x.average_percentage,x.highest_percentage,x.lowest_percentage';
      from = `FROM (
        SELECT ex.id AS exam_id,ex.year_id,ex.class_id,y.name AS academic_year,c.name AS class,
          r.data->'student'->>'section_id' AS section_id,r.data->'student'->>'section_name' AS section,ex.name AS exam,
          count(*)::int AS students,count(*) FILTER(WHERE (r.data->>'passed')::boolean)::int AS passed,
          count(*) FILTER(WHERE NOT (r.data->>'passed')::boolean)::int AS failed,
          round(avg((r.data->>'percentage')::numeric),2) AS average_percentage,
          max((r.data->>'percentage')::numeric) AS highest_percentage,
          min((r.data->>'percentage')::numeric) AS lowest_percentage,max(r.published_at) AS published_at
        FROM result_snapshots r JOIN examinations ex ON ex.id=r.exam_id
        JOIN academic_years y ON y.id=ex.year_id JOIN classes c ON c.id=ex.class_id
        GROUP BY ex.id,y.name,c.name,r.data->'student'->>'section_id',r.data->'student'->>'section_name'
      ) x`;
      order = 'x.academic_year,x.class,x.section,x.exam';
      dateColumn = 'x.published_at';
      Object.assign(keys, {
        year_id: 'x.year_id',
        class_id: 'x.class_id',
        section_id: 'x.section_id',
        exam_id: 'x.exam_id',
      });
      search(w, p, q, ['x.class', 'x.section', 'x.exam']);
    } else if (kind === 'outstanding') {
      select =
        's.admission_no,s.name,c.name AS class,se.name AS section,f.period,f.due_date,fs.name AS fee,(f.amount_cents-f.concession_cents)/100.0 AS charged,f.paid_cents/100.0 AS paid,f.balance_cents/100.0 AS outstanding';
      from =
        'FROM fee_balances f JOIN students s ON s.id=f.student_id JOIN classes c ON c.id=f.class_id JOIN sections se ON se.id=f.section_id JOIN fee_structures fs ON fs.id=f.structure_id';
      order = 'f.due_date,s.name';
      dateColumn = 'f.due_date';
      w.push('f.balance_cents>0');
      Object.assign(keys, {
        year_id: 'f.year_id',
        class_id: 'f.class_id',
        section_id: 'f.section_id',
        student_id: 'f.student_id',
      });
      search(w, p, q, ['s.name', 's.admission_no']);
    } else if (kind === 'payments') {
      select =
        'p.receipt_no,p.payment_date,s.admission_no,s.name,f.period,p.method,p.amount_cents/100.0 AS amount,p.reversed_at,p.reversal_reason,CASE WHEN p.reversed_at IS NULL THEN p.amount_cents/100.0 ELSE 0 END AS net_collection';
      from =
        'FROM payments p JOIN fee_obligations f ON f.id=p.obligation_id JOIN enrollments e ON e.id=f.enrollment_id JOIN students s ON s.id=f.student_id';
      order = 'p.payment_date DESC,p.receipt_no DESC';
      dateColumn = 'p.payment_date';
      Object.assign(keys, {
        year_id: 'e.year_id',
        class_id: 'e.class_id',
        section_id: 'e.section_id',
        student_id: 's.id',
      });
      search(w, p, q, ['s.name', 's.admission_no', 'p.receipt_no::text']);
    } else assert(false, 'Unknown report.', 404);
    filter(w, p, q, keys);
    if (dateColumn && q.from) {
      p.push(date.parse(q.from));
      w.push(`${dateColumn}>=$${p.length}::date`);
    }
    if (dateColumn && q.to) {
      p.push(date.parse(q.to));
      w.push(`${dateColumn}<$${p.length}::date+1`);
    }
    if (q.format === 'csv') {
      const [{ count }] = await db.query(
        `SELECT count(*)::int AS count ${from} WHERE ${w.join(' AND ')}`,
        p,
      );
      assert(count <= 10000, 'More than 10,000 rows match. Narrow the filters before exporting.');
      const rows = await db.query(
        `SELECT ${select} ${from} WHERE ${w.join(' AND ')} ORDER BY ${order}`,
        p,
      );
      return reply
        .header('Content-Disposition', `attachment; filename="school-${kind}.csv"`)
        .type('text/csv; charset=utf-8')
        .send(csvText(rows));
    }
    return page(db, select, from, w.join(' AND '), p, q, order);
  });
}
