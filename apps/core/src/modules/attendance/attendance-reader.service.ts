/**
 * HOW OTHER MODULES READ ATTENDANCE (ADR-0039). The Portal shows a child's attendance with this
 * service; nothing outside the Attendance module reads its tables. The Students service asks
 * how many records a student has before deleting one (internal-attendance.controller.ts).
 */
import { BadRequestException, Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { AlertsService } from './alerts.service';
import { emptyCounts, percentage } from './attendance-rules';
import { LeaveService } from './leave.service';
import { isoDay, parseDay } from './working-days';

@Injectable()
export class AttendanceReader {
  constructor(
    private readonly prisma: PrismaService,
    private readonly leave: LeaveService,
    private readonly alerts: AlertsService,
  ) {}

  /** A student's attendance over a range (the portal): counts, %, every day, leave and alerts. */
  async forStudent(organizationId: string, studentId: string, from: string, to: string) {
    const start = parseDay(from);
    const end = parseDay(to);
    if (!start || !end || start > end) throw new BadRequestException('Choose a valid range');
    const records = await this.prisma.forOrganization(organizationId, (db) =>
      db.attendanceRecord.findMany({
        where: { studentId, date: { gte: start, lte: end }, period: 0, isCurrent: true },
        orderBy: { date: 'desc' },
        select: { date: true, status: true, remark: true, inTime: true, source: true },
      }),
    );
    const counts = emptyCounts();
    for (const r of records) counts[r.status]++;
    const [leave, alerts] = await Promise.all([
      this.leave.forStudent(organizationId, studentId),
      this.alerts.forStudent(organizationId, studentId),
    ]);
    return {
      from,
      to,
      counts,
      percentage: percentage(counts),
      days: records.map((r) => ({
        date: isoDay(r.date),
        status: r.status,
        remark: r.remark,
        inTime: r.inTime,
        source: r.source,
      })),
      leave,
      alerts,
    };
  }

  /** Students can't be deleted once they have attendance (they are marked as left instead). */
  async studentRecordCount(organizationId: string, studentId: string) {
    const records = await this.prisma.forOrganization(organizationId, (db) =>
      db.attendanceRecord.count({ where: { organizationId, studentId } }),
    );
    return { records };
  }
}
