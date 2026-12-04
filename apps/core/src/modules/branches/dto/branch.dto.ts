/** Request bodies for branches. Adding one: CreateBranchDto (libs/common), super admin only. */
import { IsString, Length } from 'class-validator';

export class UpdateBranchDto {
  @IsString()
  @Length(2, 200)
  name: string;
}
