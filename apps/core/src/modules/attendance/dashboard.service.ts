/**
 * ATTENDANCE ON THE DASHBOARDS (ADR-0039). One call, GET /attendance/dashboard, gives the
 * widgets the user may see, limited to their own organization and the branches of their roles:
 *
 *   students   today's counts per branch and sections marked     attendance.record.view / .mark
 *   trend      % present over the last 14 days                   attendance.record.view / .mark
 *   staff      today's staff counts per branch                   attendance.staff.view
 *   me         my own check-in today                              attendance.staff.self
 *   leave      pending requests I may decide                      attendance.leave.approve
 *   defaulters students under the threshold this month           attendance.report.view
 *   devices    devices online, punches waiting for a mapping      attendance.device.view
 *
 * Organization admins and directors see every branch; principals, branch admins and faculty
 * their branches. Parents and students see theirs in the portal (AttendanceReader). The super
 * admin's cross-organization overview is at the end (counts only, no names).
 */
import { TenantClient } from '@app/common/clients/tenant.client';
import { Injectable } from '@nestjs/common';
import type { CurrentUser } from '@app/common/current-user';
import { canSomewhere, Reach, reachOf } from '@app/common/scope';
import { Db, PrismaService } from '../../prisma/prisma.service';
import { AcademicLookupService } from '../academic/academic-lookup.service';
import { StudentLookupService } from '../students/student-lookup.service';
import { IdentityClient } from '@app/common/clients/identity.client';
import { emptyCounts, percentage } from './attendance-rules';
import { AttendanceSettingsService } from './attendance-settings.service';
import { ONLINE_MINUTES } from './devices.service';
import { addDays, isoDay, parseDay, todayIn } from './working-days';

/** Both reaches together (view or mark), as one. */
function union(a: Reach, b: Reach): Reach {
  if (a.everywhere || b.everywhere) return { everywhere: true };
  return { everywhere: false, branchIds: [...new Set([...a.branchIds, ...b.branchIds])] };
}

const some = (r: Reach) => r.everywhere || r.branchIds.length > 0;

