/**
 * The Attendance service's database connection (its own database, eduplatform_attendance;
 * ADR-0040). Rows of an organization are protected twice: every query filters by organizationId,
 * and PostgreSQL row security hides other organizations' rows.
 *   this.prisma.forOrganization(organizationId, (db) => …)   one organization's registers
 *   this.prisma.forAllOrganizations((db) => …)                devices' punches, the alert run,
 *                                                              the super admin's overview
 */
import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { Prisma, PrismaClient } from '@eduplatform/prisma-attendance';
import {
  databaseUrl,
  forAllOrganizations,
  forOrganization,
} from '@app/common/prisma/organization-scope';

export type Db = Prisma.TransactionClient;

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  constructor() {
    super({ datasourceUrl: databaseUrl('attendance') });
  }

  async onModuleInit() {
    await this.$connect();
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }

  /** `timeoutMs`: for big jobs (imports, bulk marking, reports); the default limit is 5 seconds. */
  forOrganization<T>(
    organizationId: string,
    work: (db: Db) => Promise<T>,
    options: { timeoutMs?: number } = {},
  ) {
    return forOrganization<Db, T>(this, organizationId, work, options);
  }

  forAllOrganizations<T>(work: (db: Db) => Promise<T>) {
    return forAllOrganizations<Db, T>(this, work);
  }
}
