/**
 * BIOMETRIC PUNCHES (ADR-0039): what devices send, and how punches become attendance.
 *
 * A device logs in with its key ("<device id>.<secret>", JSON protocol) or, for ZKTeco / eSSL
 * devices that push in the "iclock" format, with its registered serial number. Finding the
 * device is the only cross-organization lookup (like a user's login); everything after it runs
 * inside the device's own organization, at the device's own branch.
 *
 * Rules:
 *   - punches are kept exactly as sent; the same punch twice (devices resend after being offline)
 *     is stored once (unique device + user + time) and counted as a duplicate;
 *   - a punch from a device user nobody is mapped to waits as UNMAPPED until someone maps them;
 *   - offline punches arriving later count for their own day (the time the finger was read);
 *   - each person's day is worked out from ALL their punches of that day: first = in, last = out,
 *     status from the shift (statusFromPunches): Present, Late, Half day, early leave noted;
 *   - the result is merged with what is there (mergeWins): by default a person's mark wins, and
 *     approved leave is never overwritten by a device;
 *   - punches on a non-working day, a locked day, or for a student not in a section that day are
 *     kept as IGNORED with the reason.
 */
import { TenantClient } from '@app/common/clients/tenant.client';
import { Injectable, Logger, Optional, UnauthorizedException } from '@nestjs/common';
import { appendFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { AttendanceStatus } from '@eduplatform/prisma-attendance';
import type { AttendanceDevice, AttendanceDeviceUser } from '@eduplatform/prisma-attendance';
import { timingSafeEqual } from 'crypto';
import { Db, PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '@app/common/audit/audit.service';
import { StudentsClient } from '@app/common/clients/students.client';
import {
  atLocalTime,
  localDay,
  mergeWins,
  periodStatusFromPunches,
  statusFromPunches,
} from './attendance-rules';
import {
  AttendanceSettingsService,
  DEFAULTS,
  EffectiveSettings,
} from './attendance-settings.service';
import { DeviceLogsService } from './device-logs.service';
import { hashSecret } from './device-keys';
import { currentRecords, saveMark, saveStaffMark } from './records';
import { addDays, daysBefore, parseDay, todayIn } from './working-days';

/** Days of punches kept in the database when PUNCH_RETENTION_DAYS isn't set. */
export const DEFAULT_PUNCH_RETENTION_DAYS = 30;

export interface IncomingPunch {
  deviceUserId: string;
  punchedAt: Date;
}

export interface PunchSummary {
  received: number;
  duplicates: number;
  unmapped: number;
  ignored: number;
  processed: number;
}

@Injectable()
export class PunchesService {
  private readonly logger = new Logger(PunchesService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly settings: AttendanceSettingsService,
    private readonly students: StudentsClient,
    private readonly tenant: TenantClient,
    @Optional() private readonly deviceLogs?: DeviceLogsService,
  ) {}

  // --- Device login --------------------------------------------------------------------------------

  /** The device a JSON-protocol key belongs to; 401 for anything else. */
  async deviceByKey(key: string | undefined): Promise<AttendanceDevice> {
    const [id, secret] = (key ?? '').split('.');
    if (!id || !secret || !/^[0-9a-f-]{36}$/i.test(id))
      throw new UnauthorizedException('Unknown device key');
    const device = await this.prisma.forAllOrganizations((db) =>
      db.attendanceDevice.findUnique({ where: { id } }),
    );
    const given = Buffer.from(hashSecret(secret));
    const kept = Buffer.from(device?.keyHash ?? '0'.repeat(64));
    if (
      !device ||
      !timingSafeEqual(given, kept) ||
      !device.isActive ||
      device.protocol !== 'JSON'
    ) {
      throw new UnauthorizedException('Unknown device key');
    }
    return device;
  }

  /** An "iclock" device, by the serial number it sends (SN=...). */
  async deviceBySerial(serialNo: string | undefined): Promise<AttendanceDevice> {
    const device = serialNo
      ? await this.prisma.forAllOrganizations((db) =>
          db.attendanceDevice.findUnique({ where: { serialNo } }),
        )
      : null;
    if (!device || !device.isActive || device.protocol !== 'ICLOCK') {
      throw new UnauthorizedException('Unknown device');
    }
    return device;
  }

  /** The device was heard from (e.g. its "anything for me?" request). */
  seen(device: AttendanceDevice) {
    return this.prisma.forOrganization(device.organizationId, (db) =>
      db.attendanceDevice.update({ where: { id: device.id }, data: { lastSeenAt: new Date() } }),
    );
  }

  // --- Receiving punches ----------------------------------------------------------------------------

  /** An "iclock" device's ATTLOG upload (times in the organization's time zone). */
  async receiveIclock(device: AttendanceDevice, body: string): Promise<PunchSummary> {
    const { timeZone } = await this.tenant.organization(device.organizationId);
    const punches = readIclockLines(body, timeZone);
    if (punches.length === 0) {
      await this.seen(device);
      return { received: 0, duplicates: 0, unmapped: 0, ignored: 0, processed: 0 };
    }
    return this.receive(device, punches);
  }

  receive(device: AttendanceDevice, incoming: IncomingPunch[]): Promise<PunchSummary> {
    const organizationId = device.organizationId;
    return this.prisma.forOrganization(
      organizationId,
      async (db) => {
        await db.attendanceDevice.update({
          where: { id: device.id },
          data: { lastSeenAt: new Date() },
        });
        // Duplicates: in this batch, or already received.
        const unique = new Map<string, IncomingPunch>();
        for (const p of incoming) unique.set(`${p.deviceUserId}|${p.punchedAt.getTime()}`, p);
        const known = await db.attendancePunch.findMany({
          where: {
            deviceId: device.id,
            deviceUserId: { in: [...new Set(incoming.map((p) => p.deviceUserId))] },
            punchedAt: { in: [...unique.values()].map((p) => p.punchedAt) },
          },
          select: { deviceUserId: true, punchedAt: true },
        });
        for (const k of known) unique.delete(`${k.deviceUserId}|${k.punchedAt.getTime()}`);
        const fresh = [...unique.values()];

        const mappings = await db.attendanceDeviceUser.findMany({
          where: {
            branchId: device.branchId,
            deviceUserId: { in: fresh.map((p) => p.deviceUserId) },
          },
        });
        const mapped = new Map(mappings.map((m) => [m.deviceUserId, m]));

        // Auto-map unmapped deviceUserIds against Student.admissionNo when enabled on the device.
        if (device.autoMapByAdmissionNo) {
          const unmappedIds = [...new Set(fresh.map((p) => p.deviceUserId))].filter(
            (id) => !mapped.has(id),
          );
          if (unmappedIds.length > 0) {
            const matchedStudents =
              (await this.students.byAdmissionNos(organizationId, unmappedIds, true)) ?? [];
            const byAdm = new Map(
              matchedStudents
                .filter((s) => s.branchId === device.branchId)
                .map((s) => [s.admissionNo.toUpperCase(), s]),
            );
            for (const uid of unmappedIds) {
              const stu = byAdm.get(uid.toUpperCase());
              if (!stu) continue;
              const created = await db.attendanceDeviceUser.upsert({
                where: { branchId_deviceUserId: { branchId: device.branchId, deviceUserId: uid } },
                create: {
                  organizationId,
                  branchId: device.branchId,
                  deviceUserId: uid,
                  person: 'STUDENT',
                  studentId: stu.id,
                  personName: stu.fullName,
                },
                update: {},
              });
              mapped.set(uid, created);
            }
          }
        }
        await db.attendancePunch.createMany({
          data: fresh.map((p) => ({
            organizationId,
            branchId: device.branchId,
            deviceId: device.id,
            deviceUserId: p.deviceUserId,
            punchedAt: p.punchedAt,
            state: mapped.has(p.deviceUserId) ? ('PROCESSED' as const) : ('UNMAPPED' as const),
          })),
          skipDuplicates: true,
        });

        const settings = await this.settings.effective(db, organizationId, device.branchId);
        const days = new Map<string, { mapping: AttendanceDeviceUser; day: string }>();
        for (const p of fresh) {
          const mapping = mapped.get(p.deviceUserId);
          if (!mapping) continue;
          const day = localDay(p.punchedAt, settings.timeZone);
          days.set(`${p.deviceUserId}|${day}`, { mapping, day });
        }
        let ignored = 0;
        for (const { mapping, day } of days.values()) {
          if (!(await this.processDay(db, organizationId, mapping, day, settings))) ignored++;
        }
        const summary = {
          received: incoming.length,
          duplicates: incoming.length - fresh.length,
          unmapped: fresh.filter((p) => !mapped.has(p.deviceUserId)).length,
          ignored,
          processed: days.size - ignored,
        };
        if (fresh.length > 0) {
          this.deviceLogs?.markUpdated(device.branchId);
          await this.audit.log(
            db,
            { type: 'unknown', id: null, name: `Device: ${device.name}`, organizationId },
            {
              action: 'receive punches',
              entity: 'attendance_device',
              entityId: device.id,
              branchId: device.branchId,
              details: { ...summary },
            },
          );
        }
        return summary;
      },
      { timeoutMs: 60_000 },
    );
  }

  /**
   * Punches that waited for a mapping (UNMAPPED) become attendance. Called when a device user is
   * mapped (DevicesService.addUser, which logs). Returns how many punches were processed.
   */
  async processWaiting(db: Db, organizationId: string, branchId: string, deviceUserId: string) {
    const [waiting, mapping] = await Promise.all([
      db.attendancePunch.findMany({ where: { branchId, deviceUserId, state: 'UNMAPPED' } }),
      db.attendanceDeviceUser.findFirst({ where: { branchId, deviceUserId } }),
    ]);
    if (!waiting.length || !mapping) return 0;
    await db.attendancePunch.updateMany({
      where: { id: { in: waiting.map((p) => p.id) } },
      data: { state: 'PROCESSED' },
    });
    const settings = await this.settings.effective(db, organizationId, branchId);
    const days = new Set(waiting.map((p) => localDay(p.punchedAt, settings.timeZone)));
    for (const day of days) await this.processDay(db, organizationId, mapping, day, settings);
    this.deviceLogs?.markUpdated(branchId);
    return waiting.length;
  }

  /**
   * Works out one person's day from their punches at the branch and saves it (when the merge
   * rule lets the device win). false = the punches were ignored (with the reason on them).
   */
  private async processDay(
    db: Db,
    organizationId: string,
    mapping: AttendanceDeviceUser,
    day: string,
    settings: EffectiveSettings,
  ): Promise<boolean> {
    const start = atLocalTime(day, '00:00', settings.timeZone);
    const punches = await db.attendancePunch.findMany({
      where: {
        branchId: mapping.branchId,
        deviceUserId: mapping.deviceUserId,
        state: { not: 'UNMAPPED' },
        punchedAt: { gte: start, lt: addDays(start, 1) },
      },
      orderBy: { punchedAt: 'asc' },
    });
    const ignore = async (note: string) => {
      await db.attendancePunch.updateMany({
        where: { id: { in: punches.map((p) => p.id) } },
        data: { state: 'IGNORED', note },
      });
      return false;
    };
    const date = parseDay(day)!;
    const info = await this.settings.dayInfo(db, organizationId, mapping.branchId, date);
    const allowHolidayBio = Boolean(info.allowBiometric || settings.allowBiometricOnHoliday);
    if (!info.working && !allowHolidayBio) {
      return ignore(`Not a working day: ${info.reason}`);
    }
    if (day < daysBefore(todayIn(settings.timeZone), settings.lockDays)) {
      return ignore('The day is locked');
    }
    const device = { id: punches[0].deviceId, name: 'Biometric device' };
    const times = punches.map((p) => p.punchedAt);

    if (mapping.person === 'STUDENT') {
      const placement = await this.students.placementOn(organizationId, mapping.studentId!, date);
      if (!placement || placement.branchId !== mapping.branchId) {
        return ignore('The student was not in a section of this branch that day');
      }
      const shift = await this.settings.shiftFor(db, mapping.branchId, {
        person: 'STUDENT',
        classId: placement.classId,
      });
      const dupWin = settings.duplicateWindowMinutes ?? 0;
      const result = statusFromPunches(times, shift, settings.timeZone, dupWin)!;
      const current = (await currentRecords(db, [mapping.studentId!], date, 0)).get(
        mapping.studentId!,
      );
      if (mergeWins(current?.source ?? null, 'BIOMETRIC', settings.mergeRule)) {
        await saveMark(
          db,
          organizationId,
          device,
          {
            studentId: mapping.studentId!,
            classId: placement.classId,
            academicYearId: placement.academicYearId,
            branchId: placement.branchId,
            date,
            period: 0,
            status: !info.working ? 'PRESENT' : result.status,
            remark: !info.working ? (info.reason ?? 'Special class / Holiday') : result.note,
            source: 'BIOMETRIC',
            inTime: result.inTime,
            outTime: result.outTime,
          },
          current,
          'From the biometric device',
        );
      }
      // On a holiday/bandh with biometric enabled, mark unmarked classmates as HOLIDAY (not ABSENT).
      if (!info.working) {
        const classmates = await this.students.placedIn(
          organizationId,
          placement.classId,
          placement.academicYearId,
          date,
        );
        const existingMap = await currentRecords(
          db,
          classmates.map((c) => c.studentId),
          date,
          0,
        );
        for (const classmate of classmates) {
          if (classmate.studentId === mapping.studentId || existingMap.has(classmate.studentId))
            continue;
          await saveMark(
            db,
            organizationId,
            device,
            {
              studentId: classmate.studentId,
              classId: placement.classId,
              academicYearId: placement.academicYearId,
              branchId: placement.branchId,
              date,
              period: 0,
              status: 'HOLIDAY' as AttendanceStatus,
              remark: info.reason ?? 'Holiday',
              source: 'BIOMETRIC',
              inTime: null,
              outTime: null,
            },
            undefined,
            info.reason ?? 'Holiday',
          );
        }
      } else if (settings.markingMode === 'PERIOD') {
        const periods = await this.settings.periodsOf(db, mapping.branchId);
        for (const period of periods) {
          const periodResult = periodStatusFromPunches(times, period, settings.timeZone, dupWin);
          if (!periodResult) continue;
          const periodCurrent = (
            await currentRecords(db, [mapping.studentId!], date, period.number)
          ).get(mapping.studentId!);
          if (mergeWins(periodCurrent?.source ?? null, 'BIOMETRIC', settings.mergeRule)) {
            await saveMark(
              db,
              organizationId,
              device,
              {
                studentId: mapping.studentId!,
                classId: placement.classId,
                academicYearId: placement.academicYearId,
                branchId: placement.branchId,
                date,
                period: period.number,
                status: periodResult.status,
                remark: periodResult.note,
                source: 'BIOMETRIC',
                inTime: periodResult.inTime,
                outTime: periodResult.outTime,
              },
              periodCurrent,
              `From the biometric device (${period.name})`,
            );
          }
        }
      }
    } else {
      const shift = await this.settings.shiftFor(db, mapping.branchId, {
        person: 'STAFF',
        userId: mapping.userId,
      });
      const result = statusFromPunches(
        times,
        shift,
        settings.timeZone,
        settings.duplicateWindowMinutes ?? 0,
      )!;
      const current = await db.attendanceStaffRecord.findFirst({
        where: { userId: mapping.userId!, date, isCurrent: true },
      });
      if (mergeWins(current?.source ?? null, 'BIOMETRIC', settings.mergeRule)) {
        await saveStaffMark(
          db,
          organizationId,
          device,
          {
            userId: mapping.userId!,
            branchId: mapping.branchId,
            date,
            status: result.status,
            remark: result.note,
            source: 'BIOMETRIC',
            checkIn: result.inTime,
            checkOut: result.outTime,
          },
          'From the biometric device',
        );
      }
    }
    await db.attendancePunch.updateMany({
      where: { id: { in: punches.map((p) => p.id) } },
      data: { state: 'PROCESSED', note: null },
    });
    return true;
  }

  /**
   * Archives raw punches older than `cutoff` (default: PUNCH_RETENTION_DAYS back, 30 if not set) to
   * `<archiveRoot>/<organizationId>/<YYYY-MM-DD>.jsonl` on disk, then removes them from
   * `attendance_punches` so the database stays small while `attendance_records` remain intact.
   *
   * Two kinds of punches stay in the database, because attendance still needs them:
   *   - days that aren't locked yet: a late punch works the day out again from ALL its punches;
   *   - UNMAPPED punches: they become attendance when someone maps the device user.
   */
  async archivePastPunchesForOrg(
    organizationId: string,
    cutoff?: Date,
    archiveRoot = process.env.PUNCH_ARCHIVE_DIR || join(process.cwd(), 'storage', 'punches'),
  ): Promise<{ archived: number }> {
    const org = await this.tenant.organization(organizationId);
    const timeZone = org?.timeZone ?? 'Asia/Kolkata';
    const retentionDays = Number(process.env.PUNCH_RETENTION_DAYS) || DEFAULT_PUNCH_RETENTION_DAYS;

    return this.prisma.forOrganization(organizationId, async (db) => {
      const places = await db.attendanceSettings.findMany({ where: { organizationId } });
      const longestLock = Math.max(DEFAULTS.lockDays, ...places.map((p) => p.lockDays ?? 0));
      const keepDays = Math.max(retentionDays, longestLock);
      const before =
        cutoff ?? atLocalTime(daysBefore(todayIn(timeZone), keepDays), '00:00:00', timeZone);
      const oldPunches = await db.attendancePunch.findMany({
        where: { organizationId, punchedAt: { lt: before }, state: { not: 'UNMAPPED' } },
        orderBy: { punchedAt: 'asc' },
        take: 2000,
      });
      if (oldPunches.length === 0) return { archived: 0 };

      const byDay = new Map<string, string[]>();
      for (const p of oldPunches) {
        const day = localDay(p.punchedAt, timeZone);
        const list = byDay.get(day) ?? [];
        list.push(
          JSON.stringify({
            id: p.id,
            organizationId: p.organizationId,
            branchId: p.branchId,
            deviceId: p.deviceId,
            deviceUserId: p.deviceUserId,
            punchedAt: p.punchedAt.toISOString(),
            state: p.state,
            note: p.note,
            receivedAt: p.receivedAt.toISOString(),
          }),
        );
        byDay.set(day, list);
      }

      const orgDir = join(archiveRoot, organizationId);
      mkdirSync(orgDir, { recursive: true });
      for (const [day, lines] of byDay) {
        appendFileSync(join(orgDir, `${day}.jsonl`), `${lines.join('\n')}\n`, 'utf8');
      }

      await db.attendancePunch.deleteMany({
        where: { id: { in: oldPunches.map((p) => p.id) } },
      });
      for (const branchId of new Set(oldPunches.map((p) => p.branchId))) {
        this.deviceLogs?.markUpdated(branchId);
      }
      this.logger.log(
        `Archived ${oldPunches.length} past punches for org ${organizationId} to ${orgDir}`,
      );
      return { archived: oldPunches.length };
    });
  }

  /** Archives past-day raw punches across every organization with the Attendance module. */
  async archivePastPunchesEverywhere(): Promise<void> {
    try {
      const organizationIds = await this.tenant.organizationIds({ module: 'attendance' });
      for (const orgId of organizationIds) {
        let res = await this.archivePastPunchesForOrg(orgId);
        while (res.archived >= 2000) {
          res = await this.archivePastPunchesForOrg(orgId);
        }
      }
    } catch (error) {
      this.logger.error(`Punch archive failed: ${(error as Error).message}`);
    }
  }
}

/**
 * Reads the "ATTLOG" lines a ZKTeco / eSSL device pushes: "1042\t2026-12-03 09:02:11\t0\t1 ...".
 * Times are the device's wall clock, i.e. the organization's time zone.
 */
export function readIclockLines(body: string, timeZone: string): IncomingPunch[] {
  const punches: IncomingPunch[] = [];
  for (const line of body.split(/\r?\n/)) {
    const [pin, stamp] = line.split('\t');
    const match = /^(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2}:\d{2})$/.exec(stamp?.trim() ?? '');
    if (!pin?.trim() || !match || !/^[A-Za-z0-9_-]{1,30}$/.test(pin.trim())) continue;
    punches.push({
      deviceUserId: pin.trim(),
      punchedAt: atLocalTime(match[1], match[2], timeZone),
    });
  }
  return punches;
}
