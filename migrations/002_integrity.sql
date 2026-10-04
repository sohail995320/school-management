ALTER TABLE enrollments ADD CONSTRAINT enrollment_student_unique UNIQUE(id,student_id);
ALTER TABLE fee_obligations ADD COLUMN student_id uuid REFERENCES students(id);
UPDATE fee_obligations f SET student_id=e.student_id FROM enrollments e WHERE e.id=f.enrollment_id;
ALTER TABLE fee_obligations ALTER COLUMN student_id SET NOT NULL;
ALTER TABLE fee_obligations ADD CONSTRAINT obligation_student_link FOREIGN KEY(enrollment_id,student_id) REFERENCES enrollments(id,student_id);
ALTER TABLE fee_obligations ADD CONSTRAINT unique_student_period UNIQUE(student_id,structure_id,period);
CREATE FUNCTION validate_obligation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NOT EXISTS(SELECT 1 FROM enrollments e JOIN fee_structures f ON f.year_id=e.year_id AND f.class_id=e.class_id WHERE e.id=NEW.enrollment_id AND f.id=NEW.structure_id) THEN RAISE EXCEPTION 'Fee structure does not match enrollment'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER obligation_scope BEFORE INSERT ON fee_obligations FOR EACH ROW EXECUTE FUNCTION validate_obligation();
CREATE FUNCTION enforce_payment_balance() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE remaining integer;
BEGIN
 PERFORM id FROM fee_obligations WHERE id=NEW.obligation_id FOR UPDATE;
 SELECT f.amount_cents-f.concession_cents-COALESCE((SELECT sum(amount_cents) FROM payments p WHERE p.obligation_id=f.id AND p.reversed_at IS NULL),0) INTO remaining FROM fee_obligations f WHERE f.id=NEW.obligation_id;
 IF NEW.amount_cents>remaining THEN RAISE EXCEPTION 'Payment exceeds outstanding amount'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER payment_balance BEFORE INSERT ON payments FOR EACH ROW EXECUTE FUNCTION enforce_payment_balance();
ALTER TABLE payments ADD COLUMN receipt_data jsonb NOT NULL DEFAULT '{}';
CREATE FUNCTION protect_obligation() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE paid integer;
BEGIN
 IF TG_OP='DELETE' THEN RAISE EXCEPTION 'Fee history cannot be deleted'; END IF;
 IF (NEW.enrollment_id,NEW.student_id,NEW.structure_id,NEW.period,NEW.amount_cents,NEW.due_date) IS DISTINCT FROM (OLD.enrollment_id,OLD.student_id,OLD.structure_id,OLD.period,OLD.amount_cents,OLD.due_date) THEN RAISE EXCEPTION 'Fee details are immutable'; END IF;
 SELECT COALESCE(sum(amount_cents),0) INTO paid FROM payments WHERE obligation_id=OLD.id AND reversed_at IS NULL;
 IF NEW.amount_cents-NEW.concession_cents<paid THEN RAISE EXCEPTION 'Concession exceeds unpaid amount'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER obligation_guard BEFORE UPDATE OR DELETE ON fee_obligations FOR EACH ROW EXECUTE FUNCTION protect_obligation();
INSERT INTO schema_migrations(version) VALUES('002_integrity');
