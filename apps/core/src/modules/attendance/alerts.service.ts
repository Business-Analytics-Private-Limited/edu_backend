/**
 * LOW-ATTENDANCE ALERTS (ADR-0039). A student whose attendance over the last 30 days is under
 * the threshold (Settings, default 75 %) gets one alert per channel per calendar month (APP,
 * EMAIL, SMS as chosen in Settings), to the guardian's phone / email. Students need at least
 * MIN_DAYS marked days in those 30 days, so one early absence doesn't raise an alarm.
 *
 *   run now          attendance.alert.update at the branch (or everywhere)
 *   see sent alerts  attendance.alert.view at the branch
 *   every hour       when ATTENDANCE_ALERTS=on in .env, for every organization with the module
 *
 * Emits "attendance.low" for each new alert, for any module that wants to react.
 */
import {
  Injectable,
  Logger,
  NotFoundException,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import type { Prisma } from '@prisma/client';
import type { CurrentUser } from '@app/common/current-user';
import { assertCan, reachOf } from '@app/common/scope';
import { Db, PrismaService } from '../../prisma/prisma.service';
import { AuditActor, AuditService } from '@app/common/audit/audit.service';
import { StudentLookupService } from '../students/student-lookup.service';
import { AlertSender } from './alert-sender';
import { emptyCounts, percentage } from './attendance-rules';
import { AttendanceSettingsService } from './attendance-settings.service';
import { addDays, isoDay, parseDay, todayIn } from './working-days';

export const MIN_DAYS = 5;

@Injectable()
export class AlertsService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(AlertsService.name);
  private timer: NodeJS.Timeout | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly settings: AttendanceSettingsService,
    private readonly students: StudentLookupService,
    private readonly sender: AlertSender,
    private readonly events: EventEmitter2,
    private readonly config: ConfigService,
  ) {}

  onModuleInit() {
    if (this.config.get('ATTENDANCE_ALERTS') !== 'on') return;
    this.timer = setInterval(() => void this.runEverywhere(), 60 * 60_000);
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }

  /** Staff press "Send alerts now" for a branch (or every branch they reach). */
  runNow(organizationId: string, branchId: string | undefined, actor: CurrentUser) {
    assertCan(actor, 'attendance.alert.update', { branchId: branchId ?? null });
    return this.run(organizationId, branchId ?? null, actor);
  }

  list(organizationId: string, branchId: string | undefined, actor: CurrentUser) {
    return this.prisma.forOrganization(organizationId, async (db) => {
      const reach = reachOf(actor, 'attendance.alert.view');
      const where: Prisma.AttendanceAlertWhereInput = {
        organizationId,
        ...(reach.everywhere ? {} : { branchId: { in: reach.branchIds } }),
        ...(branchId ? { branchId } : {}),
      };
      const alerts = await db.attendanceAlert.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        take: 300,
      });
      return alerts.map((a) => ({
        ...a,
        month: isoDay(a.month).slice(0, 7),
        percentage: Number(a.percentage),
        // Phone numbers and emails are shown partly only.
        recipient: a.recipient ? mask(a.recipient) : null,
      }));
    });
  }

  /** The APP alerts of a student, for the portal. */
  forStudent(organizationId: string, studentId: string) {
    return this.prisma.forOrganization(organizationId, async (db) => {
      const alerts = await db.attendanceAlert.findMany({
        where: { organizationId, studentId, channel: 'APP' },
        orderBy: { createdAt: 'desc' },
        take: 12,
      });
      return alerts.map((a) => ({
        month: isoDay(a.month).slice(0, 7),
        percentage: Number(a.percentage),
        threshold: a.threshold,
        message: a.message,
        createdAt: a.createdAt,
      }));
    });
  }

  /** Every organization with the Attendance module (the hourly job). */
  private async runEverywhere() {
    try {
      const organizations = await this.prisma.forAllOrganizations((db) =>
        db.organizationModule.findMany({
          where: { enabled: true, module: { key: 'attendance' } },
          select: { organizationId: true },
        }),
      );
      for (const { organizationId } of organizations) {
        await this.run(organizationId, null, null);
      }
    } catch (error) {
      this.logger.error(`Attendance alerts failed: ${(error as Error).message}`);
    }
  }

  private run(organizationId: string, branchId: string | null, actor: CurrentUser | null) {
    return this.prisma.forOrganization(
      organizationId,
      async (db) => {
        const branches = await this.branchesFor(db, organizationId, branchId, actor);
        let sent = 0;
        const created: { studentId: string; percentage: number }[] = [];
        for (const branch of branches) {
          const settings = await this.settings.effective(db, organizationId, branch);
          const today = todayIn(settings.timeZone);
          const month = parseDay(`${today.slice(0, 8)}01`)!;
          const until = parseDay(today)!;
          const from = addDays(until, -29);
          const students = await this.students.activeAt(db, organizationId, [branch], until);
          const ids = students.map((s) => s.id);
          if (!ids.length) continue;
          const records = await db.attendanceRecord.groupBy({
            by: ['studentId', 'status'],
            where: {
              studentId: { in: ids },
              date: { gte: from, lte: until },
              period: 0,
              isCurrent: true,
            },
            _count: { _all: true },
          });
          const low = students
            .map((s) => {
              const counts = emptyCounts();
              for (const r of records.filter((r) => r.studentId === s.id))
                counts[r.status] = r._count._all;
              const days = Object.values(counts).reduce((a, b) => a + b, 0);
              return { student: s, pct: percentage(counts), days };
            })
            .filter((x) => x.days >= MIN_DAYS && x.pct !== null && x.pct < settings.threshold);
          if (!low.length) continue;
          const [contacts, existing] = await Promise.all([
            this.students.contactsOf(
              db,
              low.map((x) => x.student.id),
            ),
            db.attendanceAlert.findMany({
              where: { studentId: { in: low.map((x) => x.student.id) }, month },
              select: { studentId: true, channel: true },
            }),
          ]);
          for (const { student, pct } of low) {
            for (const channel of settings.alertChannels) {
              if (existing.some((e) => e.studentId === student.id && e.channel === channel))
                continue;
              const contact = contacts.get(student.id);
              const recipient =
                channel === 'SMS'
                  ? (contact?.phone ?? null)
                  : channel === 'EMAIL'
                    ? (contact?.email ?? null)
                    : null;
              const message = `${student.fullName}'s attendance over the last 30 days is ${pct}% (below ${settings.threshold}%). Please contact the school.`;
              const status = await this.sender.send(channel, recipient, message);
              await db.attendanceAlert.create({
                data: {
                  organizationId,
                  branchId: branch,
                  studentId: student.id,
                  studentName: student.fullName,
                  month,
                  percentage: pct!,
                  threshold: settings.threshold,
                  channel,
                  recipient,
                  message,
                  status,
                },
              });
              sent++;
              created.push({ studentId: student.id, percentage: pct! });
            }
          }
        }
        if (sent > 0) {
          const who: AuditActor = actor ?? {
            type: 'unknown',
            id: null,
            name: 'Attendance alerts (every hour)',
            organizationId,
          };
          await this.audit.log(db, who, {
            action: 'send alerts',
            entity: 'attendance_alert',
            branchId,
            organizationId,
            details: { alerts: sent, students: new Set(created.map((c) => c.studentId)).size },
          });
        }
        for (const c of created) this.events.emit('attendance.low', { organizationId, ...c });
        return { alerts: sent };
      },
      { timeoutMs: 120_000 },
    );
  }

  private async branchesFor(
    db: Db,
    organizationId: string,
    branchId: string | null,
    actor: CurrentUser | null,
  ): Promise<string[]> {
    if (branchId) {
      const branch = await db.branch.findFirst({ where: { id: branchId, organizationId } });
      if (!branch) throw new NotFoundException('Branch not found');
      return [branch.id];
    }
    const reach = actor ? reachOf(actor, 'attendance.alert.update') : { everywhere: true as const };
    const branches = await db.branch.findMany({
      where: {
        organizationId,
        status: 'ACTIVE',
        ...(reach.everywhere ? {} : { id: { in: reach.branchIds } }),
      },
      select: { id: true },
    });
    return branches.map((b) => b.id);
  }
}

/** "9876543210" -> "98******10"; "a.parent@mail.com" -> "a.******@mail.com". */
export function mask(value: string): string {
  if (value.includes('@')) {
    const [name, domain] = value.split('@');
    return `${name.slice(0, 2)}******@${domain}`;
  }
  return value.length > 4 ? `${value.slice(0, 2)}******${value.slice(-2)}` : '****';
}
