-- Run as the migration owner with psql -v app_role=school_app -f scripts/grant-runtime.sql
-- Create school_app separately with LOGIN and a strong password. Do not grant it superuser, owner or DDL privileges.
GRANT USAGE ON SCHEMA public TO :"app_role";
GRANT SELECT ON ALL TABLES IN SCHEMA public TO :"app_role";
GRANT USAGE,SELECT ON ALL SEQUENCES IN SCHEMA public TO :"app_role";
GRANT INSERT ON users,sessions,login_attempts,academic_years,classes,sections,subjects,class_subjects,teachers,students,enrollments,teacher_assignments,attendance,timetable,examinations,exam_subjects,marks,result_snapshots,fee_structures,fee_obligations,payments,homework,notices,audit_logs TO :"app_role";
GRANT UPDATE ON users,login_attempts,school_settings,academic_years,classes,sections,subjects,teachers,students,enrollments,teacher_assignments,attendance,timetable,examinations,exam_subjects,marks,fee_structures,fee_obligations,payments,homework,notices TO :"app_role";
GRANT DELETE ON sessions,login_attempts,timetable TO :"app_role";
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
REVOKE ALL ON audit_logs,result_snapshots FROM PUBLIC;
