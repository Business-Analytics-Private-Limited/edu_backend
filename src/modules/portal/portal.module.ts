import { Module } from '@nestjs/common';
import { AttendanceModule } from '../attendance/attendance.module';
import { EvaluationModule } from '../evaluation/evaluation.module';
import { PortalAccessService } from './portal-access.service';
import { PortalController } from './portal.controller';
import { PortalService } from './portal.service';

/** The parent and student portal (ADR-0022): portal logins and what they may see. */
@Module({
  // Results and report cards of locked exams (ADR-0037).
  // Attendance through its reader and leave requests (ADR-0039).
  imports: [EvaluationModule, AttendanceModule],
  controllers: [PortalController],
  providers: [PortalService, PortalAccessService],
})
export class PortalModule {}
