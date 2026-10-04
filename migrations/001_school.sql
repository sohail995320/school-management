CREATE TABLE IF NOT EXISTS schema_migrations (version text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE users (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), email text NOT NULL UNIQUE CHECK(email = lower(email)),
 name text NOT NULL, role text NOT NULL CHECK(role IN ('PRINCIPAL','TEACHER','STUDENT')),
 password_hash text NOT NULL, active boolean NOT NULL DEFAULT true, must_change_password boolean NOT NULL DEFAULT true,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE sessions (
 token_hash text PRIMARY KEY, user_id uuid NOT NULL REFERENCES users(id), csrf_token text NOT NULL,
 expires_at timestamptz NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX sessions_user ON sessions(user_id);
CREATE TABLE login_attempts (key text PRIMARY KEY, attempts int NOT NULL DEFAULT 0, reset_at timestamptz NOT NULL);
CREATE TABLE academic_years (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text NOT NULL UNIQUE, start_date date NOT NULL,
 end_date date NOT NULL, status text NOT NULL DEFAULT 'open' CHECK(status IN ('open','closed')),
 CHECK(end_date >= start_date)
);
CREATE TABLE school_settings (
 id int PRIMARY KEY CHECK(id=1), name text NOT NULL DEFAULT 'Your School', address text NOT NULL DEFAULT '',
 phone text NOT NULL DEFAULT '', email text NOT NULL DEFAULT '', logo text NOT NULL DEFAULT '',
 currency text NOT NULL DEFAULT 'PKR' CHECK(currency ~ '^[A-Z]{3}$'), timezone text NOT NULL DEFAULT 'Asia/Karachi',
 current_year_id uuid REFERENCES academic_years(id), receipt_note text NOT NULL DEFAULT 'Thank you. Please retain this receipt.',
 report_note text NOT NULL DEFAULT 'Learning today. Leading tomorrow.', attendance_edit_days int NOT NULL DEFAULT 7 CHECK(attendance_edit_days BETWEEN 0 AND 90)
);
INSERT INTO school_settings(id) VALUES(1);
CREATE TABLE classes (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text NOT NULL UNIQUE, sort_order int NOT NULL DEFAULT 0, active boolean NOT NULL DEFAULT true);
CREATE TABLE sections (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), class_id uuid NOT NULL REFERENCES classes(id), name text NOT NULL, active boolean NOT NULL DEFAULT true, UNIQUE(class_id,name), UNIQUE(id,class_id));
CREATE TABLE subjects (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text NOT NULL UNIQUE, code text NOT NULL UNIQUE, active boolean NOT NULL DEFAULT true);
CREATE TABLE class_subjects (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), year_id uuid NOT NULL REFERENCES academic_years(id), class_id uuid NOT NULL REFERENCES classes(id),
 subject_id uuid NOT NULL REFERENCES subjects(id), UNIQUE(year_id,class_id,subject_id)
);
CREATE TABLE teachers (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid UNIQUE REFERENCES users(id), employee_no text NOT NULL UNIQUE,
 name text NOT NULL, phone text NOT NULL DEFAULT '', email text NOT NULL DEFAULT '', address text NOT NULL DEFAULT '',
 qualification text NOT NULL DEFAULT '', joining_date date NOT NULL, active boolean NOT NULL DEFAULT true,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE students (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid UNIQUE REFERENCES users(id), admission_no text NOT NULL UNIQUE,
 name text NOT NULL, dob date NOT NULL, gender text NOT NULL CHECK(gender IN ('Male','Female','Other')),
 phone text NOT NULL DEFAULT '', email text NOT NULL DEFAULT '', address text NOT NULL DEFAULT '',
 admission_date date NOT NULL, status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','active','inactive','left')),
 created_at timestamptz NOT NULL DEFAULT now(), CHECK(dob <= admission_date)
);
CREATE INDEX student_search ON students(lower(name), admission_no);
CREATE TABLE enrollments (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), student_id uuid NOT NULL REFERENCES students(id), year_id uuid NOT NULL REFERENCES academic_years(id),
 class_id uuid NOT NULL REFERENCES classes(id), section_id uuid NOT NULL,
 started_on date NOT NULL, ended_on date, outcome text NOT NULL DEFAULT 'active' CHECK(outcome IN ('active','promoted','repeated','transferred','left','inactive')),
 source_id uuid UNIQUE REFERENCES enrollments(id), CHECK(ended_on IS NULL OR ended_on >= started_on),
 FOREIGN KEY(section_id,class_id) REFERENCES sections(id,class_id), UNIQUE(id,year_id,class_id,section_id)
);
CREATE UNIQUE INDEX one_current_enrollment ON enrollments(student_id,year_id) WHERE ended_on IS NULL;
CREATE INDEX enrollments_scope ON enrollments(year_id,class_id,section_id);
CREATE TABLE teacher_assignments (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), teacher_id uuid NOT NULL REFERENCES teachers(id),
 year_id uuid NOT NULL, class_id uuid NOT NULL, section_id uuid NOT NULL, subject_id uuid NOT NULL,
 active boolean NOT NULL DEFAULT true,
 FOREIGN KEY(year_id,class_id,subject_id) REFERENCES class_subjects(year_id,class_id,subject_id),
 FOREIGN KEY(section_id,class_id) REFERENCES sections(id,class_id),
 UNIQUE(teacher_id,year_id,class_id,section_id,subject_id)
);
CREATE INDEX teacher_assignment_scope ON teacher_assignments(teacher_id,year_id,class_id,section_id);
CREATE TABLE attendance (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), enrollment_id uuid NOT NULL REFERENCES enrollments(id),
 date date NOT NULL, status text NOT NULL CHECK(status IN ('Present','Absent','Late','Leave')),
 recorded_by uuid NOT NULL REFERENCES users(id), updated_at timestamptz NOT NULL DEFAULT now(), version int NOT NULL DEFAULT 1,
 UNIQUE(enrollment_id,date)
);
CREATE INDEX attendance_date ON attendance(date,enrollment_id);
CREATE TABLE timetable (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), assignment_id uuid NOT NULL REFERENCES teacher_assignments(id),
 day int NOT NULL CHECK(day BETWEEN 1 AND 7), period text NOT NULL, start_time time NOT NULL,
 end_time time NOT NULL, room text NOT NULL DEFAULT '', CHECK(end_time > start_time)
);
CREATE TABLE examinations (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text NOT NULL, year_id uuid NOT NULL REFERENCES academic_years(id),
 class_id uuid NOT NULL REFERENCES classes(id), status text NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','ready','published')),
 published_at timestamptz, grade_rules jsonb NOT NULL DEFAULT '[{"min":80,"grade":"A+"},{"min":70,"grade":"A"},{"min":60,"grade":"B"},{"min":50,"grade":"C"},{"min":40,"grade":"D"},{"min":0,"grade":"F"}]',
 UNIQUE(name,year_id,class_id), UNIQUE(id,year_id,class_id)
);
CREATE TABLE exam_subjects (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), exam_id uuid NOT NULL, year_id uuid NOT NULL, class_id uuid NOT NULL,
 subject_id uuid NOT NULL, exam_date date NOT NULL, max_marks numeric(7,2) NOT NULL CHECK(max_marks>0),
 pass_marks numeric(7,2) NOT NULL CHECK(pass_marks>=0 AND pass_marks<=max_marks),
 FOREIGN KEY(exam_id,year_id,class_id) REFERENCES examinations(id,year_id,class_id),
 FOREIGN KEY(year_id,class_id,subject_id) REFERENCES class_subjects(year_id,class_id,subject_id),
 UNIQUE(exam_id,subject_id), UNIQUE(id,year_id,class_id)
);
CREATE TABLE marks (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), exam_subject_id uuid NOT NULL, enrollment_id uuid NOT NULL,
 year_id uuid NOT NULL, class_id uuid NOT NULL, section_id uuid NOT NULL,
 obtained numeric(7,2) NOT NULL CHECK(obtained>=0), absent boolean NOT NULL DEFAULT false,
 recorded_by uuid NOT NULL REFERENCES users(id), updated_at timestamptz NOT NULL DEFAULT now(), version int NOT NULL DEFAULT 1,
 FOREIGN KEY(exam_subject_id,year_id,class_id) REFERENCES exam_subjects(id,year_id,class_id),
 FOREIGN KEY(enrollment_id,year_id,class_id,section_id) REFERENCES enrollments(id,year_id,class_id,section_id),
 UNIQUE(exam_subject_id,enrollment_id), CHECK(NOT absent OR obtained=0)
);
CREATE TABLE result_snapshots (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), exam_id uuid NOT NULL REFERENCES examinations(id), student_id uuid NOT NULL REFERENCES students(id),
 data jsonb NOT NULL, published_at timestamptz NOT NULL DEFAULT now(), UNIQUE(exam_id,student_id)
);
CREATE TABLE fee_structures (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text NOT NULL, year_id uuid NOT NULL REFERENCES academic_years(id),
 class_id uuid NOT NULL REFERENCES classes(id), amount_cents int NOT NULL CHECK(amount_cents>0),
 active boolean NOT NULL DEFAULT true, UNIQUE(name,year_id,class_id)
);
CREATE TABLE fee_obligations (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), enrollment_id uuid NOT NULL REFERENCES enrollments(id), structure_id uuid NOT NULL REFERENCES fee_structures(id),
 period text NOT NULL, due_date date NOT NULL, amount_cents int NOT NULL CHECK(amount_cents>0), concession_cents int NOT NULL DEFAULT 0 CHECK(concession_cents>=0 AND concession_cents<=amount_cents),
 created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(enrollment_id,structure_id,period)
);
CREATE TABLE payments (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), obligation_id uuid NOT NULL REFERENCES fee_obligations(id),
 receipt_no bigint GENERATED ALWAYS AS IDENTITY UNIQUE, idempotency_key uuid NOT NULL UNIQUE,
 amount_cents int NOT NULL CHECK(amount_cents>0), payment_date date NOT NULL,
 method text NOT NULL CHECK(method IN ('Cash','Bank transfer','Card','Other')), note text NOT NULL DEFAULT '',
 actor_id uuid NOT NULL REFERENCES users(id), created_at timestamptz NOT NULL DEFAULT now(),
 reversed_at timestamptz, reversed_by uuid REFERENCES users(id), reversal_reason text,
 CHECK((reversed_at IS NULL AND reversed_by IS NULL AND reversal_reason IS NULL) OR (reversed_at IS NOT NULL AND reversed_by IS NOT NULL AND length(reversal_reason)>=3))
);
CREATE INDEX payment_obligation ON payments(obligation_id);
CREATE INDEX payment_date_idx ON payments(payment_date);
CREATE VIEW fee_balances AS
 SELECT f.*,e.student_id,e.year_id,e.class_id,e.section_id,
 COALESCE(p.paid_cents,0)::int AS paid_cents,
 (f.amount_cents-f.concession_cents-COALESCE(p.paid_cents,0))::int AS balance_cents
 FROM fee_obligations f JOIN enrollments e ON e.id=f.enrollment_id
 LEFT JOIN (SELECT obligation_id,sum(amount_cents) AS paid_cents FROM payments WHERE reversed_at IS NULL GROUP BY obligation_id) p ON p.obligation_id=f.id;
