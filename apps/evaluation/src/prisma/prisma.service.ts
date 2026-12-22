/**
 * The Evaluation service's database connection (its own database, eduplatform_evaluation; ADR-0040).
 *   this.prisma.forOrganization(organizationId, (db) => …)   one organization's rows
 *   this.prisma.forAllOrganizations((db) => …)                every row: super admin, login
 */
import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { Prisma, PrismaClient } from '@eduplatform/prisma-evaluation';
import {
  databaseUrl,
  forAllOrganizations,
  forOrganization,
} from '@app/common/prisma/organization-scope';

export type Db = Prisma.TransactionClient;

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  constructor() {
    super({ datasourceUrl: databaseUrl('evaluation') });
  }

  async onModuleInit() {
    await this.$connect();
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }

  /** `timeoutMs`: for big jobs (e.g. importing students); the default limit is 5 seconds. */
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
