import { Module } from '@nestjs/common';
import { AttendanceModule } from '../attendance/attendance.module';
import { EvaluationModule } from '../evaluation/evaluation.module';
import { PortalController } from './portal.controller';
import { PortalService } from './portal.service';

/** The parent and student portal (ADR-0022): what parents and students may see. */
@Module({
  // Results and report cards of locked exams (ADR-0037).
  // Attendance through its reader and leave requests (ADR-0039).
  imports: [EvaluationModule, AttendanceModule],
  controllers: [PortalController],
  providers: [PortalService],
})
export class PortalModule {}
