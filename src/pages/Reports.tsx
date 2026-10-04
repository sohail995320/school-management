import { useState } from 'react';
import { Download, Printer, Eye, ShieldCheck } from 'lucide-react';
import { api, useData, url } from '../api';
import { useApp } from '../context';
import { AcademicFilters } from '../components/AcademicFilters';
import { PrintModal, SchoolHeading } from '../components/PrintDocument';
import {
  PageHeader,
  SearchInput,
  Select,
  Table,
  Pagination,
  Badge,
  Button,
  Modal,
  ErrorState,
  dateLabel,
} from '../components/ui';
import type { Row } from '../../shared/types';
const kinds = [
  ['students', 'Student register'],
  ['teachers', 'Teacher register'],
  ['attendance', 'Daily attendance'],
  ['attendance-summary', 'Student attendance summary'],
  ['results', 'Published results & performance'],
  ['class-performance', 'Class performance summary'],
  ['payments', 'Fee collection & payment history'],
  ['outstanding', 'Outstanding fees'],
];
export default function Reports({ mode }: { mode: 'reports' | 'audit' }) {
  const { data } = useApp(),
    audit = mode === 'audit',
    [kind, setKind] = useState('students'),
    [f, setF] = useState<Row>({
      page: 1,
      search: '',
      year_id: '',
      class_id: '',
      section_id: '',
      from: '',
      to: '',
    }),
    [printing, setPrinting] = useState(false),
    [detail, setDetail] = useState<Row | null>(null),
    [error, setError] = useState(''),
    [exporting, setExporting] = useState(false);
  const path = audit ? 'audit' : `reports/${kind}`,
    list = useData(url(path, f));
  const cols = audit
    ? [
        {
          key: 'created_at',
          label: 'Time',
          render: (r: Row) => new Date(r.created_at).toLocaleString(),
        },
        { key: 'actor_name', label: 'Actor', render: (r: Row) => r.actor_name || 'Secure setup' },
        {
          key: 'action',
          label: 'Action',
          render: (r: Row) => <Badge>{r.action.replaceAll('_', ' ')}</Badge>,
        },
        {
          key: 'entity_type',
          label: 'Record type',
          render: (r: Row) => r.entity_type.replaceAll('_', ' '),
        },
        {
          key: 'actions',
          label: 'Details',
          render: (r: Row) => (
            <button className="icon-btn" title="View audit details" onClick={() => setDetail(r)}>
              <Eye size={16} />
            </button>
          ),
        },
      ]
    : Object.keys(list.data?.items[0] || {}).map((key) => ({
        key,
        label: key.replaceAll('_', ' ').replace(/^./, (s) => s.toUpperCase()),
        render: (r: Row) =>
          r[key] == null
            ? '—'
            : typeof r[key] === 'boolean'
              ? r[key]
                ? 'Yes'
                : 'No'
              : key.endsWith('_at') ||
                  key.endsWith('_date') ||
                  ['date', 'started_on', 'ended_on'].includes(key)
                ? dateLabel(r[key])
                : String(r[key]),
      }));
  const download = async () => {
    setExporting(true);
    setError('');
    try {
      const response = await fetch(url(path, { ...f, format: 'csv' }), {
        credentials: 'same-origin',
        signal: AbortSignal.timeout(30000),
      });
      if (!response.ok) throw new Error((await response.json()).error);
      const blob = await response.blob(),
        href = URL.createObjectURL(blob),
        a = document.createElement('a');
      a.href = href;
      a.download = `school-${kind}.csv`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(href), 1000);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setExporting(false);
    }
  };
  return (
    <>
      <PageHeader
        eyebrow={audit ? 'A CLEAR RECORD OF EVERY CHANGE' : 'TURN RECORDS INTO UNDERSTANDING'}
        title={audit ? 'Audit history' : 'School reports'}
        description={
          audit
            ? 'Important actions are recorded with their actor, time and changes.'
            : 'Filter your school records, export a complete CSV or print the current page.'
        }
        action={
          !audit && (
            <div className="button-row">
              <Button
                variant="secondary"
                disabled={!list.data?.items.length}
                onClick={() => setPrinting(true)}
              >
                <Printer size={16} />
                Print page
              </Button>
              <Button
                disabled={exporting || !list.data?.items.length}
                onClick={() => void download()}
              >
                <Download size={16} />
                {exporting ? 'Exporting…' : 'Export CSV'}
              </Button>
            </div>
          )
        }
      />
      {audit && (
        <div className="info-strip">
          <ShieldCheck size={19} />
          <span>
            This history is append-only. It cannot be edited or deleted through the application.
          </span>
        </div>
      )}
      <section className="card">
        <div className="table-toolbar">
          <div className="toolbar-filters">
            {!audit && (
              <Select
                label="Report"
                value={kind}
                onChange={(v) => {
                  if (v) {
                    setKind(v);
                    setF({ ...f, page: 1 });
                  }
                }}
                options={kinds.map(([value, label]) => ({ value, label }))}
                placeholder="Choose report"
              />
            )}
            <SearchInput
              value={f.search}
              onChange={(search) => setF({ ...f, search, page: 1 })}
              placeholder={audit ? 'Search actor or action…' : 'Search name or number…'}
            />
          </div>
        </div>
        <div className="table-toolbar filter-row">
          <div className="toolbar-filters">
            {!audit && kind !== 'teachers' && <AcademicFilters values={f} onChange={setF} />}
            <label className="filter-field">
              <span>From date</span>
              <input
                type="date"
                value={f.from}
                onChange={(e) => setF({ ...f, from: e.target.value, page: 1 })}
              />
            </label>
            <label className="filter-field">
              <span>To date</span>
              <input
                type="date"
                value={f.to}
                onChange={(e) => setF({ ...f, to: e.target.value, page: 1 })}
              />
            </label>
          </div>
        </div>
        {(list.error || error) && <ErrorState message={list.error || error} retry={list.refresh} />}
        <Table rows={list.data?.items || []} columns={cols} loading={list.loading && !list.data} />
        {list.data && <Pagination data={list.data} onPage={(page) => setF({ ...f, page })} />}
      </section>
      {!audit && (
        <p className="helper-note">
          CSV exports include all matching records up to 10,000 rows. Money columns are in{' '}
          {data.settings.currency}. Reversed payments contribute zero to net collection.
        </p>
      )}
      {printing && (
        <PrintModal
          title={kinds.find((k) => k[0] === kind)?.[1] || 'School report'}
          onClose={() => setPrinting(false)}
        >
          <SchoolHeading school={data.settings} />
          <div className="document-title">
            <h1>{kinds.find((k) => k[0] === kind)?.[1]}</h1>
            <p>
              {f.from && `From ${dateLabel(f.from)} `}
              {f.to && `to ${dateLabel(f.to)} `}· Page {f.page} · {list.data?.total} total matching
              records
            </p>
          </div>
          <Table rows={list.data?.items || []} columns={cols} />
          <p className="document-note">
            Generated {new Date().toLocaleString()} · {data.settings.currency}
          </p>
        </PrintModal>
      )}
      {detail && (
        <Modal
          title="Audit record"
          description={`${detail.action.replaceAll('_', ' ')} · ${new Date(detail.created_at).toLocaleString()}`}
          onClose={() => setDetail(null)}
          wide
        >
          <div className="audit-detail">
            <p>
              <strong>Actor:</strong> {detail.actor_name || 'Secure setup'}
            </p>
            <p>
              <strong>Entity:</strong> {detail.entity_type} / {detail.entity_id}
            </p>
            <h3>Before</h3>
            <pre>{JSON.stringify(detail.before_data, null, 2) || 'No earlier value'}</pre>
            <h3>After</h3>
            <pre>{JSON.stringify(detail.after_data, null, 2) || 'No later value'}</pre>
          </div>
          <div className="modal-footer">
            <Button onClick={() => setDetail(null)}>Close</Button>
          </div>
        </Modal>
      )}
    </>
  );
}
