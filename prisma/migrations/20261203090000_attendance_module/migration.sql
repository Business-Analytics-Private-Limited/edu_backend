-- ADR-0039: the Attendance module grows into one independent module: settings per organization
-- and branch, periods, working-day exceptions, staff attendance, leave, imports, shifts, biometric
-- devices and punches, alerts. Students, sections, branches and staff are plain ids (ADR-0024).

-- CreateEnum
CREATE TYPE "AttendanceSource" AS ENUM ('MANUAL', 'BIOMETRIC', 'IMPORT', 'LEAVE');

-- CreateEnum
CREATE TYPE "AttendanceMarkingMode" AS ENUM ('DAILY', 'PERIOD');

-- CreateEnum
CREATE TYPE "AttendanceMergeRule" AS ENUM ('MANUAL_WINS', 'BIOMETRIC_WINS');

-- CreateEnum
CREATE TYPE "AttendanceAlertChannel" AS ENUM ('APP', 'EMAIL', 'SMS');

-- CreateEnum
CREATE TYPE "AttendanceAlertStatus" AS ENUM ('SENT', 'LOGGED', 'FAILED');

-- CreateEnum
CREATE TYPE "LeaveStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "AttendancePerson" AS ENUM ('STUDENT', 'STAFF');

-- CreateEnum
CREATE TYPE "AttendanceDeviceKind" AS ENUM ('FINGERPRINT', 'FACE');

-- CreateEnum
CREATE TYPE "AttendanceDeviceProtocol" AS ENUM ('JSON', 'ICLOCK');

-- CreateEnum
CREATE TYPE "PunchState" AS ENUM ('PROCESSED', 'UNMAPPED', 'IGNORED');

-- AlterTable
ALTER TABLE "attendance_records" ADD COLUMN     "in_time" TIMESTAMPTZ,
ADD COLUMN     "out_time" TIMESTAMPTZ,
ADD COLUMN     "source" "AttendanceSource" NOT NULL DEFAULT 'MANUAL';

