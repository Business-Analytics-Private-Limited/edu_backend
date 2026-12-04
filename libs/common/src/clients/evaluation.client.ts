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
}
