/**
 * Request bodies for biometric devices, device users and the device API.
 */
import {
  AttendanceDeviceKind,
  AttendanceDeviceProtocol,
  AttendancePerson,
  PunchState,
} from '@eduplatform/prisma-attendance';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsEnum,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Matches,
  ValidateNested,
} from 'class-validator';

export class CreateDeviceDto {
  @IsUUID()
  branchId: string;

  @IsString()
  @Length(1, 80)
  name: string;

  /** As printed on the device. */
  @Matches(/^[A-Za-z0-9_-]{3,40}$/, { message: 'The serial number has letters, digits, - and _' })
  serialNo: string;

  @IsEnum(AttendanceDeviceKind)
  kind: AttendanceDeviceKind;

  /** JSON (default) = our device API with a key; ICLOCK = ZKTeco / eSSL push (serial number). */
  @IsOptional()
  @IsEnum(AttendanceDeviceProtocol)
  protocol?: AttendanceDeviceProtocol;
}

export class UpdateDeviceDto {
  @IsOptional()
  @IsString()
  @Length(1, 80)
  name?: string;

  @IsOptional()
  @IsEnum(AttendanceDeviceKind)
  kind?: AttendanceDeviceKind;

  @IsOptional()
  @IsEnum(AttendanceDeviceProtocol)
  protocol?: AttendanceDeviceProtocol;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class DeviceUserDto {
  @IsUUID()
  branchId: string;

  /** The user number on the device, e.g. "1042". */
  @Matches(/^[A-Za-z0-9_-]{1,30}$/, { message: 'The device user id has letters and digits' })
  deviceUserId: string;

  @IsEnum(AttendancePerson)
  person: AttendancePerson;

  @IsOptional()
  @IsUUID()
  studentId?: string;

  @IsOptional()
  @IsUUID()
  userId?: string;
}

export class PunchesQuery {
  @IsUUID()
  branchId: string;

  @IsOptional()
  @IsEnum(PunchState)
  state?: PunchState;
}

/** One punch as the device saw it. */
export class PunchDto {
  @Matches(/^[A-Za-z0-9_-]{1,30}$/)
  deviceUserId: string;

  /** When the finger / face was read, with its time zone, e.g. 2026-12-03T09:02:11+05:30. */
  @IsDateString()
  punchedAt: string;
}

/** POST /attendance/device-api/punches, header X-Device-Key. A device that was offline sends its backlog. */
export class PunchBatchDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(2000)
  @ValidateNested({ each: true })
  @Type(() => PunchDto)
  punches: PunchDto[];
}
