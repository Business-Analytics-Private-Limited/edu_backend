/**
 * Evaluation facts other services need (ADR-0040). Internal only: the gateway never sends
 * requests here.
 *
 *   GET /internal/organizations/:id/chapters/:chapterId/usage   { examSubjects } covering it
 */
import { Controller, Get, Param, ParseUUIDPipe } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { InternalOnly } from '@app/common/decorators/access.decorators';
import { PrismaService } from '../../prisma/prisma.service';

@ApiExcludeController()
@InternalOnly()
@Controller('internal/organizations/:id')
export class InternalEvaluationController {
  constructor(private readonly prisma: PrismaService) {}

  /** Exams keep chapter ids as plain ids (ADR-0035): Academic asks before deleting a chapter. */
  @Get('chapters/:chapterId/usage')
  async chapterUsage(
    @Param('id', ParseUUIDPipe) organizationId: string,
    @Param('chapterId', ParseUUIDPipe) chapterId: string,
  ) {
    const examSubjects = await this.prisma.forOrganization(organizationId, (db) =>
      db.examSubject.count({ where: { organizationId, chapterIds: { has: chapterId } } }),
    );
    return { examSubjects };
  }
}
