/**
 * What the progress report and marks report endpoints accept (ADR-0042).
 */
import { Transform } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsDateString,
  IsOptional,
  IsUUID,
} from 'class-validator';

/** ?examTypeIds=a&examTypeIds=b, or a single one, as a list. */
const toList = ({ value }: { value: unknown }) =>
  value === undefined || value === '' ? undefined : [value].flat();

export class ProgressReportQuery {
  /** Exams starting on or after this day. @example 2026-06-01 */
  @IsOptional()
  @IsDateString({ strict: true })
  from?: string;

  /** Exams starting on or before this day. @example 2027-03-31 */
  @IsOptional()
  @IsDateString({ strict: true })
  to?: string;

  /** Only these exam types (none = every type). */
  @IsOptional()
  @Transform(toList)
  @IsArray()
  @ArrayMaxSize(50)
  @IsUUID(undefined, { each: true })
  examTypeIds?: string[];
}

/** The reports of a whole section in one PDF. */
export class SectionProgressReportsQuery extends ProgressReportQuery {
  @IsUUID()
  sectionId: string;

  @IsUUID()
  academicYearId: string;
}

/** The marks of chosen students in every exam of some types between two days. */
export class MarksReportDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(2000)
  @IsUUID(undefined, { each: true })
  studentIds: string[];

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(50)
  @IsUUID(undefined, { each: true })
  examTypeIds: string[];

  /** @example 2026-06-01 */
  @IsDateString({ strict: true })
  from: string;

  /** @example 2026-12-31 */
  @IsDateString({ strict: true })
  to: string;
}
