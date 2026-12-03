/**
 * Request bodies for leave requests.
 */
import { AttendancePerson, LeaveStatus } from '@prisma/client';
import {
  IsBoolean,
  IsDateString,
  IsEnum,
  IsOptional,
  IsString,
  IsUUID,
  Length,
} from 'class-validator';

export class PortalLeaveDto {
  /** @example 2026-12-10 */
  @IsDateString({ strict: true })
  fromDate: string;

  /** @example 2026-12-11 */
  @IsDateString({ strict: true })
  toDate: string;

  @IsOptional()
  @IsBoolean()
  halfDay?: boolean;

  @IsString()
  @Length(3, 300)
  reason: string;
}

export class CreateLeaveDto extends PortalLeaveDto {
  /** STAFF = your own leave; STUDENT = a student's leave (e.g. a letter from the parent). */
  @IsEnum(AttendancePerson)
  person: AttendancePerson;

  /** For a student's leave. */
  @IsOptional()
  @IsUUID()
  studentId?: string;

  /** Your own leave: the branch, when you work at more than one. */
  @IsOptional()
  @IsUUID()
  branchId?: string;
}

export class LeaveQuery {
  @IsOptional()
  @IsEnum(LeaveStatus)
  status?: LeaveStatus;

  @IsOptional()
  @IsUUID()
  branchId?: string;

  /** Only my own requests. */
  @IsOptional()
  @IsString()
  mine?: string;
}

export class DecideLeaveDto {
  @IsOptional()
  @IsString()
  @Length(0, 300)
  note?: string;
}
