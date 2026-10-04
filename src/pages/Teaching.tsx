import { useState } from 'react';
import { useData, url } from '../api';
import { useApp } from '../context';
import { AcademicFilters } from '../components/AcademicFilters';
import { PageHeader, Table, Badge, ErrorState, Pagination } from '../components/ui';
import type { Row } from '../../shared/types';

export default function Teaching() {
  const { data } = useApp();
  const [filters, setFilters] = useState<Row>({
    year_id: data.settings.current_year_id || '',
    page: 1,
  });
  const list = useData(url('teacher-assignments', filters));
  return (
    <>
      <PageHeader
        eyebrow="YOUR TEACHING DAY"
        title="My classes & subjects"
        description="Your assigned classes, sections and subjects for each academic year."
      />
      <section className="card">
        <div className="table-toolbar">
          <div className="toolbar-filters">
            <AcademicFilters values={filters} onChange={setFilters} />
          </div>
        </div>
        {list.error && <ErrorState message={list.error} retry={list.refresh} />}
        <Table
          loading={list.loading && !list.data}
          rows={list.data?.items || []}
          columns={[
            { key: 'class_name', label: 'Class' },
            { key: 'section_name', label: 'Section' },
            { key: 'subject_name', label: 'Subject' },
            { key: 'year_name', label: 'Academic year' },
            {
              key: 'active',
              label: 'Status',
              render: (r) => <Badge>{r.active ? 'Active' : 'Inactive'}</Badge>,
            },
          ]}
        />
        {list.data && (
          <Pagination data={list.data} onPage={(page) => setFilters({ ...filters, page })} />
        )}
      </section>
      <p className="helper-note">
        Contact the Principal if an assignment needs to change. Inactive assignments remain visible
        for reference.
      </p>
    </>
  );
}
