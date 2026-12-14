/**
 * The audit log is mandatory (ADR-0027): every method of Students that changes data writes an
 * audit entry. How the check works: libs/common/src/testing/audit-coverage.ts.
 */
import { describeAuditCoverage } from '@app/common/testing/audit-coverage';

/** "file :: method" -> why it doesn't log itself. */
const ALLOWED: Record<string, string> = {
  'students/admission-numbers.ts :: admissionNumberFor': 'part of admission / import, which log',
  'students/students.service.ts :: moveCurrent': 'part of section / branch change, which log',
  'students/guardians.service.ts :: link': 'called by admit and add guardian, which log',
  'students/guardians.service.ts :: clearPrimary': 'called by add / update guardian, which log',
};

describeAuditCoverage(__dirname, ALLOWED, 20);
