/**
 * IMPORTING ATTENDANCE FROM A CSV FILE (ADR-0039), the same way students are imported
 * (ADR-0031): check first, then save the valid rows and keep an IMPORT RECORD (ATT-0001 ...)
 * with the excluded rows and why. The file itself is not kept; nothing is undone.
 *
 * Columns: admission_no, date, status (P / A / L / H / LV or the words), period (only where the
 * branch marks per period), remark.
 *
 * A row is excluded when: the student isn't found at the branch, the date isn't a date, is in
 * the future, isn't a working day or is locked (unless the user may unlock), the student wasn't
 * in a section that day, the status or period isn't valid, the same student / day / period
 * appears twice, or it would change an existing mark and the user may not correct past days.
 *
 * Needs attendance.record.import at the branch.
 */
import { AcademicClient } from '@app/common/clients/academic.client';
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import type { AttendanceStatus } from '@eduplatform/prisma-attendance';
import type { CurrentUser } from '@app/common/current-user';
import { assertCan, can, reachOf } from '@app/common/scope';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '@app/common/audit/audit.service';
import { assertBranchInUse, findBranch } from '@app/common/academic/places';
import { StudentsClient } from '@app/common/clients/students.client';
import { readStatus } from './attendance-rules';
import { AttendanceSettingsService } from './attendance-settings.service';
import { ImportAttendanceDto, ImportRunsQuery } from './dto/import.dto';
import { CurrentRecord, currentRecords, recomputeDays, saveMark } from './records';
import { daysBefore, parseDay, todayIn } from './working-days';

export const runCode = (n: number) => `ATT-${String(n).padStart(4, '0')}`;

/** "03/12/2026" or "2026-12-03" -> "2026-12-03", or null. */
export function readDay(value: string): string | null {
  const v = value.trim();
  const dmy = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(v);
  const iso = dmy ? `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}` : v;
  return parseDay(iso) ? iso : null;
}

interface GoodRow {
  row: number;
  studentId: string;
  studentName: string;
  date: Date;
  day: string;
  period: number;
  status: AttendanceStatus;
  remark: string | null;
  classId: string;
  academicYearId: string;
}

