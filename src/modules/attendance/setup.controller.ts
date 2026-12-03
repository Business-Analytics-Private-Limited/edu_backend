/**
 * ATTENDANCE SETUP (ADR-0039): settings of the organization and its branches, periods (bell
 * schedule), working-day exceptions and shifts. Readable by staff who work with attendance at
 * the place; changed with attendance.policy.update (settings) or attendance.calendar.update.
 *
 *   GET    /api/v1/attendance/settings?branchId=          (organization's when left out)
 *   PUT    /api/v1/attendance/settings                    attendance.policy.update
 *   GET    /api/v1/attendance/periods?branchId=
 *   POST   /api/v1/attendance/periods                     attendance.calendar.update
 *   PATCH  /api/v1/attendance/periods/:id                 attendance.calendar.update
 *   DELETE /api/v1/attendance/periods/:id                 attendance.calendar.update
 *   GET    /api/v1/attendance/calendar?branchId=&from=&to=
 *   PUT    /api/v1/attendance/working-days                attendance.calendar.update
 *   DELETE /api/v1/attendance/working-days/:id            attendance.calendar.update
 *   GET    /api/v1/attendance/shifts?branchId=
 *   POST   /api/v1/attendance/shifts                      attendance.calendar.update
 *   PATCH  /api/v1/attendance/shifts/:id                  attendance.calendar.update
 *   DELETE /api/v1/attendance/shifts/:id                  attendance.calendar.update
 */
import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { CurrentUser as CurrentUserType } from '../../common/current-user';
import { OrganizationUser, RequirePermission } from '../../common/decorators/access.decorators';
import { CurrentUser, OrganizationId } from '../../common/decorators/current-user.decorator';
import { AttendanceSettingsService } from './attendance-settings.service';
import {
  BranchQuery,
  CreatePeriodDto,
  CreateShiftDto,
  OptionalBranchQuery,
  PeriodDto,
  RangeOfBranchQuery,
  ShiftDto,
  UpdateAttendanceSettingsDto,
  WorkingDayDto,
} from './dto/setup.dto';
import { assertAttendanceOn } from './module-on';

@ApiTags('Attendance setup')
@ApiBearerAuth()
@Controller('attendance')
export class SetupController {
  constructor(private readonly settings: AttendanceSettingsService) {}

  @Get('settings')
  @OrganizationUser()
  getSettings(
    @OrganizationId() organizationId: string,
    @Query() query: OptionalBranchQuery,
    @CurrentUser() user: CurrentUserType,
  ) {
    assertAttendanceOn(user);
    return this.settings.get(organizationId, query.branchId, user);
  }

  @Put('settings')
  @RequirePermission('attendance.policy.update')
  updateSettings(
    @OrganizationId() organizationId: string,
    @Body() body: UpdateAttendanceSettingsDto,
    @CurrentUser() user: CurrentUserType,
  ) {
    return this.settings.update(organizationId, body, user);
  }

  @Get('periods')
  @OrganizationUser()
  periods(
    @OrganizationId() organizationId: string,
    @Query() query: BranchQuery,
    @CurrentUser() user: CurrentUserType,
  ) {
    assertAttendanceOn(user);
    return this.settings.periods(organizationId, query.branchId, user);
  }

  @Post('periods')
  @RequirePermission('attendance.calendar.update')
  createPeriod(
    @OrganizationId() organizationId: string,
    @Body() body: CreatePeriodDto,
    @CurrentUser() user: CurrentUserType,
  ) {
    return this.settings.createPeriod(organizationId, body, user);
  }

  @Patch('periods/:id')
  @RequirePermission('attendance.calendar.update')
  updatePeriod(
    @OrganizationId() organizationId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: PeriodDto,
    @CurrentUser() user: CurrentUserType,
  ) {
    return this.settings.updatePeriod(organizationId, id, body, user);
  }

  @Delete('periods/:id')
  @RequirePermission('attendance.calendar.update')
  deletePeriod(
    @OrganizationId() organizationId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: CurrentUserType,
  ) {
    return this.settings.deletePeriod(organizationId, id, user);
  }

  @Get('calendar')
  @OrganizationUser()
  calendar(
    @OrganizationId() organizationId: string,
    @Query() query: RangeOfBranchQuery,
    @CurrentUser() user: CurrentUserType,
  ) {
    assertAttendanceOn(user);
    return this.settings.calendarOf(organizationId, query.branchId, query.from, query.to, user);
  }

  @Put('working-days')
  @RequirePermission('attendance.calendar.update')
  setWorkingDay(
    @OrganizationId() organizationId: string,
    @Body() body: WorkingDayDto,
    @CurrentUser() user: CurrentUserType,
  ) {
    return this.settings.setWorkingDay(organizationId, body, user);
  }

  @Delete('working-days/:id')
  @RequirePermission('attendance.calendar.update')
  deleteWorkingDay(
    @OrganizationId() organizationId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: CurrentUserType,
  ) {
    return this.settings.deleteWorkingDay(organizationId, id, user);
  }

  @Get('shifts')
  @OrganizationUser()
  shifts(
    @OrganizationId() organizationId: string,
    @Query() query: BranchQuery,
    @CurrentUser() user: CurrentUserType,
  ) {
    assertAttendanceOn(user);
    return this.settings.shifts(organizationId, query.branchId, user);
  }

  @Post('shifts')
  @RequirePermission('attendance.calendar.update')
  createShift(
    @OrganizationId() organizationId: string,
    @Body() body: CreateShiftDto,
    @CurrentUser() user: CurrentUserType,
  ) {
    return this.settings.createShift(organizationId, body, user);
  }

  @Patch('shifts/:id')
  @RequirePermission('attendance.calendar.update')
  updateShift(
    @OrganizationId() organizationId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: ShiftDto,
    @CurrentUser() user: CurrentUserType,
  ) {
    return this.settings.updateShift(organizationId, id, body, user);
  }

  @Delete('shifts/:id')
  @RequirePermission('attendance.calendar.update')
  deleteShift(
    @OrganizationId() organizationId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: CurrentUserType,
  ) {
    return this.settings.deleteShift(organizationId, id, user);
  }
}
