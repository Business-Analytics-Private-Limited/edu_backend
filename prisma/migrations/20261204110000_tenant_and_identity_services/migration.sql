-- Organizations and modules move to the Tenant service, and logins, users, roles and sessions to
-- the Identity service, each with its own database (ADR-0040). Core keeps the organization and
-- branch ids as plain ids. (scripts/split-database.mjs copies existing rows first.)

-- DropForeignKey
ALTER TABLE "organization_modules" DROP CONSTRAINT "organization_modules_organization_id_fkey";

-- DropForeignKey
ALTER TABLE "organization_modules" DROP CONSTRAINT "organization_modules_module_key_fkey";

-- DropForeignKey
ALTER TABLE "branches" DROP CONSTRAINT "branches_organization_id_fkey";

-- DropForeignKey
ALTER TABLE "branch_groups" DROP CONSTRAINT "branch_groups_organization_id_fkey";

-- DropForeignKey
ALTER TABLE "roles" DROP CONSTRAINT "roles_organization_id_fkey";

-- DropForeignKey
ALTER TABLE "roles" DROP CONSTRAINT "roles_template_key_fkey";

-- DropForeignKey
ALTER TABLE "users" DROP CONSTRAINT "users_organization_id_fkey";

-- DropForeignKey
ALTER TABLE "users" DROP CONSTRAINT "users_guardian_id_fkey";

-- DropForeignKey
ALTER TABLE "users" DROP CONSTRAINT "users_student_id_fkey";

-- DropForeignKey
ALTER TABLE "user_roles" DROP CONSTRAINT "user_roles_user_id_fkey";

-- DropForeignKey
ALTER TABLE "user_roles" DROP CONSTRAINT "user_roles_role_id_fkey";

-- DropForeignKey
ALTER TABLE "user_roles" DROP CONSTRAINT "user_roles_organization_id_fkey";

-- DropForeignKey
ALTER TABLE "user_roles" DROP CONSTRAINT "user_roles_branch_id_fkey";

-- DropForeignKey
ALTER TABLE "academic_years" DROP CONSTRAINT "academic_years_organization_id_fkey";

-- DropForeignKey
ALTER TABLE "classes" DROP CONSTRAINT "classes_organization_id_fkey";

-- DropForeignKey
ALTER TABLE "subjects" DROP CONSTRAINT "subjects_organization_id_fkey";

-- DropForeignKey
ALTER TABLE "chapters" DROP CONSTRAINT "chapters_organization_id_fkey";

-- DropForeignKey
ALTER TABLE "class_subjects" DROP CONSTRAINT "class_subjects_organization_id_fkey";

-- DropForeignKey
ALTER TABLE "holidays" DROP CONSTRAINT "holidays_organization_id_fkey";

-- DropForeignKey
ALTER TABLE "students" DROP CONSTRAINT "students_organization_id_fkey";

-- DropForeignKey
ALTER TABLE "import_runs" DROP CONSTRAINT "import_runs_organization_id_fkey";

-- DropForeignKey
ALTER TABLE "student_status_changes" DROP CONSTRAINT "student_status_changes_organization_id_fkey";

-- DropForeignKey
ALTER TABLE "guardians" DROP CONSTRAINT "guardians_organization_id_fkey";

-- DropForeignKey
ALTER TABLE "student_guardians" DROP CONSTRAINT "student_guardians_organization_id_fkey";

-- DropForeignKey
ALTER TABLE "enrolments" DROP CONSTRAINT "enrolments_organization_id_fkey";

-- DropForeignKey
ALTER TABLE "admission_sequences" DROP CONSTRAINT "admission_sequences_organization_id_fkey";

-- DropForeignKey
ALTER TABLE "promotion_runs" DROP CONSTRAINT "promotion_runs_organization_id_fkey";

-- DropForeignKey
ALTER TABLE "attendance_records" DROP CONSTRAINT "attendance_records_organization_id_fkey";

-- DropForeignKey
ALTER TABLE "attendance_settings" DROP CONSTRAINT "attendance_settings_organization_id_fkey";

-- DropForeignKey
ALTER TABLE "attendance_periods" DROP CONSTRAINT "attendance_periods_organization_id_fkey";

-- DropForeignKey
ALTER TABLE "attendance_working_days" DROP CONSTRAINT "attendance_working_days_organization_id_fkey";

-- DropForeignKey
ALTER TABLE "attendance_staff_records" DROP CONSTRAINT "attendance_staff_records_organization_id_fkey";

-- DropForeignKey
ALTER TABLE "attendance_leave_requests" DROP CONSTRAINT "attendance_leave_requests_organization_id_fkey";

-- DropForeignKey
ALTER TABLE "attendance_import_runs" DROP CONSTRAINT "attendance_import_runs_organization_id_fkey";

-- DropForeignKey
ALTER TABLE "attendance_shifts" DROP CONSTRAINT "attendance_shifts_organization_id_fkey";

-- DropForeignKey
ALTER TABLE "attendance_devices" DROP CONSTRAINT "attendance_devices_organization_id_fkey";

-- DropForeignKey
ALTER TABLE "attendance_device_users" DROP CONSTRAINT "attendance_device_users_organization_id_fkey";

-- DropForeignKey
ALTER TABLE "attendance_punches" DROP CONSTRAINT "attendance_punches_organization_id_fkey";

-- DropForeignKey
ALTER TABLE "attendance_alerts" DROP CONSTRAINT "attendance_alerts_organization_id_fkey";

-- DropForeignKey
ALTER TABLE "document_types" DROP CONSTRAINT "document_types_organization_id_fkey";

-- DropForeignKey
ALTER TABLE "student_documents" DROP CONSTRAINT "student_documents_organization_id_fkey";

-- DropForeignKey
ALTER TABLE "login_sessions" DROP CONSTRAINT "login_sessions_super_admin_id_fkey";

-- DropForeignKey
ALTER TABLE "login_sessions" DROP CONSTRAINT "login_sessions_user_id_fkey";

-- DropForeignKey
ALTER TABLE "exam_types" DROP CONSTRAINT "exam_types_organization_id_fkey";

-- DropForeignKey
ALTER TABLE "exams" DROP CONSTRAINT "exams_organization_id_fkey";

-- DropForeignKey
ALTER TABLE "exam_subjects" DROP CONSTRAINT "exam_subjects_organization_id_fkey";

-- DropForeignKey
ALTER TABLE "exam_marks" DROP CONSTRAINT "exam_marks_organization_id_fkey";

-- DropForeignKey
ALTER TABLE "marks_uploads" DROP CONSTRAINT "marks_uploads_organization_id_fkey";

-- DropForeignKey
ALTER TABLE "grading_schemes" DROP CONSTRAINT "grading_schemes_organization_id_fkey";

-- DropForeignKey
ALTER TABLE "grading_bands" DROP CONSTRAINT "grading_bands_organization_id_fkey";

-- DropForeignKey
ALTER TABLE "report_card_settings" DROP CONSTRAINT "report_card_settings_organization_id_fkey";

-- DropTable
DROP TABLE "super_admins";

-- DropTable
DROP TABLE "modules";

-- DropTable
DROP TABLE "role_templates";

-- DropTable
DROP TABLE "organizations";

-- DropTable
DROP TABLE "organization_modules";

-- DropTable
DROP TABLE "roles";

-- DropTable
DROP TABLE "users";

-- DropTable
DROP TABLE "user_roles";

-- DropTable
DROP TABLE "login_sessions";

