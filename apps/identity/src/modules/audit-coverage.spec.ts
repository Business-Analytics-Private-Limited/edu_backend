/**
 * The audit log is mandatory (ADR-0027): every method of Identity that changes data writes an
 * audit entry. How the check works: libs/common/src/testing/audit-coverage.ts.
 */
import { describeAuditCoverage } from '@app/common/testing/audit-coverage';

/** "file :: method" -> why it doesn't log itself. */
const ALLOWED: Record<string, string> = {
  'auth/auth.service.ts :: updateAccount':
    'failed-login counter; the attempt is logged by the caller',
  'auth/auth.service.ts :: startSession': 'part of a login, which is logged',
  'internal/internal.service.ts :: removeOrganization':
    'undoes the setup of an organization that could not be created (Tenant logs creating)',
  'internal/internal.service.ts :: createPortalLogin':
    'called by Students for "grant portal access", which Students logs',
  'internal/internal.service.ts :: deletePortalLogin':
    'called by Students for "remove portal access", which Students logs',
  'internal/internal.service.ts :: deactivatePortalLogins':
    'part of a student leaving or completing, which Students logs',
  'internal/portal-logins.handler.ts :: remove':
    'part of deleting a student or guardian, which Students logs',
  'roles/predefined-roles.service.ts :: copyToOrganization': 'part of creating an organization',
  'roles/predefined-roles.service.ts :: ensureTemplates': 'startup sync of the code, no person',
  'users/temporary-password.ts :: issueTemporaryPassword':
    'part of the password resets (users, super admin), which log',
};

describeAuditCoverage(__dirname, ALLOWED, 20);
