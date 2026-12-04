-- Students, guardians, placements, imports, promotions and documents move to the Students
-- service, with its own database (ADR-0040). Attendance and exams keep student ids as plain ids.
-- (scripts/split-database.mjs copies existing rows first.)

-- DropForeignKey
ALTER TABLE "enrolments" DROP CONSTRAINT "enrolments_student_id_fkey";

-- DropForeignKey
ALTER TABLE "student_documents" DROP CONSTRAINT "student_documents_document_type_id_fkey";

-- DropForeignKey
ALTER TABLE "student_documents" DROP CONSTRAINT "student_documents_student_id_fkey";

-- DropForeignKey
ALTER TABLE "student_guardians" DROP CONSTRAINT "student_guardians_guardian_id_fkey";

-- DropForeignKey
ALTER TABLE "student_guardians" DROP CONSTRAINT "student_guardians_student_id_fkey";

-- DropForeignKey
ALTER TABLE "student_status_changes" DROP CONSTRAINT "student_status_changes_student_id_fkey";

-- DropForeignKey
ALTER TABLE "students" DROP CONSTRAINT "students_import_run_id_fkey";

-- DropTable
DROP TABLE "admission_sequences";

-- DropTable
DROP TABLE "document_types";

-- DropTable
DROP TABLE "enrolments";

-- DropTable
DROP TABLE "guardians";

-- DropTable
DROP TABLE "import_runs";

-- DropTable
DROP TABLE "promotion_runs";

-- DropTable
DROP TABLE "student_documents";

-- DropTable
DROP TABLE "student_guardians";

-- DropTable
DROP TABLE "student_status_changes";

-- DropTable
DROP TABLE "students";

-- DropEnum
DROP TYPE "DocumentStatus";

-- DropEnum
DROP TYPE "EnrolmentStatus";

-- DropEnum
DROP TYPE "Gender";

-- DropEnum
DROP TYPE "GuardianRelation";

-- DropEnum
DROP TYPE "LearnerLevel";

-- DropEnum
DROP TYPE "PreviousBoard";

-- DropEnum
DROP TYPE "ReservationCategory";

-- DropEnum
DROP TYPE "Residence";

-- DropEnum
DROP TYPE "StudentStatus";

