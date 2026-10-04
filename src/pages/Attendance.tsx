import { useEffect, useState } from 'react';
import { Save, CheckCheck, CalendarDays } from 'lucide-react';
import { api, useData, url } from '../api';
import { useApp } from '../context';
import { AcademicFilters } from '../components/AcademicFilters';
import {
  PageHeader,
  Table,
  Pagination,
  Person,
  Badge,
  Button,
  ErrorState,
  Empty,
  Spinner,
  dateLabel,
  Select,
} from '../components/ui';
import type { Row } from '../../shared/types';
export default function Attendance() {
  const { user, data, notify } = useApp(),
    canWrite = user.role !== 'STUDENT';
  const [tab, setTab] = useState(canWrite ? 'register' : 'history'),
    [f, setF] = useState<Row>({
      year_id: data.settings.current_year_id || '',
      class_id: '',
      section_id: '',
      date: data.today,
      from: data.today.slice(0, 8) + '01',
      to: data.today,
      page: 1,
      status: '',
    }),
    [records, setRecords] = useState<Row[]>([]),
    [dirty, setDirty] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  const ready = f.year_id && f.class_id && f.section_id;
  const roster = useData(
      tab === 'register' && ready
        ? url('attendance/roster', {
            year_id: f.year_id,
            class_id: f.class_id,
            section_id: f.section_id,
            date: f.date,
          })
        : null,
      false,
    ),
    history = useData(tab === 'history' ? url('attendance', f) : null);
  useEffect(() => {
    setRecords(roster.data?.items.map((r: Row) => ({ ...r, status: r.status || 'Present' })) || []);
    setDirty(false);
    setError('');
  }, [roster.data]);
  useEffect(() => {
    if (!dirty) return;
    const fn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
    };
    window.addEventListener('beforeunload', fn);
    return () => window.removeEventListener('beforeunload', fn);
  }, [dirty]);
  const save = async () => {
    setBusy(true);
    setError('');
    try {
      await api('attendance', {
        method: 'POST',
        body: {
          year_id: f.year_id,
          class_id: f.class_id,
          section_id: f.section_id,
          date: f.date,
          records: records.map((r) => ({
            enrollment_id: r.enrollment_id,
            status: r.status,
            version: r.version ?? null,
          })),
        },
      });
      notify('Attendance saved.');
      setDirty(false);
      roster.refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <PageHeader
        eyebrow="EVERY SCHOOL DAY COUNTS"
        title={canWrite ? 'Attendance' : 'My attendance'}
        description={
          canWrite
            ? 'A quick roll call. An accurate record. Start with a class and section.'
            : 'Your recorded attendance, with clear daily and monthly history.'
        }
      />
      {canWrite && (
        <div className="tabs">
          {['register', 'history'].map((t) => (
            <button className={tab === t ? 'active' : ''} key={t} onClick={() => setTab(t)}>
              {t === 'register' ? 'Daily register' : 'Attendance history'}
            </button>
          ))}
        </div>
      )}
      <section className="card">
        <div className="table-toolbar">
          <div className="toolbar-filters">
            <AcademicFilters values={f} onChange={setF} />
            {tab === 'register' ? (
              <label className="filter-field">
                <span>Date</span>
                <input
                  type="date"
                  value={f.date}
                  max={data.today}
                  onChange={(e) => setF({ ...f, date: e.target.value })}
                />
              </label>
            ) : (
              <>
                <label className="filter-field">
                  <span>From</span>
                  <input
                    type="date"
                    value={f.from}
                    onChange={(e) => setF({ ...f, from: e.target.value, page: 1 })}
                  />
                </label>
                <label className="filter-field">
                  <span>To</span>
                  <input
                    type="date"
                    value={f.to}
                    onChange={(e) => setF({ ...f, to: e.target.value, page: 1 })}
                  />
                </label>
                <Select
                  label="Status"
                  value={f.status}
                  onChange={(v) => setF({ ...f, status: v, page: 1 })}
                  options={['Present', 'Absent', 'Late', 'Leave'].map((v) => ({
                    value: v,
                    label: v,
                  }))}
                />
              </>
            )}
          </div>
        </div>
        {tab === 'register' ? (
          <>
            {!ready ? (
              <Empty
                title="Ready for roll call?"
                description="Choose an academic year, class and section to open the register."
              />
            ) : (
              <>
                {roster.error && <ErrorState message={roster.error} retry={roster.refresh} />}{' '}
                {!!records.length && (
                  <div className="register-summary">
                    <span>
                      <strong>{records.length}</strong> students · {dateLabel(f.date)}{' '}
                      {dirty && <Badge tone="amber">Unsaved changes</Badge>}
                    </span>
                    <Button
                      variant="small secondary"
                      disabled={busy}
                      onClick={() => {
                        setRecords(records.map((r) => ({ ...r, status: 'Present' })));
                        setDirty(true);
                      }}
                    >
                      <CheckCheck size={16} />
                      Mark all present
                    </Button>
                  </div>
                )}
                <Table
                  loading={roster.loading}
                  rows={records}
                  columns={[
                    {
                      key: 'name',
                      label: 'Student',
                      render: (r, i) => <Person name={r.name} sub={r.admission_no} index={i} />,
                    },
                    {
                      key: 'previous',
                      label: 'Record',
                      render: (r) => (
                        <span className="muted">
                          {r.version ? 'Previously saved' : 'New entry'}
                        </span>
                      ),
                    },
                    {
                      key: 'status',
                      label: 'Attendance',
                      render: (r) => (
                        <div className="attendance-options">
                          {['Present', 'Absent', 'Late', 'Leave'].map((s) => (
                            <button
                              key={s}
                              disabled={busy}
                              className={`attendance-choice ${r.status === s ? s.toLowerCase() + ' selected' : ''}`}
                              onClick={() => {
                                setRecords(
                                  records.map((x) =>
                                    x.enrollment_id === r.enrollment_id ? { ...x, status: s } : x,
                                  ),
                                );
                                setDirty(true);
                              }}
                              aria-pressed={r.status === s}
                              aria-label={`${r.name}: ${s}`}
                            >
                              {s}
                            </button>
                          ))}
                        </div>
                      ),
                    },
                  ]}
                  empty={
                    <Empty
                      title="No students for this date"
                      description="Check enrollment dates, or select another class and section."
                    />
                  }
                />
                {error && <ErrorState message={error} retry={roster.refresh} />}{' '}
                {!!records.length && (
                  <div className="action-footer">
                    <span>
                      Existing records are loaded automatically. Leave is excluded from the
                      attendance rate.
                    </span>
                    <Button onClick={save} disabled={busy || roster.loading}>
                      {busy ? <Spinner /> : <Save size={17} />}Save attendance
                    </Button>
                  </div>
                )}
              </>
            )}
          </>
        ) : (
          <>
            {history.error && <ErrorState message={history.error} retry={history.refresh} />}
            <Table
              loading={history.loading && !history.data}
              rows={history.data?.items || []}
              columns={[
                { key: 'date', label: 'Date', render: (r) => dateLabel(r.date) },
                {
                  key: 'student_name',
                  label: 'Student',
                  render: (r) => <Person name={r.student_name} sub={r.admission_no} />,
                },
                {
                  key: 'class_name',
                  label: 'Class / section',
                  render: (r) => `${r.class_name} · ${r.section_name}`,
                },
                { key: 'status', label: 'Status', render: (r) => <Badge>{r.status}</Badge> },
              ]}
            />
            {history.data && (
              <Pagination data={history.data} onPage={(page) => setF({ ...f, page })} />
            )}
          </>
        )}
      </section>
      <p className="helper-note">
        Attendance rate = (Present + Late) ÷ (Present + Late + Absent).{' '}
        {canWrite &&
          `Teachers can edit the last ${data.settings.attendance_edit_days} days; the Principal can correct earlier dates in an open year.`}
      </p>
    </>
  );
}
