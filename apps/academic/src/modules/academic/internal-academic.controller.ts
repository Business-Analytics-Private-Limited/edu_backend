/**
 * The academic structure and calendar for other services (ADR-0040). Internal only: the gateway
 * never sends requests here.
 *
 *   GET /internal/organizations/:id/classes                    every class and section
 *   GET /internal/organizations/:id/academic-years?ids=         years (all, or these)
 *   GET /internal/organizations/:id/academic-years/on?date=     { year } covering a day
 *   GET /internal/organizations/:id/subjects?ids=&activeOnly=
 *   GET /internal/organizations/:id/chapters?ids=&activeOnly=
 *   GET /internal/organizations/:id/class-subjects              [{ classId, subjectId }]
 *   GET /internal/organizations/:id/holidays?branchId=&from=&to=
 */
import { Controller, Get, Param, ParseUUIDPipe, Query } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean, IsDateString, IsOptional, IsUUID } from 'class-validator';
import { InternalOnly } from '@app/common/decorators/access.decorators';
import { OptionalIdsQuery } from '@app/common/dto/internal.dto';
import { InternalAcademicService } from './internal-academic.service';

export class DayQuery {
  @IsDateString()
  date: string;
}

export class FilterQuery extends OptionalIdsQuery {
  @IsOptional()
  @Transform(({ value }) => value === true || value === 'true')
  @IsBoolean()
  activeOnly?: boolean;
}

export class HolidayRangeQuery {
  @IsUUID()
  branchId: string;

  @IsDateString()
  from: string;

  @IsDateString()
  to: string;
}

const day = (value: string) => new Date(`${value.slice(0, 10)}T00:00:00Z`);

@ApiExcludeController()
@InternalOnly()
@Controller('internal/organizations/:id')
export class InternalAcademicController {
  constructor(private readonly academic: InternalAcademicService) {}

  @Get('classes')
  classes(@Param('id', ParseUUIDPipe) id: string) {
    return this.academic.classes(id);
  }

  @Get('academic-years/on')
  yearOn(@Param('id', ParseUUIDPipe) id: string, @Query() query: DayQuery) {
    return this.academic.yearOn(id, day(query.date));
  }

  @Get('academic-years')
  academicYears(@Param('id', ParseUUIDPipe) id: string, @Query() query: OptionalIdsQuery) {
    return this.academic.academicYears(id, query.ids);
  }

  @Get('subjects')
  subjects(@Param('id', ParseUUIDPipe) id: string, @Query() query: FilterQuery) {
    return this.academic.subjects(id, query.ids, query.activeOnly);
  }

  @Get('chapters')
  chapters(@Param('id', ParseUUIDPipe) id: string, @Query() query: FilterQuery) {
    return this.academic.chapters(id, query.ids, query.activeOnly);
  }

  @Get('class-subjects')
  classSubjects(@Param('id', ParseUUIDPipe) id: string) {
    return this.academic.classSubjects(id);
  }

  @Get('holidays')
  holidays(@Param('id', ParseUUIDPipe) id: string, @Query() query: HolidayRangeQuery) {
    return this.academic.holidays(id, query.branchId, day(query.from), day(query.to));
  }
}
