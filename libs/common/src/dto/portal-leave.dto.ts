/**
 * A leave request from the parent and student portal (ADR-0039). Shared because the Portal
 * service checks it and the Attendance service, which keeps leave requests, checks it again.
 */
import { IsBoolean, IsDateString, IsOptional, IsString, Length } from 'class-validator';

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
