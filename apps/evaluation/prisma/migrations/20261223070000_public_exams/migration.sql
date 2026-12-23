-- Public exams (ADR-0042): exam types with papers, and students' official results.

-- CreateEnum
CREATE TYPE "PublicExamStage" AS ENUM ('FIRST_YEAR', 'FIRST_YEAR_BETTERMENT', 'SECOND_YEAR', 'ENTRANCE');

-- CreateTable
CREATE TABLE "public_exam_types" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "stage" "PublicExamStage" NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "public_exam_types_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public_exam_papers" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "type_id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "max_marks" DECIMAL(6,2) NOT NULL,
    "sort_order" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "public_exam_papers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public_exam_results" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "type_id" UUID NOT NULL,
    "academic_year_id" UUID NOT NULL,
    "student_id" UUID NOT NULL,
    "class_id" UUID NOT NULL,
    "branch_id" UUID NOT NULL,
    "hall_ticket" VARCHAR(40),
    "application_no" VARCHAR(40),
    "total" DECIMAL(8,2),
    "max_total" DECIMAL(8,2),
    "percentage" DECIMAL(6,3),
    "grade" VARCHAR(20),
    "result" VARCHAR(60),
    "rank" INTEGER,
    "category_rank" INTEGER,
    "category" VARCHAR(30),
    "exam_mode" VARCHAR(30),
    "note" VARCHAR(200),
    "entered_by" UUID NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "public_exam_results_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public_exam_marks" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "result_id" UUID NOT NULL,
    "paper_id" UUID NOT NULL,
    "marks" DECIMAL(6,2),

    CONSTRAINT "public_exam_marks_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "public_exam_types_organization_id_name_key" ON "public_exam_types"("organization_id", "name");

-- CreateIndex
CREATE UNIQUE INDEX "public_exam_types_organization_id_code_key" ON "public_exam_types"("organization_id", "code");

-- CreateIndex
CREATE UNIQUE INDEX "public_exam_papers_type_id_code_key" ON "public_exam_papers"("type_id", "code");

-- CreateIndex
CREATE INDEX "public_exam_results_organization_id_academic_year_id_idx" ON "public_exam_results"("organization_id", "academic_year_id");

-- CreateIndex
CREATE INDEX "public_exam_results_student_id_idx" ON "public_exam_results"("student_id");

-- CreateIndex
CREATE UNIQUE INDEX "public_exam_results_type_id_academic_year_id_student_id_key" ON "public_exam_results"("type_id", "academic_year_id", "student_id");

-- CreateIndex
CREATE UNIQUE INDEX "public_exam_marks_result_id_paper_id_key" ON "public_exam_marks"("result_id", "paper_id");

-- AddForeignKey
ALTER TABLE "public_exam_papers" ADD CONSTRAINT "public_exam_papers_type_id_fkey" FOREIGN KEY ("type_id") REFERENCES "public_exam_types"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public_exam_results" ADD CONSTRAINT "public_exam_results_type_id_fkey" FOREIGN KEY ("type_id") REFERENCES "public_exam_types"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public_exam_marks" ADD CONSTRAINT "public_exam_marks_result_id_fkey" FOREIGN KEY ("result_id") REFERENCES "public_exam_results"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public_exam_marks" ADD CONSTRAINT "public_exam_marks_paper_id_fkey" FOREIGN KEY ("paper_id") REFERENCES "public_exam_papers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- =================================================================================================
-- RULES PRISMA CAN'T WRITE
-- =================================================================================================
ALTER TABLE "public_exam_papers" ADD CONSTRAINT "public_exam_papers_max_check" CHECK ("max_marks" > 0);

-- =================================================================================================
-- ROW SECURITY for the new tables (the same policy as the first migration).
-- =================================================================================================
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['public_exam_types', 'public_exam_papers', 'public_exam_results', 'public_exam_marks']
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
