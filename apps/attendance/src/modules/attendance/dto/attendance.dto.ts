/**
 * Request bodies and filters for the Attendance module.
 */
import { AttendanceStatus } from '@eduplatform/prisma-attendance';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsDateString,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';

export class RosterQuery {
  /** A section (a class of the last level). */
  @IsUUID()
  classId: string;

  /** @example 2026-10-02 */
  @IsDateString({ strict: true })
  date: string;

  /** 0 (or left out) = the whole day; 1, 2, ... = a period, where the branch marks per period. */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(20)
  period?: number;
}

export class MarkEntryDto {
  @IsUUID()
  studentId: string;

  @IsEnum(AttendanceStatus)
  status: AttendanceStatus;

  @IsOptional()
  @IsString()
  @Length(0, 200)
  remark?: string;
}

export class MarkSectionDto {
  @IsUUID()
  classId: string;

  @IsDateString({ strict: true })
  date: string;

  /** 0 (or left out) = the whole day; 1, 2, ... = a period. */
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(20)
  period?: number;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(500)
  @ValidateNested({ each: true })
  @Type(() => MarkEntryDto)
  entries: MarkEntryDto[];

  /** Required when changing a PAST day's attendance (a correction). */
  @IsOptional()
  @IsString()
  @Length(1, 300)
  reason?: string;
}

/** A sudden holiday: students of the branch without a mark that day become HOLIDAY. */
export class MarkBandhDto {
  @IsUUID()
  branchId: string;

  /** @example 2026-12-24 */
  @IsDateString({ strict: true })
  date: string;

  /** Shown on the marks. Required for a day older than the lock. */
  @IsOptional()
  @IsString()
  @Length(0, 200)
  reason?: string;
}

export class DailySummaryQuery {
  @IsUUID()
  branchId: string;

  @IsDateString({ strict: true })
  date: string;
}

export class RangeQuery {
  /** @example 2026-06-01 */
  @IsDateString({ strict: true })
  from: string;

  /** @example 2026-10-31 */
  @IsDateString({ strict: true })
  to: string;
}

export class SectionReportQuery extends RangeQuery {
  @IsUUID()
  classId: string;
}

export class AttendanceSettingsDto {
  /** e.g. "Asia/Kolkata". */
  @IsOptional()
  @IsString()
  @Length(3, 60)
  timeZone?: string;

  /** The lock: how many days back a past day may still be marked or changed (0 = only today). */
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(365)
  correctionDays?: number;
}

/** Marks every unmarked section in the list with one status (others are left alone). */
export class BulkMarkDto {
  @IsDateString({ strict: true })
  date: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(20)
  period?: number;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(200)
  @IsUUID('all', { each: true })
  classIds: string[];

  /** Usually PRESENT ("everyone present"); students on approved leave get ON_LEAVE. */
  @IsEnum(AttendanceStatus)
  status: AttendanceStatus;
}

export class HistoryQuery {
  @IsUUID()
  studentId: string;

  @IsDateString({ strict: true })
  date: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(20)
  period?: number;
}
