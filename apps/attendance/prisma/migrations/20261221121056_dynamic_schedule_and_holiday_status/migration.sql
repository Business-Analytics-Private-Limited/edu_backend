-- CreateEnum
CREATE TYPE "AttendanceSlotType" AS ENUM ('CLASS', 'LIBRARY', 'LAB', 'BREAK', 'LUNCH', 'OTHER');

-- AlterEnum
ALTER TYPE "AttendanceStatus" ADD VALUE 'HOLIDAY';

-- AlterTable
ALTER TABLE "attendance_periods" ADD COLUMN     "grace_minutes" INTEGER NOT NULL DEFAULT 10,
ADD COLUMN     "slot_type" "AttendanceSlotType" NOT NULL DEFAULT 'CLASS',
ADD COLUMN     "track_biometric" BOOLEAN NOT NULL DEFAULT true;

-- AlterTable
ALTER TABLE "attendance_settings" ADD COLUMN     "allow_biometric_on_holiday" BOOLEAN,
ADD COLUMN     "duplicate_window_minutes" INTEGER;

-- AlterTable
ALTER TABLE "attendance_working_days" ADD COLUMN     "allow_biometric" BOOLEAN NOT NULL DEFAULT false;
