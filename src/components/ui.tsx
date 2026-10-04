import { useEffect, useRef, useState, type ReactNode, type FormEvent } from 'react';
import {
  X,
  Search,
  ChevronLeft,
  ChevronRight,
  LoaderCircle,
  Inbox,
  AlertCircle,
  ArrowUpRight,
  Plus,
} from 'lucide-react';
import { createPortal } from 'react-dom';
import { useData, url } from '../api';
import type { Row, Page } from '../../shared/types';
export function Button({
  children,
  variant = '',
  className = '',
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: string }) {
  return (
    <button className={`btn ${variant} ${className}`} {...props}>
      {children}
    </button>
  );
}
export function PageHeader({
  eyebrow,
  title,
  description,
  action,
}: {
  eyebrow?: string;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="page-heading">
      <div>
        {eyebrow && <div className="eyebrow">{eyebrow}</div>}
        <h1>{title}</h1>
        <p>{description}</p>
      </div>
      {action && <div className="heading-actions">{action}</div>}
    </div>
  );
}
export function Badge({ children, tone }: { children: ReactNode; tone?: string }) {
  const value = String(children).toLowerCase();
  const color =
    tone ||
    (['active', 'present', 'paid', 'published', 'open', 'passed', 'true'].includes(value)
      ? 'green'
      : ['pending', 'late', 'partial', 'ready', 'draft'].includes(value)
        ? 'amber'
        : [
              'inactive',
              'absent',
              'unpaid',
              'closed',
              'left',
              'failed',
              'false',
              'reversed',
            ].includes(value)
          ? 'red'
          : 'gray');
  return <span className={`badge ${color}`}>{children}</span>;
}
export function Avatar({ name, index = 0 }: { name: string; index?: number }) {
  return (
    <span className={`avatar avatar-${index % 4}`}>
      {name
        .split(' ')
        .slice(0, 2)
        .map((w) => w[0])
        .join('')
        .toUpperCase()}
    </span>
  );
}
export function Person({ name, sub, index }: { name: string; sub?: string; index?: number }) {
  return (
    <div className="person">
      <Avatar name={name || '?'} index={index} />
      <div>
        <strong>{name}</strong>
        {sub && <span>{sub}</span>}
      </div>
    </div>
  );
}
export function Empty({
  title = 'No records yet',
  description = 'Records will appear here once they have been added.',
  action,
}: {
  title?: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="empty">
      <div className="empty-icon">
        <Inbox size={25} />
      </div>
      <h3>{title}</h3>
      <p>{description}</p>
      {action}
    </div>
  );
}
export function ErrorState({ message, retry }: { message: string; retry?: () => void }) {
  return (
    <div className="error-box" role="alert">
      <AlertCircle size={20} />
      <div>{message}</div>
      {retry && (
        <Button variant="small secondary" onClick={retry}>
          Try again
        </Button>
      )}
    </div>
  );
}
export function Loading() {
  return (
    <div className="skeletons" aria-label="Loading" aria-busy="true">
      {[1, 2, 3, 4].map((i) => (
        <div key={i} className="skeleton" />
      ))}
    </div>
  );
}
export function Spinner() {
  return <LoaderCircle size={17} className="spin" />;
}
export interface Column<T = Row> {
  key: string;
  label: string;
  render?: (row: T, index: number) => ReactNode;
  className?: string;
}
export function Table<T = Row>({
  columns,
  rows,
  empty,
  loading,
}: {
  columns: Column<T>[];
  rows: T[];
  empty?: ReactNode;
  loading?: boolean;
}) {
  if (loading) return <Loading />;
  if (!rows.length) return empty || <Empty />;
  return (
    <div className="table-scroll">
      <table>
        <thead>
          <tr>
            {columns.map((c) => (
              <th className={c.className} key={c.key}>
                {c.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={(row as Row).id ?? i}>
              {columns.map((c) => (
                <td className={c.className} key={c.key}>
                  {c.render ? c.render(row, i) : String((row as Row)[c.key] ?? '—')}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
export function Pagination({
  data,
  onPage,
}: {
  data: Pick<Page, 'total' | 'page' | 'pageSize'>;
  onPage: (p: number) => void;
}) {
  const last = Math.max(1, Math.ceil(data.total / data.pageSize));
  return (
    <div className="pagination">
      <span>
        {data.total
          ? `${(data.page - 1) * data.pageSize + 1}–${Math.min(data.total, data.page * data.pageSize)} of ${data.total} records`
          : '0 records'}
      </span>
      <div>
        <Button
          variant="small secondary"
          disabled={data.page <= 1}
          aria-label="Previous page"
          onClick={() => onPage(data.page - 1)}
        >
          <ChevronLeft size={15} />
        </Button>
        <span>
          Page {data.page} of {last}
        </span>
        <Button
          variant="small secondary"
          disabled={data.page >= last}
          aria-label="Next page"
          onClick={() => onPage(data.page + 1)}
        >
          <ChevronRight size={15} />
        </Button>
      </div>
    </div>
  );
}
export function SearchInput({
  value,
  onChange,
  placeholder = 'Search records…',
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
}) {
  const [local, setLocal] = useState(value);
  useEffect(() => setLocal(value), [value]);
  useEffect(() => {
    if (local === value) return;
    const t = setTimeout(() => onChange(local), 250);
    return () => clearTimeout(t);
  }, [local, value, onChange]);
  return (
    <label className="search">
      <Search size={17} />
      <input
        aria-label={placeholder}
        placeholder={placeholder}
        value={local}
        onChange={(e) => setLocal(e.target.value)}
      />
    </label>
  );
}
export function Select({
  label,
  value,
  onChange,
  options,
  placeholder = 'All',
  disabled = false,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: { value: string; label: string }[];
  placeholder?: string;
  disabled?: boolean;
}) {
  return (
    <label className="filter-field">
      <span>{label}</span>
      <select
        aria-label={label}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        disabled={disabled}
      >
        <option value="">{placeholder}</option>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}
export const options = (rows: Row[], key = 'name') =>
  rows.map((r) => ({ value: String(r.id), label: String(r[key]) }));
export function Modal({
  title,
  description,
  children,
  onClose,
  wide = false,
}: {
  title: string;
  description?: string;
  children: ReactNode;
  onClose: () => void;
  wide?: boolean;
}) {
  const box = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const last = document.activeElement as HTMLElement,
      previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    box.current?.querySelector<HTMLElement>('input,select,textarea,button')?.focus();
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close.current();
      if (e.key === 'Tab') {
        const elements = box.current?.querySelectorAll<HTMLElement>(
          'button:not(:disabled),input:not(:disabled),select:not(:disabled),textarea:not(:disabled),a[href]',
        );
        if (!elements?.length) return;
        const first = elements[0],
          last = elements[elements.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener('keydown', key);
    return () => {
      document.body.style.overflow = previous;
      document.removeEventListener('keydown', key);
      last?.focus();
    };
  }, []);
  return createPortal(
    <div className="modal-backdrop">
      <div
        className={`modal ${wide ? 'wide' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        ref={box}
      >
        <div className="modal-header">
          <div>
            <h2>{title}</h2>
            {description && <p>{description}</p>}
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close dialog">
            <X size={20} />
          </button>
        </div>
        {children}
      </div>
    </div>,
    document.body,
  );
}
export interface Field {
  key: string;
  label: string;
  type?: string;
  options?: { value: string; label: string }[];
  required?: boolean;
  hint?: string;
  span?: boolean;
  min?: string | number;
  max?: string | number;
  step?: string;
  disabled?: boolean;
  placeholder?: string;
  endpoint?: string;
}
export function LookupField({
  endpoint,
  value,
  onChange,
  required = true,
  disabled = false,
}: {
  endpoint: string;
  value: string;
  onChange: (id: string) => void;
  required?: boolean;
  disabled?: boolean;
}) {
  const [term, setTerm] = useState(''),
    [label, setLabel] = useState(''),
    [open, setOpen] = useState(false);
  const result = useData(open ? url(endpoint, { search: term, pageSize: 20 }) : null, false);
  return (
    <div className="lookup">
      <input
        aria-label="Search a person"
        placeholder="Type a name or number…"
        value={open ? term : label || (value ? 'Selected record' : '')}
        disabled={disabled}
        required={required && !value}
        onFocus={() => setOpen(true)}
        onChange={(e) => {
          setTerm(e.target.value);
          setOpen(true);
          onChange('');
        }}
      />
      {open && (
        <div className="lookup-options">
          {result.data?.items.map((r: Row) => (
            <button
              type="button"
              key={r.id}
              onClick={() => {
                onChange(r.id);
                setLabel(`${r.name} · ${r.admission_no || r.employee_no}`);
                setOpen(false);
              }}
            >
              {r.name}
              <small>{r.admission_no || r.employee_no}</small>
            </button>
          ))}
          {result.error ? (
            <small>{result.error}</small>
          ) : !result.loading && !result.data?.items.length ? (
            <small>No matches</small>
          ) : null}
          <button type="button" onClick={() => setOpen(false)}>
            Close search
          </button>
        </div>
      )}
    </div>
  );
}
export function FormDialog({
  title,
  description,
  fields,
  initial = {},
  onSave,
  onClose,
  submitLabel = 'Save changes',
  confirmation,
  children,
}: {
  title: string;
  description?: string;
  fields: Field[] | ((v: Row) => Field[]);
  initial?: Row;
  onSave: (v: Row) => Promise<unknown>;
  onClose: () => void;
  submitLabel?: string;
  confirmation?: (values: Row) => string | undefined;
  children?: ReactNode;
}) {
  const [v, setV] = useState<Row>({ ...initial }),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  const list = typeof fields === 'function' ? fields(v) : fields;
  const confirmationMessage = confirmation?.(v);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await onSave(v);
      onClose();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal
      title={title}
      description={description}
      onClose={() => {
        if (!busy) onClose();
      }}
    >
      <form onSubmit={submit}>
        <div className="form-grid">
          {list.map((f) => (
            <label className={`field ${f.span ? 'full' : ''}`} key={f.key}>
              <span>
                {f.label}
                {f.required !== false && <em> *</em>}
              </span>
              {f.type === 'lookup' ? (
                <LookupField
                  key={f.endpoint}
                  endpoint={f.endpoint!}
                  value={v[f.key] || ''}
                  onChange={(value) => setV({ ...v, [f.key]: value })}
                  disabled={busy || f.disabled}
                  required={f.required !== false}
                />
              ) : f.type === 'select' ? (
                <select
                  value={v[f.key] ?? ''}
                  required={f.required !== false}
                  disabled={f.disabled || busy}
                  onChange={(e) =>
                    setV({
                      ...v,
                      [f.key]: e.target.value,
                      ...(f.key === 'class_id' ? { section_id: '' } : {}),
                      ...(f.key === 'role' ? { entity_id: '' } : {}),
                    })
                  }
                >
                  <option value="">Choose {f.label.toLowerCase()}</option>
                  {f.options?.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
              ) : f.type === 'textarea' ? (
                <textarea
                  rows={4}
                  value={v[f.key] ?? ''}
                  required={f.required !== false}
                  disabled={busy}
                  onChange={(e) => setV({ ...v, [f.key]: e.target.value })}
                />
              ) : f.type === 'checkbox' ? (
                <input
                  type="checkbox"
                  checked={!!v[f.key]}
                  disabled={f.disabled || busy}
                  onChange={(e) => setV({ ...v, [f.key]: e.target.checked })}
                />
              ) : (
                <input
                  type={f.type || 'text'}
                  value={v[f.key] ?? ''}
                  required={f.required !== false}
                  disabled={f.disabled || busy}
                  min={f.min}
                  max={f.max}
                  step={f.step}
                  placeholder={f.placeholder}
                  autoComplete={f.type === 'password' ? 'new-password' : undefined}
                  onChange={(e) =>
                    setV({
                      ...v,
                      [f.key]:
                        f.type === 'number' && e.target.value !== ''
                          ? Number(e.target.value)
                          : e.target.value,
                    })
                  }
                />
              )}{' '}
              {f.hint && <small>{f.hint}</small>}
            </label>
          ))}
          {children}
          {confirmationMessage && (
            <label className="field full" key={confirmationMessage}>
              <span>{confirmationMessage}</span>
              <input type="checkbox" required disabled={busy} aria-label="Confirm this change" />
            </label>
          )}
        </div>
        {error && <ErrorState message={error} />}
        <div className="modal-footer">
          <Button type="button" variant="secondary" disabled={busy} onClick={onClose}>
            Cancel
          </Button>
          <Button disabled={busy} type="submit">
            {busy && <Spinner />}
            {submitLabel}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
export function Stat({
  label,
  value,
  detail,
  icon,
  accent = false,
}: {
  label: string;
  value: ReactNode;
  detail: string;
  icon: ReactNode;
  accent?: boolean;
}) {
  return (
    <div className={`stat-card ${accent ? 'accent' : ''}`}>
      <div className="stat-top">
        <span>{label}</span>
        <span className="stat-icon">{icon}</span>
      </div>
      <strong className="stat-number">{value}</strong>
      <div className="stat-detail">{detail}</div>
    </div>
  );
}
export function CardTitle({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="card-title">
      <div>
        <h2>{title}</h2>
        {description && <p>{description}</p>}
      </div>
      {action}
    </div>
  );
}
export const dateLabel = (date: unknown) =>
  date
    ? new Date(String(date).slice(0, 10) + 'T12:00:00').toLocaleDateString('en-GB', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      })
    : '—';
export const AddButton = ({ onClick, children }: { onClick: () => void; children: ReactNode }) => (
  <Button onClick={onClick}>
    <Plus size={17} />
    {children}
  </Button>
);
export const LinkButton = ({ onClick, children }: { onClick: () => void; children: ReactNode }) => (
  <button className="text-link" onClick={onClick}>
    {children}
    <ArrowUpRight size={15} />
  </button>
);
