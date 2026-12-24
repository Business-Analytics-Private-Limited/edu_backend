/**
 * BIOMETRIC DEVICES (ADR-0039): registering a device to a branch, its secret key, mapping the
 * user numbers on the devices to students and staff, and the punches received.
 *
 *   attendance.device.view / create / update / delete      at the device's branch
 *
 * The key ("<device id>.<secret>") is shown ONCE when the device is added or given a new key;
 * only a hash of the secret is kept. A key only ever posts punches for its own device, branch
 * and organization (PunchesService).
 * Mapping a device user processes the punches that were waiting for it ("unmapped").
 */
import { AcademicClient } from '@app/common/clients/academic.client';
import { TenantClient } from '@app/common/clients/tenant.client';
import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleDestroy,
  OnModuleInit,
  Optional,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { CurrentUser } from '@app/common/current-user';
import { assertCan, can, reachOf } from '@app/common/scope';
import { Db, PrismaService } from '../../prisma/prisma.service';
import { AuditActor, AuditService } from '@app/common/audit/audit.service';
import { assertBranchInUse, findBranch } from '@app/common/academic/places';
import { StudentsClient } from '@app/common/clients/students.client';
import { IdentityClient } from '@app/common/clients/identity.client';
import { AttendanceDevice, Prisma } from '@eduplatform/prisma-attendance';
import { CreateDeviceDto, DeviceUserDto, PunchesQuery, UpdateDeviceDto } from './dto/devices.dto';
import { decryptDeviceSecret, encryptDeviceSecret, hashSecret, newSecret } from './device-keys';
import { atLocalTime, localDay } from './attendance-rules';
import { AttendanceSettingsService } from './attendance-settings.service';
import { BiometricAdapterRegistry } from './adapters/biometric-adapter.registry';
import { assertPublicUrl } from './adapters/device-request';
import { DeviceLogsService } from './device-logs.service';
import { PunchesService } from './punches.service';
import { addDays, parseDay, todayIn } from './working-days';

/** A device without its key hash or encrypted API password (never sent out). */
function withoutKey<T extends { keyHash: string; apiPasswordEnc?: string | null }>(
  device: T,
): Omit<T, 'keyHash' | 'apiPasswordEnc'> & { hasApiPassword: boolean } {
  const copy: Partial<T> = { ...device };
  const hasApiPassword = !!copy.apiPasswordEnc;
  delete copy.keyHash;
  delete copy.apiPasswordEnc;
  return { ...(copy as Omit<T, 'keyHash' | 'apiPasswordEnc'>), hasApiPassword };
}

/** A device counts as online when it was heard from in the last 30 minutes. */
export const ONLINE_MINUTES = 30;
/** Minimum seconds between automatic/cached pulls for a PULL device (avoids overloading slow device APIs). */
export const POLL_CACHE_MAX_AGE_SEC = 600;

