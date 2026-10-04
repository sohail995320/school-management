import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { Context } from './app.js';
import { principal, assert, audit, openYear } from './security.js';
import { feeSchema, id, date, cents } from './validation.js';
import {
  one,
  save,
  insert,
  update,
  page,
  filter,
  search,
  queryOf,
  pathId,
  isoDay,
  today,
} from './helpers.js';
export function registerFinance(app: FastifyInstance, { db, write }: Context) {
  app.get('/api/fee-structures', async (req) => {
    principal(req.user);
    const q = queryOf(req),
      p: unknown[] = [],
      w = ['true'];
    filter(w, p, q, { year_id: 'f.year_id', class_id: 'f.class_id' });
    return page(
      db,
      'f.*,c.name AS class_name,y.name AS year_name',
      'FROM fee_structures f JOIN classes c ON c.id=f.class_id JOIN academic_years y ON y.id=f.year_id',
      w.join(' AND '),
      p,
      q,
      'y.start_date DESC,c.name,f.name',
    );
  });
  for (const editing of [false, true])
    app.route({
      method: editing ? 'PUT' : 'POST',
      url: `/api/fee-structures${editing ? '/:id' : ''}`,
      handler: async (req) =>
        write(req, async (tx, u) => {
          principal(u);
          const b = feeSchema.parse(req.body);
          await openYear(tx, b.year_id);
          const fid = editing ? id.parse(pathId(req)) : undefined;
          if (fid) {
            const old = await one(tx, 'fee_structures', fid);
            assert(
              old.year_id === b.year_id && old.class_id === b.class_id,
              'Year and class cannot be changed for a fee structure.',
            );
          }
          return save(tx, u, 'fee_structures', b, fid);
        }),
    });
  app.post('/api/fee-obligations', async (req) =>
    write(req, async (tx, u) => {
      principal(u);
      const b = z
        .object({
          structure_id: id,
          period: z.string().trim().min(1).max(80),
          due_date: date,
          concession_cents: cents.default(0),
          section_id: id.optional(),
          student_id: id.optional(),
        })
        .parse(req.body);
      const structure = await one(tx, 'fee_structures', b.structure_id);
      await openYear(tx, structure.year_id);
      assert(structure.active, 'This fee structure is inactive.');
      assert(
        b.concession_cents <= structure.amount_cents,
        'Concession cannot exceed the fee amount.',
      );
      const p: unknown[] = [structure.year_id, structure.class_id];
      const w = ["e.year_id=$1 AND e.class_id=$2 AND e.ended_on IS NULL AND s.status='active'"];
      if (b.section_id) {
        p.push(b.section_id);
        w.push(`e.section_id=$${p.length}`);
      }
      if (b.student_id) {
        p.push(b.student_id);
        w.push(`e.student_id=$${p.length}`);
      }
      const enrollments = await tx.query(
        `SELECT e.* FROM enrollments e JOIN students s ON s.id=e.student_id WHERE ${w.join(' AND ')} ORDER BY e.id LIMIT 1001`,
        p,
      );
      assert(enrollments.length, 'No active enrolled students match this selection.');
      assert(enrollments.length <= 1000, 'Generate fees one section at a time.');
      let created = 0,
        skipped = 0;
      for (const e of enrollments) {
        const [existing] = await tx.query(
          'SELECT id FROM fee_obligations WHERE student_id=$1 AND structure_id=$2 AND period=$3',
          [e.student_id, b.structure_id, b.period],
        );
        if (existing) {
          skipped++;
          continue;
        }
        const fee = await insert(tx, 'fee_obligations', {
          enrollment_id: e.id,
          student_id: e.student_id,
          structure_id: b.structure_id,
          period: b.period,
          due_date: b.due_date,
          amount_cents: structure.amount_cents,
          concession_cents: b.concession_cents,
        });
        await audit(tx, u, 'fee_issued', 'fee_obligations', fee.id, null, fee);
        created++;
      }
      return { created, skipped };
    }),
  );
  app.get('/api/fees', async (req) => {
    assert(req.user.role !== 'TEACHER', 'Fee information is restricted.', 403);
    const q = queryOf(req),
      p: unknown[] = [],
      w = ['true'];
    filter(w, p, q, {
      year_id: 'f.year_id',
      class_id: 'f.class_id',
      section_id: 'f.section_id',
      student_id: 'f.student_id',
    });
    search(w, p, q, ['s.name', 's.admission_no', 'f.period']);
    if (req.user.role === 'STUDENT') {
      p.push(req.user.student_id);
      w.push(`f.student_id=$${p.length}`);
    }
    if (q.status === 'Paid') w.push('f.balance_cents=0');
    if (q.status === 'Partial') w.push('f.paid_cents>0 AND f.balance_cents>0');
    if (q.status === 'Unpaid') w.push('f.paid_cents=0 AND f.balance_cents>0');
    return page(
      db,
      `f.*,s.name AS student_name,s.admission_no,c.name AS class_name,se.name AS section_name,fs.name AS fee_name,CASE WHEN f.balance_cents=0 THEN 'Paid' WHEN f.paid_cents>0 THEN 'Partial' ELSE 'Unpaid' END AS status`,
      'FROM fee_balances f JOIN students s ON s.id=f.student_id JOIN classes c ON c.id=f.class_id JOIN sections se ON se.id=f.section_id JOIN fee_structures fs ON fs.id=f.structure_id',
      w.join(' AND '),
      p,
      q,
      'f.due_date DESC,s.name',
    );
  });
  app.post('/api/fees/:id/concession', async (req) =>
    write(req, async (tx, u) => {
      principal(u);
      const b = z
          .object({ concession_cents: cents, reason: z.string().trim().min(3).max(500) })
          .parse(req.body),
        fid = id.parse(pathId(req));
      const old = await one(tx, 'fee_balances', fid);
      assert(
        b.concession_cents <= old.amount_cents - old.paid_cents,
        'Concession cannot exceed the unpaid fee. Reverse a payment first if necessary.',
      );
      await update(tx, 'fee_obligations', fid, { concession_cents: b.concession_cents });
      await audit(
        tx,
        u,
        'concession_changed',
        'fee_obligations',
        fid,
        { concession_cents: old.concession_cents },
        b,
      );
      return { ok: true };
    }),
  );
  app.post('/api/payments', async (req) =>
    write(req, async (tx, u) => {
      principal(u);
      const b = z
        .object({
          obligation_id: id,
          amount_cents: cents.refine((n) => n > 0, 'Enter a positive amount.'),
          payment_date: date,
          method: z.enum(['Cash', 'Bank transfer', 'Card', 'Other']),
          note: z.string().max(500).default(''),
          idempotency_key: id,
        })
        .parse(req.body);
      const [old] = await tx.query('SELECT * FROM payments WHERE idempotency_key=$1', [
        b.idempotency_key,
      ]);
      if (old) {
        assert(
          old.obligation_id === b.obligation_id &&
            old.amount_cents === b.amount_cents &&
            isoDay(old.payment_date) === b.payment_date &&
            old.method === b.method &&
            old.note === b.note,
          'This payment request was already used for a different payment.',
          409,
        );
        return old;
      }
      const fee = await one(tx, 'fee_balances', b.obligation_id);
      assert(b.amount_cents <= fee.balance_cents, 'Payment exceeds the outstanding balance.');
      assert(b.payment_date <= (await today(tx)), 'Payment date cannot be in the future.');
      const student = await one(tx, 'students', fee.student_id),
        structure = await one(tx, 'fee_structures', fee.structure_id);
      const [school] = await tx.query(
        'SELECT name,address,phone,logo,currency,receipt_note FROM school_settings WHERE id=1',
      );
      const receipt = {
        school,
        student: { id: student.id, name: student.name, admission_no: student.admission_no },
        fee_name: structure.name,
        period: fee.period,
        total_cents: fee.amount_cents,
        concession_cents: fee.concession_cents,
        balance_after_cents: fee.balance_cents - b.amount_cents,
      };
      const result = await insert(tx, 'payments', {
        ...b,
        actor_id: u.id,
        receipt_data: JSON.stringify(receipt),
      });
      await audit(tx, u, 'payment_recorded', 'payments', result.id, null, {
        ...b,
        receipt_no: result.receipt_no,
      });
      return result;
    }),
  );
  app.get('/api/payments', async (req) => {
    assert(req.user.role !== 'TEACHER', 'Fee information is restricted.', 403);
    const q = queryOf(req),
      p: unknown[] = [],
      w = ['true'];
    filter(w, p, q, {
      student_id: 'f.student_id',
      obligation_id: 'p.obligation_id',
      year_id: 'e.year_id',
      class_id: 'e.class_id',
      section_id: 'e.section_id',
    });
    search(w, p, q, ['s.name', 's.admission_no', 'p.receipt_no::text']);
    if (req.user.role === 'STUDENT') {
      p.push(req.user.student_id);
      w.push(`f.student_id=$${p.length}`);
    }
    if (q.from) {
      p.push(date.parse(q.from));
      w.push(`p.payment_date>=$${p.length}`);
    }
    if (q.to) {
      p.push(date.parse(q.to));
      w.push(`p.payment_date<=$${p.length}`);
    }
    return page(
      db,
      'p.*,s.name AS student_name,s.admission_no,f.period',
      'FROM payments p JOIN fee_obligations f ON f.id=p.obligation_id JOIN enrollments e ON e.id=f.enrollment_id JOIN students s ON s.id=f.student_id',
      w.join(' AND '),
      p,
      q,
      'p.created_at DESC',
    );
  });
  app.get('/api/payments/:id', async (req) => {
    assert(req.user.role !== 'TEACHER', 'Receipts are restricted.', 403);
    const payment = await one(db, 'payments', id.parse(pathId(req)));
    const fee = await one(db, 'fee_obligations', payment.obligation_id);
    if (req.user.role === 'STUDENT')
      assert(fee.student_id === req.user.student_id, 'You can view only your own receipts.', 403);
    return payment;
  });
  app.post('/api/payments/:id/reverse', async (req) =>
    write(req, async (tx, u) => {
      principal(u);
      const b = z.object({ reason: z.string().trim().min(3).max(500) }).parse(req.body),
        pid = id.parse(pathId(req)),
        old = await one(tx, 'payments', pid);
      assert(!old.reversed_at, 'This payment has already been reversed.', 409);
      await update(tx, 'payments', pid, {
        reversed_at: new Date(),
        reversed_by: u.id,
        reversal_reason: b.reason,
      });
      await audit(
        tx,
        u,
        'payment_reversed',
        'payments',
        pid,
        { amount_cents: old.amount_cents, receipt_no: old.receipt_no },
        { reason: b.reason },
      );
      return { ok: true };
    }),
  );
}
