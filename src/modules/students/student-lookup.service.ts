/**
 * STUDENT LOOKUPS FOR OTHER MODULES (ADR-0039). Attendance (and later other modules) read
 * students, their placements and their guardians only through these methods, never through
 * the students tables directly, so the Students module can become its own service (ADR-0024).
 *
 * Every method takes `db` from the caller's prisma.forOrganization(...), so it runs in the same
 * transaction and row security keeps other organizations out.
 */
import { Injectable } from '@nestjs/common';
import type { Db } from '../../prisma/prisma.service';

export interface PlacedStudent {
  studentId: string;
  fullName: string;
  admissionNo: string;
  rollNo: string | null;
}

/** Placements that cover a day: started on or before it, and not ended before it. */
export function coversDay(date: Date) {
  return {
    enrolledOn: { lte: date },
    OR: [{ endedOn: null }, { endedOn: { gte: date } }],
  };
}

/** Roll number order (numbers as numbers), then name. */
export function byRoll(a: PlacedStudent, b: PlacedStudent): number {
  return (
    (a.rollNo ?? '~').localeCompare(b.rollNo ?? '~', undefined, { numeric: true }) ||
    a.fullName.localeCompare(b.fullName)
  );
}

@Injectable()
export class StudentLookupService {
  /** The students placed in a section on a day (ADR-0030), in roll number order. */
  async placedIn(
    db: Db,
    classId: string,
    academicYearId: string,
    date: Date,
  ): Promise<PlacedStudent[]> {
    const enrolments = await db.enrolment.findMany({
      where: { classId, academicYearId, ...coversDay(date) },
      include: { student: { select: { id: true, fullName: true, admissionNo: true } } },
    });
    return enrolments
      .map((e) => ({
        studentId: e.student.id,
        fullName: e.student.fullName,
        admissionNo: e.student.admissionNo,
        rollNo: e.rollNo,
      }))
      .sort(byRoll);
  }

  /** How many students each section of a branch has on a day. */
  async countsBySection(db: Db, branchId: string, academicYearId: string, date: Date) {
    const rows = await db.enrolment.groupBy({
      by: ['classId'],
      where: { academicYearId, branchId, ...coversDay(date) },
      _count: { _all: true },
    });
    return new Map(rows.map((r) => [r.classId, r._count._all]));
  }

  /** How many students each section of some branches has on a day: [{ branchId, classId, count }]. */
  async countsAtBranches(db: Db, branchIds: string[], academicYearId: string, date: Date) {
    const rows = await db.enrolment.groupBy({
      by: ['branchId', 'classId'],
      where: { academicYearId, branchId: { in: branchIds }, ...coversDay(date) },
      _count: { _all: true },
    });
    return rows.map((r) => ({ branchId: r.branchId, classId: r.classId, count: r._count._all }));
  }

  /** Where a student was placed on a day: section, branch, year. null = not placed. */
  async placementOn(db: Db, studentId: string, date: Date) {
    const e = await db.enrolment.findFirst({
      where: { studentId, ...coversDay(date) },
      orderBy: { enrolledOn: 'desc' },
      select: { classId: true, branchId: true, academicYearId: true },
    });
    return e;
  }

  /** One student of the organization (any status), or null. */
  find(db: Db, organizationId: string, studentId: string) {
    return db.student.findFirst({
      where: { id: studentId, organizationId },
      select: { id: true, fullName: true, admissionNo: true, branchId: true, status: true },
    });
  }

  /** Students by id: name, admission number, branch. */
  many(db: Db, studentIds: string[]) {
    return db.student.findMany({
      where: { id: { in: studentIds } },
      select: { id: true, fullName: true, admissionNo: true, branchId: true },
    });
  }

  /** Students of a branch by admission number (for imports). */
  byAdmissionNos(db: Db, organizationId: string, admissionNos: string[]) {
    return db.student.findMany({
      where: { organizationId, admissionNo: { in: admissionNos } },
      select: { id: true, fullName: true, admissionNo: true, branchId: true, status: true },
    });
  }

  /** The latest roll number of each student in a section. */
  async rollNos(db: Db, classId: string, studentIds: string[]) {
    const rows = await db.enrolment.findMany({
      where: { classId, studentId: { in: studentIds } },
      orderBy: { enrolledOn: 'asc' },
      select: { studentId: true, rollNo: true },
    });
    return new Map(rows.map((r) => [r.studentId, r.rollNo]));
  }

  /** Current (ACTIVE) students of some branches, with their section today. */
  async activeAt(db: Db, organizationId: string, branchIds: string[] | null, date: Date) {
    const students = await db.student.findMany({
      where: {
        organizationId,
        status: 'ACTIVE',
        ...(branchIds ? { branchId: { in: branchIds } } : {}),
      },
      select: {
        id: true,
        fullName: true,
        admissionNo: true,
        branchId: true,
        enrolments: {
          where: coversDay(date),
          orderBy: { enrolledOn: 'desc' },
          take: 1,
          select: { classId: true, rollNo: true },
        },
      },
    });
    return students.map((s) => ({
      id: s.id,
      fullName: s.fullName,
      admissionNo: s.admissionNo,
      branchId: s.branchId,
      classId: s.enrolments[0]?.classId ?? null,
      rollNo: s.enrolments[0]?.rollNo ?? null,
    }));
  }

  /** Guardians' phone numbers and emails, primary first, for alerts. */
  async contactsOf(db: Db, studentIds: string[]) {
    const links = await db.studentGuardian.findMany({
      where: { studentId: { in: studentIds } },
      orderBy: { isPrimary: 'desc' },
      select: { studentId: true, guardian: { select: { phone: true, email: true } } },
    });
    const result = new Map<string, { phone: string | null; email: string | null }>();
    for (const l of links) {
      const known = result.get(l.studentId);
      result.set(l.studentId, {
        phone: known?.phone ?? l.guardian.phone,
        email: known?.email ?? l.guardian.email,
      });
    }
    return result;
  }
}
