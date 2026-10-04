import { useState } from 'react';
import { Wallet, ReceiptText, Pencil, Undo2, Percent, Plus } from 'lucide-react';
import { api, useData, url } from '../api';
import { useApp } from '../context';
import { AcademicFilters } from '../components/AcademicFilters';
import { PrintModal, Receipt } from '../components/PrintDocument';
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
  ErrorState,
  options,
  dateLabel,
  type Field,
} from '../components/ui';
import { moneyToCents, formatMoney, type Row } from '../../shared/types';
export default function Fees() {
  const { user, data, notify } = useApp(),
    principal = user.role === 'PRINCIPAL',
    currency = data.settings.currency;
  const [tab, setTab] = useState('fees'),
    [f, setF] = useState<Row>({
      page: 1,
      year_id: '',
      class_id: '',
      section_id: '',
      search: '',
      status: '',
      from: '',
      to: '',
    }),
    [modal, setModal] = useState<{ kind: string; record?: Row } | null>(null),
    [receipt, setReceipt] = useState<Row | null>(null),
    [error, setError] = useState('');
  const list = useData(url(tab === 'structures' ? 'fee-structures' : tab, f)),
    structures = useData(
      principal
        ? url('fee-structures', {
            year_id: f.year_id || data.settings.current_year_id,
            class_id: f.class_id,
            pageSize: 100,
          })
        : null,
    );
  const refresh = () => {
    list.refresh();
    structures.refresh();
  };
  const showReceipt = async (id: string) => {
    try {
      setReceipt(await api(`payments/${id}`));
    } catch (e) {
      setError((e as Error).message);
    }
  };
  const feeFields: Field[] = [
    { key: 'name', label: 'Fee name', span: true },
    {
      key: 'year_id',
      label: 'Academic year',
      type: 'select',
      options: options(data.years),
      disabled: !!modal?.record,
    },
    {
      key: 'class_id',
      label: 'Class',
      type: 'select',
      options: options(data.classes),
      disabled: !!modal?.record,
    },
    { key: 'amount', label: `Amount (${currency})`, type: 'number', min: '0.01', step: '0.01' },
    { key: 'active', label: 'Active', type: 'checkbox', required: false },
  ];
  return (
    <>
      <PageHeader
        eyebrow={principal ? 'SIMPLE, ACCOUNTABLE FINANCES' : 'MY SCHOOL FEES'}
        title="Fees & payments"
        description={
          principal
            ? 'Clear balances, reliable receipts and a traceable record of every payment.'
            : 'View fee obligations, payment history and your official receipts.'
        }
        action={
          principal && (
            <div className="button-row">
              <Button variant="secondary" onClick={() => setModal({ kind: 'structure' })}>
                <Plus size={16} />
                Fee structure
              </Button>
              <AddButton onClick={() => setModal({ kind: 'generate' })}>Generate fees</AddButton>
            </div>
          )
        }
      />
      <div className="tabs">
        {[
          ['fees', 'Student balances'],
          ['payments', 'Payment history'],
          ...(principal ? [['structures', 'Fee structures']] : []),
        ].map(([id, label]) => (
          <button
            className={tab === id ? 'active' : ''}
            key={id}
            onClick={() => {
              setTab(id);
              setF({ ...f, page: 1, status: '' });
            }}
          >
            {label}
          </button>
        ))}
      </div>
      <section className="card">
        <div className="table-toolbar">
          {tab !== 'structures' && (
            <SearchInput
              value={f.search}
              onChange={(search) => setF({ ...f, search, page: 1 })}
              placeholder="Search student, number or period…"
            />
          )}
          <div className="toolbar-filters">
            <AcademicFilters values={f} onChange={setF} />
            {tab === 'fees' && (
              <Select
                label="Payment status"
                value={f.status}
                onChange={(status) => setF({ ...f, status, page: 1 })}
                options={['Paid', 'Partial', 'Unpaid'].map((v) => ({ value: v, label: v }))}
              />
            )}{' '}
            {tab === 'payments' && (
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
              </>
            )}
          </div>
        </div>
        {(list.error || error) && <ErrorState message={list.error || error} retry={list.refresh} />}
        <Table
          rows={list.data?.items || []}
          loading={list.loading && !list.data}
          columns={
            tab === 'fees'
              ? [
                  {
                    key: 'student_name',
                    label: 'Student',
                    render: (r, i) => (
                      <Person
                        name={r.student_name}
                        sub={`${r.admission_no} · ${r.class_name} ${r.section_name}`}
                        index={i}
                      />
                    ),
                  },
                  {
                    key: 'fee_name',
                    label: 'Fee / period',
                    render: (r) => (
                      <div className="stacked">
                        <strong>{r.fee_name}</strong>
                        <span>{r.period}</span>
                      </div>
                    ),
                  },
                  { key: 'due_date', label: 'Due date', render: (r) => dateLabel(r.due_date) },
                  {
                    key: 'amount',
                    label: 'Net fee',
                    render: (r) => formatMoney(r.amount_cents - r.concession_cents, currency),
                  },
                  {
                    key: 'paid_cents',
                    label: 'Paid',
                    render: (r) => formatMoney(r.paid_cents, currency),
                  },
                  {
                    key: 'balance_cents',
                    label: 'Balance',
                    render: (r) => <strong>{formatMoney(r.balance_cents, currency)}</strong>,
                  },
                  { key: 'status', label: 'Status', render: (r) => <Badge>{r.status}</Badge> },
                  {
                    key: 'actions',
                    label: '',
                    render: (r) =>
                      principal && (
                        <div className="row-actions">
                          <Button
                            variant="small secondary"
                            disabled={!r.balance_cents}
                            onClick={() =>
                              setModal({
                                kind: 'pay',
                                record: { ...r, idempotency_key: crypto.randomUUID() },
                              })
                            }
                          >
                            Collect
                          </Button>
                          <button
                            className="icon-btn"
                            title="Adjust concession"
                            onClick={() => setModal({ kind: 'concession', record: r })}
                          >
                            <Percent size={15} />
                          </button>
                        </div>
                      ),
                  },
                ]
              : tab === 'payments'
                ? [
                    {
                      key: 'receipt_no',
                      label: 'Receipt',
                      render: (r) => <strong>#{String(r.receipt_no).padStart(6, '0')}</strong>,
                    },
                    {
                      key: 'student_name',
                      label: 'Student',
                      render: (r) => <Person name={r.student_name} sub={r.admission_no} />,
                    },
                    {
                      key: 'payment_date',
                      label: 'Date',
                      render: (r) => dateLabel(r.payment_date),
                    },
                    {
                      key: 'amount_cents',
                      label: 'Amount',
                      render: (r) => formatMoney(r.amount_cents, currency),
                    },
                    { key: 'method', label: 'Method' },
                    {
                      key: 'state',
                      label: 'Status',
                      render: (r) => <Badge>{r.reversed_at ? 'Reversed' : 'Paid'}</Badge>,
                    },
                    {
                      key: 'actions',
                      label: '',
                      render: (r) => (
                        <div className="row-actions">
                          <Button variant="small secondary" onClick={() => void showReceipt(r.id)}>
                            <ReceiptText size={14} />
                            Receipt
                          </Button>
                          {principal && !r.reversed_at && (
                            <button
                              className="icon-btn"
                              title="Reverse payment"
                              onClick={() => setModal({ kind: 'reverse', record: r })}
                            >
                              <Undo2 size={15} />
                            </button>
                          )}
                        </div>
                      ),
                    },
                  ]
                : [
                    { key: 'name', label: 'Fee structure' },
                    { key: 'class_name', label: 'Class' },
                    { key: 'year_name', label: 'Academic year' },
                    {
                      key: 'amount_cents',
                      label: 'Amount',
                      render: (r) => formatMoney(r.amount_cents, currency),
                    },
                    {
                      key: 'active',
                      label: 'Status',
                      render: (r) => <Badge>{r.active ? 'Active' : 'Inactive'}</Badge>,
                    },
                    {
                      key: 'actions',
                      label: '',
                      render: (r) => (
                        <button
                          className="icon-btn"
                          aria-label={`Edit ${r.name}`}
                          onClick={() => setModal({ kind: 'structure', record: r })}
                        >
                          <Pencil size={15} />
                        </button>
                      ),
                    },
                  ]
          }
        />
        {list.data && <Pagination data={list.data} onPage={(page) => setF({ ...f, page })} />}
      </section>
      <p className="helper-note">
        Payments use unique request IDs to prevent duplicates. Reversals retain the original receipt
        and restore the outstanding balance.
      </p>
      {modal?.kind === 'structure' && (
        <FormDialog
          title={modal.record ? 'Edit fee structure' : 'Create fee structure'}
          description="Changes apply to future obligations. Existing fees keep their original amounts."
          fields={feeFields}
          initial={
            modal.record
              ? { ...modal.record, amount: modal.record.amount_cents / 100 }
              : { active: true, year_id: data.settings.current_year_id }
          }
          onSave={async (v) => {
            await api(`fee-structures${modal.record ? '/' + modal.record.id : ''}`, {
              method: modal.record ? 'PUT' : 'POST',
              body: { ...v, amount_cents: moneyToCents(v.amount) },
            });
            notify('Fee structure saved.');
            refresh();
          }}
          onClose={() => setModal(null)}
        />
      )}
      {modal?.kind === 'generate' && (
        <FormDialog
          title="Generate student fees"
          description="Issue one fee per student for this period. Repeating the same request skips existing obligations."
          fields={[
            {
              key: 'structure_id',
              label: 'Fee structure',
              type: 'select',
              options:
                structures.data?.items
                  .filter((s: Row) => s.active)
                  .map((s: Row) => ({
                    value: s.id,
                    label: `${s.class_name} · ${s.name} · ${formatMoney(s.amount_cents, currency)}`,
                  })) || [],
              span: true,
            },
            { key: 'period', label: 'Fee period', hint: 'For example, October 2026' },
            { key: 'due_date', label: 'Due date', type: 'date' },
            {
              key: 'student_id',
              label: 'Specific student (optional)',
              type: 'lookup',
              endpoint: 'students',
              required: false,
              span: true,
              hint: 'Leave blank to issue fees to every active student in the fee structure’s class.',
            },
            {
              key: 'concession',
              label: `Concession per student (${currency})`,
              type: 'number',
              min: 0,
              step: '0.01',
              required: false,
            },
          ]}
          initial={{
            period: new Date(data.today + 'T12:00:00').toLocaleDateString('en', {
              month: 'long',
              year: 'numeric',
            }),
            due_date: data.today,
            concession: 0,
          }}
          onSave={async (v) => {
            const r = await api('fee-obligations', {
              method: 'POST',
              body: {
                structure_id: v.structure_id,
                period: v.period,
                due_date: v.due_date,
                student_id: v.student_id || undefined,
                concession_cents: moneyToCents(v.concession || 0),
              },
            });
            notify(`${r.created} fees generated; ${r.skipped} existing fees skipped.`);
            refresh();
          }}
          onClose={() => setModal(null)}
          submitLabel="Generate fees"
        />
      )}
      {modal?.kind === 'pay' && (
        <FormDialog
          title={`Collect payment · ${modal.record!.student_name}`}
          description={`${modal.record!.fee_name} · ${modal.record!.period}. Outstanding: ${formatMoney(modal.record!.balance_cents, currency)}`}
          fields={[
            {
              key: 'amount',
              label: `Amount received (${currency})`,
              type: 'number',
              min: '0.01',
              max: modal.record!.balance_cents / 100,
              step: '0.01',
            },
            { key: 'payment_date', label: 'Payment date', type: 'date', max: data.today },
            {
              key: 'method',
              label: 'Method',
              type: 'select',
              options: ['Cash', 'Bank transfer', 'Card', 'Other'].map((v) => ({
                value: v,
                label: v,
              })),
            },
            { key: 'note', label: 'Reference / note', required: false },
          ]}
          initial={{
            amount: modal.record!.balance_cents / 100,
            payment_date: data.today,
            method: 'Cash',
            note: '',
          }}
          onSave={async (v) => {
            const payment = await api('payments', {
              method: 'POST',
              body: {
                obligation_id: modal.record!.id,
                amount_cents: moneyToCents(v.amount),
                payment_date: v.payment_date,
                method: v.method,
                note: v.note || '',
                idempotency_key: modal.record!.idempotency_key,
              },
            });
            notify('Payment recorded. Receipt is ready.');
            setReceipt(payment);
            refresh();
          }}
          onClose={() => setModal(null)}
          submitLabel="Record payment"
        />
      )}
      {modal?.kind === 'concession' && (
        <FormDialog
          title="Adjust fee concession"
          description={`${modal.record!.student_name} · ${modal.record!.period}. Changes are recorded in audit history.`}
          fields={[
            {
              key: 'concession',
              label: `Total concession (${currency})`,
              type: 'number',
              min: 0,
              max: (modal.record!.amount_cents - modal.record!.paid_cents) / 100,
              step: '0.01',
            },
            { key: 'reason', label: 'Reason for change', span: true, type: 'textarea' },
          ]}
          initial={{ concession: modal.record!.concession_cents / 100 }}
          onSave={async (v) => {
            await api(`fees/${modal.record!.id}/concession`, {
              method: 'POST',
              body: { concession_cents: moneyToCents(v.concession), reason: v.reason },
            });
            notify('Concession updated.');
            refresh();
          }}
          onClose={() => setModal(null)}
        />
      )}
      {modal?.kind === 'reverse' && (
        <FormDialog
          title={`Reverse receipt #${String(modal.record!.receipt_no).padStart(6, '0')}?`}
          description={`This reverses ${formatMoney(modal.record!.amount_cents, currency)} for ${modal.record!.student_name}. The balance will be restored and the reason permanently recorded.`}
          fields={[{ key: 'reason', label: 'Reason for reversal', type: 'textarea', span: true }]}
          onSave={async (v) => {
            await api(`payments/${modal.record!.id}/reverse`, { method: 'POST', body: v });
            notify('Payment reversed.');
            refresh();
          }}
          onClose={() => setModal(null)}
          submitLabel="Confirm reversal"
        />
      )}
      {receipt && (
        <PrintModal title="Fee payment receipt" onClose={() => setReceipt(null)}>
          <Receipt payment={receipt} />
        </PrintModal>
      )}
    </>
  );
}
