-- Branches, academic years, the academic structure, subjects, chapters and holidays move to the
-- Academic service, with its own database (ADR-0040). Students, enrolments, attendance and exams
-- keep their branch, year and class ids as plain ids. Enum types left from the Tenant and
-- Identity move go too. (scripts/split-database.mjs copies existing rows first.)

-- DropForeignKey
ALTER TABLE "branch_groups" DROP CONSTRAINT "branch_groups_branch_id_fkey";

-- DropForeignKey
ALTER TABLE "chapters" DROP CONSTRAINT "chapters_subject_id_fkey";

-- DropForeignKey
ALTER TABLE "class_subjects" DROP CONSTRAINT "class_subjects_class_id_fkey";

-- DropForeignKey
ALTER TABLE "class_subjects" DROP CONSTRAINT "class_subjects_subject_id_fkey";

-- DropForeignKey
ALTER TABLE "classes" DROP CONSTRAINT "classes_branch_id_fkey";

-- DropForeignKey
ALTER TABLE "classes" DROP CONSTRAINT "classes_next_class_id_fkey";

-- DropForeignKey
ALTER TABLE "classes" DROP CONSTRAINT "classes_parent_id_fkey";

-- DropForeignKey
ALTER TABLE "enrolments" DROP CONSTRAINT "enrolments_academic_year_id_fkey";

-- DropForeignKey
ALTER TABLE "enrolments" DROP CONSTRAINT "enrolments_branch_id_fkey";

-- DropForeignKey
ALTER TABLE "enrolments" DROP CONSTRAINT "enrolments_class_id_fkey";

-- DropForeignKey
ALTER TABLE "holidays" DROP CONSTRAINT "holidays_branch_id_fkey";

-- DropForeignKey
ALTER TABLE "students" DROP CONSTRAINT "students_branch_id_fkey";

-- DropTable
DROP TABLE "academic_years";

-- DropTable
DROP TABLE "branch_groups";

-- DropTable
DROP TABLE "branches";

-- DropTable
DROP TABLE "chapters";

-- DropTable
DROP TABLE "class_subjects";

-- DropTable
DROP TABLE "classes";

-- DropTable
DROP TABLE "holidays";

-- DropTable
DROP TABLE "subjects";

-- DropEnum
DROP TYPE "AcademicYearStatus";

-- DropEnum
DROP TYPE "AdmissionNumbering";

-- DropEnum
DROP TYPE "OrganizationStatus";

-- DropEnum
DROP TYPE "OrganizationType";

-- DropEnum
DROP TYPE "PlaceStatus";

-- DropEnum
DROP TYPE "UserKind";

-- DropEnum
DROP TYPE "UserStatus";

