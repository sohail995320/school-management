import { useApp } from '../context';
import { useData } from '../api';
import { PageHeader, Person, Badge, Table, ErrorState, Loading, dateLabel } from '../components/ui';
export default function Profile() {
  const { user } = useApp(),
    record = useData(`students/${user.student_id}`);
  if (record.error) return <ErrorState message={record.error} />;
  if (!record.data) return <Loading />;
  const s = record.data.student;
  return (
    <>
      <PageHeader
        eyebrow="YOUR SCHOOL JOURNEY"
        title="My profile"
        description="Your personal and enrollment information. Ask the Principal if anything needs correcting."
      />
      <section className="card">
        <div className="detail-hero">
          <Person name={s.name} sub={s.admission_no} />
          <Badge>{s.status}</Badge>
        </div>
        <div className="detail-grid">
          {Object.entries({
            'Date of birth': dateLabel(s.dob),
            Gender: s.gender,
            Phone: s.phone || '—',
            Email: s.email || '—',
            Address: s.address || '—',
            'Admission date': dateLabel(s.admission_date),
          }).map(([key, value]) => (
            <div key={key}>
              <span>{key}</span>
              <strong>{value as string}</strong>
            </div>
          ))}
        </div>
        <div className="card-title">
          <h2>Academic history</h2>
        </div>
        <Table
          rows={record.data.history}
          columns={[
            { key: 'year_name', label: 'Academic year' },
            { key: 'class_name', label: 'Class' },
            { key: 'section_name', label: 'Section' },
            { key: 'started_on', label: 'Enrolled', render: (r) => dateLabel(r.started_on) },
            { key: 'outcome', label: 'Outcome', render: (r) => <Badge>{r.outcome}</Badge> },
          ]}
        />
      </section>
    </>
  );
}
