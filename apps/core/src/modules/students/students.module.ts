import { InternalStudentsController } from './internal-students.controller';
import { Module } from '@nestjs/common';
import { DocumentsController } from './documents.controller';
import { DocumentsService } from './documents.service';
import { EnrolmentsService } from './enrolments.service';
import { GuardiansService } from './guardians.service';
import { ImportService } from './import.service';
import { PromotionsService } from './promotions.service';
import { StudentsController } from './students.controller';
import { StudentsService } from './students.service';
import { StudentLookupService } from './student-lookup.service';

/**
 * The Students module (ADR-0020): admission, profile, status, guardians, enrolments, promotion
 * and shuffle.
 */
@Module({
  controllers: [StudentsController, DocumentsController, InternalStudentsController],
  providers: [
    StudentsService,
    GuardiansService,
    EnrolmentsService,
    PromotionsService,
    ImportService,
    DocumentsService,
    StudentLookupService,
  ],
  // How other modules read students (ADR-0039).
  exports: [StudentLookupService],
})
export class StudentsModule {}
