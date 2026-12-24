import { Module } from '@nestjs/common';
import { AlertSender } from './alert-sender';
import { AlertsService } from './alerts.service';
import { AttendanceImportService } from './attendance-import.service';
import { AttendanceReader } from './attendance-reader.service';
import { AttendanceSettingsService } from './attendance-settings.service';
import { AttendanceController } from './attendance.controller';
import { AttendanceService } from './attendance.service';
import { DashboardService } from './dashboard.service';
import { DeviceApiController } from './device-api.controller';
import { DeviceLogsService } from './device-logs.service';
import { BiometricAdapterRegistry } from './adapters/biometric-adapter.registry';
import { JsonRestAdapter } from './adapters/json-rest.adapter';
import { SoapWebApiAdapter } from './adapters/soap-webapi.adapter';
import { DevicesController } from './devices.controller';
import { DevicesService } from './devices.service';
import { LeaveService } from './leave.service';
import { PunchesService } from './punches.service';
import { ReportsService } from './reports.service';
import { SetupController } from './setup.controller';
import { StaffAttendanceService } from './staff-attendance.service';
import { StaffLeaveController } from './staff-leave.controller';
import { SuperAdminAttendanceController } from './super-admin-attendance.controller';
import { InternalAttendanceController } from './internal-attendance.controller';

/**
 * The Attendance module (ADR-0021, ADR-0039): one self-contained module. It reads students,
 * the academic structure and staff only through the lookups those modules export, and other
 * modules read attendance only through AttendanceReader (and LeaveService for portal leave).
 */
@Module({
  controllers: [
    AttendanceController,
    SetupController,
    StaffLeaveController,
    DevicesController,
    DeviceApiController,
    SuperAdminAttendanceController,
    InternalAttendanceController,
  ],
  providers: [
    AttendanceService,
    AttendanceSettingsService,
    StaffAttendanceService,
    LeaveService,
    AttendanceImportService,
    DevicesService,
    DeviceLogsService,
    PunchesService,
    SoapWebApiAdapter,
    JsonRestAdapter,
    BiometricAdapterRegistry,
    AlertsService,
    AlertSender,
    ReportsService,
    DashboardService,
    AttendanceReader,
  ],
  exports: [AttendanceReader, LeaveService],
})
export class AttendanceModule {}
