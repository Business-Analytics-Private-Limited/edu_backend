/**
 * Unit tests of AuditService: an entry becomes an "audit.entry" event in the same transaction.
 */
import { fakeDb, staff, superAdmin, ORG, BRANCH } from '../testing/fakes';
import { AuditService } from './audit.service';

describe('AuditService', () => {
  it("writes the entry with the actor's organization", async () => {
    const db = fakeDb();
    db.outboxEvent.create.mockResolvedValue({ id: 'e1' });
    await new AuditService().log(db as never, staff(), {
      action: 'create',
      entity: 'student',
      entityId: 's1',
      branchId: BRANCH,
      details: { name: 'A' },
    });
    const { data } = db.outboxEvent.create.mock.calls[0][0];
    expect(data.name).toBe('audit.entry');
    expect(data.payload).toMatchObject({
      organizationId: ORG,
      actorType: 'user',
      branchId: BRANCH,
      action: 'create',
      entity: 'student',
      entityId: 's1',
      details: { name: 'A' },
    });
    expect(Date.parse(data.payload.at)).not.toBeNaN();
  });

  it('lets an entry name its own organization (super admin work) and fills the gaps', async () => {
    const db = fakeDb();
    db.outboxEvent.create.mockResolvedValue({ id: 'e1' });
    await new AuditService().log(db as never, superAdmin(), {
      action: 'suspend',
      entity: 'organization',
      organizationId: ORG,
    });
    expect(db.outboxEvent.create.mock.calls[0][0].data.payload).toMatchObject({
      organizationId: ORG,
      actorType: 'super_admin',
      branchId: null,
      entityId: null,
      details: null,
    });
  });
});
