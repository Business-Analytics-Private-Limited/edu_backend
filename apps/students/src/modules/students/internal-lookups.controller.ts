/**
 * Student lookups for other services (student-lookup.service.ts, StudentsClient; ADR-0040).
 * Internal only: the gateway never sends requests here. POST with a JSON body, because the
 * lists of ids can be long.
 *
 *   POST /internal/organizations/:id/lookups/placed-in            { classId, academicYearId, date }
 *   POST /internal/organizations/:id/lookups/counts-by-section    { branchId, academicYearId, date }
 *   POST /internal/organizations/:id/lookups/counts-at-branches   { branchIds, academicYearId, date }
 *   POST /internal/organizations/:id/lookups/placement-on         { studentId, date }
 *   POST /internal/organizations/:id/lookups/find                 { studentId }
 *   POST /internal/organizations/:id/lookups/many                 { studentIds }
 *   POST /internal/organizations/:id/lookups/by-admission-nos     { admissionNos, ignoreCase? }
 *   POST /internal/organizations/:id/lookups/roll-nos             { classId, studentIds }
 *   POST /internal/organizations/:id/lookups/active-at            { branchIds | null, date }
 *   POST /internal/organizations/:id/lookups/contacts             { studentIds }
 *   POST /internal/organizations/:id/lookups/placements-during    { academicYearId, classIds, from, to }
 *   POST /internal/organizations/:id/lookups/portal-students      { studentIds, withGuardians? }
 */
import { Body, Controller, HttpCode, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsOptional,
  IsString,
  IsUUID,
} from 'class-validator';
import { InternalOnly } from '@app/common/decorators/access.decorators';
import { StudentLookupService } from './student-lookup.service';

const MAX = 20_000;
const day = (value: string) => new Date(`${value.slice(0, 10)}T00:00:00Z`);

export class PlacedInDto {
  @IsUUID() classId: string;
  @IsUUID() academicYearId: string;
  @IsDateString() date: string;
}

export class CountsBySectionDto {
  @IsUUID() branchId: string;
  @IsUUID() academicYearId: string;
  @IsDateString() date: string;
}

export class CountsAtBranchesDto {
  @IsArray() @ArrayMaxSize(MAX) @IsUUID('all', { each: true }) branchIds: string[];
  @IsUUID() academicYearId: string;
  @IsDateString() date: string;
}

export class PlacementOnDto {
  @IsUUID() studentId: string;
  @IsDateString() date: string;
}

export class FindDto {
  @IsUUID() studentId: string;
}

export class StudentIdsDto {
  @IsArray() @ArrayMaxSize(MAX) @IsUUID('all', { each: true }) studentIds: string[];
}

export class AdmissionNosDto {
  @IsArray() @ArrayMaxSize(MAX) @IsString({ each: true }) admissionNos: string[];
  @IsOptional() @IsBoolean() ignoreCase?: boolean;
}

export class RollNosDto extends StudentIdsDto {
  @IsUUID() classId: string;
}

export class ActiveAtDto {
  /** null = every branch. */
  @IsOptional() @IsArray() @ArrayMaxSize(MAX) @IsUUID('all', { each: true }) branchIds:
    string[] | null;
  @IsDateString() date: string;
}

export class PlacementsDuringDto {
  @IsUUID() academicYearId: string;
  @IsArray() @ArrayMaxSize(MAX) @IsUUID('all', { each: true }) classIds: string[];
  @IsDateString() from: string;
  @IsDateString() to: string;
}

export class PortalStudentsDto extends StudentIdsDto {
  @IsOptional() @IsBoolean() withGuardians?: boolean;
}

@ApiExcludeController()
@InternalOnly()
@Controller('internal/organizations/:id/lookups')
export class InternalLookupsController {
  constructor(private readonly lookups: StudentLookupService) {}

  @Post('placed-in')
  @HttpCode(200)
  placedIn(@Param('id', ParseUUIDPipe) id: string, @Body() b: PlacedInDto) {
    return this.lookups.placedIn(id, b.classId, b.academicYearId, day(b.date));
  }

  @Post('counts-by-section')
  @HttpCode(200)
  countsBySection(@Param('id', ParseUUIDPipe) id: string, @Body() b: CountsBySectionDto) {
    return this.lookups.countsBySection(id, b.branchId, b.academicYearId, day(b.date));
  }

  @Post('counts-at-branches')
  @HttpCode(200)
  countsAtBranches(@Param('id', ParseUUIDPipe) id: string, @Body() b: CountsAtBranchesDto) {
    return this.lookups.countsAtBranches(id, b.branchIds, b.academicYearId, day(b.date));
  }

  @Post('placement-on')
  @HttpCode(200)
  placementOn(@Param('id', ParseUUIDPipe) id: string, @Body() b: PlacementOnDto) {
    return this.lookups.placementOn(id, b.studentId, day(b.date));
  }

  @Post('find')
  @HttpCode(200)
  find(@Param('id', ParseUUIDPipe) id: string, @Body() b: FindDto) {
    return this.lookups.find(id, b.studentId);
  }

  @Post('many')
  @HttpCode(200)
  many(@Param('id', ParseUUIDPipe) id: string, @Body() b: StudentIdsDto) {
    return this.lookups.many(id, b.studentIds);
  }

  @Post('by-admission-nos')
  @HttpCode(200)
  byAdmissionNos(@Param('id', ParseUUIDPipe) id: string, @Body() b: AdmissionNosDto) {
    return this.lookups.byAdmissionNos(id, b.admissionNos, b.ignoreCase);
  }

  @Post('roll-nos')
  @HttpCode(200)
  rollNos(@Param('id', ParseUUIDPipe) id: string, @Body() b: RollNosDto) {
    return this.lookups.rollNos(id, b.classId, b.studentIds);
  }

  @Post('active-at')
  @HttpCode(200)
  activeAt(@Param('id', ParseUUIDPipe) id: string, @Body() b: ActiveAtDto) {
    return this.lookups.activeAt(id, b.branchIds ?? null, day(b.date));
  }

  @Post('contacts')
  @HttpCode(200)
  contacts(@Param('id', ParseUUIDPipe) id: string, @Body() b: StudentIdsDto) {
    return this.lookups.contactsOf(id, b.studentIds);
  }

  @Post('placements-during')
  @HttpCode(200)
  placementsDuring(@Param('id', ParseUUIDPipe) id: string, @Body() b: PlacementsDuringDto) {
    return this.lookups.placementsDuring(id, b.academicYearId, b.classIds, day(b.from), day(b.to));
  }

  @Post('portal-students')
  @HttpCode(200)
  portalStudents(@Param('id', ParseUUIDPipe) id: string, @Body() b: PortalStudentsDto) {
    return this.lookups.portalStudents(id, b.studentIds, b.withGuardians);
  }
}