-- CreateTable
CREATE TABLE "attendance_settings" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "branch_id" UUID,
    "marking_mode" "AttendanceMarkingMode",
    "weekly_off_days" INTEGER[],
    "lock_days" INTEGER,
    "threshold" INTEGER,
    "alert_channels" "AttendanceAlertChannel"[],
    "merge_rule" "AttendanceMergeRule",
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "attendance_settings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "attendance_periods" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "branch_id" UUID NOT NULL,
    "number" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "starts_at" TEXT NOT NULL,
    "ends_at" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "attendance_periods_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "attendance_working_days" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "branch_id" UUID NOT NULL,
    "date" DATE NOT NULL,
    "working" BOOLEAN NOT NULL,
    "note" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "attendance_working_days_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "attendance_staff_records" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "branch_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "date" DATE NOT NULL,
    "status" "AttendanceStatus" NOT NULL,
    "check_in" TIMESTAMPTZ,
    "check_out" TIMESTAMPTZ,
    "source" "AttendanceSource" NOT NULL DEFAULT 'MANUAL',
    "remark" TEXT,
    "is_current" BOOLEAN NOT NULL DEFAULT true,
    "corrected_from_id" UUID,
    "correction_reason" TEXT,
    "marked_by" UUID NOT NULL,
    "marked_by_name" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "attendance_staff_records_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "attendance_leave_requests" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "branch_id" UUID NOT NULL,
    "person" "AttendancePerson" NOT NULL,
    "student_id" UUID,
    "user_id" UUID,
    "person_name" TEXT NOT NULL,
    "from_date" DATE NOT NULL,
    "to_date" DATE NOT NULL,
    "half_day" BOOLEAN NOT NULL DEFAULT false,
    "reason" TEXT NOT NULL,
    "status" "LeaveStatus" NOT NULL DEFAULT 'PENDING',
    "requested_by" UUID NOT NULL,
    "requested_by_name" TEXT NOT NULL,
    "decided_by" UUID,
    "decided_by_name" TEXT,
    "decided_at" TIMESTAMPTZ,
    "decision_note" TEXT,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "attendance_leave_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "attendance_import_runs" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "branch_id" UUID NOT NULL,
    "number" INTEGER NOT NULL,
    "file_name" TEXT NOT NULL,
    "rows_total" INTEGER NOT NULL,
    "rows_saved" INTEGER NOT NULL,
    "excluded" JSONB NOT NULL,
    "created_by" UUID NOT NULL,
    "created_by_name" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "attendance_import_runs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "attendance_shifts" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "branch_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "applies_to" "AttendancePerson" NOT NULL,
    "starts_at" TEXT NOT NULL,
    "ends_at" TEXT NOT NULL,
    "grace_minutes" INTEGER NOT NULL DEFAULT 10,
    "half_day_after_minutes" INTEGER NOT NULL DEFAULT 120,
    "early_leave_minutes" INTEGER NOT NULL DEFAULT 15,
    "min_full_day_minutes" INTEGER NOT NULL DEFAULT 0,
    "is_default" BOOLEAN NOT NULL DEFAULT false,
    "class_ids" UUID[],
    "user_ids" UUID[],
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "attendance_shifts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "attendance_devices" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "branch_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "serial_no" TEXT NOT NULL,
    "kind" "AttendanceDeviceKind" NOT NULL,
    "protocol" "AttendanceDeviceProtocol" NOT NULL DEFAULT 'JSON',
    "key_hash" TEXT NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "last_seen_at" TIMESTAMPTZ,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "attendance_devices_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "attendance_device_users" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "branch_id" UUID NOT NULL,
    "device_user_id" TEXT NOT NULL,
    "person" "AttendancePerson" NOT NULL,
    "student_id" UUID,
    "user_id" UUID,
    "person_name" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "attendance_device_users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "attendance_punches" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "branch_id" UUID NOT NULL,
    "device_id" UUID NOT NULL,
    "device_user_id" TEXT NOT NULL,
    "punched_at" TIMESTAMPTZ NOT NULL,
    "received_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "state" "PunchState" NOT NULL,
    "note" TEXT,

    CONSTRAINT "attendance_punches_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "attendance_alerts" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "branch_id" UUID NOT NULL,
    "student_id" UUID NOT NULL,
    "student_name" TEXT NOT NULL,
    "month" DATE NOT NULL,
    "percentage" DECIMAL(5,1) NOT NULL,
    "threshold" INTEGER NOT NULL,
    "channel" "AttendanceAlertChannel" NOT NULL,
    "recipient" TEXT,
    "message" TEXT NOT NULL,
    "status" "AttendanceAlertStatus" NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "attendance_alerts_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "attendance_settings_organization_id_idx" ON "attendance_settings"("organization_id");

-- CreateIndex
CREATE INDEX "attendance_periods_organization_id_idx" ON "attendance_periods"("organization_id");

-- CreateIndex
CREATE UNIQUE INDEX "attendance_periods_branch_id_number_key" ON "attendance_periods"("branch_id", "number");

-- CreateIndex
CREATE INDEX "attendance_working_days_organization_id_idx" ON "attendance_working_days"("organization_id");

-- CreateIndex
CREATE UNIQUE INDEX "attendance_working_days_branch_id_date_key" ON "attendance_working_days"("branch_id", "date");

-- CreateIndex
CREATE INDEX "attendance_staff_records_organization_id_idx" ON "attendance_staff_records"("organization_id");

-- CreateIndex
CREATE INDEX "attendance_staff_records_branch_id_date_idx" ON "attendance_staff_records"("branch_id", "date");

-- CreateIndex
CREATE INDEX "attendance_staff_records_user_id_date_idx" ON "attendance_staff_records"("user_id", "date");

-- CreateIndex
CREATE INDEX "attendance_leave_requests_organization_id_status_idx" ON "attendance_leave_requests"("organization_id", "status");