@Injectable()
export class DashboardService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly academic: AcademicLookupService,
    private readonly staff: IdentityClient,
    private readonly students: StudentLookupService,
    private readonly settings: AttendanceSettingsService,
    private readonly tenant: TenantClient,
  ) {}

  forUser(actor: CurrentUser) {
    const organizationId = actor.organizationId!;
    if (!actor.enabledModules.includes('attendance')) return Promise.resolve({ enabled: false });
    return this.prisma.forOrganization(organizationId, async (db) => {
      const settings = await this.settings.effective(db, organizationId, null);
      const today = todayIn(settings.timeZone);
      const date = parseDay(today)!;
      const branchesIn = (reach: Reach) =>
        db.branch.findMany({
          where: {
            organizationId,
            status: 'ACTIVE',
            ...(reach.everywhere ? {} : { id: { in: reach.branchIds } }),
          },
          select: { id: true, name: true },
          orderBy: { name: 'asc' },
        });

      const studentReach = union(
        reachOf(actor, 'attendance.record.view'),
        reachOf(actor, 'attendance.record.mark'),
      );
      const staffReach = reachOf(actor, 'attendance.staff.view');
      const leaveReach = reachOf(actor, 'attendance.leave.approve');
      const reportReach = reachOf(actor, 'attendance.report.view');
      const deviceReach = reachOf(actor, 'attendance.device.view');

      return {
        enabled: true,
        today,
        threshold: settings.threshold,
        students: some(studentReach)
          ? await this.studentsToday(db, organizationId, await branchesIn(studentReach), date)
          : null,
        trend: some(studentReach)
          ? await this.trend(db, await branchesIn(studentReach), date)
          : null,
        staff: some(staffReach)
          ? await this.staffToday(db, organizationId, await branchesIn(staffReach), date)
          : null,
        me: canSomewhere(actor, 'attendance.staff.self') ? await this.me(db, actor.id, date) : null,
        pendingLeave: some(leaveReach)
          ? await db.attendanceLeaveRequest.count({
              where: {
                organizationId,
                status: 'PENDING',
                requestedBy: { not: actor.id },
                ...(leaveReach.everywhere ? {} : { branchId: { in: leaveReach.branchIds } }),
              },
            })
          : null,
        defaulters: some(reportReach)
          ? await this.defaulters(db, await branchesIn(reportReach), today, settings.threshold)
          : null,
        devices: some(deviceReach) ? await this.devices(db, await branchesIn(deviceReach)) : null,
      };
    });
  }

  // --- Widgets ----------------------------------------------------------------------------------

  private async studentsToday(
    db: Db,
    organizationId: string,
    branches: { id: string; name: string }[],
    date: Date,
  ) {
    const year = await this.academic.yearOn(db, organizationId, date);
    const ids = branches.map((b) => b.id);
    const [records, enrolled, info] = await Promise.all([
      db.attendanceRecord.groupBy({
        by: ['branchId', 'classId', 'status'],
        where: { branchId: { in: ids }, date, period: 0, isCurrent: true },
        _count: { _all: true },
      }),
      year
        ? this.students.countsAtBranches(db, ids, year.id, date)
        : Promise.resolve([] as { branchId: string; classId: string; count: number }[]),
      Promise.all(branches.map((b) => this.settings.dayInfo(db, organizationId, b.id, date))),
    ]);
    const rows = branches.map((b, i) => {
      const counts = emptyCounts();
      for (const r of records.filter((r) => r.branchId === b.id)) counts[r.status] += r._count._all;
      const sections = enrolled.filter((e) => e.branchId === b.id);
      const markedSections = new Set(
        records.filter((r) => r.branchId === b.id).map((r) => r.classId),
      );
      return {
        branchId: b.id,
        name: b.name,
        workingDay: info[i].working,
        reason: info[i].reason ?? null,
        students: sections.reduce((sum, s) => sum + s.count, 0),
        sections: sections.length,
        sectionsMarked: sections.filter((s) => markedSections.has(s.classId)).length,
        counts,
        percentage: percentage(counts),
      };
    });
    const total = emptyCounts();
    for (const r of rows)
      for (const k of Object.keys(total) as (keyof typeof total)[]) total[k] += r.counts[k];
    return {
      branches: rows,
      total: {
        students: rows.reduce((s, r) => s + r.students, 0),
        sections: rows.reduce((s, r) => s + r.sections, 0),
        sectionsMarked: rows.reduce((s, r) => s + r.sectionsMarked, 0),
        counts: total,
        percentage: percentage(total),
      },
    };
  }

  /** % present each of the last 14 days (days with no marks are left out). */
  private async trend(db: Db, branches: { id: string }[], date: Date) {
    const from = addDays(date, -13);
    const rows = await db.attendanceRecord.groupBy({
      by: ['date', 'status'],
      where: {
        branchId: { in: branches.map((b) => b.id) },
        date: { gte: from, lte: date },
        period: 0,
        isCurrent: true,
      },
      _count: { _all: true },
    });
    const days = new Map<string, ReturnType<typeof emptyCounts>>();
    for (const r of rows) {
      const key = isoDay(r.date);
      const counts = days.get(key) ?? emptyCounts();
      counts[r.status] += r._count._all;
      days.set(key, counts);
    }
    return [...days.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([day, counts]) => ({ date: day, percentage: percentage(counts) }));
  }

  private async staffToday(
    db: Db,
    organizationId: string,
    branches: { id: string; name: string }[],
    date: Date,
  ) {
    const records = await db.attendanceStaffRecord.findMany({
      where: { branchId: { in: branches.map((b) => b.id) }, date, isCurrent: true },
      select: { branchId: true, status: true },
    });
    return Promise.all(
      branches.map(async (b) => {
        const people = await this.staff.staffAtBranch(organizationId, b.id);
        const counts = emptyCounts();
        for (const r of records.filter((r) => r.branchId === b.id)) counts[r.status]++;
        const marked = Object.values(counts).reduce((a, c) => a + c, 0);
        return {
          branchId: b.id,
          name: b.name,
          staff: people.length,
          counts,
          notMarked: Math.max(0, people.length - marked),
        };
      }),
    );
  }

  private async me(db: Db, userId: string, date: Date) {
    const record = await db.attendanceStaffRecord.findFirst({
      where: { userId, date, isCurrent: true },
    });
    return {
      status: record?.status ?? null,
      checkIn: record?.checkIn ?? null,
      checkOut: record?.checkOut ?? null,
    };
  }

  private async defaulters(db: Db, branches: { id: string }[], today: string, threshold: number) {
    const from = parseDay(`${today.slice(0, 8)}01`)!;
    const rows = await db.attendanceRecord.groupBy({
      by: ['studentId', 'status'],
      where: {
        branchId: { in: branches.map((b) => b.id) },
        date: { gte: from, lte: parseDay(today)! },
        period: 0,
        isCurrent: true,
      },
      _count: { _all: true },
    });
    const byStudent = new Map<string, ReturnType<typeof emptyCounts>>();
    for (const r of rows) {
      const counts = byStudent.get(r.studentId) ?? emptyCounts();
      counts[r.status] += r._count._all;
      byStudent.set(r.studentId, counts);
    }
    return [...byStudent.values()].filter((c) => {
      const p = percentage(c);
      return p !== null && p < threshold;
    }).length;
  }

  private async devices(db: Db, branches: { id: string }[]) {
    const ids = branches.map((b) => b.id);
    const since = new Date(Date.now() - ONLINE_MINUTES * 60_000);
    const [total, online, unmapped] = await Promise.all([
      db.attendanceDevice.count({ where: { branchId: { in: ids }, isActive: true } }),
      db.attendanceDevice.count({
        where: { branchId: { in: ids }, isActive: true, lastSeenAt: { gte: since } },
      }),
      db.attendancePunch.count({ where: { branchId: { in: ids }, state: 'UNMAPPED' } }),
    ]);
    return { total, online, unmappedPunches: unmapped };
  }

  // --- The super admin's overview of every organization ------------------------------------------

  /** Counts per organization, never names of students or staff. */
  overview() {
    return this.prisma.forAllOrganizations(async (db) => {
      // Organizations are kept by Tenant; their branches are here.
      const ids = await this.tenant.organizationIds();
      const found = await Promise.all(ids.map((id) => this.tenant.organization(id)));
      const branchCounts = await db.branch.groupBy({
        by: ['organizationId'],
        _count: { _all: true },
      });
      const organizations = found
        .sort((a, b) => a.name.localeCompare(b.name))
        .map((o) => ({
          ...o,
          branches: branchCounts.find((c) => c.organizationId === o.id)?._count._all ?? 0,
        }));
      const since = new Date(Date.now() - ONLINE_MINUTES * 60_000);
      const monthAgo = new Date(Date.now() - 30 * 86_400_000);
      const rows = await Promise.all(
        organizations.map(async (o) => {
          const enabled = o.enabledModules.includes('attendance');
          const date = parseDay(todayIn(o.timeZone))!;
          if (!enabled) {
            return {
              id: o.id,
              name: o.name,
              type: o.type,
              status: o.status,
              enabled,
              branches: o.branches,
            };
          }
          const [
            records,
            sectionsMarked,
            staffIn,
            devices,
            online,
            lastPunch,
            alerts,
            pendingLeave,
          ] = await Promise.all([
            db.attendanceRecord.groupBy({
              by: ['status'],
              where: { organizationId: o.id, date, period: 0, isCurrent: true },
              _count: { _all: true },
            }),
            db.attendanceRecord.findMany({
              where: { organizationId: o.id, date, period: 0, isCurrent: true },
              distinct: ['classId'],
              select: { classId: true },
            }),
            db.attendanceStaffRecord.count({
              where: {
                organizationId: o.id,
                date,
                isCurrent: true,
                status: { in: ['PRESENT', 'LATE', 'HALF_DAY'] },
              },
            }),
            db.attendanceDevice.count({ where: { organizationId: o.id, isActive: true } }),
            db.attendanceDevice.count({
              where: { organizationId: o.id, isActive: true, lastSeenAt: { gte: since } },
            }),
            db.attendancePunch.findFirst({
              where: { organizationId: o.id },
              orderBy: { receivedAt: 'desc' },
              select: { receivedAt: true },
            }),
            db.attendanceAlert.count({
              where: { organizationId: o.id, createdAt: { gte: monthAgo } },
            }),
            db.attendanceLeaveRequest.count({ where: { organizationId: o.id, status: 'PENDING' } }),
          ]);
          const counts = emptyCounts();
          for (const r of records) counts[r.status] = r._count._all;
          return {
            id: o.id,
            name: o.name,
            type: o.type,
            status: o.status,
            enabled,
            branches: o.branches,
            today: isoDay(date),
            studentsMarked: Object.values(counts).reduce((a, b) => a + b, 0),
            sectionsMarked: sectionsMarked.length,
            percentage: percentage(counts),
            staffPresent: staffIn,
            devices,
            devicesOnline: online,
            lastPunchAt: lastPunch?.receivedAt ?? null,
            alertsLast30Days: alerts,
            pendingLeave,
          };
        }),
      );
      const on = rows.filter((r) => r.enabled);
      return {
        organizations: rows,
        totals: {
          organizations: rows.length,
          withAttendance: on.length,
          studentsMarkedToday: on.reduce(
            (s, r) => s + ('studentsMarked' in r ? r.studentsMarked : 0),
            0,
          ),
          devices: on.reduce((s, r) => s + ('devices' in r ? r.devices : 0), 0),
          devicesOnline: on.reduce((s, r) => s + ('devicesOnline' in r ? r.devicesOnline : 0), 0),
        },
      };
    });
  }
}
