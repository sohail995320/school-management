import { z } from 'zod';
export const id = z.string().uuid();
export const text = z.string().trim().min(1).max(180);
export const date = z.iso.date();
export const optionalText = z.string().trim().max(1000).default('');
export const markNumber = z
  .number()
  .min(0)
  .max(10000)
  .refine((n) => Math.abs(n * 100 - Math.round(n * 100)) < 1e-7, 'Use at most two decimal places.');
export const cents = z.number().int().min(0).max(999999999);
export const password = z.string().min(12, 'Use at least 12 characters for the password.').max(128);
export const email = z
  .email()
  .max(254)
  .transform((s) => s.toLowerCase().trim());
export const grades = z
  .array(z.object({ min: z.number().min(0).max(100), grade: z.string().trim().min(1).max(12) }))
  .min(2)
  .max(15)
  .refine(
    (r) =>
      r.some((g) => g.min === 0) &&
      new Set(r.map((g) => g.min)).size === r.length &&
      new Set(r.map((g) => g.grade)).size === r.length,
    'Grades must have unique thresholds and names, including a 0% threshold.',
  );
export const yearSchema = z
  .object({
    name: text,
    start_date: date,
    end_date: date,
    status: z.enum(['open', 'closed']).default('open'),
  })
  .refine((y) => y.end_date >= y.start_date, 'End date must be after start date.');
export const classSchema = z.object({
  name: text,
  sort_order: z.number().int().min(0).max(1000).default(0),
  active: z.boolean().default(true),
});
export const sectionSchema = z.object({
  class_id: id,
  name: text,
  active: z.boolean().default(true),
});
export const subjectSchema = z.object({
  name: text,
  code: z.string().trim().min(1).max(30),
  active: z.boolean().default(true),
});
export const teacherSchema = z.object({
  employee_no: z.string().trim().min(1).max(40),
  name: text,
  phone: z.string().max(60).default(''),
  email: z.union([z.email(), z.literal('')]).default(''),
  address: optionalText,
  qualification: z.string().max(180).default(''),
  joining_date: date,
  active: z.boolean().default(true),
});
export const studentSchema = z
  .object({
    admission_no: z.string().trim().min(1).max(40),
    name: text,
    dob: date,
    gender: z.enum(['Male', 'Female', 'Other']),
    phone: z.string().max(60).default(''),
    email: z.union([z.email(), z.literal('')]).default(''),
    address: optionalText,
    admission_date: date,
    status: z.enum(['pending', 'active', 'inactive', 'left']).default('pending'),
  })
  .refine((s) => s.dob <= s.admission_date, 'Birth date must precede admission date.');
export const enrollmentSchema = z.object({
  student_id: id,
  year_id: id,
  class_id: id,
  section_id: id,
  started_on: date,
});
export const assignmentSchema = z.object({
  teacher_id: id,
  year_id: id,
  class_id: id,
  section_id: id,
  subject_id: id,
  active: z.boolean().default(true),
});
export const timetableSchema = z
  .object({
    assignment_id: id,
    day: z.number().int().min(1).max(7),
    period: text,
    start_time: z.string().regex(/^\d{2}:\d{2}$/),
    end_time: z.string().regex(/^\d{2}:\d{2}$/),
    room: z.string().max(80).default(''),
  })
  .refine((t) => t.end_time > t.start_time, 'End time must be later than start time.');
export const examSchema = z.object({ name: text, year_id: id, class_id: id, grade_rules: grades });
export const examSubjectSchema = z
  .object({
    exam_id: id,
    subject_id: id,
    exam_date: date,
    max_marks: markNumber.refine((n) => n > 0, 'Maximum marks must be positive.'),
    pass_marks: markNumber,
  })
  .refine((s) => s.pass_marks <= s.max_marks, 'Passing marks cannot exceed maximum marks.');
export const feeSchema = z.object({
  name: text,
  year_id: id,
  class_id: id,
  amount_cents: cents.refine((n) => n > 0, 'Amount must be positive.'),
  active: z.boolean().default(true),
});
export const homeworkSchema = z.object({
  assignment_id: id,
  title: text,
  description: z.string().trim().min(1).max(10000),
  due_date: date,
  status: z.enum(['active', 'closed']).default('active'),
});
export const noticeSchema = z
  .object({
    title: text,
    content: z.string().trim().min(1).max(10000),
    audience: z.enum(['all', 'teachers', 'students', 'class']),
    year_id: id.nullable().default(null),
    class_id: id.nullable().default(null),
    section_id: id.nullable().default(null),
    publish_date: date,
    expiry_date: date.nullable().default(null),
    status: z.enum(['draft', 'published', 'archived']).default('published'),
  })
  .refine(
    (n) => !n.expiry_date || n.expiry_date >= n.publish_date,
    'Expiry must follow publication.',
  )
  .refine(
    (n) => n.audience !== 'class' || !!(n.year_id && n.class_id),
    'Choose an academic year and class.',
  );
export const settingsSchema = z.object({
  name: text,
  address: optionalText,
  phone: z.string().max(60),
  email: z.union([z.email(), z.literal('')]),
  logo: z
    .string()
    .max(350000)
    .refine(
      (s) => s === '' || /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(s),
      'Upload a PNG, JPEG or WebP logo under 250 KB.',
    ),
  currency: z
    .string()
    .regex(/^[A-Z]{3}$/)
    .refine((c) => {
      try {
        new Intl.NumberFormat('en', { style: 'currency', currency: c });
        return true;
      } catch {
        return false;
      }
    }),
  timezone: z
    .string()
    .max(70)
    .refine((t) => {
      try {
        new Intl.DateTimeFormat('en', { timeZone: t });
        return true;
      } catch {
        return false;
      }
    }, 'Choose a valid timezone.'),
  current_year_id: id.nullable(),
  receipt_note: z.string().max(500),
  report_note: z.string().max(500),
  attendance_edit_days: z.number().int().min(0).max(90),
});
