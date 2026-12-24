/**
 * Request bodies for leave requests.
 */
import { AttendancePerson, LeaveStatus } from '@eduplatform/prisma-attendance';
import { IsEnum, IsOptional, IsString, IsUUID, Length } from 'class-validator';
import { PortalLeaveDto } from '@app/common/dto/portal-leave.dto';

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
