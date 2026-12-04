/**
 * Calls to the Attendance service (ADR-0039, ADR-0040).
 */
import { Injectable } from '@nestjs/common';
import { ServiceClient } from './service-client';

@Injectable()
export class AttendanceClient {
  constructor(private readonly client: ServiceClient) {}

  /** How many attendance records a student has (a student with records can't be deleted). */
  async studentRecordCount(organizationId: string, studentId: string): Promise<number> {
    const { records } = await this.client.get<{ records: number }>(
      'attendance',
      `/internal/organizations/${organizationId}/students/${studentId}/attendance-usage`,
    );
    return records;
  }
}
