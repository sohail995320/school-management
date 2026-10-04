CREATE FUNCTION protect_receipt_snapshot() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.receipt_data IS DISTINCT FROM OLD.receipt_data THEN RAISE EXCEPTION 'Receipt snapshot is immutable'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER receipt_snapshot_guard BEFORE UPDATE ON payments FOR EACH ROW EXECUTE FUNCTION protect_receipt_snapshot();
CREATE FUNCTION protect_academic_history() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'Academic history must be retained'; END $$;
CREATE TRIGGER enrollment_no_delete BEFORE DELETE ON enrollments FOR EACH ROW EXECUTE FUNCTION protect_academic_history();
CREATE TRIGGER attendance_no_delete BEFORE DELETE ON attendance FOR EACH ROW EXECUTE FUNCTION protect_academic_history();
CREATE TRIGGER marks_no_delete BEFORE DELETE ON marks FOR EACH ROW EXECUTE FUNCTION protect_academic_history();
INSERT INTO schema_migrations(version) VALUES('003_guards');
