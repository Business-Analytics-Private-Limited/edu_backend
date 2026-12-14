-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "Gender" AS ENUM ('MALE', 'FEMALE', 'OTHER', 'UNDISCLOSED');

-- CreateEnum
CREATE TYPE "StudentStatus" AS ENUM ('ACTIVE', 'TRANSFERRED', 'DISCONTINUED', 'COMPLETED');

-- CreateEnum
CREATE TYPE "ReservationCategory" AS ENUM ('OC', 'BC_A', 'BC_B', 'BC_C', 'BC_D', 'BC_E', 'SC', 'ST', 'EWS', 'OTHER');

-- CreateEnum
CREATE TYPE "Residence" AS ENUM ('DAY_SCHOLAR', 'HOSTELLER');

-- CreateEnum
CREATE TYPE "PreviousBoard" AS ENUM ('SSC', 'CBSE', 'ICSE', 'INTERMEDIATE', 'IB', 'OTHER');

-- CreateEnum
CREATE TYPE "LearnerLevel" AS ENUM ('EXPERT', 'MEDIUM', 'SLOW');

-- CreateEnum
CREATE TYPE "GuardianRelation" AS ENUM ('FATHER', 'MOTHER', 'GUARDIAN', 'OTHER');

-- CreateEnum
CREATE TYPE "EnrolmentStatus" AS ENUM ('ACTIVE', 'MOVED', 'PROMOTED', 'COMPLETED', 'LEFT');

-- CreateEnum
CREATE TYPE "DocumentStatus" AS ENUM ('UPLOADED', 'VERIFIED', 'REJECTED');

-- CreateTable
CREATE TABLE "students" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "branch_id" UUID NOT NULL,
    "admission_no" TEXT NOT NULL,
    "admission_date" DATE NOT NULL,
    "full_name" TEXT NOT NULL,
    "surname" TEXT,
    "date_of_birth" DATE NOT NULL,
    "gender" "Gender" NOT NULL,
    "blood_group" TEXT,
    "phone" TEXT,
    "alternate_phone" TEXT,
    "email" TEXT,
    "address" TEXT,
    "permanent_address" TEXT,
    "area" TEXT,
    "aadhaar" TEXT,
    "category" "ReservationCategory",
    "sub_caste" TEXT,
    "residence" "Residence",
    "bus_facility" BOOLEAN NOT NULL DEFAULT false,
    "pickup_point" TEXT,
    "previous_institution" TEXT,
    "previous_board" "PreviousBoard",
    "hall_ticket_no" TEXT,
    "previous_percentage" DECIMAL(5,2),
    "previous_grade" TEXT,
    "admission_test_no" TEXT,
    "admission_test_marks" DECIMAL(6,2),
    "medical_condition" TEXT,
    "remarks" TEXT,
    "top_ranker" BOOLEAN NOT NULL DEFAULT false,
    "learner_level" "LearnerLevel",
    "import_run_id" UUID,
    "import_row" INTEGER,
    "status" "StudentStatus" NOT NULL DEFAULT 'ACTIVE',
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "students_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "import_runs" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "number" INTEGER NOT NULL,
    "branch_id" UUID NOT NULL,
    "academic_year_id" UUID NOT NULL,
    "section_id" UUID NOT NULL,
    "file_name" TEXT,
    "total_rows" INTEGER NOT NULL,
    "imported_count" INTEGER NOT NULL,
    "excluded_count" INTEGER NOT NULL,
    "excluded_rows" JSONB NOT NULL,
    "imported_by" UUID NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "import_runs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "student_status_changes" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "student_id" UUID NOT NULL,
    "from_status" "StudentStatus",
    "to_status" "StudentStatus" NOT NULL,
    "effective_on" DATE NOT NULL,
    "reason" TEXT,
    "destination" TEXT,
    "changed_by" UUID NOT NULL,
    "changed_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "student_status_changes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "guardians" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "full_name" TEXT NOT NULL,
    "phone" TEXT,
    "email" TEXT,
    "occupation" TEXT,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "guardians_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "student_guardians" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "student_id" UUID NOT NULL,
    "guardian_id" UUID NOT NULL,
    "relation" "GuardianRelation" NOT NULL,
    "is_primary" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "student_guardians_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "enrolments" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "student_id" UUID NOT NULL,
    "academic_year_id" UUID NOT NULL,
    "branch_id" UUID NOT NULL,
    "class_id" UUID NOT NULL,
    "roll_no" TEXT,
    "status" "EnrolmentStatus" NOT NULL DEFAULT 'ACTIVE',
    "enrolled_on" DATE NOT NULL,
    "ended_on" DATE,
    "reason" TEXT,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "enrolments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "admission_sequences" (
    "organization_id" UUID NOT NULL,
    "scope" TEXT NOT NULL,
    "period" TEXT NOT NULL,
    "next_value" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "admission_sequences_pkey" PRIMARY KEY ("organization_id","scope","period")
);

