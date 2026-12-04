/**
 * Unit tests of the Audit service: entries arriving as events are stored once, an organization
 * sees its own log (a branch admin only their branches), the super admin sees everything.
 */
import { Prisma } from '@eduplatform/prisma-audit';
import { EventHandlers } from '@app/common/events/event-handlers';
import { PaginationQuery } from '@app/common/pagination';
import type { TenantClient } from '@app/common/clients/tenant.client';
import { BRANCH, fake, fakePrisma, ORG, staff } from '@app/common/testing/fakes';
import { AuditEntriesHandler } from './audit-entries.handler';
import { AuditLogController } from './audit-log.controller';
import { PlatformAuditController, PlatformAuditQuery } from './platform-audit.controller';

const entry = {
  organizationId: ORG,
  actorType: 'user' as const,
  actorId: 'u1',
  actorName: 'Asha',
  branchId: null,
  action: 'create',
  entity: 'student',
  entityId: 's1',
  details: { a: 1 },
  at: '2026-12-04T10:00:00.000Z',
};

describe('AuditEntriesHandler', () => {
  it('stores an "audit.entry" event under the event id, ignoring repeats', async () => {
    const prisma = fakePrisma();
    const events = new EventHandlers();
    new AuditEntriesHandler(events, prisma as never).onModuleInit();
    await events.dispatch({ id: 'e1', name: 'audit.entry', payload: entry });
    const args = prisma.db.auditLog.createMany.mock.calls[0][0];
    expect(args.skipDuplicates).toBe(true);
    expect(args.data[0]).toMatchObject({ id: 'e1', organizationId: ORG, details: { a: 1 } });
    expect(args.data[0].createdAt).toEqual(new Date(entry.at));
    expect(prisma.forAllOrganizations).toHaveBeenCalled();
  });

  it('stores an entry without details as a database NULL', async () => {
    const prisma = fakePrisma();
    await new AuditEntriesHandler(new EventHandlers(), prisma as never).save(
      { ...entry, details: null },
      'e2',
    );
    expect(prisma.db.auditLog.createMany.mock.calls[0][0].data[0].details).toBe(Prisma.DbNull);
  });
});

describe('AuditLogController', () => {
  it("lists the whole organization's log for an organization-wide role", async () => {
    const prisma = fakePrisma();
    prisma.db.auditLog.findMany.mockResolvedValue([{ id: 'a1' }]);
    prisma.db.auditLog.count.mockResolvedValue(1);
    const page = await new AuditLogController(prisma as never).list(
      ORG,
      new PaginationQuery(),
      staff(['audit.log.view']),
    );
    expect(page).toEqual({ items: [{ id: 'a1' }], total: 1, page: 1, pageSize: 20 });
    expect(prisma.db.auditLog.findMany.mock.calls[0][0].where).toEqual({ organizationId: ORG });
  });

  it("limits a branch admin to their branches' entries", async () => {
    const prisma = fakePrisma();
    prisma.db.auditLog.count.mockResolvedValue(0);
    await new AuditLogController(prisma as never).list(
      ORG,
      new PaginationQuery(),
      staff(['audit.log.view'], { branchId: BRANCH }),
    );
    expect(prisma.db.auditLog.findMany.mock.calls[0][0].where).toEqual({
      organizationId: ORG,
      branchId: { in: [BRANCH] },
    });
  });
});

describe('PlatformAuditController', () => {
  const query = (q: Partial<PlatformAuditQuery>) => Object.assign(new PlatformAuditQuery(), q);

  it('lists everything with organization names', async () => {
    const prisma = fakePrisma();
    const tenant = fake<TenantClient>();
    prisma.db.auditLog.findMany.mockResolvedValue([
      { id: 'a1', organizationId: ORG },
      { id: 'a2', organizationId: null },
      { id: 'a3', organizationId: 'gone' },
    ]);
    prisma.db.auditLog.count.mockResolvedValue(3);
    tenant.organizationNames.mockResolvedValue(new Map([[ORG, 'Sri Chaitanya']]));
    const page = await new PlatformAuditController(prisma as never, tenant).list(query({}));
    expect(page.items.map((i) => i.organizationName)).toEqual(['Sri Chaitanya', null, null]);
    expect(tenant.organizationNames).toHaveBeenCalledWith([ORG, 'gone']);
  });

  it("filters by organization, the platform's own entries, and action", async () => {
    const prisma = fakePrisma();
    const tenant = fake<TenantClient>();
    tenant.organizationNames.mockResolvedValue(new Map());
    const controller = new PlatformAuditController(prisma as never, tenant);
    await controller.list(query({ organizationId: 'platform', action: 'login' }));
    await controller.list(query({ organizationId: ORG }));
    const wheres = prisma.db.auditLog.findMany.mock.calls.map((c) => c[0].where);
    expect(wheres).toEqual([{ organizationId: null, action: 'login' }, { organizationId: ORG }]);
  });
});
