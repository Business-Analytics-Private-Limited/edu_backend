/**
 * Request bodies for the organization's own details. (Branches: Academic service.)
 */
import { IsEmail, IsOptional, IsString } from 'class-validator';

export class UpdateOwnOrganizationDto {
  @IsOptional()
  @IsString()
  contactName?: string;

  @IsOptional()
  @IsEmail()
  contactEmail?: string;

  @IsOptional()
  @IsString()
  contactPhone?: string;
}
