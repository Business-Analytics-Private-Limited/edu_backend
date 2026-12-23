/**
 * Evaluation facts other services need (ADR-0040). Internal only: the gateway never sends
 * requests here.
 *
 *   GET /internal/organizations/:id/chapters/:chapterId/usage   { examSubjects } covering it
 *
 * For the Portal service, which has checked that the login is linked to the student (only
 * LOCKED exams are shown, ADR-0037):
 *   GET /internal/organizations/:id/students/:studentId/exams                      the list
 *   GET /internal/organizations/:id/students/:studentId/exams/:examId              a result
 *   GET /internal/organizations/:id/students/:studentId/exams/:examId/report-card  the PDF
 *   GET /internal/organizations/:id/students/:studentId/exams/:examId/consolidated-report-card
 */
import { Controller, Get, Param, ParseUUIDPipe, Res, StreamableFile } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import type { Response } from 'express';
import { InternalOnly } from '@app/common/decorators/access.decorators';
import { PrismaService } from '../../prisma/prisma.service';
import { ReportCardsService } from './report-cards.service';

@ApiExcludeController()
@InternalOnly()
@Controller('internal/organizations/:id')
export class InternalEvaluationController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly reportCards: ReportCardsService,
  ) {}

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

  @Get('students/:studentId/exams')
  portalExams(
    @Param('id', ParseUUIDPipe) organizationId: string,
    @Param('studentId', ParseUUIDPipe) studentId: string,
  ) {
    return this.reportCards.portalExams(organizationId, studentId);
  }

  @Get('students/:studentId/exams/:examId')
  portalResult(
    @Param('id', ParseUUIDPipe) organizationId: string,
    @Param('studentId', ParseUUIDPipe) studentId: string,
    @Param('examId', ParseUUIDPipe) examId: string,
  ) {
    return this.reportCards.portalResult(organizationId, examId, studentId);
  }

  /** The PDF, with its file name in X-File-Name (the Portal sets the download headers). */
  @Get('students/:studentId/exams/:examId/report-card')
  async portalReportCard(
    @Param('id', ParseUUIDPipe) organizationId: string,
    @Param('studentId', ParseUUIDPipe) studentId: string,
    @Param('examId', ParseUUIDPipe) examId: string,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.send(res, await this.reportCards.forPortal(organizationId, examId, studentId));
  }

  /** The consolidated report card of an exam that has one (ADR-0043). */
  @Get('students/:studentId/exams/:examId/consolidated-report-card')
  async portalConsolidatedCard(
    @Param('id', ParseUUIDPipe) organizationId: string,
    @Param('studentId', ParseUUIDPipe) studentId: string,
    @Param('examId', ParseUUIDPipe) examId: string,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.send(
      res,
      await this.reportCards.forPortal(organizationId, examId, studentId, true),
    );
  }

  private send(res: Response, { pdf, fileName }: { pdf: Buffer; fileName: string }) {
    res.set({
      'Content-Type': 'application/pdf',
      'Content-Length': String(pdf.length),
      'X-File-Name': encodeURIComponent(fileName),
    });
    return new StreamableFile(pdf);
  }
}
