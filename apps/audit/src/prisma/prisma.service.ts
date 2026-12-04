/**
 * The Audit service's database connection (its own database, eduplatform_audit; ADR-0040).
 *   this.prisma.forOrganization(organizationId, (db) => …)   one organization's entries
 *   this.prisma.forAllOrganizations((db) => …)                the super admin's log, new entries
 */
import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { Prisma, PrismaClient } from '@eduplatform/prisma-audit';
import {
  databaseUrl,
  forAllOrganizations,
  forOrganization,
} from '@app/common/prisma/organization-scope';

export type Db = Prisma.TransactionClient;

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  constructor() {
    super({ datasourceUrl: databaseUrl('audit') });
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
