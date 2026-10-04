import { useEffect, useState } from 'react';
import { Pencil, Eye, Plus, CheckCircle, Send, Undo2, Save } from 'lucide-react';
import { api, useData, url } from '../api';
import { useApp } from '../context';
import { AcademicFilters } from '../components/AcademicFilters';
import { PrintModal, ReportCard } from '../components/PrintDocument';
import {
  PageHeader,
  AddButton,
  Table,
  Pagination,
  Person,
  Badge,
  Button,
  FormDialog,
  Modal,
  ErrorState,
  Loading,
  Empty,
  Spinner,
  Select,
  options,
  dateLabel,
  type Field,
} from '../components/ui';
import type { Row } from '../../shared/types';
const standardGrades = [
  { min: 80, grade: 'A+' },
  { min: 70, grade: 'A' },
  { min: 60, grade: 'B' },
  { min: 50, grade: 'C' },
  { min: 40, grade: 'D' },
  { min: 0, grade: 'F' },
];
function ExamForm({
  exam,
  onClose,
  onSaved,
}: {
  exam: Row | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { data } = useApp(),
    [rules, setRules] = useState<Row[]>(exam?.grade_rules || standardGrades);
  return (
    <FormDialog
      title={exam ? 'Edit examination' : 'Create an examination'}
      description="Grades use minimum percentage thresholds. Each threshold must be unique; include 0%."
      initial={exam || { year_id: data.settings.current_year_id }}
      fields={[
        { key: 'name', label: 'Examination name', span: true },
        {
          key: 'year_id',
          label: 'Academic year',
          type: 'select',
          options: options(data.years.filter((y) => y.status === 'open')),
          disabled: !!exam,
        },
        {
          key: 'class_id',
          label: 'Class',
          type: 'select',
          options: options(data.classes.filter((c) => c.active)),
          disabled: !!exam,
        },
      ]}
      onSave={async (v) => {
        await api(`examinations${exam ? '/' + exam.id : ''}`, {
          method: exam ? 'PUT' : 'POST',
          body: { ...v, grade_rules: rules.map((r) => ({ ...r, min: Number(r.min) })) },
        });
        onSaved();
      }}
      onClose={onClose}
    >
      <div className="field full">
        <span>Grade configuration</span>
        <div className="grade-grid">
          {rules.map((r, i) => (
            <div key={i}>
              <label>
                Grade
                <input
                  aria-label={`Grade ${i + 1}`}
                  value={r.grade}
                  required
                  maxLength={12}
                  onChange={(e) =>
                    setRules(rules.map((x, j) => (i === j ? { ...x, grade: e.target.value } : x)))
                  }
                />
              </label>
              <label>
                Minimum %
                <input
                  aria-label={`Threshold ${i + 1}`}
                  type="number"
                  min="0"
                  max="100"
                  value={r.min}
                  required
                  onChange={(e) =>
                    setRules(rules.map((x, j) => (i === j ? { ...x, min: e.target.value } : x)))
                  }
                />
              </label>
              <button
                type="button"
                className="text-link"
                onClick={() => setRules(rules.filter((_, j) => j !== i))}
                disabled={rules.length <= 2}
              >
                Remove
              </button>
            </div>
          ))}
        </div>
        <Button
          type="button"
          variant="small secondary"
          disabled={rules.length >= 15}
          onClick={() => setRules([...rules, { grade: '', min: 0 }])}
        >
          <Plus size={14} />
          Add grade
        </Button>
      </div>
    </FormDialog>
  );
}
function MarksDialog({ subject, onClose }: { subject: Row; onClose: () => void }) {
  const { data, notify } = useApp(),
    [section, setSection] = useState(''),
    [rows, setRows] = useState<Row[]>([]),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  const roster = useData(
    section ? url('marks/roster', { exam_subject_id: subject.id, section_id: section }) : null,
    false,
  );
  useEffect(() => {
    setRows(
      roster.data?.items.map((r: Row) => ({
        ...r,
        obtained: r.obtained ?? '',
        absent: r.absent ?? false,
      })) || [],
    );
    setError('');
  }, [roster.data]);
  return (
    <Modal
      title={`${subject.subject_name} · Marks register`}
      description={`Maximum ${subject.max_marks} · Pass mark ${subject.pass_marks}. Every student needs marks or an absent status.`}
      onClose={() => {
        if (!busy) onClose();
      }}
      wide
    >
      <div className="table-toolbar">
        <Select
          label="Section"
          placeholder="Choose section"
          value={section}
          onChange={setSection}
          options={options(data.sections.filter((s) => s.class_id === subject.class_id))}
        />
        {roster.data?.exam.status !== 'draft' && roster.data && <Badge>Marks locked</Badge>}
      </div>
      {roster.error && <ErrorState message={roster.error} />}
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (busy) return;
          setBusy(true);
          setError('');
          try {
            await api('marks', {
              method: 'POST',
              body: {
                exam_subject_id: subject.id,
                section_id: section,
                records: rows.map((r) => ({
                  enrollment_id: r.enrollment_id,
                  obtained: r.absent ? 0 : Number(r.obtained),
                  absent: r.absent,
                  version: r.version ?? null,
                })),
              },
            });
            notify('Marks saved.');
            roster.refresh();
          } catch (e) {
            setError((e as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      >
        <Table
          loading={roster.loading}
          rows={rows}
          empty={
            <Empty
              title="Select a section"
              description="The exam register includes students enrolled on the exam date."
            />
          }
          columns={[
            {
              key: 'name',
              label: 'Student',
              render: (r) => <Person name={r.name} sub={r.admission_no} />,
            },
            {
              key: 'obtained',
              label: `Marks / ${subject.max_marks}`,
              render: (r) => (
                <input
                  className="marks-input"
                  aria-label={`Marks for ${r.name}`}
                  type="number"
                  min="0"
                  step="0.01"
                  max={subject.max_marks}
                  required
                  disabled={r.absent || busy || roster.data?.exam.status !== 'draft'}
                  value={r.obtained}
                  onChange={(e) =>
                    setRows(
                      rows.map((x) =>
                        x.enrollment_id === r.enrollment_id
                          ? { ...x, obtained: e.target.value }
                          : x,
                      ),
                    )
                  }
                />
              ),
            },
            {
              key: 'absent',
              label: 'Absent',
              render: (r) => (
                <input
                  aria-label={`${r.name} absent`}
                  type="checkbox"
                  checked={r.absent}
                  disabled={busy || roster.data?.exam.status !== 'draft'}
                  onChange={(e) =>
                    setRows(
                      rows.map((x) =>
                        x.enrollment_id === r.enrollment_id
                          ? {
                              ...x,
                              absent: e.target.checked,
                              ...(e.target.checked ? { obtained: 0 } : {}),
                            }
                          : x,
                      ),
                    )
                  }
                />
              ),
            },
          ]}
        />
        {error && <ErrorState message={error} retry={roster.refresh} />}
        <div className="modal-footer">
          <Button type="button" variant="secondary" disabled={busy} onClick={onClose}>
            Close
          </Button>
          <Button
            disabled={busy || !rows.length || roster.data?.exam.status !== 'draft'}
            type="submit"
          >
            {busy ? <Spinner /> : <Save size={16} />}Save marks
          </Button>
        </div>
      </form>
    </Modal>
  );
}
function ExamDetails({
  examId,
  onClose,
  onSaved,
}: {
  examId: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { user, data, notify, confirm } = useApp(),
    detail = useData(`examinations/${examId}/subjects`),
    [subject, setSubject] = useState<Row | null | undefined>(undefined),
    [marks, setMarks] = useState<Row | null>(null);
  const principal = user.role === 'PRINCIPAL',
    exam = detail.data?.exam;
  const offerings = useData(
    exam
      ? url('class-subjects', { year_id: exam.year_id, class_id: exam.class_id, pageSize: 100 })
      : null,
  );
  const transition = (status: string) =>
    confirm(
      status === 'published'
        ? 'Publish these results?'
        : status === 'ready'
          ? 'Mark this examination ready?'
          : 'Reopen marks entry?',
      status === 'published'
        ? 'Students will see their report cards. Publication creates permanent snapshots and cannot be undone.'
        : status === 'ready'
          ? 'All marks must be complete. Teachers will no longer be able to change them.'
          : 'Teachers will be able to edit draft marks again.',
      async () => {
        await api(`examinations/${examId}/status`, { method: 'POST', body: { status } });
        notify(`Examination is ${status}.`);
        detail.refresh();
        onSaved();
      },
    );
  return (
    <>
      <Modal
        title={exam?.name || 'Examination'}
        description="Schedule subjects, review marks and control publication."
        onClose={onClose}
        wide
      >
        {detail.error ? (
          <ErrorState message={detail.error} />
        ) : !exam ? (
          <Loading />
        ) : (
          <>
            <div className="exam-lifecycle">
              <span className={exam.status === 'draft' ? 'current' : ''}>1. Draft</span>
              <span>→</span>
              <span className={exam.status === 'ready' ? 'current' : ''}>2. Ready</span>
              <span>→</span>
              <span className={exam.status === 'published' ? 'current' : ''}>3. Published</span>
            </div>
            <div className="table-toolbar">
              <span className="muted">{detail.data.items.length} scheduled subjects</span>
              {principal && exam.status === 'draft' && (
                <AddButton onClick={() => setSubject(null)}>Add subject</AddButton>
              )}
            </div>
            <Table
              rows={detail.data.items}
              columns={[
                { key: 'subject_name', label: 'Subject' },
                { key: 'exam_date', label: 'Exam date', render: (r) => dateLabel(r.exam_date) },
                { key: 'max_marks', label: 'Maximum' },
                { key: 'pass_marks', label: 'Passing' },
                {
                  key: 'actions',
                  label: '',
                  render: (r) => (
                    <div className="row-actions">
                      <Button variant="small secondary" onClick={() => setMarks(r)}>
                        {exam.status === 'draft' ? 'Enter marks' : 'View marks'}
                      </Button>
                      {principal && exam.status === 'draft' && (
                        <button
                          className="icon-btn"
                          onClick={() => setSubject(r)}
                          title="Edit subject"
                        >
                          <Pencil size={15} />
                        </button>
                      )}
                    </div>
                  ),
                },
              ]}
            />
            <div className="modal-footer">
              <Button variant="secondary" onClick={onClose}>
                Close
              </Button>
              {principal && exam.status === 'draft' && (
                <Button onClick={() => transition('ready')}>
                  <CheckCircle size={16} />
                  Mark ready
                </Button>
              )}
              {principal && exam.status === 'ready' && (
                <>
                  <Button variant="secondary" onClick={() => transition('draft')}>
                    <Undo2 size={15} />
                    Reopen draft
                  </Button>
                  <Button onClick={() => transition('published')}>
                    <Send size={15} />
                    Publish results
                  </Button>
                </>
              )}
            </div>
          </>
        )}
      </Modal>
      {subject !== undefined && exam && (
        <FormDialog
          title={subject ? 'Edit exam subject' : 'Schedule a subject'}
          fields={[
            {
              key: 'subject_id',
              label: 'Subject',
              type: 'select',
              disabled: !!subject,
              options:
                offerings.data?.items.map((s: Row) => ({
                  value: s.subject_id,
                  label: s.subject_name,
                })) || [],
            },
            { key: 'exam_date', label: 'Exam date', type: 'date' },
            {
              key: 'max_marks',
              label: 'Maximum marks',
              type: 'number',
              min: 1,
              max: 10000,
              step: '0.01',
            },
            {
              key: 'pass_marks',
              label: 'Passing marks',
              type: 'number',
              min: 0,
              max: 10000,
              step: '0.01',
            },
          ]}
          initial={subject || { exam_date: data.today, max_marks: 100, pass_marks: 40 }}
          onSave={async (v) => {
            await api(`exam-subjects${subject ? '/' + subject.id : ''}`, {
              method: subject ? 'PUT' : 'POST',
              body: { ...v, exam_id: examId },
            });
            detail.refresh();
            onSaved();
            notify('Exam subject saved.');
          }}
          onClose={() => setSubject(undefined)}
        />
      )}{' '}
      {marks && <MarksDialog subject={marks} onClose={() => setMarks(null)} />}
    </>
  );
}
export default function Exams() {
  const { user, data, notify } = useApp(),
    [tab, setTab] = useState(user.role === 'STUDENT' ? 'results' : 'exams'),
    [f, setF] = useState<Row>({
      year_id: data.settings.current_year_id || '',
      class_id: '',
      section_id: '',
      page: 1,
    }),
    [editing, setEditing] = useState<Row | null | undefined>(undefined),
    [detail, setDetail] = useState(''),
    [report, setReport] = useState<Row | null>(null),
    [error, setError] = useState('');
  const list = useData(url(tab === 'results' ? 'results' : 'examinations', f)),
    principal = user.role === 'PRINCIPAL';
  return (
    <>
      <PageHeader
        eyebrow="PROGRESS, MADE VISIBLE"
        title="Examinations & results"
        description="Plan examinations, record achievement and share the next chapter of progress."
        action={
          principal && <AddButton onClick={() => setEditing(null)}>Create examination</AddButton>
        }
      />
      {user.role !== 'STUDENT' && (
        <div className="tabs">
          <button
            className={tab === 'exams' ? 'active' : ''}
            onClick={() => {
              setTab('exams');
              setF({ ...f, page: 1 });
            }}
          >
            Examinations & marks
          </button>
          <button
            className={tab === 'results' ? 'active' : ''}
            onClick={() => {
              setTab('results');
              setF({ ...f, page: 1 });
            }}
          >
            Published report cards
          </button>
        </div>
      )}
      <section className="card">
        <div className="table-toolbar">
          <div className="toolbar-filters">
            <AcademicFilters values={f} onChange={setF} />
          </div>
          <span className="muted">
            {list.data?.total || 0} {tab === 'results' ? 'report cards' : 'examinations'}
          </span>
        </div>
        {(list.error || error) && <ErrorState message={list.error || error} retry={list.refresh} />}
        <Table
          loading={list.loading && !list.data}
          rows={list.data?.items || []}
          columns={
            tab === 'exams'
              ? [
                  { key: 'name', label: 'Examination', render: (r) => <strong>{r.name}</strong> },
                  { key: 'class_name', label: 'Class' },
                  { key: 'year_name', label: 'Academic year' },
                  { key: 'subject_count', label: 'Subjects' },
                  { key: 'first_date', label: 'Starts', render: (r) => dateLabel(r.first_date) },
                  { key: 'status', label: 'Status', render: (r) => <Badge>{r.status}</Badge> },
                  {
                    key: 'actions',
                    label: '',
                    render: (r) => (
                      <div className="row-actions">
                        <Button variant="small secondary" onClick={() => setDetail(r.id)}>
                          Open examination
                        </Button>
                        {principal && r.status === 'draft' && (
                          <button
                            className="icon-btn"
                            title="Edit examination"
                            onClick={() => setEditing(r)}
                          >
                            <Pencil size={15} />
                          </button>
                        )}
                      </div>
                    ),
                  },
                ]
              : [
                  {
                    key: 'student',
                    label: 'Student',
                    render: (r) => <Person name={r.student.name} sub={r.student.admission_no} />,
                  },
                  { key: 'examination', label: 'Examination' },
                  {
                    key: 'class',
                    label: 'Class',
                    render: (r) => `${r.student.class_name} · ${r.student.section_name}`,
                  },
                  { key: 'percentage', label: 'Percentage', render: (r) => `${r.percentage}%` },
                  { key: 'grade', label: 'Grade', render: (r) => <strong>{r.grade}</strong> },
                  {
                    key: 'passed',
                    label: 'Outcome',
                    render: (r) => <Badge>{r.passed === 'true' ? 'Passed' : 'Failed'}</Badge>,
                  },
                  {
                    key: 'actions',
                    label: '',
                    render: (r) => (
                      <Button
                        variant="small secondary"
                        onClick={async () => {
                          try {
                            setReport(await api(`results/${r.id}`));
                          } catch (e) {
                            setError((e as Error).message);
                          }
                        }}
                      >
                        <Eye size={15} />
                        Report card
                      </Button>
                    ),
                  },
                ]
          }
        />
        {list.data && <Pagination data={list.data} onPage={(page) => setF({ ...f, page })} />}
      </section>
      {editing !== undefined && (
        <ExamForm
          exam={editing}
          onClose={() => setEditing(undefined)}
          onSaved={() => {
            notify('Examination saved.');
            list.refresh();
          }}
        />
      )}
      {detail && (
        <ExamDetails examId={detail} onClose={() => setDetail('')} onSaved={list.refresh} />
      )}{' '}
      {report && (
        <PrintModal title="Student report card" onClose={() => setReport(null)}>
          <ReportCard result={report} />
        </PrintModal>
      )}
    </>
  );
}
