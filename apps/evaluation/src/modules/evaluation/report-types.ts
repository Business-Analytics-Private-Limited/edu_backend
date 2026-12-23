/**
 * WHICH REPORTS EACH TYPE OF ORGANIZATION USES (ADR-0043). The API refuses the others; the web
 * app reads the same list (GET /report-card-settings, `reports`) to hide their menus and buttons.
 *
 *                       report card   internal exams   consolidated   progress report
 *   SCHOOL              yes           yes              yes            yes
 *   INTERMEDIATE        yes (*)       no               no             yes
 *   DEGREE/ENGINEERING  yes           yes              no             no
 *
 * (*) The progress report is an Intermediate college's main report. The report card of one exam
 * stays, because it is the only PDF parents and students can open in the portal.
 */
import { ForbiddenException } from '@nestjs/common';
import type { OrganizationType } from '@app/common/organization-types';

export interface Reports {
  /** The report card of one exam. */
  reportCard: boolean;
  /** Exams whose marks are added to another exam's (internal + external). */
  internalExams: boolean;
  /** One card for several exams, each with a weight. */
  consolidated: boolean;
  /** Every exam of each type, with ranks and the CPI (ADR-0042). */
  progressReport: boolean;
}

export const REPORTS: Record<OrganizationType, Reports> = {
  SCHOOL: { reportCard: true, internalExams: true, consolidated: true, progressReport: true },
  INTERMEDIATE: {
    reportCard: true,
    internalExams: false,
    consolidated: false,
    progressReport: true,
  },
  DEGREE: { reportCard: true, internalExams: true, consolidated: false, progressReport: false },
  ENGINEERING: {
    reportCard: true,
    internalExams: true,
    consolidated: false,
    progressReport: false,
  },
};

const NAMES: Record<keyof Reports, string> = {
  reportCard: 'Report cards',
  internalExams: 'Internal exams',
  consolidated: 'Consolidated report cards',
  progressReport: 'Progress reports',
};

/** 403 when this type of organization doesn't use the report. */
export function assertReport(type: OrganizationType, report: keyof Reports) {
  if (!REPORTS[type][report]) {
    throw new ForbiddenException(`${NAMES[report]} are not used by this type of organization`);
  }
}
