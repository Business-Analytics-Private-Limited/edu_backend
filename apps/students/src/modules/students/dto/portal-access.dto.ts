/**
 * Request body for giving a student or a guardian a portal login (ADR-0022).
 */
import { IsEmail, IsIn, IsOptional, IsString, IsUUID, MinLength } from 'class-validator';

export class GrantPortalAccessDto {
  /** A login for the STUDENT, or for one of their GUARDIANS (who then sees all their children). */
  @IsIn(['STUDENT', 'GUARDIAN'])
  for: 'STUDENT' | 'GUARDIAN';

  /** Which guardian (one linked to this student); needed when `for` is GUARDIAN. */
  @IsOptional()
  @IsUUID()
  guardianId?: string;

  /** Login email, unique across EduPlatform. */
  @IsEmail()
  email: string;

  /** Temporary password; they change it after the first login. */
  @IsString()
  @MinLength(10)
  password: string;
}
