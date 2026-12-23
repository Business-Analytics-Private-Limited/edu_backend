/**
 * The audit log is mandatory (ADR-0027): every method of Evaluation that changes data writes an
 * audit entry. How the check works: libs/common/src/testing/audit-coverage.ts.
 */
import { describeAuditCoverage } from '@app/common/testing/audit-coverage';

/** "file :: method" -> why it doesn't log itself. */
const ALLOWED: Record<string, string> = {
  'evaluation/exams.service.ts :: replaceSubjects': 'part of update exam, which logs',
  'evaluation/marks.service.ts :: writeMarks': 'part of save and upload marks, which log',
  'evaluation/exam-types.service.ts :: savePattern': 'part of create / update exam type, which log',
  'evaluation/public-exams.service.ts :: savePapers':
    'part of create / update public exam type, which log',
  'evaluation/grading-schemes.service.ts :: clearDefault':
    'part of create / update grading scheme, which log',
};

describeAuditCoverage(__dirname, ALLOWED, 15);
