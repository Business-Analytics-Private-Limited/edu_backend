/**
 * Attendance facts other services need (ADR-0040). Internal only: the gateway never sends
 * requests here.
 *
 *   GET  /internal/organizations/:id/students/:studentId/attendance-usage   { records }
 *   GET  /internal/organizations/:id/students/:studentId/attendance?from&to
 *                    a student's days, counts, leave requests and alerts (for the portal)
 *   POST /internal/organizations/:id/students/:studentId/leave-requests
 *                    a parent or student asks for leave (called for the portal login)
 */
import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import type { CurrentUser as CurrentUserType } from '@app/common/current-user';
import { InternalOnly } from '@app/common/decorators/access.decorators';
import { CurrentUser } from '@app/common/decorators/current-user.decorator';
import { PortalLeaveDto } from '@app/common/dto/portal-leave.dto';
import { PortalRangeQuery } from '@app/common/dto/portal-range.dto';
import { AttendanceReader } from './attendance-reader.service';
import { LeaveService } from './leave.service';

@ApiExcludeController()
@InternalOnly()
@Controller('internal/organizations/:id')
export class InternalAttendanceController {
  constructor(
    private readonly reader: AttendanceReader,
    private readonly leave: LeaveService,
  ) {}

  @Get('students/:studentId/attendance-usage')
  studentUsage(
    @Param('id', ParseUUIDPipe) organizationId: string,
    @Param('studentId', ParseUUIDPipe) studentId: string,
  ) {
    return this.reader.studentRecordCount(organizationId, studentId);
  }

  @Get('students/:studentId/attendance')
  forStudent(
    @Param('id', ParseUUIDPipe) organizationId: string,
    @Param('studentId', ParseUUIDPipe) studentId: string,
    @Query() query: PortalRangeQuery,
  ) {
    return this.reader.forStudent(organizationId, studentId, query.from, query.to);
  }

  @Post('students/:studentId/leave-requests')
  requestLeave(
    @Param('id', ParseUUIDPipe) organizationId: string,
    @Param('studentId', ParseUUIDPipe) studentId: string,
    @Body() body: PortalLeaveDto,
    @CurrentUser() user: CurrentUserType | undefined,
  ) {
    // Only for the portal login itself, linked to this student, in this organization.
    if (
      !user ||
      user.organizationId !== organizationId ||
      !user.studentIds.includes(studentId)
    ) {
      throw new ForbiddenException('Leave is requested by a parent or student login');
    }
    return this.leave.createForPortal(user, studentId, body);
  }
}
