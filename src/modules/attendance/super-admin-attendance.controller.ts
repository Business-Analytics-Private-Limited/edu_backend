/**
 * THE SUPER ADMIN'S ATTENDANCE OVERVIEW across organizations (ADR-0039): counts only, never
 * the names of students or staff.
 *
 *   GET /api/v1/super-admin/attendance/overview      super admin
 */
import { Controller, Get } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { SuperAdminOnly } from '../../common/decorators/access.decorators';
import { DashboardService } from './dashboard.service';

@ApiTags('Super admin')
@ApiBearerAuth()
@Controller('super-admin/attendance')
export class SuperAdminAttendanceController {
  constructor(private readonly dashboard: DashboardService) {}

  @Get('overview')
  @SuperAdminOnly()
  overview() {
    return this.dashboard.overview();
  }
}