CREATE TABLE homework (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), assignment_id uuid NOT NULL REFERENCES teacher_assignments(id),
 title text NOT NULL, description text NOT NULL, due_date date NOT NULL,
 status text NOT NULL DEFAULT 'active' CHECK(status IN ('active','closed')),
 created_by uuid NOT NULL REFERENCES users(id), created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE notices (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), title text NOT NULL, content text NOT NULL,
 audience text NOT NULL CHECK(audience IN ('all','teachers','students','class')),
 year_id uuid REFERENCES academic_years(id), class_id uuid REFERENCES classes(id), section_id uuid,
 publish_date date NOT NULL, expiry_date date, status text NOT NULL DEFAULT 'published' CHECK(status IN ('draft','published','archived')),
 created_by uuid NOT NULL REFERENCES users(id), created_at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY(section_id,class_id) REFERENCES sections(id,class_id),
 CHECK(expiry_date IS NULL OR expiry_date>=publish_date), CHECK(audience<>'class' OR (year_id IS NOT NULL AND class_id IS NOT NULL)),
 CHECK(section_id IS NULL OR class_id IS NOT NULL)
);
CREATE TABLE audit_logs (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, actor_id uuid REFERENCES users(id), action text NOT NULL,
 entity_type text NOT NULL, entity_id text NOT NULL, before_data jsonb, after_data jsonb,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX audit_date ON audit_logs(created_at DESC);
CREATE FUNCTION immutable_audit() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'Audit history is append-only'; END $$;
CREATE TRIGGER audit_immutable BEFORE UPDATE OR DELETE ON audit_logs FOR EACH ROW EXECUTE FUNCTION immutable_audit();
CREATE FUNCTION protect_financial_record() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP='DELETE' THEN RAISE EXCEPTION 'Financial history cannot be deleted'; END IF;
 IF (NEW.obligation_id,NEW.amount_cents,NEW.idempotency_key,NEW.receipt_no,NEW.payment_date,NEW.method,NEW.actor_id,NEW.note) IS DISTINCT FROM
    (OLD.obligation_id,OLD.amount_cents,OLD.idempotency_key,OLD.receipt_no,OLD.payment_date,OLD.method,OLD.actor_id,OLD.note)
    OR OLD.reversed_at IS NOT NULL THEN RAISE EXCEPTION 'Payment is immutable; use a reversal'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER payment_immutable BEFORE UPDATE OR DELETE ON payments FOR EACH ROW EXECUTE FUNCTION protect_financial_record();
CREATE FUNCTION validate_mark() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE maximum numeric; state text;
BEGIN
 SELECT s.max_marks,e.status INTO maximum,state FROM exam_subjects s JOIN examinations e ON e.id=s.exam_id WHERE s.id=NEW.exam_subject_id;
 IF state<>'draft' THEN RAISE EXCEPTION 'Marks are locked'; END IF;
 IF NEW.obtained>maximum THEN RAISE EXCEPTION 'Marks exceed maximum'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER marks_guard BEFORE INSERT OR UPDATE ON marks FOR EACH ROW EXECUTE FUNCTION validate_mark();
CREATE FUNCTION immutable_result() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'Published results are immutable'; END $$;
CREATE TRIGGER result_immutable BEFORE UPDATE OR DELETE ON result_snapshots FOR EACH ROW EXECUTE FUNCTION immutable_result();
INSERT INTO schema_migrations(version) VALUES('001_school');
