/**
 * The audit log is mandatory (ADR-0027): every method of core that changes data writes an audit
 * entry. How the check works: libs/common/src/testing/audit-coverage.ts.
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
  'attendance/attendance-settings.service.ts :: clearDefault':
    'part of create / update shift, which log',
  'attendance/punches.service.ts :: seen':
    'a device saying hello (last seen time), no business data',
  'attendance/punches.service.ts :: processWaiting': 'part of mapping a device user, which logs',
  'attendance/punches.service.ts :: processDay':
    'part of receive punches / processWaiting, which log',
  'attendance/records.ts :: saveMark':
    'part of marking, bulk marking, imports, leave approval and punches, which log',
  'attendance/records.ts :: saveStaffMark':
    'part of check-in / out, staff marking, leave approval and punches, which log',
  'evaluation/exams.service.ts :: replaceSubjects': 'part of update exam, which logs',
  'evaluation/marks.service.ts :: writeMarks': 'part of save and upload marks, which log',
  'evaluation/grading-schemes.service.ts :: clearDefault':
    'part of create / update grading scheme, which log',
  'students/admission-numbers.ts :: admissionNumberFor': 'part of admission / import, which log',
  'students/students.service.ts :: moveCurrent': 'part of section / branch change, which log',
  'students/guardians.service.ts :: link': 'called by admit and add guardian, which log',
  'students/guardians.service.ts :: clearPrimary': 'called by add / update guardian, which log',
  'branches/branches.service.ts :: removeOrganization':
    'undoes the setup of an organization that could not be created (Tenant logs creating)',
  'branches/branches.service.ts :: changeType':
    'part of changing the organization type, which Tenant logs',
};

describeAuditCoverage(__dirname, ALLOWED, 50);
