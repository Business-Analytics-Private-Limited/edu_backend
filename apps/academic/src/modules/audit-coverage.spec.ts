/**
 * The audit log is mandatory (ADR-0027): every method of Academic that changes data writes an
 * audit entry. How the check works: libs/common/src/testing/audit-coverage.ts.
 */
import { describeAuditCoverage } from '@app/common/testing/audit-coverage';

/** "file :: method" -> why it doesn't log itself. */
const ALLOWED: Record<string, string> = {
  'academic/structure.service.ts :: ensurePresets':
    'built-in years of a new organization (logged with it) or the startup sync',
  'academic/structure.service.ts :: ensureChild': 'part of set groups / add stream, which log',
  'academic/structure.service.ts :: deleteIfEmpty': 'part of the deletes that call it, which log',
  'academic/structure.service.ts :: createWholeCourse':
    'part of add course / change course (years without specializations), which log',
  'academic/structure.service.ts :: setYears':
    'part of add / change course and add specialization, which log',
  'academic/structure.service.ts :: removeSubtree':
    'part of delete course, fewer years and the first specialization, which log',
  'academic/branch-groups.ts :: giveBranchAllGroups': 'part of adding a branch, which logs',
  'branches/branches.service.ts :: removeOrganization':
    'undoes the setup of an organization that could not be created (Tenant logs creating)',
  'branches/branches.service.ts :: changeType':
    'part of changing the organization type, which Tenant logs',
};

describeAuditCoverage(__dirname, ALLOWED, 30);
