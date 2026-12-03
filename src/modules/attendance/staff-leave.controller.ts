/**
 * STAFF ATTENDANCE AND LEAVE (ADR-0039).
 *
 *   GET  /api/v1/attendance/staff/me                       attendance.staff.self
 *   POST /api/v1/attendance/staff/check-in                 attendance.staff.self
 *   POST /api/v1/attendance/staff/check-out                attendance.staff.self
 *   GET  /api/v1/attendance/staff?branchId=&date=          attendance.staff.view
 *   POST /api/v1/attendance/staff/markings                 attendance.staff.mark
 *
 *   GET  /api/v1/attendance/leave-requests?status=&branchId=&mine=   any staff user (what they may see)
 *   POST /api/v1/attendance/leave-requests                 attendance.leave.request
 *   POST /api/v1/attendance/leave-requests/:id/approve     attendance.leave.approve
 *   POST /api/v1/attendance/leave-requests/:id/reject      attendance.leave.approve
 *   POST /api/v1/attendance/leave-requests/:id/cancel      whoever asked
 */
import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { CurrentUser as CurrentUserType } from '../../common/current-user';
import { OrganizationUser, RequirePermission } from '../../common/decorators/access.decorators';
import { CurrentUser, OrganizationId } from '../../common/decorators/current-user.decorator';
import { CreateLeaveDto, DecideLeaveDto, LeaveQuery } from './dto/leave.dto';
import { CheckInDto, MarkStaffDto, StaffDayQuery } from './dto/staff.dto';
import { LeaveService } from './leave.service';
import { assertAttendanceOn } from './module-on';
import { StaffAttendanceService } from './staff-attendance.service';

@ApiTags('Attendance: staff and leave')
@ApiBearerAuth()
@Controller('attendance')
export class StaffLeaveController {
  constructor(
    private readonly staff: StaffAttendanceService,
    private readonly leave: LeaveService,
  ) {}

  @Get('staff/me')
  @RequirePermission('attendance.staff.self')
  me(@CurrentUser() user: CurrentUserType) {
    return this.staff.me(user);
  }

  @Post('staff/check-in')
  @RequirePermission('attendance.staff.self')
  @HttpCode(200)
  checkIn(@Body() body: CheckInDto, @CurrentUser() user: CurrentUserType) {
    return this.staff.checkIn(user, body);
  }

  @Post('staff/check-out')
  @RequirePermission('attendance.staff.self')
  @HttpCode(200)
  checkOut(@CurrentUser() user: CurrentUserType) {
    return this.staff.checkOut(user);
  }

  @Get('staff')
  @RequirePermission('attendance.staff.view')
  day(
    @OrganizationId() organizationId: string,
    @Query() query: StaffDayQuery,
    @CurrentUser() user: CurrentUserType,
  ) {
    return this.staff.day(organizationId, query, user);
  }

  @Post('staff/markings')
  @RequirePermission('attendance.staff.mark')
  @HttpCode(200)
  markStaff(
    @OrganizationId() organizationId: string,
    @Body() body: MarkStaffDto,
    @CurrentUser() user: CurrentUserType,
  ) {
    return this.staff.mark(organizationId, body, user);
  }

  @Get('leave-requests')
  @OrganizationUser()
  listLeave(
    @OrganizationId() organizationId: string,
    @Query() query: LeaveQuery,
    @CurrentUser() user: CurrentUserType,
  ) {
    assertAttendanceOn(user);
    return this.leave.list(organizationId, query, user);
  }

  @Post('leave-requests')
  @RequirePermission('attendance.leave.request')
  requestLeave(
    @OrganizationId() organizationId: string,
    @Body() body: CreateLeaveDto,
    @CurrentUser() user: CurrentUserType,
  ) {
    return this.leave.create(organizationId, body, user);
  }

  @Post('leave-requests/:id/approve')
  @RequirePermission('attendance.leave.approve')
  @HttpCode(200)
  approve(
    @OrganizationId() organizationId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: DecideLeaveDto,
    @CurrentUser() user: CurrentUserType,
  ) {
    return this.leave.approve(organizationId, id, body, user);
  }

  @Post('leave-requests/:id/reject')
  @RequirePermission('attendance.leave.approve')
  @HttpCode(200)
  reject(
    @OrganizationId() organizationId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: DecideLeaveDto,
    @CurrentUser() user: CurrentUserType,
  ) {
    return this.leave.reject(organizationId, id, body, user);
  }

  @Post('leave-requests/:id/cancel')
  @OrganizationUser()
  @HttpCode(200)
  cancel(
    @OrganizationId() organizationId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: CurrentUserType,
  ) {
    assertAttendanceOn(user);
    return this.leave.cancel(organizationId, id, user);
  }
}
