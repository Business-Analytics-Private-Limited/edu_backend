/**
 * THE PARENT AND STUDENT PORTAL (ADR-0022).
 *
 * For parents and students (@PortalUser: only portal logins, only with the portal module):
 *   GET    /api/v1/portal/me
 *   GET    /api/v1/portal/students/:id
 *   GET    /api/v1/portal/students/:id/attendance?from=&to=     (with leave requests and alerts)
 *   POST   /api/v1/portal/students/:id/leave-requests            ask for leave (ADR-0039)
 *   GET    /api/v1/portal/students/:id/exams                         (locked exams, ADR-0037)
 *   GET    /api/v1/portal/students/:id/exams/:examId
 *   GET    /api/v1/portal/students/:id/exams/:examId/report-card     (PDF)
 *   GET    /api/v1/portal/students/:id/exams/:examId/consolidated-report-card   (PDF, ADR-0043)
 *
 * Staff give and remove portal logins on a student's page: Students service
 * (portal-access.controller.ts).
 */
import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Res,
  StreamableFile,
} from '@nestjs/common';
import { ApiBearerAuth, ApiProduces, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import type { CurrentUser as CurrentUserType } from '@app/common/current-user';
import { PortalUser } from '@app/common/decorators/access.decorators';
import { CurrentUser } from '@app/common/decorators/current-user.decorator';
import { PortalLeaveDto } from '@app/common/dto/portal-leave.dto';
import { PortalRangeQuery } from '@app/common/dto/portal-range.dto';
import { PortalService } from './portal.service';

@ApiTags('Portal')
@ApiBearerAuth()
@Controller()
export class PortalController {
  constructor(private readonly portal: PortalService) {}

  // --- For parents and students ------------------------------------------------------------------

  @Get('portal/me')
  @PortalUser()
  me(@CurrentUser() user: CurrentUserType) {
    return this.portal.me(user);
  }

  @Get('portal/students/:id')
  @PortalUser()
  student(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: CurrentUserType) {
    return this.portal.student(user, id);
  }

  @Get('portal/students/:id/attendance')
  @PortalUser()
  attendance(
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: PortalRangeQuery,
    @CurrentUser() user: CurrentUserType,
  ) {
    return this.portal.attendance(user, id, query);
  }

  @Post('portal/students/:id/leave-requests')
  @PortalUser()
  requestLeave(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: PortalLeaveDto,
    @CurrentUser() user: CurrentUserType,
  ) {
    return this.portal.requestLeave(user, id, body);
  }

  @Get('portal/students/:id/exams')
  @PortalUser()
  exams(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: CurrentUserType) {
    return this.portal.exams(user, id);
  }

  @Get('portal/students/:id/exams/:examId')
  @PortalUser()
  examResult(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('examId', ParseUUIDPipe) examId: string,
    @CurrentUser() user: CurrentUserType,
  ) {
    return this.portal.examResult(user, id, examId);
  }

  @Get('portal/students/:id/exams/:examId/report-card')
  @PortalUser()
  @ApiProduces('application/pdf')
  async reportCard(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('examId', ParseUUIDPipe) examId: string,
    @CurrentUser() user: CurrentUserType,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.sendPdf(res, await this.portal.reportCard(user, id, examId));
  }

  @Get('portal/students/:id/exams/:examId/consolidated-report-card')
  @PortalUser()
  @ApiProduces('application/pdf')
  async consolidatedReportCard(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('examId', ParseUUIDPipe) examId: string,
    @CurrentUser() user: CurrentUserType,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.sendPdf(res, await this.portal.reportCard(user, id, examId, true));
  }

  private sendPdf(res: Response, { pdf, fileName }: { pdf: Buffer; fileName: string }) {
    res.set({
      'Content-Type': 'application/pdf',
      'Content-Length': String(pdf.length),
      'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(fileName)}`,
      'Cache-Control': 'private, no-store',
    });
    return new StreamableFile(pdf);
  }
}