@Injectable()
export class AttendanceImportService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly settings: AttendanceSettingsService,
    private readonly students: StudentsClient,
    private readonly academic: AcademicClient,
  ) {}

  run(organizationId: string, dto: ImportAttendanceDto, actor: CurrentUser) {
    return this.prisma.forOrganization(
      organizationId,
      async (db) => {
        const branch = await findBranch(this.academic, organizationId, dto.branchId);
        const place = { branchId: branch.id };
        assertCan(actor, 'attendance.record.import', place);
        await assertBranchInUse(this.academic, organizationId, branch.id);
        const settings = await this.settings.effective(db, organizationId, branch.id);
        const today = todayIn(settings.timeZone);
        const lockedBefore = daysBefore(today, settings.lockDays);
        const mayUnlock = can(actor, 'attendance.record.unlock', place);
        const mayCorrect = can(actor, 'attendance.record.correct', place);
        const periods = (await this.settings.periodsOf(db, branch.id)).map((p) => p.number);

        const nos = [...new Set(dto.rows.map((r) => r.admissionNo.trim()).filter(Boolean))];
        const found = await this.students.byAdmissionNos(organizationId, nos);
        const byNo = new Map(found.map((s) => [s.admissionNo.toLowerCase(), s]));
        const days = dto.rows.map((r) => readDay(r.date)).filter((d): d is string => !!d);
        const sorted = [...new Set(days)].sort();
        const calendar = sorted.length
          ? await this.settings.calendar(
              db,
              organizationId,
              branch.id,
              parseDay(sorted[0])!,
              parseDay(sorted[sorted.length - 1])!,
            )
          : new Map();

        const good: GoodRow[] = [];
        const excluded: { row: number; admissionNo: string; date: string; problem: string }[] = [];
        const seen = new Set<string>();
        for (const [index, r] of dto.rows.entries()) {
          const row = index + 2; // row 1 is the header
          const fail = (problem: string) =>
            excluded.push({ row, admissionNo: r.admissionNo, date: r.date, problem });
          const student = byNo.get(r.admissionNo.trim().toLowerCase());
          if (!student || student.branchId !== branch.id) {
            fail('No student with this admission number at this branch');
            continue;
          }
          const day = readDay(r.date);
          if (!day) {
            fail('The date is not a date (use 2026-12-03 or 03/12/2026)');
            continue;
          }
          if (day > today) {
            fail('A future day');
            continue;
          }
          const info = calendar.get(day);
          if (info && !info.working) {
            fail(`Not a working day: ${info.reason}`);
            continue;
          }
          if (day < lockedBefore && !mayUnlock) {
            fail(`Locked: more than ${settings.lockDays} day(s) back`);
            continue;
          }
          const status = readStatus(r.status);
          if (!status) {
            fail('The status must be P, A, L, H or LV');
            continue;
          }
          const period = r.period?.trim() ? Number(r.period) : 0;
          if (settings.markingMode === 'PERIOD' && !periods.includes(period)) {
            fail(
              `Give a period (${periods.join(', ') || 'none set up'}): this branch marks per period`,
            );
            continue;
          }
          if (settings.markingMode === 'DAILY' && period !== 0) {
            fail('This branch marks the whole day: leave the period empty');
            continue;
          }
          const key = `${student.id}|${day}|${period}`;
          if (seen.has(key)) {
            fail('The same student, day and period appear twice in the file');
            continue;
          }
          seen.add(key);
          const date = parseDay(day)!;
          const placement = await this.students.placementOn(organizationId, student.id, date);
          if (!placement) {
            fail('The student was not in a section that day');
            continue;
          }
          good.push({
            row,
            studentId: student.id,
            studentName: student.fullName,
            date,
            day,
            period,
            status,
            remark: r.remark?.trim() || null,
            classId: placement.classId,
            academicYearId: placement.academicYearId,
          });
        }

        // Changing an existing mark of a past day is a correction.
        const valid: (GoodRow & { current: CurrentRecord | undefined })[] = [];
        for (const g of good) {
          const current = (await currentRecords(db, [g.studentId], g.date, g.period)).get(
            g.studentId,
          );
          const changes =
            current && (current.status !== g.status || (current.remark ?? '') !== (g.remark ?? ''));
          if (changes && g.day < today && !mayCorrect) {
            excluded.push({
              row: g.row,
              admissionNo: dto.rows[g.row - 2].admissionNo,
              date: g.day,
              problem: 'Already marked; changing a past day needs the right to correct',
            });
            continue;
          }
          valid.push({ ...g, current });
        }
        excluded.sort((a, b) => a.row - b.row);

        if (dto.dryRun) {
          return {
            dryRun: true,
            total: dto.rows.length,
            valid: valid.length,
            excluded,
            preview: valid.slice(0, 20).map((v) => ({
              row: v.row,
              student: v.studentName,
              date: v.day,
              period: v.period,
              status: v.status,
            })),
          };
        }
        if (valid.length === 0) throw new BadRequestException('No valid rows to import');

        const last = await db.attendanceImportRun.findFirst({
          where: { organizationId },
          orderBy: { number: 'desc' },
        });
        const number = (last?.number ?? 0) + 1;
        const code = runCode(number);
        let saved = 0;
        // Period-wise branches: each student's day is worked out again from the periods.
        const periodDays = new Map<
          string,
          { base: Parameters<typeof recomputeDays>[3]; ids: Set<string> }
        >();
        for (const v of valid) {
          const result = await saveMark(
            db,
            organizationId,
            actor,
            {
              studentId: v.studentId,
              classId: v.classId,
              academicYearId: v.academicYearId,
              branchId: branch.id,
              date: v.date,
              period: v.period,
              status: v.status,
              remark: v.remark,
              source: 'IMPORT',
            },
            v.current,
            `Imported (${code})`,
          );
          if (result !== 'same') saved++;
          if (v.period > 0) {
            const k = `${v.classId}|${v.day}`;
            const entry = periodDays.get(k) ?? {
              base: {
                classId: v.classId,
                academicYearId: v.academicYearId,
                branchId: branch.id,
                date: v.date,
              },
              ids: new Set<string>(),
            };
            entry.ids.add(v.studentId);
            periodDays.set(k, entry);
          }
        }
        for (const { base, ids } of periodDays.values()) {
          await recomputeDays(db, organizationId, actor, base, [...ids]);
        }
        const run = await db.attendanceImportRun.create({
          data: {
            organizationId,
            branchId: branch.id,
            number,
            fileName: dto.fileName,
            rowsTotal: dto.rows.length,
            rowsSaved: saved,
            excluded,
            createdBy: actor.id,
            createdByName: actor.name,
          },
        });
        await this.audit.log(db, actor, {
          action: 'import attendance',
          entity: 'attendance_import',
          entityId: run.id,
          branchId: branch.id,
          details: {
            code,
            fileName: dto.fileName,
            total: dto.rows.length,
            saved,
            excluded: excluded.length,
          },
        });
        return { dryRun: false, id: run.id, code, total: dto.rows.length, saved, excluded };
      },
      { timeoutMs: 120_000 },
    );
  }

  list(organizationId: string, query: ImportRunsQuery, actor: CurrentUser) {
    return this.prisma.forOrganization(organizationId, async (db) => {
      const reach = reachOf(actor, 'attendance.record.import');
      const runs = await db.attendanceImportRun.findMany({
        where: {
          organizationId,
          ...(reach.everywhere ? {} : { branchId: { in: reach.branchIds } }),
          ...(query.branchId ? { branchId: query.branchId } : {}),
        },
        orderBy: { number: 'desc' },
        take: 100,
      });
      return runs.map((r) => ({
        id: r.id,
        code: runCode(r.number),
        branchId: r.branchId,
        fileName: r.fileName,
        rowsTotal: r.rowsTotal,
        rowsSaved: r.rowsSaved,
        excludedCount: Array.isArray(r.excluded) ? r.excluded.length : 0,
        createdByName: r.createdByName,
        createdAt: r.createdAt,
      }));
    });
  }

  get(organizationId: string, id: string, actor: CurrentUser) {
    return this.prisma.forOrganization(organizationId, async (db) => {
      const run = await db.attendanceImportRun.findFirst({ where: { id, organizationId } });
      if (!run || !can(actor, 'attendance.record.import', { branchId: run.branchId })) {
        throw new NotFoundException('Import not found');
      }
      return { ...run, code: runCode(run.number) };
    });
  }
}
