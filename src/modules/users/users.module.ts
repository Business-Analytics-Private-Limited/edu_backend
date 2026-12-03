import { Module } from '@nestjs/common';
import { UsersController } from './users.controller';
import { UsersService } from './users.service';
import { StaffLookupService } from './staff-lookup.service';

/** An organization's staff users. */
@Module({
  controllers: [UsersController],
  providers: [UsersService, StaffLookupService],
  // How other modules read staff (ADR-0039).
  exports: [StaffLookupService],
})
export class UsersModule {}
