/**
 * ACADEMIC LOOKUPS FOR OTHER MODULES (ADR-0039): sections and their labels, the academic year
 * of a day, the organization's weekly off days and holidays. Attendance reads the academic
 * structure and calendar only through these methods, so Academic can become its own service.
 *
 * Every method takes `db` from the caller's prisma.forOrganization(...).
 */
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import type { Db } from '../../prisma/prisma.service';
import { ClassTree } from './class-tree';
import { sectionLevel } from './presets';

@Injectable()
export class AcademicLookupService {
  /** The whole structure, for labels ("Junior › MPC › A"). */
  tree(db: Db, organizationId: string): Promise<ClassTree> {
    return ClassTree.load(db, organizationId);
  }

  /** A section (a class of the last level, at a branch); 404 / 400 otherwise. */
  async section(db: Db, organizationId: string, classId: string) {
    const section = await db.class.findFirst({ where: { id: classId, organizationId } });
    if (!section) throw new NotFoundException('Section not found');
    const organization = await db.organization.findUniqueOrThrow({
      where: { id: organizationId },
      select: { type: true },
    });
    if (section.level !== sectionLevel(organization.type) || !section.branchId) {
      throw new BadRequestException('Attendance is marked per section');
    }
    return { ...section, branchId: section.branchId };
  }

  /** The active sections of a branch (labels from the tree). */
  async sectionsOf(db: Db, organizationId: string, branchId: string) {
    const tree = await this.tree(db, organizationId);
    const organization = await db.organization.findUniqueOrThrow({
      where: { id: organizationId },
      select: { type: true },
    });
    const level = sectionLevel(organization.type);
    return tree.classes
      .filter((c) => c.branchId === branchId && c.isActive && c.level === level)
      .map((c) => ({ id: c.id, name: tree.label(c.id) }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }

  /** The academic year that covers a day, or null. */
  yearOn(db: Db, organizationId: string, date: Date) {
    return db.academicYear.findFirst({
      where: { organizationId, startsOn: { lte: date }, endsOn: { gte: date } },
      select: { id: true, name: true, status: true, startsOn: true, endsOn: true },
    });
  }

  /** The organization's weekly off days (Academic → Calendar), 0 = Sunday. */
  async weeklyOffDays(db: Db, organizationId: string): Promise<number[]> {
    const organization = await db.organization.findUniqueOrThrow({
      where: { id: organizationId },
      select: { weeklyOffDays: true },
    });
    return organization.weeklyOffDays;
  }

  /** Holidays of the organization and of a branch that touch a date range. */
  holidays(db: Db, organizationId: string, branchId: string, from: Date, to: Date) {
    return db.holiday.findMany({
      where: {
        organizationId,
        OR: [{ branchId: null }, { branchId }],
        startsOn: { lte: to },
        endsOn: { gte: from },
      },
      select: { name: true, startsOn: true, endsOn: true },
    });
  }
}
