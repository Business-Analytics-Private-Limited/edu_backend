-- CreateEnum
CREATE TYPE "AttendanceSyncMode" AS ENUM ('PUSH', 'PULL');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "AttendanceDeviceProtocol" ADD VALUE 'SOAP_XML';
ALTER TYPE "AttendanceDeviceProtocol" ADD VALUE 'JSON_REST';

-- DropIndex
DROP INDEX "attendance_settings_place_key";

-- AlterTable
ALTER TABLE "attendance_devices" ADD COLUMN     "adapter_config" JSONB,
ADD COLUMN     "api_password_enc" TEXT,
ADD COLUMN     "api_username" TEXT,
ADD COLUMN     "auto_map_by_admission_no" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "pull_url" TEXT,
ADD COLUMN     "sync_mode" "AttendanceSyncMode" NOT NULL DEFAULT 'PUSH';

-- CreateTable
CREATE TABLE "attendance_device_polls" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "branch_id" UUID NOT NULL,
    "device_id" UUID NOT NULL,
    "polled_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ok" BOOLEAN NOT NULL,
    "http_status" INTEGER NOT NULL DEFAULT 0,
    "duration_ms" INTEGER NOT NULL DEFAULT 0,
    "message" VARCHAR(255),
    "punch_count" INTEGER NOT NULL DEFAULT 0,
    "last_punch_at" TIMESTAMPTZ,

    CONSTRAINT "attendance_device_polls_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "attendance_device_polls_organization_id_idx" ON "attendance_device_polls"("organization_id");

-- CreateIndex
CREATE INDEX "attendance_device_polls_device_id_polled_at_idx" ON "attendance_device_polls"("device_id", "polled_at");

-- Row-level security for new attendance_device_polls table
ALTER TABLE "attendance_device_polls" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "attendance_device_polls" FORCE ROW LEVEL SECURITY;
CREATE POLICY organization_isolation ON "attendance_device_polls"
  USING (current_setting('app.bypass_rls', true) = 'on'
         OR "organization_id"::text = current_setting('app.organization_id', true))
  WITH CHECK (current_setting('app.bypass_rls', true) = 'on'
         OR "organization_id"::text = current_setting('app.organization_id', true));
