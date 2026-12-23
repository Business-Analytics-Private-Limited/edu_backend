/**
 * Calls to the Attendance service (ADR-0039, ADR-0040).
 */
import { Injectable } from '@nestjs/common';
import type { CurrentUser } from '../current-user';
import type { PortalLeaveDto } from '../dto/portal-leave.dto';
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

  /** A student's attendance from one day to another: counts, days, leave requests, alerts. */
  forStudent(organizationId: string, studentId: string, from: string, to: string) {
    return this.client.get<StudentAttendance>(
      'attendance',
      `/internal/organizations/${organizationId}/students/${studentId}/attendance`,
      { query: { from, to } },
    );
  }

  /** A parent or student (the portal login, `as`) asks for leave for a linked student. */
  requestLeave(as: CurrentUser, studentId: string, dto: PortalLeaveDto) {
    return this.client.post<unknown>(
      'attendance',
      `/internal/organizations/${as.organizationId}/students/${studentId}/leave-requests`,
      { as, body: dto },
    );
  }
}

/** A student's attendance over a range, as the Attendance service answers it. */
export interface StudentAttendance {
  from: string;
  to: string;
  counts: Record<'PRESENT' | 'ABSENT' | 'LATE' | 'HALF_DAY' | 'ON_LEAVE', number>;
  percentage: number | null;
  days: {
    date: string;
    status: 'PRESENT' | 'ABSENT' | 'LATE' | 'HALF_DAY' | 'ON_LEAVE';
    remark: string | null;
    inTime: string | null;
    source: string;
  }[];
  leave: unknown[];
  alerts: unknown[];
}
