import { useState } from 'react';
import { KeyRound, UserRoundX, UserRoundCheck, ShieldCheck } from 'lucide-react';
import { api, useData, url } from '../api';
import { useApp } from '../context';
import {
  PageHeader,
  AddButton,
  SearchInput,
  Table,
  Pagination,
  Person,
  Badge,
  Button,
  FormDialog,
  ErrorState,
  Select,
  type Field,
} from '../components/ui';
import type { Row } from '../../shared/types';
export default function Accounts() {
  const { notify, confirm } = useApp(),
    [f, setF] = useState<Row>({ page: 1, search: '', role: '' }),
    [create, setCreate] = useState(false),
    [reset, setReset] = useState<Row | null>(null);
  const list = useData(url('users', f));
  const fields = (v: Row): Field[] => [
    {
      key: 'role',
      label: 'Role',
      type: 'select',
      options: [
        { value: 'TEACHER', label: 'Teacher' },
        { value: 'STUDENT', label: 'Student' },
      ],
    },
    {
      key: 'entity_id',
      label: v.role === 'TEACHER' ? 'Teacher' : 'Student',
      type: 'lookup',
      endpoint: v.role === 'TEACHER' ? 'teachers' : 'students',
    },
    { key: 'email', label: 'Login email', type: 'email', span: true },
    {
      key: 'password',
      label: 'Temporary password',
      type: 'password',
      span: true,
      hint: 'At least 12 characters. The user must change it on first sign-in.',
    },
  ];
  return (
    <>
      <PageHeader
        eyebrow="THE RIGHT ACCESS FOR EVERYONE"
        title="User accounts"
        description="Create teacher and student logins, manage access and reset passwords."
        action={<AddButton onClick={() => setCreate(true)}>Create account</AddButton>}
      />
      <div className="info-strip">
        <ShieldCheck size={19} />
        <span>
          Only three roles: Principal, Teacher and Student. Academic access comes from teacher
          assignments and student enrollment.
        </span>
      </div>
      <section className="card">
        <div className="table-toolbar">
          <SearchInput
            value={f.search}
            onChange={(search) => setF({ ...f, search, page: 1 })}
            placeholder="Search name or email…"
          />
          <Select
            label="Role"
            value={f.role}
            onChange={(role) => setF({ ...f, role, page: 1 })}
            options={['PRINCIPAL', 'TEACHER', 'STUDENT'].map((r) => ({
              value: r,
              label: r[0] + r.slice(1).toLowerCase(),
            }))}
          />
        </div>
        {list.error && <ErrorState message={list.error} />}
        <Table
          rows={list.data?.items || []}
          loading={list.loading && !list.data}
          columns={[
            {
              key: 'name',
              label: 'Account',
              render: (r) => <Person name={r.name} sub={r.email} />,
            },
            { key: 'role', label: 'Role', render: (r) => <Badge>{r.role}</Badge> },
            {
              key: 'active',
              label: 'Status',
              render: (r) => <Badge>{r.active ? 'Active' : 'Inactive'}</Badge>,
            },
            {
              key: 'must_change_password',
              label: 'Password',
              render: (r) => (r.must_change_password ? 'Change required' : 'Set by user'),
            },
            {
              key: 'actions',
              label: 'Actions',
              render: (r) =>
                r.role !== 'PRINCIPAL' && (
                  <div className="row-actions">
                    <Button variant="small secondary" onClick={() => setReset(r)}>
                      <KeyRound size={14} />
                      Reset password
                    </Button>
                    <button
                      className="icon-btn"
                      title={r.active ? 'Deactivate account' : 'Activate account'}
                      onClick={() =>
                        confirm(
                          r.active ? 'Deactivate this account?' : 'Activate this account?',
                          `${r.name} (${r.email}). Deactivation immediately ends existing sessions.`,
                          async () => {
                            await api(`users/${r.id}/status`, {
                              method: 'POST',
                              body: { active: !r.active },
                            });
                            notify('Account access updated.');
                            list.refresh();
                          },
                        )
                      }
                    >
                      {r.active ? <UserRoundX size={16} /> : <UserRoundCheck size={16} />}
                    </button>
                  </div>
                ),
            },
          ]}
        />
        {list.data && <Pagination data={list.data} onPage={(page) => setF({ ...f, page })} />}
      </section>
      {create && (
        <FormDialog
          title="Create a school account"
          description="Select an active teacher or enrolled student. Login emails are unique."
          fields={fields}
          initial={{ role: 'TEACHER' }}
          onSave={async (v) => {
            await api('users', { method: 'POST', body: v });
            notify('Account created. Share the temporary password privately.');
            list.refresh();
          }}
          onClose={() => setCreate(false)}
          submitLabel="Create account"
        />
      )}
      {reset && (
        <FormDialog
          title={`Reset password · ${reset.name}`}
          description="Existing sessions will end. The user must change this temporary password at next sign-in."
          fields={[
            {
              key: 'password',
              label: 'New temporary password',
              type: 'password',
              span: true,
              hint: 'Use at least 12 characters.',
            },
          ]}
          onSave={async (v) => {
            await api(`users/${reset.id}/password`, { method: 'POST', body: v });
            notify('Temporary password set.');
            list.refresh();
          }}
          onClose={() => setReset(null)}
          submitLabel="Confirm password reset"
        />
      )}
    </>
  );
}
