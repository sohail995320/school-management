import { useState } from 'react';
import { Plus, Clock, MapPin, Pencil, Trash2 } from 'lucide-react';
import { api, useData, url } from '../api';
import { useApp } from '../context';
import { AcademicFilters } from '../components/AcademicFilters';
import {
  PageHeader,
  AddButton,
  ErrorState,
  Loading,
  Empty,
  FormDialog,
  Pagination,
  type Field,
} from '../components/ui';
import type { Row } from '../../shared/types';
const days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
export default function Timetable() {
  const { user, data, notify, confirm } = useApp(),
    principal = user.role === 'PRINCIPAL',
    [f, setF] = useState<Row>({
      year_id: data.settings.current_year_id || '',
      class_id: '',
      section_id: '',
      page: 1,
      pageSize: 100,
    }),
    [editing, setEditing] = useState<Row | null | undefined>(undefined),
    [initialDay, setDay] = useState(1);
  const list = useData(url('timetable', f)),
    assignments = useData(
      principal
        ? url('teacher-assignments', {
            year_id: f.year_id,
            class_id: f.class_id,
            section_id: f.section_id,
            pageSize: 100,
          })
        : null,
    );
  const add = (day = 1) => {
    setDay(day);
    setEditing(null);
  };
  const opts =
    assignments.data?.items
      .filter((a: Row) => a.active)
      .map((a: Row) => ({
        value: a.id,
        label: `${a.class_name} ${a.section_name} · ${a.subject_name} · ${a.teacher_name}`,
      })) || [];
  const fields: Field[] = [
    {
      key: 'assignment_id',
      label: 'Class, subject & teacher',
      type: 'select',
      options: opts,
      span: true,
      hint: 'Only configured teacher assignments are available. Filter by class to narrow the list.',
    },
    {
      key: 'day',
      label: 'Day',
      type: 'select',
      options: days.map((s, i) => ({ value: String(i + 1), label: s })),
    },
    { key: 'period', label: 'Period name', placeholder: 'Period 1' },
    { key: 'start_time', label: 'Start time', type: 'time' },
    { key: 'end_time', label: 'End time', type: 'time' },
    { key: 'room', label: 'Room', required: false },
  ];
  return (
    <>
      <PageHeader
        eyebrow="THE WEEK AHEAD"
        title={principal ? 'School timetable' : 'My timetable'}
        description="A clear rhythm for the school week. All times follow your school’s local time."
        action={principal && <AddButton onClick={() => add()}>Add lesson</AddButton>}
      />
      <div className="card table-toolbar">
        <div className="toolbar-filters">
          <AcademicFilters values={f} onChange={setF} />
        </div>
        <span className="muted">{list.data?.total ?? 0} scheduled lessons</span>
      </div>
      {list.error && <ErrorState message={list.error} retry={list.refresh} />}{' '}
      {list.loading && !list.data ? (
        <Loading />
      ) : (
        <div className="timetable-scroll">
          <div className="timetable-grid">
            {days.map((day, i) => (
              <section className="day-column" key={day}>
                <div className="day-heading">
                  <h3>{day}</h3>
                  {principal && (
                    <button
                      className="icon-btn"
                      onClick={() => add(i + 1)}
                      aria-label={`Add lesson on ${day}`}
                    >
                      <Plus size={16} />
                    </button>
                  )}
                </div>
                {list.data?.items
                  .filter((t: Row) => t.day === i + 1)
                  .map((t: Row) => (
                    <article className="lesson-card" key={t.id}>
                      <span className="lesson-period">{t.period}</span>
                      <h3>{t.subject_name}</h3>
                      <span className="lesson-class">
                        {t.class_name} · {t.section_name}
                      </span>
                      <p>{t.teacher_name}</p>
                      <div>
                        <Clock size={13} />
                        {t.start_time.slice(0, 5)}–{t.end_time.slice(0, 5)}
                      </div>
                      {t.room && (
                        <div>
                          <MapPin size={13} />
                          {t.room}
                        </div>
                      )}
                      {principal && (
                        <footer>
                          <button
                            className="icon-btn"
                            aria-label={`Edit ${t.subject_name} ${day}`}
                            onClick={() =>
                              setEditing({
                                ...t,
                                start_time: t.start_time.slice(0, 5),
                                end_time: t.end_time.slice(0, 5),
                              })
                            }
                          >
                            <Pencil size={14} />
                          </button>
                          <button
                            className="icon-btn"
                            aria-label={`Remove ${t.subject_name} ${day}`}
                            onClick={() =>
                              confirm(
                                'Remove this lesson?',
                                `${t.subject_name} on ${day}, ${t.start_time.slice(0, 5)}. This removes the timetable entry.`,
                                async () => {
                                  await api(`timetable/${t.id}`, { method: 'DELETE', body: {} });
                                  notify('Lesson removed.');
                                  list.refresh();
                                },
                              )
                            }
                          >
                            <Trash2 size={14} />
                          </button>
                        </footer>
                      )}
                    </article>
                  ))}
                {!list.data?.items.some((t: Row) => t.day === i + 1) && (
                  <div className="no-lessons">No lessons</div>
                )}
              </section>
            ))}
          </div>
        </div>
      )}
      {list.data && list.data.total > 100 && (
        <Pagination data={list.data} onPage={(page) => setF({ ...f, page })} />
      )}
      <p className="helper-note">
        Overlapping lessons for the same teacher or section are rejected automatically.
      </p>
      {editing !== undefined && (
        <FormDialog
          title={editing ? 'Edit lesson' : 'Add a lesson'}
          fields={fields}
          initial={
            editing || {
              day: String(initialDay),
              period: 'Period 1',
              start_time: '08:00',
              end_time: '08:40',
              room: '',
            }
          }
          onSave={async (v) => {
            await api(`timetable${editing ? '/' + editing.id : ''}`, {
              method: editing ? 'PUT' : 'POST',
              body: { ...v, day: Number(v.day) },
            });
            notify('Timetable saved.');
            list.refresh();
          }}
          onClose={() => setEditing(undefined)}
        />
      )}
    </>
  );
}
