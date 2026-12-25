/**
 * Filters for the attendance reports.
 */
import { Type } from 'class-transformer';
import { IsDateString, IsIn, IsInt, IsOptional, IsUUID, Matches, Max, Min } from 'class-validator';

export const REPORT_KINDS = [
  'daily',
  'monthly-register',
  'student-percentage',
  'class-summary',
  'staff',
  'defaulters',
] as const;
export type ReportKind = (typeof REPORT_KINDS)[number];

export class ReportQuery {
  /** The branch (daily, class summary, staff, defaulters; or every section for percentages). */
  @IsOptional()
  @IsUUID()
  branchId?: string;

  /** A section (monthly register, student percentage; narrows defaulters). */
  @IsOptional()
  @IsUUID()
  classId?: string;

  /** daily: the day. */
  @IsOptional()
  @IsDateString({ strict: true })
  date?: string;

  /** monthly-register: e.g. 2026-11 */
  @IsOptional()
  @Matches(/^\d{4}-(0[1-9]|1[0-2])$/, { message: 'month must look like 2026-11' })
  month?: string;

  @IsOptional()
  @IsDateString({ strict: true })
  from?: string;

  @IsOptional()
  @IsDateString({ strict: true })
  to?: string;

  /** With json: only this page of the rows (starting at 1). Without it, every row. */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  /** Rows per page (100 when not given). */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(200)
  pageSize?: number;

  /** json (default, for the screen), csv, xlsx or pdf (a download). */
  @IsOptional()
  @IsIn(['json', 'csv', 'xlsx', 'pdf'])
  format?: 'json' | 'csv' | 'xlsx' | 'pdf';
}
