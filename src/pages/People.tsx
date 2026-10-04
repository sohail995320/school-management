import { useState } from 'react';
import { Eye, Pencil, UserRoundX, CheckCircle, ArrowRight, KeyRound } from 'lucide-react';
import { api, useData, url } from '../api';
import { useApp } from '../context';
import { AcademicFilters } from '../components/AcademicFilters';
import {
  PageHeader,
  AddButton,
  SearchInput,
  Select,
  Table,
  Pagination,
  Person,
  Badge,
  Button,
  FormDialog,
  Modal,
  ErrorState,
  Loading,
  options,
  dateLabel,
  type Field,
} from '../components/ui';
import type { Row } from '../../shared/types';
export function EnrollmentDialog({
  student,
  source,
  onClose,
  onSaved,
}: {
  student: Row;
  source?: Row;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { data, notify } = useApp();
  const [outcome, setOutcome] = useState('promoted');
  const fields = (v: Row): Field[] => [
    ...(source
      ? [
          {
            key: 'outcome',
            label: 'Action',
            type: 'select',
            options: ['promoted', 'repeated', 'transferred', 'left', 'inactive'].map((s) => ({
              value: s,
              label: s[0].toUpperCase() + s.slice(1),
            })),
          },
          { key: 'ended_on', label: 'Previous enrollment ends', type: 'date' },
        ]
      : []),
    ...(!['left', 'inactive'].includes(v.outcome)
      ? ([
          {
            key: 'year_id',
            label: 'Academic year',
            type: 'select',
            options: options(data.years.filter((y) => y.status === 'open')),
          },
          {
            key: 'class_id',
            label: 'Class',
            type: 'select',
            options: options(data.classes.filter((c) => c.active)),
          },
          {
            key: 'section_id',
            label: 'Section',
            type: 'select',
            options: options(data.sections.filter((s) => s.class_id === v.class_id && s.active)),
          },
          { key: 'started_on', label: 'New enrollment starts', type: 'date' },
        ] as Field[])
      : []),
  ];
  return (
    <FormDialog
      title={source ? 'Progress student enrollment' : 'Enroll student'}
      description={`${student.name} · ${student.admission_no}. Previous academic records are preserved.`}
      fields={fields}
      initial={{
        outcome,
        year_id: data.settings.current_year_id || '',
        started_on: data.today,
        ended_on: source
          ? String(data.years.find((y) => y.id === source.year_id)?.end_date || data.today).slice(
              0,
              10,
            )
          : data.today,
        class_id: source?.class_id || '',
        section_id: source?.section_id || '',
      }}
      onSave={async (v) => {
        const body = source
          ? {
              ...v,
              ...(['left', 'inactive'].includes(v.outcome)
                ? {
                    year_id: undefined,
                    class_id: undefined,
                    section_id: undefined,
                    started_on: undefined,
                  }
                : {}),
            }
          : { ...v, student_id: student.id };
        await api(source ? `enrollments/${source!.id}/progress` : 'enrollments', {
          method: 'POST',
          body,
        });
        notify('Enrollment updated; academic history preserved.');
        onSaved();
      }}
      onClose={onClose}
      submitLabel={source ? 'Confirm enrollment change' : 'Enroll student'}
    />
  );
}
export function StudentDetails({ sid, onClose }: { sid: string; onClose: () => void }) {
  const { user, navigate } = useApp(),
    record = useData(`students/${sid}`),
    [enroll, setEnroll] = useState<Row | null | undefined>(undefined);
  return (
    <>
      {
        <Modal
          title="Student profile"
          description="Personal details and academic history"
          onClose={onClose}
          wide
        >
          {record.error ? (
            <ErrorState message={record.error} />
          ) : !record.data ? (
            <Loading />
          ) : (
            <>
              <div className="detail-hero">
                <Person name={record.data.student.name} sub={record.data.student.admission_no} />
                <Badge>{record.data.student.status}</Badge>
              </div>
              <div className="detail-grid">
                {Object.entries({
                  Gender: record.data.student.gender,
                  'Date of birth': dateLabel(record.data.student.dob),
                  Phone: record.data.student.phone,
                  Email: record.data.student.email,
                  Address: record.data.student.address,
                  'Admission date': dateLabel(record.data.student.admission_date),
                }).map(
                  ([k, v]) =>
                    v && (
                      <div key={k}>
                        <span>{k}</span>
                        <strong>{v as string}</strong>
                      </div>
                    ),
                )}
              </div>
              <div className="card-title">
                <h2>Enrollment history</h2>
                {user.role === 'PRINCIPAL' && (
                  <Button variant="small secondary" onClick={() => setEnroll(null)}>
                    New enrollment
                  </Button>
                )}
              </div>
              <Table
                columns={[
                  { key: 'year_name', label: 'Academic year' },
                  {
                    key: 'class_name',
                    label: 'Class / section',
                    render: (r) => `${r.class_name} · ${r.section_name}`,
                  },
                  { key: 'started_on', label: 'From', render: (r) => dateLabel(r.started_on) },
                  { key: 'ended_on', label: 'Until', render: (r) => dateLabel(r.ended_on) },
                  { key: 'outcome', label: 'Outcome', render: (r) => <Badge>{r.outcome}</Badge> },
                  {
                    key: 'actions',
                    label: '',
                    render: (r) =>
                      user.role === 'PRINCIPAL' &&
                      !r.ended_on && (
                        <Button variant="small secondary" onClick={() => setEnroll(r)}>
                          Progress <ArrowRight size={13} />
                        </Button>
                      ),
                  },
                ]}
                rows={record.data.history}
              />
              <div className="modal-footer">
                <Button variant="secondary" onClick={onClose}>
                  Close
                </Button>
                {user.role === 'PRINCIPAL' && (
                  <Button
                    onClick={() => {
                      onClose();
                      navigate('users');
                    }}
                  >
                    <KeyRound size={16} />
                    Manage account
                  </Button>
                )}
              </div>
            </>
          )}
        </Modal>
      }
      {enroll !== undefined && record.data && (
        <EnrollmentDialog
          student={record.data.student}
          source={enroll ?? undefined}
          onClose={() => setEnroll(undefined)}
          onSaved={record.refresh}
        />
      )}
    </>
  );
}
export default function People({ mode }: { mode: 'students' | 'teachers' | 'admissions' }) {
  const { user, data, notify, confirm } = useApp(),
    isTeacher = mode === 'teachers',
    principal = user.role === 'PRINCIPAL';
  const [filters, setFilters] = useState<Row>({
    page: 1,
    search: new URLSearchParams(location.search).get('search') || '',
    status: mode === 'admissions' ? 'pending' : '',
    year_id: '',
    class_id: '',
    section_id: '',
  });
  const list = useData(url(isTeacher ? 'teachers' : 'students', filters)),
    [editing, setEditing] = useState<Row | null | undefined>(undefined),
    [view, setView] = useState('');
  const refresh = () => {
    list.refresh();
  };
  const base: Field[] = [
    {
      key: isTeacher ? 'employee_no' : 'admission_no',
      label: isTeacher ? 'Employee number' : 'Admission number',
    },
    { key: 'name', label: 'Full name' },
    { key: 'phone', label: 'Contact number', type: 'tel', required: false },
    { key: 'email', label: 'Contact email', type: 'email', required: false },
    { key: 'address', label: 'Address', type: 'textarea', span: true, required: false },
  ];
  const fields = (v: Row): Field[] => [
    ...base,
    ...((isTeacher
      ? [
          { key: 'qualification', label: 'Qualification', required: false },
          { key: 'joining_date', label: 'Joining date', type: 'date' },
        ]
      : [
          { key: 'dob', label: 'Date of birth', type: 'date' },
          {
            key: 'gender',
            label: 'Gender',
            type: 'select',
            options: ['Male', 'Female', 'Other'].map((v) => ({ value: v, label: v })),
          },
          { key: 'admission_date', label: 'Admission date', type: 'date' },
          ...(editing === null
            ? [
                {
                  key: 'year_id',
                  label: 'Academic year',
                  type: 'select',
                  required: false,
                  options: options(data.years.filter((y) => y.status === 'open')),
                  hint: 'Leave class empty to save a pending admission.',
                },
                {
                  key: 'class_id',
                  label: 'Class',
                  type: 'select',
                  required: false,
                  options: options(data.classes.filter((c) => c.active)),
                },
                {
                  key: 'section_id',
                  label: 'Section',
                  type: 'select',
                  required: !!v.class_id,
                  options: options(
                    data.sections.filter((s) => s.class_id === v.class_id && s.active),
                  ),
                },
              ]
            : []),
        ]) as Field[]),
  ];
  const changeStatus = (r: Row) => {
    if (!isTeacher && r.status === 'pending') {
      setView(r.id);
      return;
    }
    return confirm(
      isTeacher
        ? r.active
          ? 'Deactivate teacher?'
          : 'Activate teacher?'
        : r.status === 'active'
          ? 'Deactivate student?'
          : 'Activate student?',
      'Access changes immediately. Existing academic and financial records are retained.',
      async () => {
        await api(`${isTeacher ? 'teachers' : 'students'}/${r.id}`, {
          method: 'PUT',
          body: {
            ...r,
            ...(isTeacher
              ? { active: !r.active }
              : { status: r.status === 'active' ? 'inactive' : 'active' }),
          },
        });
        notify('Status updated.');
        refresh();
      },
    );
  };
  return (
    <>
      <PageHeader
        eyebrow={
          isTeacher
            ? 'YOUR TEACHING TEAM'
            : mode === 'admissions'
              ? 'NEW BEGINNINGS'
              : 'STUDENT DIRECTORY'
        }
        title={isTeacher ? 'Teachers' : mode === 'admissions' ? 'Admissions' : 'Students'}
        description={
          isTeacher
            ? 'The people behind every great school day.'
            : mode === 'admissions'
              ? 'Welcome new students and manage their first enrollment.'
              : 'A clear view of every student and their school journey.'
        }
        action={
          principal && (
            <AddButton onClick={() => setEditing(null)}>
              {isTeacher ? 'Add teacher' : mode === 'admissions' ? 'New admission' : 'Add student'}
            </AddButton>
          )
        }
      />
      <section className="card">
        <div className="table-toolbar">
          <SearchInput
            value={filters.search}
            onChange={(search) => setFilters({ ...filters, search, page: 1 })}
            placeholder={
              isTeacher ? 'Search name or employee number…' : 'Search name or admission number…'
            }
          />
          <div className="toolbar-filters">
            {!isTeacher && <AcademicFilters values={filters} onChange={setFilters} />}
            <Select
              label="Status"
              value={isTeacher ? filters.active || '' : filters.status || ''}
              onChange={(v) =>
                setFilters({ ...filters, [isTeacher ? 'active' : 'status']: v, page: 1 })
              }
              options={
                isTeacher
                  ? [
                      { value: 'true', label: 'Active' },
                      { value: 'false', label: 'Inactive' },
                    ]
                  : ['active', 'pending', 'inactive', 'left'].map((v) => ({
                      value: v,
                      label: v[0].toUpperCase() + v.slice(1),
                    }))
              }
            />
          </div>
        </div>
        {list.error && <ErrorState message={list.error} retry={list.refresh} />}
        <Table
          loading={list.loading && !list.data}
          columns={[
            {
              key: 'name',
              label: isTeacher ? 'Teacher' : 'Student',
              render: (r, i) => (
                <Person name={r.name} sub={isTeacher ? r.employee_no : r.admission_no} index={i} />
              ),
            },
            ...(!isTeacher
              ? [
                  {
                    key: 'class',
                    label: 'Class / section',
                    render: (r: Row) =>
                      r.class_name ? (
                        <span>
                          {r.class_name} <span className="muted">· {r.section_name}</span>
                        </span>
                      ) : (
                        <span className="muted">Not enrolled</span>
                      ),
                  },
                  { key: 'year_name', label: 'Academic year' },
                ]
              : [{ key: 'qualification', label: 'Qualification' }]),
            ...(principal
              ? [{ key: 'phone', label: 'Contact', render: (r: Row) => r.phone || r.email || '—' }]
              : []),
            {
              key: 'status',
              label: 'Status',
              render: (r) => (
                <Badge>{isTeacher ? (r.active ? 'Active' : 'Inactive') : r.status}</Badge>
              ),
            },
            {
              key: 'actions',
              label: 'Actions',
              render: (r) => (
                <div className="row-actions">
                  {!isTeacher && (
                    <button
                      className="icon-btn"
                      title="View profile"
                      aria-label={`View ${r.name}`}
                      onClick={() => setView(r.id)}
                    >
                      <Eye size={16} />
                    </button>
                  )}
                  {principal && (
                    <>
                      <button
                        className="icon-btn"
                        title="Edit"
                        aria-label={`Edit ${r.name}`}
                        onClick={() => setEditing(r)}
                      >
                        <Pencil size={15} />
                      </button>
                      <button
                        className="icon-btn"
                        title={
                          isTeacher
                            ? r.active
                              ? 'Deactivate'
                              : 'Activate'
                            : r.status === 'active'
                              ? 'Deactivate'
                              : 'Activate'
                        }
                        aria-label={`Change status for ${r.name}`}
                        onClick={() => changeStatus(r)}
                      >
                        {(isTeacher ? r.active : r.status === 'active') ? (
                          <UserRoundX size={16} />
                        ) : (
                          <CheckCircle size={16} />
                        )}
                      </button>
                    </>
                  )}
                </div>
              ),
            },
          ]}
          rows={list.data?.items || []}
        />
        {list.data && (
          <Pagination data={list.data} onPage={(page) => setFilters({ ...filters, page })} />
        )}
      </section>
      {editing !== undefined && (
        <FormDialog
          title={
            editing
              ? `Edit ${isTeacher ? 'teacher' : 'student'}`
              : isTeacher
                ? 'Add a teacher'
                : 'New student admission'
          }
          description={
            isTeacher
              ? 'Keep contact details up to date. Create a login in User accounts.'
              : 'Admission numbers must be unique. Contact details do not create a login.'
          }
          fields={fields}
          initial={
            editing || {
              admission_date: data.today,
              joining_date: data.today,
              year_id: data.settings.current_year_id || '',
              gender: 'Male',
              active: true,
              status: 'pending',
            }
          }
          onSave={async (v) => {
            const body = {
              ...v,
              ...(!isTeacher && !editing && v.class_id
                ? {
                    status: 'active',
                    enrollment: {
                      year_id: v.year_id,
                      class_id: v.class_id,
                      section_id: v.section_id,
                      started_on: v.admission_date,
                    },
                  }
                : {}),
            };
            await api(`${isTeacher ? 'teachers' : 'students'}${editing ? '/' + editing.id : ''}`, {
              method: editing ? 'PUT' : 'POST',
              body,
            });
            notify(`${isTeacher ? 'Teacher' : 'Student'} ${editing ? 'updated' : 'added'}.`);
            refresh();
          }}
          onClose={() => setEditing(undefined)}
          submitLabel={editing ? 'Save changes' : isTeacher ? 'Add teacher' : 'Save admission'}
        />
      )}{' '}
      {view && <StudentDetails sid={view} onClose={() => setView('')} />}
    </>
  );
}
