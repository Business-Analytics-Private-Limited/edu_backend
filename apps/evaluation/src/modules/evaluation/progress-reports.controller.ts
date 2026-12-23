/**
 * Progress reports (ADR-0042), the +2 report card, and the marks report of chosen students.
 *
 *   GET  /api/v1/progress-reports/:studentId?from=&to=&examTypeIds=       evaluation.marks.view
 *   GET  /api/v1/progress-reports/:studentId/pdf?...                      evaluation.marks.view
 *   GET  /api/v1/progress-reports?sectionId=&academicYearId=&...          one PDF for a section
 *   POST /api/v1/marks-report   { studentIds, examTypeIds, from, to }     evaluation.marks.view
 */
import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Res,
} from '@nestjs/common';
import { ApiBearerAuth, ApiProduces, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import type { CurrentUser as CurrentUserType } from '@app/common/current-user';
import { RequirePermission } from '@app/common/decorators/access.decorators';
import { CurrentUser, OrganizationId } from '@app/common/decorators/current-user.decorator';
import {
  MarksReportDto,
  ProgressReportQuery,
  SectionProgressReportsQuery,
} from './dto/progress-reports.dto';
import { sendPdf } from './evaluation.controller';
import { ProgressReportsService } from './progress-reports.service';

@ApiTags('Evaluation: progress reports')
@ApiBearerAuth()
@Controller()
export class ProgressReportsController {
  constructor(private readonly reports: ProgressReportsService) {}

  @Get('progress-reports')
  @RequirePermission('evaluation.marks.view')
  @ApiProduces('application/pdf')
  async section(
    @OrganizationId() organizationId: string,
    @Query() query: SectionProgressReportsQuery,
    @CurrentUser() user: CurrentUserType,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { pdf, fileName } = await this.reports.sectionPdf(organizationId, query, user);
    return sendPdf(res, pdf, fileName);
  }

  @Get('progress-reports/:studentId')
  @RequirePermission('evaluation.marks.view')
  one(
    @OrganizationId() organizationId: string,
    @Param('studentId', ParseUUIDPipe) studentId: string,
    @Query() query: ProgressReportQuery,
    @CurrentUser() user: CurrentUserType,
  ) {
    return this.reports.one(organizationId, studentId, query, user);
  }

  @Get('progress-reports/:studentId/pdf')
  @RequirePermission('evaluation.marks.view')
  @ApiProduces('application/pdf')
  async onePdf(
    @OrganizationId() organizationId: string,
    @Param('studentId', ParseUUIDPipe) studentId: string,
    @Query() query: ProgressReportQuery,
    @CurrentUser() user: CurrentUserType,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { pdf, fileName } = await this.reports.onePdf(organizationId, studentId, query, user);
    return sendPdf(res, pdf, fileName);
  }

  @Post('marks-report')
  @RequirePermission('evaluation.marks.view')
  @HttpCode(200)
  marksReport(
    @OrganizationId() organizationId: string,
    @Body() body: MarksReportDto,
    @CurrentUser() user: CurrentUserType,
  ) {
    return this.reports.marksReport(organizationId, body, user);
  }
}
