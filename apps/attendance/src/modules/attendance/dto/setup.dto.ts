/**
 * Request bodies for the attendance setup: settings, periods, working-day exceptions, shifts.
 */
import {
  AttendanceAlertChannel,
  AttendanceMarkingMode,
  AttendanceMergeRule,
  AttendancePerson,
} from '@eduplatform/prisma-attendance';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Matches,
  Max,
  Min,
} from 'class-validator';

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

export class BranchQuery {
  @IsUUID()
  branchId: string;
}

export class OptionalBranchQuery {
  /** Leave out for the organization's settings. */
  @IsOptional()
  @IsUUID()
  branchId?: string;
}

/**
 * The attendance rules of the organization (no branchId) or of one branch. For a branch, null
 * means "use the organization's value".
 */
export class UpdateAttendanceSettingsDto {
  @IsOptional()
  @IsUUID()
  branchId?: string;

  @IsOptional()
  @IsEnum(AttendanceMarkingMode)
  markingMode?: AttendanceMarkingMode | null;

  /** Days off every week (0 = Sunday ... 6 = Saturday). Only for a branch; the organization's are in Academic → Calendar. */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(6)
  @IsInt({ each: true })
  @Min(0, { each: true })
  @Max(6, { each: true })
  weeklyOffDays?: number[] | null;

  /** A past day can be marked or changed this many days back; older days are locked. */
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(365)
  lockDays?: number | null;

  /** Students under this percentage are defaulters. */
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(100)
  threshold?: number | null;

  @IsOptional()
  @IsArray()
  @IsEnum(AttendanceAlertChannel, { each: true })
  alertChannels?: AttendanceAlertChannel[] | null;

  @IsOptional()
  @IsEnum(AttendanceMergeRule)
  mergeRule?: AttendanceMergeRule | null;

  /** Organization only: e.g. "Asia/Kolkata". */
  @IsOptional()
  @IsString()
  @Length(3, 60)
  timeZone?: string;

  /** Punches closer than this many minutes count as duplicates (default 5). */
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(60)
  duplicateWindowMinutes?: number | null;

  /** When true, punches on a holiday mark those students Present and the rest Holiday. */
  @IsOptional()
  @IsBoolean()
  allowBiometricOnHoliday?: boolean | null;
}

export class PeriodDto {
  @IsInt()
  @Min(1)
  @Max(20)
  number: number;

  @IsString()
  @Length(1, 40)
  name: string;

  /** @example 09:00 */
  @Matches(TIME, { message: 'startsAt must be a time like 09:00' })
  startsAt: string;

  /** @example 09:45 */
  @Matches(TIME, { message: 'endsAt must be a time like 09:45' })
  endsAt: string;

  @IsOptional()
  @IsString()
  slotType?: 'CLASS' | 'LIBRARY' | 'LAB' | 'BREAK' | 'LUNCH' | 'OTHER';

  @IsOptional()
  @IsBoolean()
  trackBiometric?: boolean;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(120)
  graceMinutes?: number;
}

export class CreatePeriodDto extends PeriodDto {
  @IsUUID()
  branchId: string;
}

export class WorkingDayDto {
  @IsUUID()
  branchId: string;

  /** @example 2026-12-12 */
  @IsDateString({ strict: true })
  date: string;

  /** true = an extra working day (e.g. a Saturday); false = no attendance that day. */
  @IsBoolean()
  working: boolean;

  /** When working=false (holiday/bandh), allow biometric punches to mark Present + Holiday for others. */
  @IsOptional()
  @IsBoolean()
  allowBiometric?: boolean;

  @IsString()
  @Length(1, 120)
  note: string;
}

export class RangeOfBranchQuery {
  @IsUUID()
  branchId: string;

  @IsDateString({ strict: true })
  from: string;

  @IsDateString({ strict: true })
  to: string;
}

export class ShiftDto {
  @IsString()
  @Length(1, 60)
  name: string;

  @IsEnum(AttendancePerson)
  appliesTo: AttendancePerson;

  @Matches(TIME, { message: 'startsAt must be a time like 09:00' })
  startsAt: string;

  @Matches(TIME, { message: 'endsAt must be a time like 16:00' })
  endsAt: string;

  /** Minutes after the start that still count as on time. */
  @IsInt()
  @Min(0)
  @Max(240)
  graceMinutes: number;

  /** Arriving later than this many minutes after the start is a half day. */
  @IsInt()
  @Min(0)
  @Max(720)
  halfDayAfterMinutes: number;

  /** Leaving this many minutes before the end is an early leave. */
  @IsInt()
  @Min(0)
  @Max(720)
  earlyLeaveMinutes: number;

  /** Less time than this between the first and last punch is a half day (0 = no minimum). */
  @IsInt()
  @Min(0)
  @Max(1440)
  minFullDayMinutes: number;

  @IsBoolean()
  isDefault: boolean;

  /** Sections on this shift instead of the branch's default (students). */
  @IsOptional()
  @IsArray()
  @IsUUID('all', { each: true })
  classIds?: string[];

  /** Staff on this shift instead of the branch's default. */
  @IsOptional()
  @IsArray()
  @IsUUID('all', { each: true })
  userIds?: string[];
}

export class CreateShiftDto extends ShiftDto {
  @IsUUID()
  branchId: string;
}
