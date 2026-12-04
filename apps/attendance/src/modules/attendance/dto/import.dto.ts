/**
 * Request bodies for importing attendance from a CSV file (the web app reads the file and sends
 * its rows as text).
 */
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  ValidateNested,
} from 'class-validator';

/** One row of the sheet. Columns: admission_no, date, status, period (optional), remark (optional). */
export class AttendanceImportRowDto {
  @IsString()
  @Length(0, 60)
  admissionNo: string;

  /** 2026-12-03 or 03/12/2026 */
  @IsString()
  @Length(0, 20)
  date: string;

  /** P / A / L / H / LV or Present, Absent, Late, Half day, Leave. */
  @IsString()
  @Length(0, 20)
  status: string;

  @IsOptional()
  @IsString()
  @Length(0, 3)
  period?: string;

  @IsOptional()
  @IsString()
  @Length(0, 200)
  remark?: string;
}

export class ImportAttendanceDto {
  @IsUUID()
  branchId: string;

  @IsString()
  @Length(1, 200)
  fileName: string;

  /** true = only check the rows, save nothing. */
  @IsBoolean()
  dryRun: boolean;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(5000)
  @ValidateNested({ each: true })
  @Type(() => AttendanceImportRowDto)
  rows: AttendanceImportRowDto[];
}

export class ImportRunsQuery {
  @IsOptional()
  @IsUUID()
  branchId?: string;
}
