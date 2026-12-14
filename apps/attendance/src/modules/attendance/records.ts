/**
 * WRITING ATTENDANCE RECORDS (ADR-0021, ADR-0039), shared by marking, bulk marking, imports,
 * approved leave and biometric punches, so every way in follows the same rule:
 *
 *   records are never overwritten. A change makes a new version (is_current) pointing to the
 *   old one (corrected_from_id), with a reason. One current record per student, day and period.
 *
 * The callers check permissions, working days and the lock, and write the audit entry.
 */
import type { AttendanceSource, AttendanceStatus } from '@eduplatform/prisma-attendance';
import type { Db } from '../../prisma/prisma.service';
import { dayFromPeriods } from './attendance-rules';

export interface Mark {
  studentId: string;
  classId: string;
  academicYearId: string;
  branchId: string;
  date: Date;
  period: number;
  status: AttendanceStatus;
  remark?: string | null;
  source: AttendanceSource;
  inTime?: Date | null;
  outTime?: Date | null;
}

export interface CurrentRecord {
  id: string;
  classId: string;
  status: AttendanceStatus;
  remark: string | null;
  source: AttendanceSource;
  inTime: Date | null;
  outTime: Date | null;
}

export type SaveResult = 'added' | 'changed' | 'same';

/** Saves one mark as the first record or a new version of `current`. */
export async function saveMark(
  db: Db,
  organizationId: string,
  by: { id: string; name: string },
  mark: Mark,
  current: CurrentRecord | null | undefined,
  reason: string | null,
): Promise<SaveResult> {
  const sameTime = (now: Date | null, next: Date | null | undefined) =>
    next === undefined || next === null || now?.getTime() === next.getTime();
  const same =
    current &&
    current.status === mark.status &&
    (current.remark ?? '') === (mark.remark ?? '') &&
    current.classId === mark.classId &&
    sameTime(current.inTime, mark.inTime) &&
    sameTime(current.outTime, mark.outTime);
  if (same) return 'same';
  const data = {
    organizationId,
    branchId: mark.branchId,
    classId: mark.classId,
    academicYearId: mark.academicYearId,
    studentId: mark.studentId,
    date: mark.date,
    period: mark.period,
    status: mark.status,
    remark: mark.remark ?? null,
    source: mark.source,
    inTime: mark.inTime ?? current?.inTime ?? null,
    outTime: mark.outTime ?? current?.outTime ?? null,
    markedBy: by.id,
    markedByName: by.name,
  };
  if (!current) {
    await db.attendanceRecord.create({ data });
    return 'added';
  }
  await db.attendanceRecord.update({ where: { id: current.id }, data: { isCurrent: false } });
  await db.attendanceRecord.create({
    data: { ...data, correctedFromId: current.id, correctionReason: reason },
  });
  return 'changed';
}

/** The current records of some students on a day and period, by student. */
export async function currentRecords(db: Db, studentIds: string[], date: Date, period: number) {
  const rows = await db.attendanceRecord.findMany({
    where: { studentId: { in: studentIds }, date, period, isCurrent: true },
  });
  return new Map(rows.map((r) => [r.studentId, r]));
}

/**
 * Period-wise marking: works out each student's day (period 0) from their period marks
 * (dayFromPeriods) and saves it when it changed. Returns how many days changed.
 */
export async function recomputeDays(
  db: Db,
  organizationId: string,
  by: { id: string; name: string },
  base: { classId: string; academicYearId: string; branchId: string; date: Date },
  studentIds: string[],
): Promise<number> {
  const [periods, days] = await Promise.all([
    db.attendanceRecord.findMany({
      where: { studentId: { in: studentIds }, date: base.date, period: { gt: 0 }, isCurrent: true },
      orderBy: { period: 'asc' },
    }),
    currentRecords(db, studentIds, base.date, 0),
  ]);
  let changed = 0;
  for (const studentId of studentIds) {
    const status = dayFromPeriods(
      periods.filter((p) => p.studentId === studentId).map((p) => p.status),
    );
    if (!status) continue;
    const current = days.get(studentId);
    if (current && current.status === status && current.classId === base.classId) continue;
    const result = await saveMark(
      db,
      organizationId,
      by,
      { ...base, studentId, period: 0, status, source: 'MANUAL', remark: current?.remark ?? null },
      current,
      'Worked out from the periods',
    );
    if (result !== 'same') changed++;
  }
  return changed;
}

/** Students with APPROVED leave covering a day. */
export async function onApprovedLeave(db: Db, studentIds: string[], date: Date) {
  const leave = await db.attendanceLeaveRequest.findMany({
    where: {
      person: 'STUDENT',
      status: 'APPROVED',
      studentId: { in: studentIds },
      fromDate: { lte: date },
      toDate: { gte: date },
    },
    select: { studentId: true, halfDay: true },
  });
  return new Map(leave.map((l) => [l.studentId!, l]));
}

export interface StaffMark {
  userId: string;
  branchId: string;
  date: Date;
  status: AttendanceStatus;
  remark?: string | null;
  source: AttendanceSource;
  checkIn?: Date | null;
  checkOut?: Date | null;
}

/** Saves a staff member's day as the first record or a new version of the current one. */
export async function saveStaffMark(
  db: Db,
  organizationId: string,
  by: { id: string; name: string },
  mark: StaffMark,
  reason: string | null,
): Promise<SaveResult> {
  const current = await db.attendanceStaffRecord.findFirst({
    where: { userId: mark.userId, date: mark.date, isCurrent: true },
  });
  const checkIn = mark.checkIn === undefined ? (current?.checkIn ?? null) : mark.checkIn;
  const checkOut = mark.checkOut === undefined ? (current?.checkOut ?? null) : mark.checkOut;
  if (
    current &&
    current.status === mark.status &&
    (current.remark ?? '') === (mark.remark ?? '') &&
    current.branchId === mark.branchId &&
    current.checkIn?.getTime() === checkIn?.getTime() &&
    current.checkOut?.getTime() === checkOut?.getTime()
  ) {
    return 'same';
  }
  const data = {
    organizationId,
    branchId: mark.branchId,
    userId: mark.userId,
    date: mark.date,
    status: mark.status,
    remark: mark.remark ?? null,
    source: mark.source,
    checkIn,
    checkOut,
    markedBy: by.id,
    markedByName: by.name,
  };
  if (!current) {
    await db.attendanceStaffRecord.create({ data });
    return 'added';
  }
  await db.attendanceStaffRecord.update({ where: { id: current.id }, data: { isCurrent: false } });
  await db.attendanceStaffRecord.create({
    data: { ...data, correctedFromId: current.id, correctionReason: reason },
  });
  return 'changed';
}
