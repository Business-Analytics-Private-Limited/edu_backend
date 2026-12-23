-- Report cards, part 2 (ADR-0043): brand color and watermark, branch signatures and stamps,
-- internal and consolidated exams, class teacher's remarks.

-- CreateEnum
CREATE TYPE "ExamPartKind" AS ENUM ('INTERNAL', 'CONSOLIDATED');

-- AlterTable
ALTER TABLE "report_card_settings" ADD COLUMN     "primary_color" VARCHAR(7),
ADD COLUMN     "watermark" BOOLEAN NOT NULL DEFAULT true;

-- CreateTable
CREATE TABLE "exam_parts" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "exam_id" UUID NOT NULL,
    "part_exam_id" UUID NOT NULL,
    "kind" "ExamPartKind" NOT NULL,
    "weight" DECIMAL(5,2),

    CONSTRAINT "exam_parts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "exam_remarks" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "exam_id" UUID NOT NULL,
    "student_id" UUID NOT NULL,
    "class_id" UUID NOT NULL,
    "branch_id" UUID NOT NULL,
    "remark" VARCHAR(300) NOT NULL,
    "entered_by" UUID NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "exam_remarks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "branch_report_card_images" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "branch_id" UUID NOT NULL,
    "signature_file_id" UUID,
    "stamp_file_id" UUID,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "branch_report_card_images_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "exam_parts_part_exam_id_idx" ON "exam_parts"("part_exam_id");

-- CreateIndex
CREATE UNIQUE INDEX "exam_parts_exam_id_part_exam_id_key" ON "exam_parts"("exam_id", "part_exam_id");

-- CreateIndex
CREATE UNIQUE INDEX "exam_remarks_exam_id_student_id_key" ON "exam_remarks"("exam_id", "student_id");

-- CreateIndex
CREATE UNIQUE INDEX "branch_report_card_images_branch_id_key" ON "branch_report_card_images"("branch_id");

-- AddForeignKey
ALTER TABLE "exam_parts" ADD CONSTRAINT "exam_parts_exam_id_fkey" FOREIGN KEY ("exam_id") REFERENCES "exams"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exam_parts" ADD CONSTRAINT "exam_parts_part_exam_id_fkey" FOREIGN KEY ("part_exam_id") REFERENCES "exams"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exam_remarks" ADD CONSTRAINT "exam_remarks_exam_id_fkey" FOREIGN KEY ("exam_id") REFERENCES "exams"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- =================================================================================================
-- RULES PRISMA CAN'T WRITE
-- =================================================================================================
ALTER TABLE "exam_parts" ADD CONSTRAINT "exam_parts_not_itself_check" CHECK ("exam_id" <> "part_exam_id");
-- A weight for an exam of a consolidated report card, none for an internal exam.
ALTER TABLE "exam_parts" ADD CONSTRAINT "exam_parts_weight_check"
  CHECK (("kind" = 'INTERNAL' AND "weight" IS NULL)
      OR ("kind" = 'CONSOLIDATED' AND "weight" > 0 AND "weight" < 100));

-- =================================================================================================
-- ROW SECURITY for the new tables (the same policy as the first migration).
-- =================================================================================================
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['exam_parts', 'exam_remarks', 'branch_report_card_images']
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