-- CreateTable
CREATE TABLE "promotion_runs" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "branch_id" UUID NOT NULL,
    "from_year_id" UUID NOT NULL,
    "to_year_id" UUID NOT NULL,
    "promoted" INTEGER NOT NULL,
    "completed" INTEGER NOT NULL,
    "items" JSONB NOT NULL,
    "created_by" UUID NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "undone_at" TIMESTAMPTZ,
    "undone_by" UUID,

    CONSTRAINT "promotion_runs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "document_types" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "is_required" BOOLEAN NOT NULL DEFAULT false,
    "visible_in_portal" BOOLEAN NOT NULL DEFAULT false,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "document_types_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "student_documents" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "student_id" UUID NOT NULL,
    "document_type_id" UUID NOT NULL,
    "file_id" UUID NOT NULL,
    "file_name" TEXT NOT NULL,
    "file_type" TEXT NOT NULL,
    "file_size" INTEGER NOT NULL,
    "status" "DocumentStatus" NOT NULL DEFAULT 'UPLOADED',
    "note" TEXT,
    "uploaded_by" UUID NOT NULL,
    "uploaded_by_name" TEXT NOT NULL,
    "verified_by" UUID,
    "verified_by_name" TEXT,
    "verified_at" TIMESTAMPTZ,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "student_documents_pkey" PRIMARY KEY ("id")
);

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

-- CreateIndex
CREATE INDEX "students_branch_id_idx" ON "students"("branch_id");

-- CreateIndex
CREATE INDEX "students_organization_id_top_ranker_idx" ON "students"("organization_id", "top_ranker");

-- CreateIndex
CREATE UNIQUE INDEX "students_organization_id_admission_no_key" ON "students"("organization_id", "admission_no");

-- CreateIndex
CREATE INDEX "import_runs_branch_id_created_at_idx" ON "import_runs"("branch_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "import_runs_organization_id_number_key" ON "import_runs"("organization_id", "number");

-- CreateIndex
CREATE INDEX "student_status_changes_organization_id_idx" ON "student_status_changes"("organization_id");

-- CreateIndex
CREATE INDEX "student_status_changes_student_id_idx" ON "student_status_changes"("student_id");

-- CreateIndex
CREATE INDEX "guardians_organization_id_idx" ON "guardians"("organization_id");

-- CreateIndex
CREATE INDEX "guardians_organization_id_phone_idx" ON "guardians"("organization_id", "phone");

-- CreateIndex
CREATE INDEX "student_guardians_organization_id_idx" ON "student_guardians"("organization_id");

-- CreateIndex
CREATE INDEX "student_guardians_guardian_id_idx" ON "student_guardians"("guardian_id");

-- CreateIndex
CREATE UNIQUE INDEX "student_guardians_student_id_guardian_id_key" ON "student_guardians"("student_id", "guardian_id");

-- CreateIndex
CREATE INDEX "enrolments_organization_id_idx" ON "enrolments"("organization_id");

-- CreateIndex
CREATE INDEX "enrolments_student_id_idx" ON "enrolments"("student_id");

-- CreateIndex
CREATE INDEX "enrolments_class_id_academic_year_id_idx" ON "enrolments"("class_id", "academic_year_id");

-- CreateIndex
CREATE INDEX "promotion_runs_organization_id_idx" ON "promotion_runs"("organization_id");

-- CreateIndex
CREATE INDEX "promotion_runs_branch_id_created_at_idx" ON "promotion_runs"("branch_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "document_types_organization_id_name_key" ON "document_types"("organization_id", "name");

-- CreateIndex
CREATE UNIQUE INDEX "student_documents_file_id_key" ON "student_documents"("file_id");

-- CreateIndex
CREATE INDEX "student_documents_organization_id_idx" ON "student_documents"("organization_id");

-- CreateIndex
CREATE INDEX "student_documents_student_id_idx" ON "student_documents"("student_id");

-- CreateIndex
CREATE INDEX "outbox_events_sent_at_created_at_idx" ON "outbox_events"("sent_at", "created_at");

-- AddForeignKey
ALTER TABLE "students" ADD CONSTRAINT "students_import_run_id_fkey" FOREIGN KEY ("import_run_id") REFERENCES "import_runs"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_status_changes" ADD CONSTRAINT "student_status_changes_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "students"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_guardians" ADD CONSTRAINT "student_guardians_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "students"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_guardians" ADD CONSTRAINT "student_guardians_guardian_id_fkey" FOREIGN KEY ("guardian_id") REFERENCES "guardians"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "enrolments" ADD CONSTRAINT "enrolments_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "students"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_documents" ADD CONSTRAINT "student_documents_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "students"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_documents" ADD CONSTRAINT "student_documents_document_type_id_fkey" FOREIGN KEY ("document_type_id") REFERENCES "document_types"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- =================================================================================================
-- RULES PRISMA CAN'T WRITE (copied from core's migrations, ADR-0030, ADR-0031)
-- =================================================================================================
-- One current placement per student.
CREATE UNIQUE INDEX "enrolments_one_active_per_student" ON "enrolments"("student_id") WHERE "status" = 'ACTIVE';
-- A roll number once per section and year, among current placements.
CREATE UNIQUE INDEX "enrolments_roll_no_key" ON "enrolments"("class_id", "academic_year_id", "roll_no")
  WHERE "roll_no" IS NOT NULL AND "status" = 'ACTIVE';
-- An Aadhaar number once per organization.
CREATE UNIQUE INDEX "students_organization_id_aadhaar_key" ON "students"("organization_id", "aadhaar") WHERE "aadhaar" IS NOT NULL;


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
