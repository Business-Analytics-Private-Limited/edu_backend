-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "ExamStatus" AS ENUM ('OPEN', 'LOCKED');

-- CreateEnum
CREATE TYPE "MarkStatus" AS ENUM ('PRESENT', 'ABSENT', 'EXEMPT');

-- CreateTable
CREATE TABLE "exam_types" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "description" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "exam_types_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "exams" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "exam_type_id" UUID NOT NULL,
    "academic_year_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "class_id" UUID NOT NULL,
    "branch_id" UUID,
    "starts_on" DATE NOT NULL,
    "ends_on" DATE NOT NULL,
    "status" "ExamStatus" NOT NULL DEFAULT 'OPEN',
    "grading_scheme_id" UUID,
    "created_by" UUID NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "exams_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "exam_subjects" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "exam_id" UUID NOT NULL,
    "subject_id" UUID NOT NULL,
    "max_marks" DECIMAL(6,2) NOT NULL,
    "pass_marks" DECIMAL(6,2) NOT NULL,
    "exam_date" DATE,
    "portion" VARCHAR(300),
    "chapter_ids" UUID[] DEFAULT ARRAY[]::UUID[],
    "sort_order" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "exam_subjects_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "exam_marks" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "exam_id" UUID NOT NULL,
    "exam_subject_id" UUID NOT NULL,
    "student_id" UUID NOT NULL,
    "class_id" UUID NOT NULL,
    "branch_id" UUID NOT NULL,
    "status" "MarkStatus" NOT NULL,
    "marks" DECIMAL(6,2),
    "entered_by" UUID NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "exam_marks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "marks_uploads" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "number" INTEGER NOT NULL,
    "exam_id" UUID NOT NULL,
    "file_name" TEXT,
    "total_rows" INTEGER NOT NULL,
    "saved_count" INTEGER NOT NULL,
    "excluded_count" INTEGER NOT NULL,
    "excluded_rows" JSONB NOT NULL,
    "uploaded_by" UUID NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "marks_uploads_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "grading_schemes" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "is_default" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "grading_schemes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "grading_bands" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "grading_scheme_id" UUID NOT NULL,
    "grade" VARCHAR(10) NOT NULL,
    "min_percentage" DECIMAL(5,2) NOT NULL,
    "grade_point" DECIMAL(4,2),
    "remark" VARCHAR(60),

    CONSTRAINT "grading_bands_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "report_card_settings" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "title" VARCHAR(80) NOT NULL DEFAULT 'Progress report',
    "header_line" VARCHAR(200),
    "footer_note" VARCHAR(300),
    "signature_labels" TEXT[] DEFAULT ARRAY['Class teacher', 'Principal', 'Parent']::TEXT[],
    "logo_file_id" UUID,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "report_card_settings_pkey" PRIMARY KEY ("id")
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
CREATE UNIQUE INDEX "exam_types_organization_id_name_key" ON "exam_types"("organization_id", "name");

-- CreateIndex
CREATE UNIQUE INDEX "exam_types_organization_id_code_key" ON "exam_types"("organization_id", "code");

-- CreateIndex
CREATE INDEX "exams_organization_id_academic_year_id_idx" ON "exams"("organization_id", "academic_year_id");

-- CreateIndex
CREATE UNIQUE INDEX "exams_organization_id_academic_year_id_name_key" ON "exams"("organization_id", "academic_year_id", "name");

-- CreateIndex
CREATE UNIQUE INDEX "exam_subjects_exam_id_subject_id_key" ON "exam_subjects"("exam_id", "subject_id");

-- CreateIndex
CREATE INDEX "exam_marks_exam_id_class_id_idx" ON "exam_marks"("exam_id", "class_id");

-- CreateIndex
CREATE INDEX "exam_marks_student_id_idx" ON "exam_marks"("student_id");

-- CreateIndex
CREATE UNIQUE INDEX "exam_marks_exam_subject_id_student_id_key" ON "exam_marks"("exam_subject_id", "student_id");

-- CreateIndex
CREATE INDEX "marks_uploads_exam_id_created_at_idx" ON "marks_uploads"("exam_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "marks_uploads_organization_id_number_key" ON "marks_uploads"("organization_id", "number");

-- CreateIndex
CREATE UNIQUE INDEX "grading_schemes_organization_id_name_key" ON "grading_schemes"("organization_id", "name");

-- CreateIndex
CREATE UNIQUE INDEX "grading_bands_grading_scheme_id_grade_key" ON "grading_bands"("grading_scheme_id", "grade");

-- CreateIndex
CREATE UNIQUE INDEX "grading_bands_grading_scheme_id_min_percentage_key" ON "grading_bands"("grading_scheme_id", "min_percentage");

-- CreateIndex
CREATE UNIQUE INDEX "report_card_settings_organization_id_key" ON "report_card_settings"("organization_id");

-- CreateIndex
CREATE INDEX "outbox_events_sent_at_created_at_idx" ON "outbox_events"("sent_at", "created_at");

-- AddForeignKey
ALTER TABLE "exams" ADD CONSTRAINT "exams_exam_type_id_fkey" FOREIGN KEY ("exam_type_id") REFERENCES "exam_types"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exams" ADD CONSTRAINT "exams_grading_scheme_id_fkey" FOREIGN KEY ("grading_scheme_id") REFERENCES "grading_schemes"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exam_subjects" ADD CONSTRAINT "exam_subjects_exam_id_fkey" FOREIGN KEY ("exam_id") REFERENCES "exams"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exam_marks" ADD CONSTRAINT "exam_marks_exam_id_fkey" FOREIGN KEY ("exam_id") REFERENCES "exams"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exam_marks" ADD CONSTRAINT "exam_marks_exam_subject_id_fkey" FOREIGN KEY ("exam_subject_id") REFERENCES "exam_subjects"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "marks_uploads" ADD CONSTRAINT "marks_uploads_exam_id_fkey" FOREIGN KEY ("exam_id") REFERENCES "exams"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "grading_bands" ADD CONSTRAINT "grading_bands_grading_scheme_id_fkey" FOREIGN KEY ("grading_scheme_id") REFERENCES "grading_schemes"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- =================================================================================================
-- RULES PRISMA CAN'T WRITE (copied from core's migrations, ADR-0035, ADR-0037)
-- =================================================================================================
ALTER TABLE "exams" ADD CONSTRAINT "exams_dates_check" CHECK ("starts_on" <= "ends_on");
ALTER TABLE "exam_subjects" ADD CONSTRAINT "exam_subjects_marks_check"
  CHECK ("max_marks" > 0 AND "pass_marks" >= 0 AND "pass_marks" <= "max_marks");
-- PRESENT has marks; ABSENT / EXEMPT / … have none.
ALTER TABLE "exam_marks" ADD CONSTRAINT "exam_marks_marks_check"
  CHECK (("status" = 'PRESENT' AND "marks" IS NOT NULL AND "marks" >= 0) OR ("status" <> 'PRESENT' AND "marks" IS NULL));
ALTER TABLE "grading_bands" ADD CONSTRAINT "grading_bands_min_percentage_check"
  CHECK ("min_percentage" >= 0 AND "min_percentage" <= 100);
-- One default grading scheme per organization.
CREATE UNIQUE INDEX "grading_schemes_one_default" ON "grading_schemes"("organization_id") WHERE "is_default";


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
