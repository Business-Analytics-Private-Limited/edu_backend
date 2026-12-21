-- Intermediate (+2) exams (ADR-0041): exam type patterns, negative marks, optional pass marks.

-- AlterTable
ALTER TABLE "exam_types" ADD COLUMN     "negative_marks" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "exams" ADD COLUMN     "negative_marks" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "exam_subjects" ALTER COLUMN "pass_marks" DROP NOT NULL;

-- CreateTable
CREATE TABLE "exam_type_subjects" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "exam_type_id" UUID NOT NULL,
    "subject_id" UUID NOT NULL,
    "max_marks" DECIMAL(6,2) NOT NULL,
    "pass_marks" DECIMAL(6,2),
    "sort_order" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "exam_type_subjects_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "exam_type_subjects_exam_type_id_subject_id_key" ON "exam_type_subjects"("exam_type_id", "subject_id");

-- AddForeignKey
ALTER TABLE "exam_type_subjects" ADD CONSTRAINT "exam_type_subjects_exam_type_id_fkey" FOREIGN KEY ("exam_type_id") REFERENCES "exam_types"("id") ON DELETE CASCADE ON UPDATE CASCADE;



-- =================================================================================================
-- RULES PRISMA CAN'T WRITE
-- =================================================================================================
-- Pass marks are optional now (no pass mark = marks and ranks only).
ALTER TABLE "exam_subjects" DROP CONSTRAINT "exam_subjects_marks_check";
ALTER TABLE "exam_subjects" ADD CONSTRAINT "exam_subjects_marks_check"
  CHECK ("max_marks" > 0 AND ("pass_marks" IS NULL OR ("pass_marks" >= 0 AND "pass_marks" <= "max_marks")));
ALTER TABLE "exam_type_subjects" ADD CONSTRAINT "exam_type_subjects_marks_check"
  CHECK ("max_marks" > 0 AND ("pass_marks" IS NULL OR ("pass_marks" >= 0 AND "pass_marks" <= "max_marks")));
-- A mark may be below zero (negative marking); the service keeps it at or above minus the maximum,
-- and only in exams with negative marks.
ALTER TABLE "exam_marks" DROP CONSTRAINT "exam_marks_marks_check";
ALTER TABLE "exam_marks" ADD CONSTRAINT "exam_marks_marks_check"
  CHECK (("status" = 'PRESENT' AND "marks" IS NOT NULL) OR ("status" <> 'PRESENT' AND "marks" IS NULL));

-- =================================================================================================
-- ROW SECURITY for the new table (the same policy as the first migration).
-- =================================================================================================
ALTER TABLE "exam_type_subjects" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "exam_type_subjects" FORCE ROW LEVEL SECURITY;
CREATE POLICY organization_isolation ON "exam_type_subjects"
  USING (current_setting('app.bypass_rls', true) = 'on'
         OR "organization_id"::text = current_setting('app.organization_id', true))
  WITH CHECK (current_setting('app.bypass_rls', true) = 'on'
         OR "organization_id"::text = current_setting('app.organization_id', true));
