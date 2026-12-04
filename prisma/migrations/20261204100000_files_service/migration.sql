-- Stored files move to the Files service's own database (ADR-0040). A student document keeps
-- the file's id and a copy of its name, type and size, so lists don't need the Files service.
-- (scripts/split-database.mjs copies existing files' details before this runs on real data.)

ALTER TABLE "student_documents" ADD COLUMN "file_name" TEXT;
ALTER TABLE "student_documents" ADD COLUMN "file_type" TEXT;
ALTER TABLE "student_documents" ADD COLUMN "file_size" INTEGER;

UPDATE "student_documents" d
SET "file_name" = f."original_name", "file_type" = f."mime_type", "file_size" = f."size_bytes"
FROM "stored_files" f
WHERE f."id" = d."file_id";

ALTER TABLE "student_documents" ALTER COLUMN "file_name" SET NOT NULL;
ALTER TABLE "student_documents" ALTER COLUMN "file_type" SET NOT NULL;
ALTER TABLE "student_documents" ALTER COLUMN "file_size" SET NOT NULL;

ALTER TABLE "student_documents" DROP CONSTRAINT "student_documents_file_id_fkey";
DROP TABLE "stored_files";
