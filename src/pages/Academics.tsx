import { useState } from 'react';
import { Pencil, BookOpen, ArrowRight } from 'lucide-react';
import { api, useData, url } from '../api';
import { useApp } from '../context';
import {
  PageHeader,
  AddButton,
  Table,
  Badge,
  FormDialog,
  Select,
  ErrorState,
  Pagination,
  options,
  dateLabel,
  type Field,
} from '../components/ui';
import type { Row } from '../../shared/types';
const tabs = [
  ['years', 'Academic years'],
  ['classes', 'Classes'],
  ['sections', 'Sections'],
  ['subjects', 'Subjects'],
  ['class-subjects', 'Class subjects'],
  ['teacher-assignments', 'Teacher assignments'],
];
export default function Academics() {
  const { data, refresh, notify, confirm } = useApp(),
    [tab, setTab] = useState('years'),
    [editing, setEditing] = useState<Row | null | undefined>(undefined),
    [year, setYear] = useState(data.settings.current_year_id || ''),
    [page, setPage] = useState(1);
  const remote = useData(
    ['class-subjects', 'teacher-assignments'].includes(tab)
      ? url(tab, { year_id: year, page, pageSize: 25 })
      : null,
  );
  const records =
    tab === 'years'
      ? data.years
      : tab === 'classes'
        ? data.classes
        : tab === 'sections'
          ? data.sections
          : tab === 'subjects'
            ? data.subjects
            : remote.data?.items || [];
  const fields = (v: Row): Field[] =>
    tab === 'years'
      ? [
          { key: 'name', label: 'Year name', hint: 'For example, 2026–2027' },
          {
            key: 'status',
            label: 'Status',
            type: 'select',
            options: ['open', 'closed'].map((x) => ({ value: x, label: x })),
          },
          { key: 'start_date', label: 'Start date', type: 'date' },
          { key: 'end_date', label: 'End date', type: 'date' },
        ]
      : tab === 'classes'
        ? [
            { key: 'name', label: 'Class name' },
            { key: 'sort_order', label: 'Display order', type: 'number', min: 0 },
            { key: 'active', label: 'Active', type: 'checkbox', required: false },
          ]
        : tab === 'sections'
          ? [
              {
                key: 'class_id',
                label: 'Class',
                type: 'select',
                options: options(data.classes),
                disabled: !!editing,
              },
              { key: 'name', label: 'Section name' },
              { key: 'active', label: 'Active', type: 'checkbox', required: false },
            ]
          : tab === 'subjects'
            ? [
                { key: 'name', label: 'Subject name' },
                { key: 'code', label: 'Subject code' },
                { key: 'active', label: 'Active', type: 'checkbox', required: false },
              ]
            : [
                {
                  key: 'year_id',
                  label: 'Academic year',
                  type: 'select',
                  options: options(data.years),
                  disabled: !!editing,
                },
                {
                  key: 'class_id',
                  label: 'Class',
                  type: 'select',
                  options: options(data.classes.filter((c) => c.active)),
                  disabled: !!editing,
                },
                ...(tab === 'teacher-assignments'
                  ? ([
                      {
                        key: 'section_id',
                        label: 'Section',
                        type: 'select',
                        options: options(data.sections.filter((s) => s.class_id === v.class_id)),
                        disabled: !!editing,
                      },
                    ] as Field[])
                  : []),
                {
                  key: 'subject_id',
                  label: 'Subject',
                  type: 'select',
                  options: options(data.subjects.filter((s) => s.active)),
                  disabled: !!editing,
                },
                ...(tab === 'teacher-assignments'
                  ? ([
                      {
                        key: 'teacher_id',
                        label: 'Teacher',
                        type: 'lookup',
                        endpoint: 'teachers',
                        disabled: !!editing,
                        hint: 'Add the subject to this class first.',
                      },
                      { key: 'active', label: 'Active', type: 'checkbox', required: false },
                    ] as Field[])
                  : []),
              ];
  const columns =
    tab === 'years'
      ? [
          {
            key: 'name',
            label: 'Academic year',
            render: (r: Row) => (
              <strong>
                {r.name}
                {r.id === data.settings.current_year_id && <Badge tone="green">Current</Badge>}
              </strong>
            ),
          },
          { key: 'start_date', label: 'Starts', render: (r: Row) => dateLabel(r.start_date) },
          { key: 'end_date', label: 'Ends', render: (r: Row) => dateLabel(r.end_date) },
          { key: 'status', label: 'Status', render: (r: Row) => <Badge>{r.status}</Badge> },
        ]
      : tab === 'classes'
        ? [
            { key: 'name', label: 'Class' },
            { key: 'sort_order', label: 'Display order' },
          ]
        : tab === 'sections'
          ? [
              { key: 'name', label: 'Section' },
              {
                key: 'class',
                label: 'Class',
                render: (r: Row) => data.classes.find((c) => c.id === r.class_id)?.name,
              },
            ]
          : tab === 'subjects'
            ? [
                { key: 'name', label: 'Subject' },
                { key: 'code', label: 'Code' },
              ]
            : [
                { key: 'class_name', label: 'Class' },
                { key: 'subject_name', label: 'Subject' },
                ...(tab === 'teacher-assignments'
                  ? [
                      { key: 'section_name', label: 'Section' },
                      { key: 'teacher_name', label: 'Teacher' },
                    ]
                  : []),
              ];
  return (
    <>
      <PageHeader
        eyebrow="ACADEMIC FOUNDATION"
        title="Set up for a great year"
        description="Build your academic structure, then connect teachers to their classes."
        action={
          <AddButton onClick={() => setEditing(null)}>
            Add{' '}
            {tab === 'teacher-assignments'
              ? 'assignment'
              : tab === 'class-subjects'
                ? 'class subject'
                : tab.slice(0, -1)}
          </AddButton>
        }
      />
      <div className="setup-path">
        <BookOpen size={19} />
        <span>Academic year</span>
        <ArrowRight size={14} />
        <span>Classes & sections</span>
        <ArrowRight size={14} />
        <span>Class subjects</span>
        <ArrowRight size={14} />
        <span>Teacher assignments</span>
      </div>
      <div className="tabs">
        {tabs.map(([id, label]) => (
          <button
            key={id}
            className={tab === id ? 'active' : ''}
            onClick={() => {
              setTab(id);
              setPage(1);
            }}
          >
            {label}
          </button>
        ))}
      </div>
      <section className="card">
        {['class-subjects', 'teacher-assignments'].includes(tab) && (
          <div className="table-toolbar">
            <Select
              label="Academic year"
              value={year}
              onChange={(v) => {
                setYear(v);
                setPage(1);
              }}
              options={options(data.years)}
            />
          </div>
        )}
        {remote.error && <ErrorState message={remote.error} />}
        <Table
          rows={records}
          columns={[
            ...columns,
            ...(!['years', 'class-subjects'].includes(tab)
              ? [
                  {
                    key: 'active',
                    label: 'Status',
                    render: (r: Row) => <Badge>{r.active ? 'Active' : 'Inactive'}</Badge>,
                  },
                ]
              : []),
            {
              key: 'actions',
              label: '',
              render: (r: Row) =>
                tab !== 'class-subjects' && (
                  <button
                    className="icon-btn"
                    aria-label={`Edit ${r.name || r.teacher_name}`}
                    onClick={() => setEditing(r)}
                  >
                    <Pencil size={16} />
                  </button>
                ),
            },
          ]}
          loading={remote.loading && !remote.data}
        />
        {remote.data && <Pagination data={remote.data} onPage={setPage} />}
      </section>
      <p className="helper-note">
        Set the current academic year in School settings. Closed years remain available for
        historical reporting.
      </p>
      {editing !== undefined && (
        <FormDialog
          title={`${editing ? 'Edit' : 'Add'} ${tabs.find((t) => t[0] === tab)?.[1].toLowerCase()}`}
          fields={fields}
          confirmation={(v) =>
            editing && editing.status !== 'closed' && v.status === 'closed'
              ? 'I confirm that this academic year should close. Attendance, marks and enrollment changes will be locked.'
              : editing?.active && v.active === false
                ? 'I confirm that this record should be deactivated. Its history will be retained.'
                : undefined
          }
          initial={
            editing || {
              active: true,
              status: 'open',
              sort_order: 1,
              year_id: year,
              start_date: data.today,
              end_date: data.today,
            }
          }
          onSave={async (v) => {
            await api(`${tab}${editing ? '/' + editing.id : ''}`, {
              method: editing ? 'PUT' : 'POST',
              body: v,
            });
            notify('Academic structure saved.');
            refresh();
            remote.refresh();
          }}
          onClose={() => setEditing(undefined)}
        />
      )}
    </>
  );
}
