/**
 * Request bodies for staff attendance: check in / out, and marking staff by an admin.
 */
import { AttendanceStatus } from '@eduplatform/prisma-attendance';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsDateString,
  IsEnum,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Matches,
  ValidateNested,
} from 'class-validator';

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

export class CheckInDto {
  /** Needed only when you work at more than one branch. */
  @IsOptional()
  @IsUUID()
  branchId?: string;
}

export class StaffDayQuery {
  @IsUUID()
  branchId: string;

  @IsDateString({ strict: true })
  date: string;
}

export class StaffEntryDto {
  @IsUUID()
  userId: string;

  @IsEnum(AttendanceStatus)
  status: AttendanceStatus;

  @IsOptional()
  @IsString()
  @Length(0, 200)
  remark?: string;

  /** Time typed in by the admin, e.g. 09:05 (in the organization's time zone). */
  @IsOptional()
  @Matches(TIME, { message: 'checkIn must be a time like 09:05' })
  checkIn?: string;

  @IsOptional()
  @Matches(TIME, { message: 'checkOut must be a time like 16:30' })
  checkOut?: string;
}

export class MarkStaffDto {
  @IsUUID()
  branchId: string;

  @IsDateString({ strict: true })
  date: string;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(500)
  @ValidateNested({ each: true })
  @Type(() => StaffEntryDto)
  entries: StaffEntryDto[];

  /** Required when changing a past day. */
  @IsOptional()
  @IsString()
  @Length(1, 300)
  reason?: string;
}
