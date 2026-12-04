/**
 * Student facts other services need (ADR-0040). Internal only: the gateway never sends requests
 * here.
 *
 *   GET /internal/organizations/:id/guardians/:guardianId/student-ids   a parent's children
 *   GET /internal/organizations/:id/dashboard?branchIds=&wholeOrganization=
 *                                                                        current / outgoing
 */
import { Controller, Get, Param, ParseUUIDPipe, Query } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import type { Prisma } from '@prisma/client';
import { InternalOnly } from '@app/common/decorators/access.decorators';
import { DashboardQuery } from '@app/common/dto/internal.dto';
import { PrismaService } from '../../prisma/prisma.service';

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
}
