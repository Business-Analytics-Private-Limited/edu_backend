/**
 * Calls to the Evaluation service: exams, marks and results (ADR-0035, ADR-0040).
 */
import { Injectable } from '@nestjs/common';
import { ServiceClient } from './service-client';

@Injectable()
export class EvaluationClient {
  constructor(private readonly client: ServiceClient) {}

  /** How many exam subjects cover a syllabus chapter (a covered chapter can't be deleted). */
  async chapterUsage(organizationId: string, chapterId: string): Promise<number> {
    const { examSubjects } = await this.client.get<{ examSubjects: number }>(
      'evaluation',
      `/internal/organizations/${organizationId}/chapters/${chapterId}/usage`,
    );
    return examSubjects;
  }

  // --- The portal (the caller has checked that the login is linked to the student) -------------

  /** The student's LOCKED exams, newest first, with the overall result. */
  portalExams(organizationId: string, studentId: string) {
    return this.client.get<unknown[]>(
      'evaluation',
      `/internal/organizations/${organizationId}/students/${studentId}/exams`,
    );
  }

  /** The student's result in a LOCKED exam (404 otherwise). */
  portalResult(organizationId: string, studentId: string, examId: string) {
    return this.client.get<unknown>(
      'evaluation',
      `/internal/organizations/${organizationId}/students/${studentId}/exams/${examId}`,
    );
  }

  /** The student's report card of a LOCKED exam (or its consolidated one), as a PDF. */
  async portalReportCard(
    organizationId: string,
    studentId: string,
    examId: string,
    consolidated = false,
  ): Promise<{ pdf: Buffer; fileName: string }> {
    const res = await this.client.raw(
      'evaluation',
      'GET',
      `/internal/organizations/${organizationId}/students/${studentId}/exams/${examId}/${consolidated ? 'consolidated-report-card' : 'report-card'}`,
    );
    return {
      pdf: Buffer.from(await res.arrayBuffer()),
      fileName: decodeURIComponent(res.headers.get('x-file-name') ?? 'report-card.pdf'),
    };
  }
}
