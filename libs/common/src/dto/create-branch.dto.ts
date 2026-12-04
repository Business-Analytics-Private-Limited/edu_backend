/**
 * A new branch, as the super admin gives it: when creating an organization (Tenant service) or
 * adding a branch later (Academic service). Shared so both check it the same way.
 */
import { IsString, Length, Matches } from 'class-validator';

export class CreateBranchDto {
  /** @example KPHB */
  @IsString()
  @Length(2, 200)
  name: string;

  /** Short code, unique in the organization. @example KPHB */
  @Matches(/^[A-Z0-9_-]+$/, { message: 'code may only contain capital letters, digits, _ and -' })
  @Length(2, 20)
  code: string;
}
