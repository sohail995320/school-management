import {
  Users,
  GraduationCap,
  Wallet,
  ArrowUpRight,
  ClipboardCheck,
  BookOpen,
  CalendarDays,
  Plus,
  ArrowRight,
  CheckCircle2,
  NotebookPen,
} from 'lucide-react';
import { useData, url } from '../api';
import { useApp } from '../context';
import {
  PageHeader,
  Stat,
  CardTitle,
  Button,
  Loading,
  ErrorState,
  Empty,
  Badge,
  dateLabel,
  LinkButton,
} from '../components/ui';
import { formatMoney, type Row } from '../../shared/types';
export default function Dashboard() {
  const { user, data, navigate } = useApp(),
    d = useData('dashboard'),
    notices = useData(url('notices', { pageSize: 3 })),
    tt = useData(
      url('timetable', {
        year_id: data.settings.current_year_id,
        day: ((new Date(data.today + 'T12:00:00').getDay() + 6) % 7) + 1,
        pageSize: 5,
      }),
    ),
    hw = useData(
      user.role !== 'PRINCIPAL'
        ? url('homework', { year_id: data.settings.current_year_id, status: 'active', pageSize: 3 })
        : null,
    );
  if (d.error) return <ErrorState message={d.error} retry={d.refresh} />;
  if (!d.data) return <Loading />;
  const v = d.data,
    s = v.stats,
    isPrincipal = user.role === 'PRINCIPAL',
    isTeacher = user.role === 'TEACHER';
  const att = user.role === 'STUDENT' ? v.history : v.attendance;
  const days = Array.from({ length: 7 }, (_, i) => {
    const day = new Date(v.date + 'T12:00:00');
    day.setDate(day.getDate() - 6 + i);
    const key = day.toISOString().slice(0, 10);
    const rows = v.daily.filter((r: Row) => String(r.date).slice(0, 10) === key);
    return {
      key,
      label: day.toLocaleDateString('en', { weekday: 'short' }),
      present: rows
        .filter((r: Row) => ['Present', 'Late'].includes(r.status))
        .reduce((n: number, r: Row) => n + Number(r.count), 0),
      absent: rows
        .filter((r: Row) => r.status === 'Absent')
        .reduce((n: number, r: Row) => n + Number(r.count), 0),
    };
  });
  const maximum = Math.max(1, ...days.map((x) => x.present + x.absent));
  return (
    <>
      <PageHeader
        eyebrow={new Date(v.date + 'T12:00:00')
          .toLocaleDateString('en-GB', {
            weekday: 'long',
            day: 'numeric',
            month: 'long',
            year: 'numeric',
          })
          .toUpperCase()}
        title={`Welcome back, ${user.name.split(' ')[0]}.`}
        description={
          isPrincipal
            ? "Here's what's happening across your school today."
            : isTeacher
              ? 'Your classes, your students, and the day ahead.'
              : 'Your school day, all in one place.'
        }
        action={
          <Button
            onClick={() =>
              navigate(isPrincipal ? 'students' : isTeacher ? 'attendance' : 'timetable')
            }
          >
            {isPrincipal ? <Plus size={17} /> : <CalendarDays size={17} />}{' '}
            {isPrincipal ? 'Manage students' : isTeacher ? 'Take attendance' : 'My timetable'}
          </Button>
        }
      />
      <div className="stats-grid">
        {isPrincipal ? (
          <>
            <Stat
              label="Active students"
              value={s.students}
              detail={`${s.pending} admission${s.pending === 1 ? '' : 's'} awaiting activation`}
              icon={<Users size={20} />}
              accent
            />
            <Stat
              label="Teaching team"
              value={s.teachers}
              detail={`${s.classes} active classes across the school`}
              icon={<GraduationCap size={20} />}
            />
            <Stat
              label="Collected this month"
              value={formatMoney(s.collected_cents, data.settings.currency)}
              detail="Confirmed payments, excluding reversals"
              icon={<Wallet size={20} />}
            />
            <Stat
              label="Outstanding fees"
              value={formatMoney(s.outstanding_cents, data.settings.currency)}
              detail="Open balances across all academic years"
              icon={<ArrowUpRight size={20} />}
            />
          </>
        ) : isTeacher ? (
          <>
            <Stat
              label="Assigned classes"
              value={s.classes}
              detail="Class and section groups this year"
              icon={<Users size={20} />}
              accent
            />
            <Stat
              label="Teaching subjects"
              value={s.subjects}
              detail="Your active academic assignments"
              icon={<BookOpen size={20} />}
            />
            <Stat
              label="Attendance today"
              value={att.percentage == null ? '—' : `${att.percentage}%`}
              detail={`${att.present + att.late} present · ${att.absent} absent`}
              icon={<ClipboardCheck size={20} />}
            />
            <Stat
              label="Lessons today"
              value={tt.data?.total ?? '—'}
              detail="From your current timetable"
              icon={<CalendarDays size={20} />}
            />
          </>
        ) : (
          <>
            <Stat
              label="My class"
              value={
                data.enrollment
                  ? `${data.enrollment.class_name} · ${data.enrollment.section_name}`
                  : 'Unassigned'
              }
              detail={data.enrollment?.admission_no || 'Ask your Principal about enrollment'}
              icon={<GraduationCap size={20} />}
              accent
            />
            <Stat
              label="My attendance"
              value={att.percentage == null ? '—' : `${att.percentage}%`}
              detail="Present + late; approved leave excluded"
              icon={<ClipboardCheck size={20} />}
            />
            <Stat
              label="Published results"
              value={s.results}
              detail="Report cards ready to view"
              icon={<NotebookPen size={20} />}
            />
            <Stat
              label="Outstanding fees"
              value={formatMoney(s.outstanding_cents, data.settings.currency)}
              detail="View your payment history for details"
              icon={<Wallet size={20} />}
            />
          </>
        )}
      </div>
      <div className="dashboard-main">
        <section className="card attendance-card">
          <CardTitle
            title={user.role === 'STUDENT' ? 'Your attendance this week' : 'Attendance at a glance'}
            description="Recorded attendance over the last seven days"
            action={<LinkButton onClick={() => navigate('attendance')}>View register</LinkButton>}
          />
          <div className="chart-summary">
            <strong>{v.attendance.percentage == null ? '—' : v.attendance.percentage + '%'}</strong>
            <span>attendance today</span>
            <div className="legend">
              <span>
                <i className="present-dot" />
                Present & late
              </span>
              <span>
                <i className="absent-dot" />
                Absent
              </span>
            </div>
          </div>
          <div
            className="bar-chart"
            role="img"
            aria-label="Attendance chart for the past seven days"
          >
            {days.map((day) => (
              <div className="bar-column" key={day.key}>
                <div className="bar-track">
                  <div
                    className="chart-bar"
                    style={{ height: `${(day.present / maximum) * 100}%` }}
                    title={`${day.label}: ${day.present} present or late`}
                  />
                  <div
                    className="chart-bar absent"
                    style={{ height: `${(day.absent / maximum) * 100}%` }}
                    title={`${day.label}: ${day.absent} absent`}
                  />
                </div>
                <span>{day.label}</span>
              </div>
            ))}
          </div>
          <div className="attendance-bottom">
            <span>
              <strong>{v.attendance.present}</strong> Present
            </span>
            <span>
              <strong>{v.attendance.absent}</strong> Absent
            </span>
            <span>
              <strong>{v.attendance.late}</strong> Late
            </span>
            <span>
              <strong>{v.attendance.leave}</strong> On leave
            </span>
          </div>
        </section>
        <section className="quick-card">
          <span className="eyebrow">A LITTLE LESS ADMIN</span>
          <h2>
            {isPrincipal
              ? 'Keep your school moving.'
              : isTeacher
                ? 'Ready for a great lesson?'
                : 'Your next chapter starts here.'}
          </h2>
          <p>
            {isPrincipal
              ? 'Everything you need for an organized school day, just a click away.'
              : isTeacher
                ? 'The essentials for your classroom are right here.'
                : 'Stay on top of your classes, homework and progress.'}
          </p>
          <div className="quick-links">
            {(isPrincipal
              ? [
                  ['New admission', 'admissions', Users],
                  ['Record a payment', 'fees', Wallet],
                  ['Publish an announcement', 'notices', BookOpen],
                ]
              : isTeacher
                ? [
                    ['Take attendance', 'attendance', ClipboardCheck],
                    ['Enter examination marks', 'examinations', NotebookPen],
                    ['Share homework', 'homework', BookOpen],
                  ]
                : [
                    ['View my report cards', 'examinations', NotebookPen],
                    ['Check my homework', 'homework', BookOpen],
                    ['See my timetable', 'timetable', CalendarDays],
                  ]
            ).map(([label, path, Icon]: any) => (
              <button key={path} onClick={() => navigate(path)}>
                <Icon size={18} />
                {label}
                <ArrowRight size={17} />
              </button>
            ))}
          </div>
        </section>
      </div>
      <div className="dashboard-lower">
        <section className="card">
          <CardTitle
            title="Noticeboard"
            description="The latest from your school"
            action={<LinkButton onClick={() => navigate('notices')}>View all</LinkButton>}
          />
          {notices.error ? (
            <ErrorState message={notices.error} />
          ) : notices.data?.items.length ? (
            <div className="notice-list">
              {notices.data.items.map((n: Row, i: number) => (
                <button key={n.id} className="notice-item" onClick={() => navigate('notices')}>
                  <span className={`notice-icon tone-${i}`}>
                    <BookOpen size={18} />
                  </span>
                  <div>
                    <strong>{n.title}</strong>
                    <p>{n.content}</p>
                    <span>
                      {dateLabel(n.publish_date)} <i>·</i>{' '}
                      {n.audience === 'all' ? 'Entire school' : n.audience}
                    </span>
                  </div>
                  <ArrowUpRight size={16} />
                </button>
              ))}
            </div>
          ) : (
            <Empty
              title="A quiet noticeboard"
              description="School announcements will appear here."
            />
          )}
        </section>
        <section className="card">
          <CardTitle
            title={isPrincipal ? 'Upcoming examinations' : "Today's timetable"}
            description={
              isPrincipal
                ? 'The next milestones on your calendar'
                : 'Your scheduled classes for today'
            }
            action={
              <LinkButton onClick={() => navigate(isPrincipal ? 'examinations' : 'timetable')}>
                View all
              </LinkButton>
            }
          />
          {isPrincipal ? (
            v.upcoming.length ? (
              <div className="schedule-list">
                {v.upcoming.map((e: Row, i: number) => (
                  <div className="schedule-item" key={i}>
                    <span className="date-tile">
                      <strong>{new Date(e.exam_date).getDate()}</strong>
                      <small>
                        {new Date(e.exam_date).toLocaleDateString('en', { month: 'short' })}
                      </small>
                    </span>
                    <div>
                      <strong>{e.name}</strong>
                      <span>
                        {e.class_name} · {e.subject_name}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <Empty
                title="No upcoming examinations"
                description="New examination schedules will appear here."
              />
            )
          ) : tt.data?.items.length ? (
            <div className="schedule-list">
              {tt.data.items.map((t: Row) => (
                <div className="schedule-item" key={t.id}>
                  <span className="time-tile">{t.start_time.slice(0, 5)}</span>
                  <div>
                    <strong>{t.subject_name}</strong>
                    <span>
                      {t.class_name} · {t.section_name} {t.room && `· ${t.room}`}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <Empty
              title="No lessons scheduled today"
              description="Enjoy a little breathing room."
            />
          )}
        </section>
      </div>
      {isPrincipal ? (
        <section className="card activity-card">
          <CardTitle
            title="Recent activity"
            action={<LinkButton onClick={() => navigate('audit')}>Audit history</LinkButton>}
          />
          {v.activity.length ? (
            <div className="activity-list">
              {v.activity.map((a: Row, i: number) => (
                <div key={i}>
                  <span className="activity-dot">
                    <CheckCircle2 size={15} />
                  </span>
                  <p>
                    <strong>{a.action.replaceAll('_', ' ')}</strong>
                    <span>
                      {a.name || 'Setup'} · {a.entity_type.replaceAll('_', ' ')}
                    </span>
                  </p>
                  <time>
                    {new Date(a.created_at).toLocaleTimeString('en', {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </time>
                </div>
              ))}
            </div>
          ) : (
            <Empty
              title="Your school starts here"
              description="Add the academic year, classes and subjects to get started."
              action={<Button onClick={() => navigate('academics')}>Set up academics</Button>}
            />
          )}
        </section>
      ) : (
        <section className="card">
          <CardTitle
            title="Homework to keep in view"
            action={<LinkButton onClick={() => navigate('homework')}>View homework</LinkButton>}
          />
          {hw.data?.items.length ? (
            <div className="homework-preview">
              {hw.data.items.map((h: Row) => (
                <button key={h.id} onClick={() => navigate('homework')}>
                  <Badge>{h.subject_name}</Badge>
                  <strong>{h.title}</strong>
                  <span>Due {dateLabel(h.due_date)}</span>
                </button>
              ))}
            </div>
          ) : (
            <Empty title="No active homework" description="Shared assignments will appear here." />
          )}
        </section>
      )}
    </>
  );
}
