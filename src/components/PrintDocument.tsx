import { useEffect, useState, type ReactNode } from 'react';
import { Printer, GraduationCap } from 'lucide-react';
import { Modal, Button, Table, dateLabel, Badge } from './ui';
import { formatMoney, type Row } from '../../shared/types';
export function PrintModal({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const [printing, setPrinting] = useState(false);
  useEffect(() => {
    const done = () => setPrinting(false);
    window.addEventListener('afterprint', done);
    return () => window.removeEventListener('afterprint', done);
  }, []);
  return (
    <Modal
      title={title}
      description="Print or choose Save as PDF in your browser’s print dialog."
      onClose={onClose}
      wide
    >
      <article id="print-area" className="print-document">
        {children}
      </article>
      <div className="modal-footer">
        <Button variant="secondary" onClick={onClose}>
          Close
        </Button>
        <Button
          disabled={printing}
          onClick={() => {
            setPrinting(true);
            requestAnimationFrame(() => {
              window.print();
              setTimeout(() => setPrinting(false), 1500);
            });
          }}
        >
          <Printer size={16} />
          Print / Save PDF
        </Button>
      </div>
    </Modal>
  );
}
export function SchoolHeading({ school }: { school: Row }) {
  return (
    <header className="document-school">
      {school.logo ? <img src={school.logo} alt="School logo" /> : <GraduationCap size={36} />}
      <div>
        <h2>{school.name}</h2>
        <p>{school.address}</p>
        <p>{school.phone}</p>
      </div>
    </header>
  );
}
export function ReportCard({ result }: { result: Row }) {
  const r = result.data;
  return (
    <>
      <SchoolHeading school={r.school} />
      <div className="document-title">
        <h1>Student report card</h1>
        <p>
          {r.examination} · {r.student.year_name}
        </p>
      </div>
      <div className="document-details">
        <div>
          <span>Student</span>
          <strong>{r.student.name}</strong>
        </div>
        <div>
          <span>Admission number</span>
          <strong>{r.student.admission_no}</strong>
        </div>
        <div>
          <span>Class & section</span>
          <strong>
            {r.student.class_name} · {r.student.section_name}
          </strong>
        </div>
        <div>
          <span>Published</span>
          <strong>{dateLabel(result.published_at)}</strong>
        </div>
      </div>
      <Table
        rows={r.subjects}
        columns={[
          { key: 'name', label: 'Subject' },
          { key: 'maximum', label: 'Maximum' },
          { key: 'passing', label: 'Passing' },
          { key: 'obtained', label: 'Obtained', render: (s) => (s.absent ? 'Absent' : s.obtained) },
          { key: 'passed', label: 'Outcome', render: (s) => (s.passed ? 'Pass' : 'Fail') },
        ]}
      />
      <div className="result-totals">
        <div>
          <span>Total marks</span>
          <strong>
            {r.obtained} / {r.maximum}
          </strong>
        </div>
        <div>
          <span>Percentage</span>
          <strong>{r.percentage}%</strong>
        </div>
        <div>
          <span>Grade</span>
          <strong>{r.grade}</strong>
        </div>
        <div>
          <span>Result</span>
          <strong>{r.passed ? 'PASS' : 'FAIL'}</strong>
        </div>
      </div>
      <div className="document-signatures">
        <span>Class teacher</span>
        <span>Principal / school stamp</span>
      </div>
      <p className="document-note">{r.school.report_note}</p>
      <p className="document-reference">Result reference: {result.id}</p>
    </>
  );
}
export function Receipt({ payment }: { payment: Row }) {
  const r = payment.receipt_data;
  return (
    <>
      <SchoolHeading school={r.school} />
      <div className="document-title">
        <h1>Fee payment receipt</h1>
        <p>Receipt #{String(payment.receipt_no).padStart(6, '0')}</p>
        {payment.reversed_at && <Badge tone="red">REVERSED</Badge>}
      </div>
      <div className="document-details">
        <div>
          <span>Received from</span>
          <strong>{r.student.name}</strong>
        </div>
        <div>
          <span>Admission number</span>
          <strong>{r.student.admission_no}</strong>
        </div>
        <div>
          <span>Payment date</span>
          <strong>{dateLabel(payment.payment_date)}</strong>
        </div>
        <div>
          <span>Payment method</span>
          <strong>{payment.method}</strong>
        </div>
      </div>
      <div className="receipt-line">
        <span>
          {r.fee_name} · {r.period}
        </span>
        <strong>{formatMoney(payment.amount_cents, r.school.currency)}</strong>
      </div>
      <div className="receipt-summary">
        <p>
          <span>Original fee</span>
          <strong>{formatMoney(r.total_cents, r.school.currency)}</strong>
        </p>
        <p>
          <span>Concession</span>
          <strong>{formatMoney(r.concession_cents, r.school.currency)}</strong>
        </p>
        <p>
          <span>Amount received</span>
          <strong>{formatMoney(payment.amount_cents, r.school.currency)}</strong>
        </p>
        <p>
          <span>Balance after this payment</span>
          <strong>{formatMoney(r.balance_after_cents, r.school.currency)}</strong>
        </p>
      </div>
      {payment.note && <p>{payment.note}</p>}
      {payment.reversed_at && (
        <div className="error-box">
          This payment was reversed on {dateLabel(payment.reversed_at)}. Reason:{' '}
          {payment.reversal_reason}. This receipt is no longer proof of payment.
        </div>
      )}
      <p className="document-note">{r.school.receipt_note}</p>
      <div className="document-signatures">
        <span>Received by / school stamp</span>
      </div>
      <p className="document-reference">Transaction: {payment.id}</p>
    </>
  );
}
