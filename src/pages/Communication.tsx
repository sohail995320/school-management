import { useState } from 'react';
import { Pencil, CalendarDays, BookOpen, Megaphone } from 'lucide-react';
import { api, useData, url } from '../api';
import { useApp } from '../context';
import { AcademicFilters } from '../components/AcademicFilters';
import {
  PageHeader,
  AddButton,
  Badge,
  FormDialog,
  ErrorState,
  Empty,
  Loading,
  Pagination,
  options,
  dateLabel,
  type Field,
} from '../components/ui';
import type { Row } from '../../shared/types';
export default function Communication({ mode }: { mode: 'homework' | 'notices' }) {
  const { user, data, notify } = useApp(),
    homework = mode === 'homework',
    canWrite = user.role === 'PRINCIPAL' || (homework && user.role === 'TEACHER'),
    [f, setF] = useState<Row>({
      page: 1,
      year_id: data.settings.current_year_id || '',
      class_id: '',
      section_id: '',
    }),
    [editing, setEditing] = useState<Row | null | undefined>(undefined);
  const list = useData(url(mode, f)),
    assignments = useData(
      homework && canWrite
        ? url('teacher-assignments', {
            year_id: f.year_id,
            class_id: f.class_id,
            section_id: f.section_id,
            pageSize: 100,
          })
        : null,
    );
  const fields = (v: Row): Field[] => [
    { key: 'title', label: 'Title', span: true },
    {
      key: homework ? 'description' : 'content',
      label: homework ? 'Instructions' : 'Announcement',
      type: 'textarea',
      span: true,
    },
    ...((homework
      ? [
          {
            key: 'assignment_id',
            label: 'Class / subject',
            type: 'select',
            disabled: !!editing,
            span: true,
            options:
              assignments.data?.items
                .filter((a: Row) => a.active)
                .map((a: Row) => ({
                  value: a.id,
                  label: `${a.class_name} ${a.section_name} · ${a.subject_name} · ${a.teacher_name}`,
                })) || [],
          },
          { key: 'due_date', label: 'Due date', type: 'date' },
          {
            key: 'status',
            label: 'Status',
            type: 'select',
            options: ['active', 'closed'].map((s) => ({ value: s, label: s })),
          },
        ]
      : [
          {
            key: 'audience',
            label: 'Audience',
            type: 'select',
            options: [
              { value: 'all', label: 'Entire school' },
              { value: 'teachers', label: 'Teachers' },
              { value: 'students', label: 'Students' },
              { value: 'class', label: 'Specific class / section' },
            ],
          },
          {
            key: 'status',
            label: 'Status',
            type: 'select',
            options: ['draft', 'published', 'archived'].map((s) => ({ value: s, label: s })),
          },
          { key: 'publish_date', label: 'Publish date', type: 'date' },
          { key: 'expiry_date', label: 'Expiry date', type: 'date', required: false },
          ...(v.audience === 'class'
            ? [
                {
                  key: 'year_id',
                  label: 'Academic year',
                  type: 'select',
                  options: options(data.years),
                },
                { key: 'class_id', label: 'Class', type: 'select', options: options(data.classes) },
                {
                  key: 'section_id',
                  label: 'Section (optional)',
                  type: 'select',
                  required: false,
                  options: options(data.sections.filter((s) => s.class_id === v.class_id)),
                },
              ]
            : []),
        ]) as Field[]),
  ];
  return (
    <>
      <PageHeader
        eyebrow={homework ? 'LEARNING BEYOND THE CLASSROOM' : 'KEEP EVERYONE IN THE LOOP'}
        title={homework ? 'Homework & assignments' : 'School noticeboard'}
        description={
          homework
            ? 'Clear instructions and due dates for the work ahead.'
            : 'The announcements and updates that bring your school together.'
        }
        action={
          canWrite && (
            <AddButton onClick={() => setEditing(null)}>
              {homework ? 'Create homework' : 'New announcement'}
            </AddButton>
          )
        }
      />
      {homework && (
        <div className="card table-toolbar">
          <div className="toolbar-filters">
            <AcademicFilters values={f} onChange={setF} />
          </div>
        </div>
      )}
      {list.error && <ErrorState message={list.error} retry={list.refresh} />}{' '}
      {list.loading && !list.data ? (
        <Loading />
      ) : list.data?.items.length ? (
        <div className="communication-grid">
          {list.data.items.map((r: Row) => (
            <article className="card communication-card" key={r.id}>
              <div className="communication-top">
                <span className="communication-icon">
                  {homework ? <BookOpen size={21} /> : <Megaphone size={21} />}
                </span>
                <Badge>{r.status}</Badge>
              </div>
              <div className="eyebrow">
                {homework
                  ? `${r.class_name} ${r.section_name} · ${r.subject_name}`
                  : r.audience === 'all'
                    ? 'Entire school'
                    : r.audience === 'class'
                      ? `${r.class_name} ${r.section_name || ''}`
                      : r.audience}
              </div>
              <h2>{r.title}</h2>
              <p className="preserve-lines">{r.description || r.content}</p>
              <footer>
                <div>
                  <CalendarDays size={14} />
                  {homework ? 'Due' : 'Published'}{' '}
                  {dateLabel(homework ? r.due_date : r.publish_date)}
                </div>
                {canWrite && (user.role === 'PRINCIPAL' || r.created_by === user.id) && (
                  <button
                    className="icon-btn"
                    aria-label={`Edit ${r.title}`}
                    onClick={() => setEditing(r)}
                  >
                    <Pencil size={16} />
                  </button>
                )}
              </footer>
              {homework && <small className="muted">Shared by {r.teacher_name}</small>}
              {!homework && r.expiry_date && (
                <small className="muted">Expires {dateLabel(r.expiry_date)}</small>
              )}
            </article>
          ))}
        </div>
      ) : (
        <section className="card">
          <Empty
            title={homework ? 'No homework here yet' : 'Nothing on the noticeboard yet'}
            description={
              canWrite
                ? 'Use the button above to share the first update.'
                : 'Relevant updates will appear here when your school shares them.'
            }
          />
        </section>
      )}
      {list.data && <Pagination data={list.data} onPage={(page) => setF({ ...f, page })} />}{' '}
      {editing !== undefined && (
        <FormDialog
          title={`${editing ? 'Edit' : 'Create'} ${homework ? 'homework' : 'announcement'}`}
          fields={fields}
          initial={
            editing || {
              status: homework ? 'active' : 'published',
              audience: 'all',
              publish_date: data.today,
              due_date: data.today,
              year_id: data.settings.current_year_id,
            }
          }
          onSave={async (v) => {
            await api(`${mode}${editing ? '/' + editing.id : ''}`, {
              method: editing ? 'PUT' : 'POST',
              body: homework
                ? v
                : {
                    ...v,
                    expiry_date: v.expiry_date || null,
                    year_id: v.audience === 'class' ? v.year_id : null,
                    class_id: v.audience === 'class' ? v.class_id : null,
                    section_id: v.audience === 'class' ? v.section_id || null : null,
                  },
            });
            notify(homework ? 'Homework saved.' : 'Announcement saved.');
            list.refresh();
          }}
          onClose={() => setEditing(undefined)}
        />
      )}
    </>
  );
}
