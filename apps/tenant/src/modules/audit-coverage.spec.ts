/**
 * The audit log is mandatory (ADR-0027): every method of Tenant that changes data writes an audit
 * entry. How the check works: libs/common/src/testing/audit-coverage.ts.
 */
import { describeAuditCoverage } from '@app/common/testing/audit-coverage';

/** "file :: method" -> why it doesn't log itself. */
const ALLOWED: Record<string, string> = {
  'organizations/organizations-internal.service.ts :: updateSettings':
    "a setting changed on another service's screen; that service logs the change",
};

describeAuditCoverage(__dirname, ALLOWED, 5);