@Injectable()
export class DevicesService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(DevicesService.name);
  private readonly syncInFlight = new Set<string>();
  private autoSyncTimer: NodeJS.Timeout | null = null;
  private archiveTimer: NodeJS.Timeout | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly students: StudentsClient,
    private readonly staff: IdentityClient,
    private readonly punches: PunchesService,
    private readonly academic: AcademicClient,
    private readonly adapters: BiometricAdapterRegistry,
    @Optional() private readonly config?: ConfigService,
    @Optional() private readonly tenant?: TenantClient,
    @Optional() private readonly deviceLogs?: DeviceLogsService,
    @Optional() private readonly settings?: AttendanceSettingsService,
  ) {}

  onModuleInit() {
    if (process.env.NODE_ENV === 'test' || process.env.JEST_WORKER_ID !== undefined) return;
    const mode = this.config?.get<string>('BIOMETRIC_AUTO_SYNC') ?? process.env.BIOMETRIC_AUTO_SYNC;
    if (mode === 'off') return;
    const secs = Number(
      this.config?.get<string>('BIOMETRIC_AUTO_SYNC_SECONDS') ??
        process.env.BIOMETRIC_AUTO_SYNC_SECONDS ??
        300,
    );
    const intervalMs = Math.max(30, Number.isFinite(secs) ? secs : 300) * 1000;
    this.autoSyncTimer = setInterval(() => void this.runAutoPullEverywhere(), intervalMs);
    this.logger.log(`Automatic PULL biometric sync enabled (every ${intervalMs / 1000}s)`);
    setTimeout(() => void this.punches.archivePastPunchesEverywhere(), 10_000);
    this.archiveTimer = setInterval(
      () => void this.punches.archivePastPunchesEverywhere(),
      60 * 60_000,
    );
  }

  onModuleDestroy() {
    if (this.autoSyncTimer) clearInterval(this.autoSyncTimer);
    if (this.archiveTimer) clearInterval(this.archiveTimer);
  }

  list(organizationId: string, branchId: string | undefined, actor: CurrentUser) {
    return this.prisma.forOrganization(organizationId, async (db) => {
      const reach = reachOf(actor, 'attendance.device.view');
      const devices = await db.attendanceDevice.findMany({
        where: {
          organizationId,
          ...(reach.everywhere ? {} : { branchId: { in: reach.branchIds } }),
          ...(branchId ? { branchId } : {}),
        },
        orderBy: { name: 'asc' },
      });
      const polls = devices.length
        ? await db.attendanceDevicePoll.findMany({
            where: { organizationId, deviceId: { in: devices.map((d) => d.id) } },
            orderBy: { polledAt: 'desc' },
            take: devices.length * 3,
          })
        : [];
      const lastPollByDevice = new Map<string, (typeof polls)[number]>();
      for (const p of polls) {
        if (!lastPollByDevice.has(p.deviceId)) lastPollByDevice.set(p.deviceId, p);
      }
      const since = new Date(Date.now() - ONLINE_MINUTES * 60_000);
      return devices.map((d) => ({
        ...withoutKey(d),
        online: !!d.lastSeenAt && d.lastSeenAt >= since,
        lastPoll: lastPollByDevice.get(d.id) ?? null,
      }));
    });
  }

  create(organizationId: string, dto: CreateDeviceDto, actor: CurrentUser) {
    return this.prisma.forOrganization(organizationId, async (db) => {
      await findBranch(this.academic, organizationId, dto.branchId);
      assertCan(actor, 'attendance.device.create', { branchId: dto.branchId });
      await assertBranchInUse(this.academic, organizationId, dto.branchId);
      const syncMode =
        dto.syncMode ??
        (dto.protocol === 'SOAP_XML' || dto.protocol === 'JSON_REST' ? 'PULL' : 'PUSH');
      if (syncMode === 'PULL' && !dto.pullUrl) {
        throw new BadRequestException('Pull URL is required for PULL biometric devices');
      }
      if (dto.pullUrl) assertPublicUrl(dto.pullUrl.trim());
      const secret = newSecret();
      const device = await db.attendanceDevice.create({
        data: {
          organizationId,
          branchId: dto.branchId,
          name: dto.name,
          serialNo: dto.serialNo,
          kind: dto.kind,
          syncMode,
          protocol: dto.protocol ?? (syncMode === 'PULL' ? 'SOAP_XML' : 'JSON'),
          keyHash: hashSecret(secret),
          pullUrl: dto.pullUrl?.trim() || null,
          apiUsername: dto.apiUsername?.trim() || null,
          apiPasswordEnc: dto.apiPassword ? encryptDeviceSecret(dto.apiPassword) : null,
          adapterConfig: dto.adapterConfig
            ? (dto.adapterConfig as Prisma.InputJsonValue)
            : undefined,
          autoMapByAdmissionNo: dto.autoMapByAdmissionNo ?? syncMode === 'PULL',
        },
      });
      await this.audit.log(db, actor, {
        action: 'create',
        entity: 'attendance_device',
        entityId: device.id,
        branchId: dto.branchId,
        details: {
          name: dto.name,
          serialNo: dto.serialNo,
          kind: dto.kind,
          syncMode,
          protocol: device.protocol,
        },
      });
      return { ...withoutKey(device), deviceKey: `${device.id}.${secret}` };
    });
  }

  update(organizationId: string, id: string, dto: UpdateDeviceDto, actor: CurrentUser) {
    return this.prisma.forOrganization(organizationId, async (db) => {
      const device = await this.find(db, organizationId, id, actor, 'attendance.device.update');
      const { apiPassword, adapterConfig, pullUrl, apiUsername, ...rest } = dto;
      if (pullUrl) assertPublicUrl(pullUrl.trim());
      const after = await db.attendanceDevice.update({
        where: { id },
        data: {
          ...rest,
          ...(pullUrl !== undefined ? { pullUrl: pullUrl?.trim() || null } : {}),
          ...(apiUsername !== undefined ? { apiUsername: apiUsername?.trim() || null } : {}),
          ...(apiPassword !== undefined
            ? { apiPasswordEnc: apiPassword ? encryptDeviceSecret(apiPassword) : null }
            : {}),
          ...(adapterConfig !== undefined
            ? {
                adapterConfig: adapterConfig
                  ? (adapterConfig as Prisma.InputJsonValue)
                  : Prisma.JsonNull,
              }
            : {}),
        },
      });
      await this.audit.log(db, actor, {
        action: 'update',
        entity: 'attendance_device',
        entityId: id,
        branchId: device.branchId,
        details: { ...rest },
      });
      return withoutKey(after);
    });
  }

  /** A new key; the old one stops working at once (e.g. a lost or replaced device). */
  newKey(organizationId: string, id: string, actor: CurrentUser) {
    return this.prisma.forOrganization(organizationId, async (db) => {
      const device = await this.find(db, organizationId, id, actor, 'attendance.device.update');
      const secret = newSecret();
      await db.attendanceDevice.update({ where: { id }, data: { keyHash: hashSecret(secret) } });
      await this.audit.log(db, actor, {
        action: 'new key',
        entity: 'attendance_device',
        entityId: id,
        branchId: device.branchId,
        details: { name: device.name },
      });
      return { id, deviceKey: `${id}.${secret}` };
    });
  }

  delete(organizationId: string, id: string, actor: CurrentUser) {
    return this.prisma.forOrganization(organizationId, async (db) => {
      const device = await this.find(db, organizationId, id, actor, 'attendance.device.delete');
      const punches = await db.attendancePunch.count({ where: { deviceId: id } });
      if (punches > 0) {
        throw new BadRequestException(
          'This device has sent punches; switch it off instead, so the history stays explainable',
        );
      }
      await db.attendanceDevice.delete({ where: { id } });
      await this.audit.log(db, actor, {
        action: 'delete',
        entity: 'attendance_device',
        entityId: id,
        branchId: device.branchId,
        details: { name: device.name, serialNo: device.serialNo },
      });
      return { deleted: true };
    });
  }

  // --- Device users ------------------------------------------------------------------------------

  users(organizationId: string, branchId: string, actor: CurrentUser) {
    return this.prisma.forOrganization(organizationId, async (db) => {
      await findBranch(this.academic, organizationId, branchId);
      if (!can(actor, 'attendance.device.view', { branchId })) {
        throw new NotFoundException('Branch not found');
      }
      return db.attendanceDeviceUser.findMany({
        where: { branchId },
        orderBy: { deviceUserId: 'asc' },
      });
    });
  }

  addUser(organizationId: string, dto: DeviceUserDto, actor: CurrentUser) {
    return this.prisma.forOrganization(
      organizationId,
      async (db) => {
        await findBranch(this.academic, organizationId, dto.branchId);
        assertCan(actor, 'attendance.device.update', { branchId: dto.branchId });
        let personName: string;
        if (dto.person === 'STUDENT') {
          const student = dto.studentId
            ? await this.students.find(organizationId, dto.studentId)
            : null;
          if (!student || student.branchId !== dto.branchId) {
            throw new BadRequestException('Choose a student of this branch');
          }
          personName = student.fullName;
        } else {
          const people = await this.staff.staffAtBranch(organizationId, dto.branchId);
          const person = people.find((p) => p.id === dto.userId);
          if (!person) throw new BadRequestException('Choose a staff member of this branch');
          personName = person.name;
        }
        const taken = await db.attendanceDeviceUser.findFirst({
          where: {
            branchId: dto.branchId,
            OR: [
              { deviceUserId: dto.deviceUserId },
              dto.person === 'STUDENT' ? { studentId: dto.studentId } : { userId: dto.userId },
            ],
          },
        });
        if (taken) {
          throw new BadRequestException(
            taken.deviceUserId === dto.deviceUserId
              ? `Device user ${dto.deviceUserId} is already ${taken.personName}`
              : `${personName} already has device user ${taken.deviceUserId}`,
          );
        }
        const mapping = await db.attendanceDeviceUser.create({
          data: {
            organizationId,
            branchId: dto.branchId,
            deviceUserId: dto.deviceUserId,
            person: dto.person,
            studentId: dto.person === 'STUDENT' ? dto.studentId! : null,
            userId: dto.person === 'STAFF' ? dto.userId! : null,
            personName,
          },
        });
        // Punches that came in before the mapping existed.
        const processed = await this.punches.processWaiting(
          db,
          organizationId,
          dto.branchId,
          dto.deviceUserId,
        );
        await this.audit.log(db, actor, {
          action: 'map device user',
          entity: 'attendance_device_user',
          entityId: mapping.id,
          branchId: dto.branchId,
          details: {
            deviceUserId: dto.deviceUserId,
            person: personName,
            punchesProcessed: processed,
          },
        });
        return { ...mapping, punchesProcessed: processed };
      },
      { timeoutMs: 30_000 },
    );
  }

  removeUser(organizationId: string, id: string, actor: CurrentUser) {
    return this.prisma.forOrganization(organizationId, async (db) => {
      const mapping = await db.attendanceDeviceUser.findFirst({ where: { id, organizationId } });
      if (!mapping) throw new NotFoundException('Device user not found');
      assertCan(actor, 'attendance.device.update', { branchId: mapping.branchId });
      await db.attendanceDeviceUser.delete({ where: { id } });
      await this.audit.log(db, actor, {
        action: 'unmap device user',
        entity: 'attendance_device_user',
        entityId: id,
        branchId: mapping.branchId,
        details: { deviceUserId: mapping.deviceUserId, person: mapping.personName },
      });
      return { deleted: true };
    });
  }

  /** Lightweight cached version check for a branch (zero DB hit on cache). */
  async logsStatus(organizationId: string, branchId: string, actor: CurrentUser) {
    if (!can(actor, 'attendance.device.view', { branchId })) {
      throw new NotFoundException('Branch not found');
    }
    return (
      this.deviceLogs?.getStatus(branchId) ?? {
        branchId,
        version: 0,
        lastUpdatedAt: new Date(0).toISOString(),
      }
    );
  }

  /**
   * Lists archived past dates (`YYYY-MM-DD`, newest first), the earliest selectable `minDate`,
   * and `lastWorkingDay` (yesterday, or the previous working day if yesterday was a holiday).
   */
  async archivedPunchDays(organizationId: string, branchId: string, actor: CurrentUser) {
    if (!can(actor, 'attendance.device.view', { branchId })) {
      throw new NotFoundException('Branch not found');
    }
    const days = this.deviceLogs?.listArchivedDays(organizationId) ?? [];
    const org = this.tenant ? await this.tenant.organization(organizationId) : null;
    const tz = org?.timeZone ?? 'Asia/Kolkata';
    const today = todayIn(tz);
    const todayDate = parseDay(today)!;

    let lastWorkingDay = addDays(todayDate, -1).toISOString().slice(0, 10);
    // The oldest punch still in the database: past days are there until they are archived.
    const oldest = await this.prisma.forOrganization(organizationId, (db) =>
      db.attendancePunch.findFirst({
        where: { organizationId, branchId },
        orderBy: { punchedAt: 'asc' },
        select: { punchedAt: true },
      }),
    );
    if (this.settings) {
      await this.prisma.forOrganization(organizationId, async (db) => {
        for (let offset = 1; offset <= 14; offset++) {
          const candidate = addDays(todayDate, -offset);
          const info = await this.settings!.dayInfo(db, organizationId, branchId, candidate);
          if (info.working) {
            lastWorkingDay = candidate.toISOString().slice(0, 10);
            break;
          }
        }
      });
    }

    const minDate = [
      lastWorkingDay,
      ...days.slice(-1),
      ...(oldest ? [localDay(oldest.punchedAt, tz)] : []),
    ].sort()[0];
    return { days, minDate, lastWorkingDay, today };
  }

  /** The latest punches of a branch (today from DB/cache, or a past day from archive/DB). */
  punchList(organizationId: string, query: PunchesQuery, actor: CurrentUser) {
    return this.prisma.forOrganization(organizationId, async (db) => {
      await findBranch(this.academic, organizationId, query.branchId);
      if (!can(actor, 'attendance.device.view', { branchId: query.branchId })) {
        throw new NotFoundException('Branch not found');
      }
      const cacheKey = `${query.date ?? 'TODAY'}|${query.state ?? ''}`;
      const load = async () => {
        const [devices, org] = await Promise.all([
          db.attendanceDevice.findMany({
            where: { branchId: query.branchId },
            select: { id: true, name: true },
          }),
          this.tenant ? this.tenant.organization(organizationId) : Promise.resolve(null),
        ]);
        const names = new Map(devices.map((d) => [d.id, d.name]));
        const tz = org?.timeZone ?? 'Asia/Kolkata';

        // A past day can be in both places: punches waiting for a mapping are never archived.
        const archived =
          query.date && this.deviceLogs
            ? this.deviceLogs.readArchivedDay(
                organizationId,
                query.branchId,
                query.date,
                names,
                query.state,
              )
            : [];

        const dayRange = query.date
          ? (() => {
              const start = atLocalTime(query.date, '00:00:00', tz);
              return { gte: start, lt: addDays(start, 1) };
            })()
          : undefined;

        const punches = await db.attendancePunch.findMany({
          where: {
            branchId: query.branchId,
            ...(query.state ? { state: query.state } : {}),
            ...(dayRange ? { punchedAt: dayRange } : {}),
          },
          orderBy: { punchedAt: 'desc' },
          take: 300,
        });
        const stored = punches.map((p) => ({ ...p, deviceName: names.get(p.deviceId) ?? null }));
        if (!archived.length) return stored;
        const time = (p: { punchedAt: Date | string }) => new Date(p.punchedAt).getTime();
        return [...stored, ...archived].sort((a, b) => time(b) - time(a));
      };
      return this.deviceLogs
        ? this.deviceLogs.getCachedPunches(query.branchId, cacheKey, load)
        : load();
    });
  }

  /** Background scheduler: automatically pulls all active PULL devices across organizations. */
  async runAutoPullEverywhere() {
    if (!this.tenant) return;
    try {
      const organizationIds = await this.tenant.organizationIds({ module: 'attendance' });
      for (const organizationId of organizationIds) {
        const devices = await this.prisma.forOrganization(organizationId, (db) =>
          db.attendanceDevice.findMany({
            where: {
              organizationId,
              syncMode: 'PULL',
              isActive: true,
              pullUrl: { not: null },
            },
          }),
        );
        if (!devices.length) continue;
        const actor: AuditActor = {
          type: 'unknown',
          id: null,
          name: 'Biometric auto-sync',
          organizationId,
        };
        await Promise.allSettled(
          devices.map((device) =>
            this.executePull(organizationId, device, { force: false }, actor, true),
          ),
        );
      }
    } catch (error) {
      this.logger.error(`Automatic PULL sync failed: ${(error as Error).message}`);
    }
  }

  private async executePull(
    organizationId: string,
    device: AttendanceDevice,
    dto: { fromDate?: string; toDate?: string; force?: boolean },
    actor: AuditActor,
    isAuto = false,
  ) {
    if (device.syncMode !== 'PULL' || !device.pullUrl) {
      throw new BadRequestException('This device is not configured for PULL synchronization');
    }
    if (!device.isActive) {
      throw new BadRequestException('Device is inactive');
    }
    if (this.syncInFlight.has(device.id)) {
      return { deviceId: device.id, cached: true, message: 'Sync already in progress' };
    }

    const today = new Date().toISOString().slice(0, 10);
    const fromDate = dto.fromDate ?? today;
    const toDate = dto.toDate ?? today;

    if (!dto.force && fromDate === today && toDate === today) {
      const loadLatest = () =>
        this.prisma.forOrganization(organizationId, (db) =>
          db.attendanceDevicePoll.findFirst({
            where: { organizationId, deviceId: device.id },
            orderBy: { polledAt: 'desc' },
            select: { ok: true, message: true, punchCount: true, polledAt: true },
          }),
        );
      const cached = this.deviceLogs
        ? await this.deviceLogs.getLatestPoll(device.id, POLL_CACHE_MAX_AGE_SEC, loadLatest)
        : await loadLatest().then((latest) =>
            latest && Date.now() - latest.polledAt.getTime() < POLL_CACHE_MAX_AGE_SEC * 1000
              ? latest
              : null,
          );
      if (cached) {
        return {
          deviceId: device.id,
          cached: true,
          ok: cached.ok,
          message: cached.message,
          punchCount: cached.punchCount,
          polledAt: cached.polledAt,
        };
      }
    }

    this.syncInFlight.add(device.id);
    try {
      const adapter = this.adapters.get(device.protocol);
      const pull = await adapter.pullLogs(
        {
          id: device.id,
          serialNo: device.serialNo,
          protocol: device.protocol,
          pullUrl: device.pullUrl,
          apiUsername: device.apiUsername,
          apiPassword: decryptDeviceSecret(device.apiPasswordEnc),
          adapterConfig: (device.adapterConfig as Record<string, unknown> | null) ?? null,
        },
        fromDate,
        toDate,
      );

      let summary = { received: 0, duplicates: 0, unmapped: 0, ignored: 0, processed: 0 };
      if (pull.ok && pull.punches.length > 0) {
        summary = await this.punches.receive(device, pull.punches);
      } else if (pull.ok) {
        await this.punches.seen(device);
      }

      const lastPunchAt =
        pull.punches.length > 0
          ? new Date(Math.max(...pull.punches.map((p) => p.punchedAt.getTime())))
          : null;

      await this.prisma.forOrganization(organizationId, async (db) => {
        if (isAuto && pull.punches.length === 0) {
          const latest = await db.attendanceDevicePoll.findFirst({
            where: { organizationId, deviceId: device.id },
            orderBy: { polledAt: 'desc' },
            select: { id: true, ok: true, message: true },
          });
          if (latest && latest.ok === pull.ok && latest.message === pull.message) {
            await db.attendanceDevicePoll.update({
              where: { id: latest.id },
              data: {
                polledAt: new Date(),
                durationMs: pull.durationMs,
                httpStatus: pull.httpStatus,
              },
            });
            return;
          }
        }
        await db.attendanceDevicePoll.create({
          data: {
            organizationId,
            branchId: device.branchId,
            deviceId: device.id,
            ok: pull.ok,
            httpStatus: pull.httpStatus,
            durationMs: pull.durationMs,
            message: pull.message,
            punchCount: pull.punches.length,
            lastPunchAt,
          },
        });
        await this.audit.log(db, actor, {
          action: 'sync',
          entity: 'attendance_device',
          entityId: device.id,
          branchId: device.branchId,
          details: {
            fromDate,
            toDate,
            ok: pull.ok,
            fetched: pull.punches.length,
            ...summary,
          },
        });
      });

      this.deviceLogs?.recordPoll(device.id, device.branchId, {
        ok: pull.ok,
        message: pull.message,
        punchCount: pull.punches.length,
        polledAt: new Date(),
      });

      return {
        deviceId: device.id,
        cached: false,
        ok: pull.ok,
        httpStatus: pull.httpStatus,
        durationMs: pull.durationMs,
        message: pull.message,
        fetched: pull.punches.length,
        ...summary,
      };
    } finally {
      this.syncInFlight.delete(device.id);
    }
  }

  /** Recent poll attempts for one device (health & latency history). */
  polls(organizationId: string, id: string, actor: CurrentUser) {
    return this.prisma.forOrganization(organizationId, async (db) => {
      await this.find(db, organizationId, id, actor, 'attendance.device.view');
      return db.attendanceDevicePoll.findMany({
        where: { organizationId, deviceId: id },
        orderBy: { polledAt: 'desc' },
        take: 30,
      });
    });
  }

  // --- Helpers -------------------------------------------------------------------------------------

  private async find(
    db: Db,
    organizationId: string,
    id: string,
    actor: CurrentUser,
    permission: string,
  ) {
    const device = await db.attendanceDevice.findFirst({ where: { id, organizationId } });
    if (!device || !can(actor, 'attendance.device.view', { branchId: device.branchId })) {
      throw new NotFoundException('Device not found');
    }
    assertCan(actor, permission, { branchId: device.branchId });
    return device;
  }
}
