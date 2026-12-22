/**
 * The Identity service's database connection (its own database, eduplatform_identity; ADR-0040).
 *   this.prisma.forOrganization(organizationId, (db) => …)   one organization's rows
 *   this.prisma.forAllOrganizations((db) => …)                every row: super admin, login
 */
import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { Prisma, PrismaClient } from '@eduplatform/prisma-identity';
import {
  databaseUrl,
  forAllOrganizations,
  forOrganization,
} from '@app/common/prisma/organization-scope';

export type Db = Prisma.TransactionClient;

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  constructor() {
    super({ datasourceUrl: databaseUrl('identity') });
  }

  async onModuleInit() {
    await this.$connect();
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }

  forOrganization<T>(organizationId: string, work: (db: Db) => Promise<T>) {
    return forOrganization<Db, T>(this, organizationId, work);
  }

  forAllOrganizations<T>(work: (db: Db) => Promise<T>) {
    return forAllOrganizations<Db, T>(this, work);
  }
}
