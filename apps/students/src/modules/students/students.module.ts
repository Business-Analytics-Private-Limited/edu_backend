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
import { InternalLookupsController } from './internal-lookups.controller';
import { PortalAccessController } from './portal-access.controller';
import { PortalAccessService } from './portal-access.service';

/**
 * The Students module (ADR-0020): admission, profile, status, guardians, enrolments, promotion
 * and shuffle, documents, and the staff's side of portal logins (ADR-0022).
 */
@Module({
  controllers: [
    StudentsController,
    DocumentsController,
    PortalAccessController,
    InternalStudentsController,
    InternalLookupsController,
  ],
  providers: [
    StudentsService,
    GuardiansService,
    EnrolmentsService,
    PromotionsService,
    ImportService,
    DocumentsService,
    StudentLookupService,
    PortalAccessService,
  ],
})
export class StudentsModule {}