-- CreateIndex
CREATE INDEX "attendance_leave_requests_student_id_idx" ON "attendance_leave_requests"("student_id");

-- CreateIndex
CREATE INDEX "attendance_leave_requests_user_id_idx" ON "attendance_leave_requests"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "attendance_import_runs_organization_id_number_key" ON "attendance_import_runs"("organization_id", "number");

-- CreateIndex
CREATE INDEX "attendance_shifts_organization_id_idx" ON "attendance_shifts"("organization_id");

-- CreateIndex
CREATE UNIQUE INDEX "attendance_shifts_branch_id_name_key" ON "attendance_shifts"("branch_id", "name");

-- CreateIndex
CREATE UNIQUE INDEX "attendance_devices_serial_no_key" ON "attendance_devices"("serial_no");

-- CreateIndex
CREATE INDEX "attendance_devices_organization_id_idx" ON "attendance_devices"("organization_id");

-- CreateIndex
CREATE INDEX "attendance_device_users_organization_id_idx" ON "attendance_device_users"("organization_id");

-- CreateIndex
CREATE UNIQUE INDEX "attendance_device_users_branch_id_device_user_id_key" ON "attendance_device_users"("branch_id", "device_user_id");

-- CreateIndex
CREATE INDEX "attendance_punches_organization_id_idx" ON "attendance_punches"("organization_id");

-- CreateIndex
CREATE INDEX "attendance_punches_branch_id_device_user_id_punched_at_idx" ON "attendance_punches"("branch_id", "device_user_id", "punched_at");

-- CreateIndex
CREATE UNIQUE INDEX "attendance_punches_device_id_device_user_id_punched_at_key" ON "attendance_punches"("device_id", "device_user_id", "punched_at");

