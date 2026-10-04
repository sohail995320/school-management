import 'dotenv/config';
import { writeFile } from 'node:fs/promises';
import { connectDatabase, migrate } from '../server/db';
import { buildApp } from '../server/app';
import { seedFixture, testPassword, currentDay, shiftDate } from '../tests/helpers';
import { randomUUID } from 'node:crypto';
if (process.env.NODE_ENV === 'production' || process.env.DATABASE_URL)
  throw new Error(
    'Demo seeding is restricted to the separate local demo database. Remove DATABASE_URL before running this command.',
  );
process.env.LOCAL_DB_DIR = '.data/demo';
process.env.APP_ORIGIN = 'http://localhost:5173';
const db = await connectDatabase();
await migrate(db);
const app = await buildApp(db, { testing: true });
try {
  const [{ count }] = await db.query('SELECT count(*)::int AS count FROM users');
  if (!count) {
    const f = await seedFixture(db, app),
      p = f.p,
      day = f.day;
    const names = [
      'Hania Malik',
      'Hamza Iqbal',
      'Mariam Shah',
      'Bilal Hussain',
      'Amina Yusuf',
      'Usman Ali',
      'Noor Fatima',
      'Ibrahim Raza',
      'Hafsa Tariq',
      'Ahmad Farooq',
      'Zoya Nadeem',
      'Abdullah Saeed',
      'Sana Iftikhar',
      'Daniyal Asif',
      'Anaya Khan',
    ];
    for (const [i, name] of names.entries()) {
      await p('POST', 'students', {
        admission_no: `ADM-${String(i + 4).padStart(3, '0')}`,
        name,
        dob: `${f.year - 12}-04-${String(i + 1).padStart(2, '0')}`,
        gender: i % 2 ? 'Male' : 'Female',
        phone: `0300 000 ${String(i + 4).padStart(4, '0')}`,
        address: 'Timergara',
        admission_date: f.first,
        status: 'active',
        enrollment: {
          year_id: f.academic.id,
          class_id: i > 9 ? f.otherClass.id : f.cls.id,
          section_id: i > 9 ? f.otherSection.id : f.section.id,
          started_on: f.first,
        },
      });
    }
    await p('POST', 'students', {
      admission_no: 'ADM-019',
      name: 'Arham Siddiq',
      dob: `${f.year - 12}-02-11`,
      gender: 'Male',
      admission_date: day,
      status: 'pending',
    });
    const english = await p('POST', 'subjects', { name: 'English', code: 'ENG' }),
      engTeacher = await p('POST', 'teachers', {
        name: 'Amina Siddiqui',
        employee_no: 'T-003',
        joining_date: f.first,
        qualification: 'MA English',
        phone: '0300 000 0103',
      });
    await p('POST', 'class-subjects', {
      year_id: f.academic.id,
      class_id: f.cls.id,
      subject_id: english.id,
    });
    const ea = await p('POST', 'teacher-assignments', {
      year_id: f.academic.id,
      class_id: f.cls.id,
      section_id: f.section.id,
      subject_id: english.id,
      teacher_id: engTeacher.id,
    });
    await p('POST', 'teachers', {
      name: 'Hamza Farooq',
      employee_no: 'T-004',
      joining_date: f.first,
      qualification: 'MEd',
      phone: '0300 000 0104',
    });
    for (let offset = 0; offset < 7; offset++) {
      const date = shiftDate(day, -offset);
      if (date < f.first) continue;
      for (const [cls, sec] of [
        [f.cls, f.section],
        [f.otherClass, f.otherSection],
      ]) {
        const roster = await p(
          'GET',
          `attendance/roster?year_id=${f.academic.id}&class_id=${cls.id}&section_id=${sec.id}&date=${date}`,
        );
        await p('POST', 'attendance', {
          year_id: f.academic.id,
          class_id: cls.id,
          section_id: sec.id,
          date,
          records: roster.items.map((r: any, i: number) => ({
            enrollment_id: r.enrollment_id,
            status:
              i % 9 === offset % 3
                ? 'Absent'
                : i % 7 === 0
                  ? 'Late'
                  : i === 8
                    ? 'Leave'
                    : 'Present',
            version: null,
          })),
        });
      }
    }
    for (let day = 1; day <= 6; day++) {
      await p('POST', 'timetable', {
        assignment_id: f.ta.id,
        day,
        period: 'Period 1',
        start_time: '08:00',
        end_time: '08:40',
        room: 'Room 07',
      });
      await p('POST', 'timetable', {
        assignment_id: ea.id,
        day,
        period: 'Period 2',
        start_time: '08:40',
        end_time: '09:20',
        room: 'Room 07',
      });
      await p('POST', 'timetable', {
        assignment_id: f.ota.id,
        day,
        period: 'Period 1',
        start_time: '08:00',
        end_time: '08:40',
        room: 'Science lab',
      });
    }
    const examDate = shiftDate(day, -7) < f.first ? f.first : shiftDate(day, -7);
    const exam = await p('POST', 'examinations', {
      name: 'Monthly Assessment',
      year_id: f.academic.id,
      class_id: f.cls.id,
      grade_rules: [
        { min: 80, grade: 'A+' },
        { min: 70, grade: 'A' },
        { min: 60, grade: 'B' },
        { min: 50, grade: 'C' },
        { min: 40, grade: 'D' },
        { min: 0, grade: 'F' },
      ],
    });
    for (const subj of [f.subject, english]) {
      const es = await p('POST', 'exam-subjects', {
        exam_id: exam.id,
        subject_id: subj.id,
        exam_date: examDate,
        max_marks: 100,
        pass_marks: 40,
      });
      const roster = await p(
        'GET',
        `marks/roster?exam_subject_id=${es.id}&section_id=${f.section.id}`,
      );
      await p('POST', 'marks', {
        exam_subject_id: es.id,
        section_id: f.section.id,
        records: roster.items.map((r: any, i: number) => ({
          enrollment_id: r.enrollment_id,
          obtained: 63 + ((i * 7) % 35),
          absent: false,
          version: null,
        })),
      });
    }
    await p('POST', `examinations/${exam.id}/status`, { status: 'ready' });
    await p('POST', `examinations/${exam.id}/status`, { status: 'published' });
    const upcomingDate = shiftDate(day, 8) > f.last ? f.last : shiftDate(day, 8);
    const upcoming = await p('POST', 'examinations', {
      name: 'Midterm Examination',
      year_id: f.academic.id,
      class_id: f.cls.id,
      grade_rules: [
        { min: 80, grade: 'A' },
        { min: 60, grade: 'B' },
        { min: 40, grade: 'C' },
        { min: 0, grade: 'F' },
      ],
    });
    for (const subj of [f.subject, english])
      await p('POST', 'exam-subjects', {
        exam_id: upcoming.id,
        subject_id: subj.id,
        exam_date: upcomingDate,
        max_marks: 100,
        pass_marks: 40,
      });
    for (const [cls, sec] of [
      [f.cls, f.section],
      [f.otherClass, f.otherSection],
    ]) {
      const structure = await p('POST', 'fee-structures', {
        name: 'Monthly tuition',
        year_id: f.academic.id,
        class_id: cls.id,
        amount_cents: 450000,
      });
      await p('POST', 'fee-obligations', {
        structure_id: structure.id,
        period: new Date(day + 'T12:00:00').toLocaleDateString('en', {
          month: 'long',
          year: 'numeric',
        }),
        due_date: shiftDate(day, 6),
      });
    }
    const fees = await p('GET', 'fees?pageSize=100');
    for (const [i, fee] of fees.items.entries())
      if (i < 12) {
        await p('POST', 'payments', {
          obligation_id: fee.id,
          amount_cents: i < 7 ? 450000 : 200000,
          payment_date: day,
          method: i % 3 ? 'Cash' : 'Bank transfer',
          note: 'Demo payment',
          idempotency_key: randomUUID(),
        });
      }
    for (const [i, title] of [
      'Practice: fractions & percentages',
      'Reading journal: a new perspective',
      'Science in everyday life',
    ].entries()) {
      await p('POST', 'homework', {
        assignment_id: [f.ta.id, ea.id, f.ota.id][i],
        title,
        description: [
          'Complete exercise 4.2, questions 1–8. Show each step in your notebook. Bring one question you would like to discuss in class.',
          'Read the short story shared in class. Write a 150-word reflection on the main character’s decision, using two examples from the text.',
          'Find three examples of energy transfer at home. Draw and label each example in your science notebook.',
        ][i],
        due_date: shiftDate(day, i + 2),
      });
    }
    for (const [i, title] of [
      'A fresh start to the new month',
      'Midterm examination schedule',
      'Teaching team meeting',
    ].entries())
      await p('POST', 'notices', {
        title,
        content: [
          'A new month brings new opportunities. Please check your timetable, bring your learning materials, and arrive before the first bell. Let’s make it a great month together.',
          'The midterm examination schedule is ready. Teachers will share subject guidance in class. Please keep your homework up to date and ask for support if you need it.',
          'Our next teaching team meeting will focus on student progress and the upcoming assessments. Please bring your class observations.',
        ][i],
        audience: i === 2 ? 'teachers' : 'all',
        publish_date: day,
      });
    console.log('Created a separate fictional demo school.');
  } else console.log('Demo school already exists; keeping its saved records.');
  await writeFile(
    '.env.demo',
    'LOCAL_DB_DIR=.data/demo\nAPP_ORIGIN=http://localhost:5173\nPORT=3001\nNODE_ENV=development\n',
  );
  console.log(
    'Run npm run dev:demo. Demo logins: principal@school.test, teacher@school.test, student@school.test. Password: ' +
      testPassword,
  );
} finally {
  await app.close();
  await db.close();
}
