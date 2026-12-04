/**
 * Attendance facts other services need (ADR-0040). Internal only: the gateway never sends
 * requests here.
 *
 *   GET /internal/organizations/:id/students/:studentId/attendance-usage   { records }
 */
import { Controller, Get, Param, ParseUUIDPipe } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { InternalOnly } from '@app/common/decorators/access.decorators';
import { AttendanceReader } from './attendance-reader.service';

@ApiExcludeController()
@InternalOnly()
@Controller('internal/organizations/:id')
export class InternalAttendanceController {
  constructor(private readonly reader: AttendanceReader) {}

  @Get('students/:studentId/attendance-usage')
  studentUsage(
    @Param('id', ParseUUIDPipe) organizationId: string,
    @Param('studentId', ParseUUIDPipe) studentId: string,
  ) {
    return this.reader.studentRecordCount(organizationId, studentId);
  }
}
