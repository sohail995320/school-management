import { useState } from 'react';
import { Save, Upload, GraduationCap, Info } from 'lucide-react';
import { api } from '../api';
import { useApp } from '../context';
import { PageHeader, Button, Spinner, ErrorState, options } from '../components/ui';
import type { Row } from '../../shared/types';
export default function SettingsPage() {
  const { data, refresh, notify, confirm } = useApp(),
    [v, setV] = useState<Row>({ ...data.settings }),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  const set = (key: string, value: unknown) => setV({ ...v, [key]: value });
  const save = async () => {
    setBusy(true);
    setError('');
    try {
      await api('settings', {
        method: 'PUT',
        body: { ...v, current_year_id: v.current_year_id || null },
      });
      notify('School settings saved.');
      refresh();
    } catch (e) {
      setError((e as Error).message);
      throw e;
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <PageHeader
        eyebrow="MAKE IT YOUR SCHOOL"
        title="School settings"
        description="School details appear on receipts, report cards and the shared workspace."
      />
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (v.current_year_id !== data.settings.current_year_id)
            confirm(
              'Change the current academic year?',
              'Dashboards and default filters will move to the selected year. Historical records remain available.',
              save,
            );
          else void save().catch(() => {});
        }}
      >
        <section className="card settings-card">
          <div className="card-title">
            <div>
              <h2>School identity</h2>
              <p>The details your students and teachers will recognize.</p>
            </div>
          </div>
          <div className="logo-upload">
            <div className="logo-preview">
              {v.logo ? <img src={v.logo} alt="School logo" /> : <GraduationCap size={36} />}
            </div>
            <div>
              <label className="btn secondary">
                <Upload size={16} />
                Upload logo
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  hidden
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    if (file.size > 250000) {
                      setError('Choose a PNG, JPEG or WebP image under 250 KB.');
                      return;
                    }
                    const reader = new FileReader();
                    reader.onload = () => {
                      set('logo', reader.result);
                      setError('');
                    };
                    reader.readAsDataURL(file);
                  }}
                />
              </label>
              {v.logo && (
                <button className="text-link" type="button" onClick={() => set('logo', '')}>
                  Remove logo
                </button>
              )}
              <p>PNG, JPEG or WebP · up to 250 KB</p>
            </div>
          </div>
          <div className="form-grid">
            {[
              { key: 'name', label: 'School name' },
              { key: 'phone', label: 'Phone', type: 'tel' },
              { key: 'email', label: 'Email', type: 'email' },
              { key: 'currency', label: 'Currency code', hint: 'For example, PKR, USD or SAR' },
              { key: 'address', label: 'School address', span: true },
            ].map((f) => (
              <label key={f.key} className={`field ${f.span ? 'full' : ''}`}>
                <span>{f.label}</span>
                <input
                  value={v[f.key]}
                  type={f.type || 'text'}
                  required={['name', 'currency'].includes(f.key)}
                  maxLength={f.key === 'currency' ? 3 : 180}
                  onChange={(e) =>
                    set(f.key, f.key === 'currency' ? e.target.value.toUpperCase() : e.target.value)
                  }
                />
                {f.hint && <small>{f.hint}</small>}
              </label>
            ))}
          </div>
        </section>
        <section className="card settings-card">
          <div className="card-title">
            <div>
              <h2>Academic preferences</h2>
              <p>Controls for the current school year and attendance corrections.</p>
            </div>
          </div>
          <div className="form-grid">
            <label className="field">
              <span>Current academic year</span>
              <select
                value={v.current_year_id || ''}
                onChange={(e) => set('current_year_id', e.target.value)}
              >
                <option value="">No current year</option>
                {data.years
                  .filter((y) => y.status === 'open')
                  .map((y) => (
                    <option value={y.id} key={y.id}>
                      {y.name}
                    </option>
                  ))}
              </select>
            </label>
            <label className="field">
              <span>School timezone</span>
              <input
                value={v.timezone}
                required
                onChange={(e) => set('timezone', e.target.value)}
              />
              <small>For example, Asia/Karachi or Asia/Riyadh</small>
            </label>
            <label className="field">
              <span>Teacher attendance correction window</span>
              <input
                type="number"
                min="0"
                max="90"
                required
                value={v.attendance_edit_days}
                onChange={(e) => set('attendance_edit_days', Number(e.target.value))}
              />
              <small>Days back from today. Use 0 for today only.</small>
            </label>
          </div>
        </section>
        <section className="card settings-card">
          <div className="card-title">
            <h2>Printed document notes</h2>
          </div>
          <div className="form-grid">
            <label className="field">
              <span>Receipt footer</span>
              <textarea
                value={v.receipt_note}
                maxLength={500}
                onChange={(e) => set('receipt_note', e.target.value)}
              />
            </label>
            <label className="field">
              <span>Report card footer</span>
              <textarea
                value={v.report_note}
                maxLength={500}
                onChange={(e) => set('report_note', e.target.value)}
              />
            </label>
          </div>
        </section>
        {error && <ErrorState message={error} />}
        <div className="action-footer">
          <span>Save changes to apply them across the school.</span>
          <Button type="submit" disabled={busy}>
            {busy ? <Spinner /> : <Save size={16} />}Save school settings
          </Button>
        </div>
      </form>
      <div className="info-strip">
        <Info size={20} />
        <span>
          Backups are managed securely on the server. See the Backup and recovery guide included
          with this project for scheduled backups and restoration.
        </span>
      </div>
    </>
  );
}
