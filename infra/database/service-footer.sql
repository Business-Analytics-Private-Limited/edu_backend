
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
