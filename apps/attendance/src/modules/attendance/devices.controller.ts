/**
 * BIOMETRIC DEVICES, IMPORTS AND ALERTS (ADR-0039).
 *
 *   GET    /api/v1/attendance/devices?branchId=           attendance.device.view
 *   POST   /api/v1/attendance/devices                     attendance.device.create (answers the key once)
 *   PATCH  /api/v1/attendance/devices/:id                 attendance.device.update
 *   POST   /api/v1/attendance/devices/:id/new-key         attendance.device.update
 *   DELETE /api/v1/attendance/devices/:id                 attendance.device.delete
 *   GET    /api/v1/attendance/device-users?branchId=      attendance.device.view
 *   POST   /api/v1/attendance/device-users                attendance.device.update
 *   DELETE /api/v1/attendance/device-users/:id            attendance.device.update
 *   GET    /api/v1/attendance/punches?branchId=&state=    attendance.device.view
 *
 *   POST   /api/v1/attendance/imports                     attendance.record.import (dryRun = check)
 *   GET    /api/v1/attendance/imports?branchId=           attendance.record.import
 *   GET    /api/v1/attendance/imports/:id                 attendance.record.import
 *
 *   GET    /api/v1/attendance/alerts?branchId=            attendance.alert.view
 *   POST   /api/v1/attendance/alerts/run?branchId=        attendance.alert.update
 */
import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { CurrentUser as CurrentUserType } from '@app/common/current-user';
import { RequirePermission } from '@app/common/decorators/access.decorators';
import { CurrentUser, OrganizationId } from '@app/common/decorators/current-user.decorator';
import { AlertsService } from './alerts.service';
import { AttendanceImportService } from './attendance-import.service';
import { DevicesService } from './devices.service';
import {
  CreateDeviceDto,
  DeviceUserDto,
  PunchesQuery,
  UpdateDeviceDto,
} from './dto/devices.dto';
import { ImportAttendanceDto, ImportRunsQuery } from './dto/import.dto';
import { BranchQuery, OptionalBranchQuery } from './dto/setup.dto';

@ApiTags('Attendance: devices, imports, alerts')
@ApiBearerAuth()
@Controller('attendance')
export class DevicesController {
  constructor(
    private readonly devices: DevicesService,
    private readonly imports: AttendanceImportService,
    private readonly alerts: AlertsService,
  ) {}

  @Get('devices')
  @RequirePermission('attendance.device.view')
  list(
    @OrganizationId() organizationId: string,
    @Query() query: OptionalBranchQuery,
    @CurrentUser() user: CurrentUserType,
  ) {
    return this.devices.list(organizationId, query.branchId, user);
  }

  @Get('devices/logs-status')
  @RequirePermission('attendance.device.view')
  logsStatus(
    @OrganizationId() organizationId: string,
    @Query() query: BranchQuery,
    @CurrentUser() user: CurrentUserType,
  ) {
    return this.devices.logsStatus(organizationId, query.branchId, user);
  }

  @Post('devices')
  @RequirePermission('attendance.device.create')
  create(
    @OrganizationId() organizationId: string,
    @Body() body: CreateDeviceDto,
    @CurrentUser() user: CurrentUserType,
  ) {
    return this.devices.create(organizationId, body, user);
  }

  @Patch('devices/:id')
  @RequirePermission('attendance.device.update')
  update(
    @OrganizationId() organizationId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdateDeviceDto,
    @CurrentUser() user: CurrentUserType,
  ) {
    return this.devices.update(organizationId, id, body, user);
  }

  @Get('devices/:id/polls')
  @RequirePermission('attendance.device.view')
  polls(
    @OrganizationId() organizationId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: CurrentUserType,
  ) {
    return this.devices.polls(organizationId, id, user);
  }

  @Post('devices/:id/new-key')
  @RequirePermission('attendance.device.update')
  @HttpCode(200)
  newKey(
    @OrganizationId() organizationId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: CurrentUserType,
  ) {
    return this.devices.newKey(organizationId, id, user);
  }

  @Delete('devices/:id')
  @RequirePermission('attendance.device.delete')
  remove(
    @OrganizationId() organizationId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: CurrentUserType,
  ) {
    return this.devices.delete(organizationId, id, user);
  }

  @Get('device-users')
  @RequirePermission('attendance.device.view')
  users(
    @OrganizationId() organizationId: string,
    @Query() query: BranchQuery,
    @CurrentUser() user: CurrentUserType,
  ) {
    return this.devices.users(organizationId, query.branchId, user);
  }

  @Post('device-users')
  @RequirePermission('attendance.device.update')
  addUser(
    @OrganizationId() organizationId: string,
    @Body() body: DeviceUserDto,
    @CurrentUser() user: CurrentUserType,
  ) {
    return this.devices.addUser(organizationId, body, user);
  }

  @Delete('device-users/:id')
  @RequirePermission('attendance.device.update')
  removeUser(
    @OrganizationId() organizationId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: CurrentUserType,
  ) {
    return this.devices.removeUser(organizationId, id, user);
  }

  @Get('punches')
  @RequirePermission('attendance.device.view')
  punches(
    @OrganizationId() organizationId: string,
    @Query() query: PunchesQuery,
    @CurrentUser() user: CurrentUserType,
  ) {
    return this.devices.punchList(organizationId, query, user);
  }

  @Get('punches/archive-days')
  @RequirePermission('attendance.device.view')
  archivedPunchDays(
    @OrganizationId() organizationId: string,
    @Query() query: BranchQuery,
    @CurrentUser() user: CurrentUserType,
  ) {
    return this.devices.archivedPunchDays(organizationId, query.branchId, user);
  }

  @Post('imports')
  @RequirePermission('attendance.record.import')
  @HttpCode(200)
  importAttendance(
    @OrganizationId() organizationId: string,
    @Body() body: ImportAttendanceDto,
    @CurrentUser() user: CurrentUserType,
  ) {
    return this.imports.run(organizationId, body, user);
  }

  @Get('imports')
  @RequirePermission('attendance.record.import')
  importRuns(
    @OrganizationId() organizationId: string,
    @Query() query: ImportRunsQuery,
    @CurrentUser() user: CurrentUserType,
  ) {
    return this.imports.list(organizationId, query, user);
  }

  @Get('imports/:id')
  @RequirePermission('attendance.record.import')
  importRun(
    @OrganizationId() organizationId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: CurrentUserType,
  ) {
    return this.imports.get(organizationId, id, user);
  }

  @Get('alerts')
  @RequirePermission('attendance.alert.view')
  alertList(
    @OrganizationId() organizationId: string,
    @Query() query: OptionalBranchQuery,
    @CurrentUser() user: CurrentUserType,
  ) {
    return this.alerts.list(organizationId, query.branchId, user);
  }

  @Post('alerts/run')
  @RequirePermission('attendance.alert.update')
  @HttpCode(200)
  runAlerts(
    @OrganizationId() organizationId: string,
    @Query() query: OptionalBranchQuery,
    @CurrentUser() user: CurrentUserType,
  ) {
    return this.alerts.runNow(organizationId, query.branchId, user);
  }
}
