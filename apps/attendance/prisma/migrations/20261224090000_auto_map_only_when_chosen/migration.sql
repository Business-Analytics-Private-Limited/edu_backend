-- Matching device users to admission numbers by itself is now only for devices where it was
-- chosen. The column was added with "true" for every existing device, so devices that push their
-- punches (mapped by hand until then) could take a staff member's number for a student's.
ALTER TABLE "attendance_devices" ALTER COLUMN "auto_map_by_admission_no" SET DEFAULT false;

-- Row security is forced on this table, so the update needs the bypass (for this statement only).
DO $$
BEGIN
  PERFORM set_config('app.bypass_rls', 'on', true);
  UPDATE "attendance_devices" SET "auto_map_by_admission_no" = false WHERE "sync_mode" = 'PUSH';
  PERFORM set_config('app.bypass_rls', 'off', true);
END
$$;
