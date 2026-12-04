import { Module } from '@nestjs/common';
import { BranchesController, SuperAdminBranchesController } from './branches.controller';
import { BranchesService } from './branches.service';
import { InternalBranchesController } from './internal-branches.controller';

/** Branches (ADR-0030): listed and renamed by the organization, managed by the super admin. */
@Module({
  controllers: [BranchesController, SuperAdminBranchesController, InternalBranchesController],
  providers: [BranchesService],
  exports: [BranchesService],
})
export class BranchesModule {}
