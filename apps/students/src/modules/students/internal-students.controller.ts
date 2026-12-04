/**
 * Student facts other services need (ADR-0040). Internal only: the gateway never sends requests
 * here.
 *
 *   GET /internal/organizations/:id/guardians/:guardianId/student-ids   a parent's children
 *   GET /internal/organizations/:id/dashboard?branchIds=&wholeOrganization=
 *                                                                        current / outgoing
 *   GET /internal/organizations/:id/usage?branchId=&academicYearId=&classId=
 *                                    students and placements using an academic record (Academic
 *                                    asks before it deletes or closes one)
 *   GET /internal/organizations/:id/current-per-branch                  { branchId: count }
 */
import { Controller, Get, Param, ParseUUIDPipe, Query } from '@nestjs/common';
import { IsOptional, IsUUID } from 'class-validator';
import { ApiExcludeController } from '@nestjs/swagger';
import type { Prisma } from '@eduplatform/prisma-students';
import { InternalOnly } from '@app/common/decorators/access.decorators';
import { DashboardQuery } from '@app/common/dto/internal.dto';
import { PrismaService } from '../../prisma/prisma.service';

export class UsageQuery {
  @IsOptional()
  @IsUUID()
  branchId?: string;

  @IsOptional()
  @IsUUID()
  academicYearId?: string;

  @IsOptional()
  @IsUUID()
  classId?: string;
}

@ApiExcludeController()
@InternalOnly()
@Controller('internal/organizations/:id')
export class InternalStudentsController {
  constructor(private readonly prisma: PrismaService) {}

  @Get('guardians/:guardianId/student-ids')
  async guardianStudentIds(
    @Param('id', ParseUUIDPipe) organizationId: string,
    @Param('guardianId', ParseUUIDPipe) guardianId: string,
  ): Promise<string[]> {
    const links = await this.prisma.forOrganization(organizationId, (db) =>
      db.studentGuardian.findMany({
        where: { organizationId, guardianId },
        select: { studentId: true },
      }),
    );
    return links.map((link) => link.studentId);
  }

  @Get('dashboard')
  dashboard(@Param('id', ParseUUIDPipe) organizationId: string, @Query() query: DashboardQuery) {
    const where: Prisma.StudentWhereInput = query.wholeOrganization
      ? { organizationId }
      : { organizationId, branchId: { in: query.branchIds ?? [] } };
    return this.prisma.forOrganization(organizationId, async (db) => {
      const [current, outgoing] = await Promise.all([
        db.student.count({ where: { ...where, status: 'ACTIVE' } }),
        db.student.count({ where: { ...where, status: { not: 'ACTIVE' } } }),
      ]);
      return { current, outgoing };
    });
  }

  @Get('usage')
  usage(@Param('id', ParseUUIDPipe) organizationId: string, @Query() query: UsageQuery) {
    const students: Prisma.StudentWhereInput = {
      organizationId,
      ...(query.branchId && { branchId: query.branchId }),
    };
    const placements: Prisma.EnrolmentWhereInput | null =
      query.academicYearId || query.classId
        ? {
            organizationId,
            ...(query.academicYearId && { academicYearId: query.academicYearId }),
            ...(query.classId && { classId: query.classId }),
          }
        : null;
    return this.prisma.forOrganization(organizationId, async (db) => {
      const [all, current, enrolments] = await Promise.all([
        db.student.count({ where: students }),
        db.student.count({ where: { ...students, status: 'ACTIVE' } }),
        placements ? db.enrolment.count({ where: placements }) : 0,
      ]);
      return { students: all, currentStudents: current, enrolments };
    });
  }

  @Get('current-per-branch')
  async currentPerBranch(
    @Param('id', ParseUUIDPipe) organizationId: string,
  ): Promise<Record<string, number>> {
    const rows = await this.prisma.forOrganization(organizationId, (db) =>
      db.student.groupBy({
        by: ['branchId'],
        where: { organizationId, status: 'ACTIVE' },
        _count: { _all: true },
      }),
    );
    return Object.fromEntries(rows.map((r) => [r.branchId, r._count._all]));
  }
}
