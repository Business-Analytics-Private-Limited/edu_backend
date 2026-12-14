-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "AttendanceStatus" AS ENUM ('PRESENT', 'ABSENT', 'LATE', 'HALF_DAY', 'ON_LEAVE');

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

-- CreateTable
CREATE TABLE "outbox_events" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "sent_at" TIMESTAMPTZ,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "last_tried_at" TIMESTAMPTZ,
    "last_error" TEXT,

    CONSTRAINT "outbox_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "attendance_records" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "branch_id" UUID NOT NULL,
    "class_id" UUID NOT NULL,
    "academic_year_id" UUID NOT NULL,
    "student_id" UUID NOT NULL,
    "date" DATE NOT NULL,
    "period" INTEGER NOT NULL DEFAULT 0,
    "status" "AttendanceStatus" NOT NULL,
    "remark" TEXT,
    "source" "AttendanceSource" NOT NULL DEFAULT 'MANUAL',
    "in_time" TIMESTAMPTZ,
    "out_time" TIMESTAMPTZ,
    "is_current" BOOLEAN NOT NULL DEFAULT true,
    "corrected_from_id" UUID,
    "correction_reason" TEXT,
    "marked_by" UUID NOT NULL,
    "marked_by_name" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "attendance_records_pkey" PRIMARY KEY ("id")
);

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
CREATE INDEX "outbox_events_sent_at_created_at_idx" ON "outbox_events"("sent_at", "created_at");

-- CreateIndex
CREATE INDEX "attendance_records_organization_id_idx" ON "attendance_records"("organization_id");

-- CreateIndex
CREATE INDEX "attendance_records_class_id_date_idx" ON "attendance_records"("class_id", "date");

-- CreateIndex
CREATE INDEX "attendance_records_student_id_date_idx" ON "attendance_records"("student_id", "date");

-- CreateIndex
CREATE INDEX "attendance_records_branch_id_date_idx" ON "attendance_records"("branch_id", "date");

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



-- =================================================================================================
-- RULES PRISMA CAN'T WRITE (copied from core's migrations, ADR-0039)
-- =================================================================================================
-- One CURRENT record per student, day and period; older versions stay.
CREATE UNIQUE INDEX "attendance_records_current_key"
  ON "attendance_records" ("student_id", "date", "period") WHERE "is_current";
-- One current staff record per person and day (older versions are kept).
CREATE UNIQUE INDEX "attendance_staff_records_current_key"
  ON "attendance_staff_records" ("user_id", "date") WHERE "is_current";
-- One settings row per organization (branch empty) and per branch.
CREATE UNIQUE INDEX "attendance_settings_place_key"
  ON "attendance_settings" ("organization_id", "branch_id") NULLS NOT DISTINCT;
-- Values that make sense.
ALTER TABLE "attendance_settings" ADD CONSTRAINT "attendance_settings_values_check"
  CHECK (("lock_days" IS NULL OR "lock_days" BETWEEN 0 AND 365)
     AND ("threshold" IS NULL OR "threshold" BETWEEN 1 AND 100));
ALTER TABLE "attendance_leave_requests" ADD CONSTRAINT "attendance_leave_requests_dates_check"
  CHECK ("from_date" <= "to_date");
ALTER TABLE "attendance_leave_requests" ADD CONSTRAINT "attendance_leave_requests_person_check"
  CHECK (("person" = 'STUDENT' AND "student_id" IS NOT NULL) OR ("person" = 'STAFF' AND "user_id" IS NOT NULL));
ALTER TABLE "attendance_device_users" ADD CONSTRAINT "attendance_device_users_person_check"
  CHECK (("person" = 'STUDENT' AND "student_id" IS NOT NULL) OR ("person" = 'STAFF' AND "user_id" IS NOT NULL));


-- =================================================================================================
-- ACCESS RIGHTS (written by hand; the same in every service's first migration, ADR-0040)
-- The service connects as edu_app: it may read and write rows, but not change tables.
-- =================================================================================================
GRANT USAGE ON SCHEMA public TO edu_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO edu_app;
-- Tables created by later migrations get the same rights automatically.
ALTER DEFAULT PRIVILEGES FOR ROLE edu_owner IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO edu_app;

-- =================================================================================================
-- ROW SECURITY (written by hand): the database's safety net that keeps organizations apart.
--
-- The service already filters every query by organization. These policies make PostgreSQL
-- enforce it too, so a forgotten filter returns nothing instead of another organization's data.
-- The service says who is asking, per transaction (libs/common/src/prisma/organization-scope.ts):
--   app.organization_id = '<id>'   a user of that organization: only its rows are visible
--   app.bypass_rls      = 'on'     super admin screens, login, devices, events: every row
-- Neither set: no rows at all.
--
-- Every table with an organization_id column gets the policy. A table added by a later
-- migration needs the same lines in that migration.
-- =================================================================================================
DO $$
DECLARE
  t text;
BEGIN
  FOR t IN
    SELECT table_name FROM information_schema.columns
    WHERE table_schema = 'public' AND column_name = 'organization_id'
  LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format(
      'CREATE POLICY organization_isolation ON %I
         USING (current_setting(''app.bypass_rls'', true) = ''on''
                OR "organization_id"::text = current_setting(''app.organization_id'', true))
         WITH CHECK (current_setting(''app.bypass_rls'', true) = ''on''
                OR "organization_id"::text = current_setting(''app.organization_id'', true))', t);
  END LOOP;
END
$$;