-- CreateIndex
CREATE INDEX "attendance_alerts_organization_id_created_at_idx" ON "attendance_alerts"("organization_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "attendance_alerts_student_id_channel_month_key" ON "attendance_alerts"("student_id", "channel", "month");

-- AddForeignKey
ALTER TABLE "attendance_settings" ADD CONSTRAINT "attendance_settings_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_periods" ADD CONSTRAINT "attendance_periods_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_working_days" ADD CONSTRAINT "attendance_working_days_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_staff_records" ADD CONSTRAINT "attendance_staff_records_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_leave_requests" ADD CONSTRAINT "attendance_leave_requests_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_import_runs" ADD CONSTRAINT "attendance_import_runs_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_shifts" ADD CONSTRAINT "attendance_shifts_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_devices" ADD CONSTRAINT "attendance_devices_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_device_users" ADD CONSTRAINT "attendance_device_users_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_punches" ADD CONSTRAINT "attendance_punches_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_alerts" ADD CONSTRAINT "attendance_alerts_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- (by hand) The correction window moves from organizations to the module's own settings.
INSERT INTO "attendance_settings" ("id", "organization_id", "lock_days", "weekly_off_days", "alert_channels", "updated_at")
SELECT uuidv7(), "id", "attendance_correction_days", '{}', '{}', CURRENT_TIMESTAMP FROM "organizations";
ALTER TABLE "organizations" DROP COLUMN "attendance_correction_days";

-- (by hand) One settings row per organization (branch empty) and per branch.
CREATE UNIQUE INDEX "attendance_settings_place_key"
  ON "attendance_settings" ("organization_id", "branch_id") NULLS NOT DISTINCT;

-- (by hand) One current staff record per person and day (older versions are kept).
CREATE UNIQUE INDEX "attendance_staff_records_current_key"
  ON "attendance_staff_records" ("user_id", "date") WHERE "is_current";

-- (by hand) Values that make sense.
ALTER TABLE "attendance_settings" ADD CONSTRAINT "attendance_settings_values_check"
  CHECK (("lock_days" IS NULL OR "lock_days" BETWEEN 0 AND 365)
     AND ("threshold" IS NULL OR "threshold" BETWEEN 1 AND 100));
ALTER TABLE "attendance_leave_requests" ADD CONSTRAINT "attendance_leave_requests_dates_check"
  CHECK ("from_date" <= "to_date");
ALTER TABLE "attendance_leave_requests" ADD CONSTRAINT "attendance_leave_requests_person_check"
  CHECK (("person" = 'STUDENT' AND "student_id" IS NOT NULL) OR ("person" = 'STAFF' AND "user_id" IS NOT NULL));
ALTER TABLE "attendance_device_users" ADD CONSTRAINT "attendance_device_users_person_check"
  CHECK (("person" = 'STUDENT' AND "student_id" IS NOT NULL) OR ("person" = 'STAFF' AND "user_id" IS NOT NULL));

-- (by hand) Row security: the same rule as every organization table.
DO $$
DECLARE t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['attendance_settings', 'attendance_periods', 'attendance_working_days',
    'attendance_staff_records', 'attendance_leave_requests', 'attendance_import_runs',
    'attendance_shifts', 'attendance_devices', 'attendance_device_users', 'attendance_punches',
    'attendance_alerts'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format(
      'CREATE POLICY organization_isolation ON %I
         USING (current_setting(''app.bypass_rls'', true) = ''on''
                OR organization_id::text = current_setting(''app.organization_id'', true))
         WITH CHECK (current_setting(''app.bypass_rls'', true) = ''on''
                OR organization_id::text = current_setting(''app.organization_id'', true))', t);
  END LOOP;
END $$;

-- (by hand) The new attendance permissions for the predefined roles that already exist
-- (new installations get them from src/modules/roles/predefined-roles.ts). Organizations that
-- customized a role keep their own choice (ADR-0029).
-- Row security hides organizations' roles from everyone else; this one-time update needs them all.
SELECT set_config('app.bypass_rls', 'on', true);
CREATE TEMP TABLE new_attendance_permissions (template_key TEXT, permission TEXT);
INSERT INTO new_attendance_permissions VALUES
  ('director', 'attendance.report.export'), ('director', 'attendance.staff.self'),
  ('director', 'attendance.staff.view'), ('director', 'attendance.leave.view'),
  ('director', 'attendance.calendar.view'), ('director', 'attendance.alert.view'),
  ('senior_faculty', 'attendance.calendar.view'), ('senior_faculty', 'attendance.leave.view'),
  ('senior_faculty', 'attendance.staff.self'), ('senior_faculty', 'attendance.leave.request'),
  ('junior_faculty', 'attendance.calendar.view'), ('junior_faculty', 'attendance.staff.self'),
  ('junior_faculty', 'attendance.leave.request'),
  ('dtp_operator', 'attendance.record.view'), ('dtp_operator', 'attendance.record.import'),
  ('dtp_operator', 'attendance.staff.self'), ('dtp_operator', 'attendance.leave.request');
INSERT INTO new_attendance_permissions
  SELECT k, p FROM unnest(ARRAY['branch_admin', 'principal']) AS k,
    unnest(ARRAY['attendance.policy.update', 'attendance.record.unlock', 'attendance.record.import', 'attendance.device.delete',
      'attendance.report.export', 'attendance.staff.view', 'attendance.staff.mark',
      'attendance.staff.self', 'attendance.leave.view', 'attendance.leave.request',
      'attendance.leave.approve', 'attendance.calendar.view', 'attendance.calendar.update',
      'attendance.alert.view', 'attendance.alert.update']) AS p;

UPDATE "role_templates" t SET "permissions" = t."permissions" || ARRAY(
  SELECT n.permission FROM new_attendance_permissions n
  WHERE n.template_key = t."key" AND NOT n.permission = ANY(t."permissions"));
UPDATE "roles" r SET "permissions" = r."permissions" || ARRAY(
  SELECT n.permission FROM new_attendance_permissions n
  WHERE n.template_key = r."template_key" AND NOT n.permission = ANY(r."permissions"))
WHERE r."template_key" IS NOT NULL AND NOT r."customized";
DROP TABLE new_attendance_permissions;
