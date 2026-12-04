/**
 * Answers other services' questions about organizations (internal-organizations.controller.ts).
 */
import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@eduplatform/prisma-tenant';
import { PrismaService } from '../../prisma/prisma.service';
import type { OrganizationFilter, SettingsDto } from './internal-organizations.controller';

@Injectable()
export class OrganizationsInternalService {
  constructor(private readonly prisma: PrismaService) {}

  async ids(filter: OrganizationFilter): Promise<string[]> {
    const where: Prisma.OrganizationWhereInput = {
      ...(filter.status && { status: filter.status }),
      ...(filter.module && { modules: { some: { moduleKey: filter.module, enabled: true } } }),
    };
    const rows = await this.prisma.forAllOrganizations((db) =>
      db.organization.findMany({ where, select: { id: true }, orderBy: { createdAt: 'asc' } }),
    );
    return rows.map((r) => r.id);
  }

  names(ids: string[]) {
    return this.prisma.forAllOrganizations((db) =>
      db.organization.findMany({ where: { id: { in: ids } }, select: { id: true, name: true } }),
    );
  }

  /** The organization with its settings and the keys of its switched-on modules. */
  async get(id: string) {
    const organization = await this.prisma.forOrganization(id, (db) =>
      db.organization.findUnique({
        where: { id },
        include: { modules: { where: { enabled: true }, select: { moduleKey: true } } },
      }),
    );
    if (!organization) throw new NotFoundException('Organization not found');
    const { modules, ...rest } = organization;
    return { ...rest, enabledModules: modules.map((m) => m.moduleKey) };
  }

  async updateSettings(id: string, settings: SettingsDto) {
    await this.prisma.forOrganization(id, async (db) => {
      const found = await db.organization.findUnique({ where: { id }, select: { id: true } });
      if (!found) throw new NotFoundException('Organization not found');
      await db.organization.update({ where: { id }, data: settings });
    });
    return this.get(id);
  }
}
