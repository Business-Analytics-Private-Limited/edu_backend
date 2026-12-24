/**
 * THE ATTENDANCE MODULE: registers, bulk marking, history, overview, reports and the
 * dashboard widgets (ADR-0021, ADR-0039). Works only when the Attendance module is switched on.
 * Every action is checked at the section's / student's branch (see the services).
 *
 *   GET  /api/v1/attendance/dashboard                              any staff user (widgets they may see)
 *   GET  /api/v1/attendance/roster?classId=&date=&period=          attendance.record.view
 *   POST /api/v1/attendance/markings                               attendance.record.mark (+ .correct / .unlock)
 *   POST /api/v1/attendance/markings/bulk                          attendance.record.mark
 *   GET  /api/v1/attendance/history?studentId=&date=&period=       attendance.record.view
 *   GET  /api/v1/attendance/daily-summary?branchId=&date=          attendance.record.view
 *   GET  /api/v1/attendance/section-report?classId=&from=&to=      attendance.report.view
 *   GET  /api/v1/attendance/reports/:kind?...&format=              attendance.report.view (+ .export)
 *   GET  /api/v1/students/:id/attendance?from=&to=                 attendance.record.view
 *   PUT  /api/v1/organization/attendance-settings                  attendance.policy.update (older screen)
 */
import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
  Res,
  StreamableFile,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import type { CurrentUser as CurrentUserType } from '@app/common/current-user';
import { OrganizationUser, RequirePermission } from '@app/common/decorators/access.decorators';
import { CurrentUser, OrganizationId } from '@app/common/decorators/current-user.decorator';
import { AttendanceService } from './attendance.service';
import { DashboardService } from './dashboard.service';
import {
  AttendanceSettingsDto,
  BulkMarkDto,
  DailySummaryQuery,
  HistoryQuery,
  MarkSectionDto,
  RangeQuery,
  RosterQuery,
  SectionReportQuery,
} from './dto/attendance.dto';
import { REPORT_KINDS, ReportKind, ReportQuery } from './dto/reports.dto';
import { exportTable, MIME } from './report-export';
import { ReportsService } from './reports.service';

@ApiTags('Attendance')
@ApiBearerAuth()
@Controller()
export class AttendanceController {
  constructor(
    private readonly attendance: AttendanceService,
    private readonly reports: ReportsService,
    private readonly dashboard: DashboardService,
  ) {}

  @Get('attendance/dashboard')
  @OrganizationUser()
  dashboardWidgets(@CurrentUser() user: CurrentUserType) {
    return this.dashboard.forUser(user);
  }

  @Get('attendance/roster')
  @RequirePermission('attendance.record.view')
  roster(
    @OrganizationId() organizationId: string,
    @Query() query: RosterQuery,
    @CurrentUser() user: CurrentUserType,
  ) {
    return this.attendance.roster(organizationId, query.classId, query.date, query.period, user);
  }

  @Post('attendance/markings')
  @RequirePermission('attendance.record.mark')
  @HttpCode(200)
  mark(
    @OrganizationId() organizationId: string,
    @Body() body: MarkSectionDto,
    @CurrentUser() user: CurrentUserType,
  ) {
    return this.attendance.mark(organizationId, body, user);
  }

  @Post('attendance/markings/bulk')
  @RequirePermission('attendance.record.mark')
  @HttpCode(200)
  bulkMark(
    @OrganizationId() organizationId: string,
    @Body() body: BulkMarkDto,
    @CurrentUser() user: CurrentUserType,
  ) {
    return this.attendance.bulkMark(organizationId, body, user);
  }

  @Get('attendance/history')
  @RequirePermission('attendance.record.view')
  history(
    @OrganizationId() organizationId: string,
    @Query() query: HistoryQuery,
    @CurrentUser() user: CurrentUserType,
  ) {
    return this.attendance.history(organizationId, query, user);
  }

  @Get('attendance/daily-summary')
  @RequirePermission('attendance.record.view')
  dailySummary(
    @OrganizationId() organizationId: string,
    @Query() query: DailySummaryQuery,
    @CurrentUser() user: CurrentUserType,
  ) {
    return this.attendance.dailySummary(organizationId, query, user);
  }

  @Post('attendance/bandh')
  @RequirePermission('attendance.record.mark')
  @HttpCode(200)
  markBandh(
    @OrganizationId() organizationId: string,
    @Body() body: { branchId: string; date: string; reason?: string },
    @CurrentUser() user: CurrentUserType,
  ) {
    if (!body?.branchId || !body?.date) {
      throw new BadRequestException('branchId and date are required');
    }
    return this.attendance.markBandhDay(
      organizationId,
      body.branchId,
      body.date,
      body.reason?.trim() || 'Bandh / Holiday',
      user,
    );
  }

  @Get('attendance/section-report')
  @RequirePermission('attendance.report.view')
  sectionReport(
    @OrganizationId() organizationId: string,
    @Query() query: SectionReportQuery,
    @CurrentUser() user: CurrentUserType,
  ) {
    return this.attendance.sectionReport(organizationId, query, user);
  }

  /** One of the six reports, as JSON for the screen or as a CSV / Excel / PDF download. */
  @Get('attendance/reports/:kind')
  @RequirePermission('attendance.report.view')
  async report(
    @OrganizationId() organizationId: string,
    @Param('kind') kind: string,
    @Query() query: ReportQuery,
    @CurrentUser() user: CurrentUserType,
    @Res({ passthrough: true }) res: Response,
  ) {
    if (!REPORT_KINDS.includes(kind as ReportKind)) {
      throw new BadRequestException(`Unknown report "${kind}" (${REPORT_KINDS.join(', ')})`);
    }
    const table = await this.reports.build(organizationId, kind as ReportKind, query, user);
    if (!query.format || query.format === 'json') return table;
    const file = await exportTable(table, query.format);
    res.set({
      'Content-Type': MIME[query.format],
      'Content-Length': String(file.length),
      'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(`${kind}.${query.format}`)}`,
      'Cache-Control': 'private, no-store',
    });
    return new StreamableFile(file);
  }

  @Get('students/:id/attendance')
  @RequirePermission('attendance.record.view')
  studentReport(
    @OrganizationId() organizationId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: RangeQuery,
    @CurrentUser() user: CurrentUserType,
  ) {
    return this.attendance.studentReport(organizationId, id, query, user);
  }

  @Put('organization/attendance-settings')
  @RequirePermission('attendance.policy.update')
  updateSettings(
    @OrganizationId() organizationId: string,
    @Body() body: AttendanceSettingsDto,
    @CurrentUser() user: CurrentUserType,
  ) {
    return this.attendance.updateSettings(organizationId, body, user);
  }
}
