/**
 * Unit tests of login (ADR-0028): wrong passwords count towards a lockout, a locked, inactive or
 * suspended account can't log in, two-step login for super admins, sessions, logout, changing the
 * password; and of the caller check the gateway asks for every request.
 */
import { BadRequestException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { authenticator } from 'otplib';
import type { AcademicClient } from '@app/common/clients/academic.client';
import type { StudentsClient } from '@app/common/clients/students.client';
import type { TenantClient } from '@app/common/clients/tenant.client';
import type { AuditService } from '@app/common/audit/audit.service';
import { seal } from '@app/common/secret-box';
import {
  BRANCH,
  fake,
  fakePrisma,
  ORG,
  routes,
  staff,
  superAdmin,
} from '@app/common/testing/fakes';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { CallerController } from './caller.controller';
import { CallerService } from './caller.service';
import { TwoFactorController } from './two-factor.controller';

const HASH = bcrypt.hashSync('Right@123', 4);
const jwt = new JwtService({ secret: 'j'.repeat(40) });
process.env.SECRETS_KEY = 's'.repeat(40);

function setup() {
  const prisma = fakePrisma();
  const audit = fake<AuditService>();
  const tenant = fake<TenantClient>();
  const config = { get: (_k: string, d: string) => d } as unknown as ConfigService;
  const service = new AuthService(prisma as never, jwt, audit, config, tenant);
  return { db: prisma.db, audit, tenant, service };
}

const admin = (extra = {}) => ({
  id: 'sa1',
  name: 'Platform',
  email: 'admin@x.in',
  passwordHash: HASH,
  isActive: true,
  failedLogins: 0,
  lockedUntil: null,
  totpEnabled: false,
  totpSecret: null,
  mustChangePassword: false,
  ...extra,
});

const orgUser = (extra = {}) => ({
  id: 'u1',
  name: 'Asha',
  email: 'asha@x.in',
  organizationId: ORG,
  passwordHash: HASH,
  status: 'ACTIVE',
  kind: 'STAFF',
  failedLogins: 0,
  lockedUntil: null,
  mustChangePassword: true,
  roles: [{ role: { name: 'Principal' } }, { role: { name: 'Principal' } }],
  ...extra,
});

const actions = (audit: ReturnType<typeof setup>['audit']) =>
  audit.log.mock.calls.map((c) => c[2].action);

describe('AuthService: super admin login', () => {
  it('logs in, starts a session and records it', async () => {
    const { db, audit, service } = setup();
    db.superAdmin.findUnique.mockResolvedValue(admin());
    const result = await service.superAdminLogin(
      { email: 'ADMIN@x.in', password: 'Right@123' },
      '1.2.3.4',
    );
    expect(result.user).toMatchObject({ id: 'sa1', type: 'super_admin' });
    const payload = jwt.verify(result.accessToken);
    expect(payload).toMatchObject({ sub: 'sa1', type: 'super_admin' });
    expect(db.loginSession.create.mock.calls[0][0].data).toMatchObject({
      id: payload.sid,
      superAdminId: 'sa1',
      ip: '1.2.3.4',
    });
    expect(db.superAdmin.findUnique).toHaveBeenCalledWith({ where: { email: 'admin@x.in' } });
    expect(actions(audit)).toEqual(['login']);
  });

  it('refuses an unknown email and a wrong password with the same message', async () => {
    const { db, audit, service } = setup();
    db.superAdmin.findUnique.mockResolvedValue(null);
    await expect(service.superAdminLogin({ email: 'x@x.in', password: 'a' }, null)).rejects.toThrow(
      'Email or password is wrong',
    );
    db.superAdmin.findUnique.mockResolvedValue(admin({ failedLogins: 1 }));
    await expect(
      service.superAdminLogin({ email: 'admin@x.in', password: 'bad' }, null),
    ).rejects.toThrow('Email or password is wrong');
    expect(db.superAdmin.update.mock.calls[0][0].data).toEqual({
      failedLogins: 2,
      lockedUntil: undefined,
    });
    expect(actions(audit)).toEqual(['login failed', 'login failed']);
  });

  it('locks the account after the fifth wrong password, and refuses while locked', async () => {
    const { db, service } = setup();
    db.superAdmin.findUnique.mockResolvedValue(admin({ failedLogins: 4 }));
    await expect(
      service.superAdminLogin({ email: 'admin@x.in', password: 'bad' }, null),
    ).rejects.toThrow('Try again in 15 minute(s)');
    expect(db.superAdmin.update.mock.calls[0][0].data.lockedUntil).toBeInstanceOf(Date);
    db.superAdmin.findUnique.mockResolvedValue(
      admin({ lockedUntil: new Date(Date.now() + 60_000) }),
    );
    await expect(
      service.superAdminLogin({ email: 'admin@x.in', password: 'Right@123' }, null),
    ).rejects.toThrow('Try again in 1 minute(s)');
  });

  it('refuses an inactive account', async () => {
    const { db, service } = setup();
    db.superAdmin.findUnique.mockResolvedValue(admin({ isActive: false }));
    await expect(
      service.superAdminLogin({ email: 'admin@x.in', password: 'Right@123' }, null),
    ).rejects.toThrow(UnauthorizedException);
  });

  it('asks for the two-step code, and checks it', async () => {
    const { db, service } = setup();
    const secret = authenticator.generateSecret();
    db.superAdmin.findUnique.mockResolvedValue(
      admin({ totpEnabled: true, totpSecret: seal(secret) }),
    );
    const missing = await service
      .superAdminLogin({ email: 'admin@x.in', password: 'Right@123' }, null)
      .catch((e: UnauthorizedException) => e);
    expect((missing as UnauthorizedException).getResponse()).toMatchObject({
      twoFactorRequired: true,
    });
    await expect(
      service.superAdminLogin({ email: 'admin@x.in', password: 'Right@123', code: '000000' }, null),
    ).rejects.toThrow('Email or password is wrong');
    await expect(
      service.superAdminLogin(
        { email: 'admin@x.in', password: 'Right@123', code: authenticator.generate(secret) },
        null,
      ),
    ).resolves.toHaveProperty('accessToken');
  });
});

describe('AuthService: organization user login', () => {
  it('logs in with the organization and role names', async () => {
    const { db, tenant, service } = setup();
    db.user.findUnique.mockResolvedValue(orgUser());
    tenant.organization.mockResolvedValue({
      id: ORG,
      name: 'Sri Vidya',
      status: 'ACTIVE',
    } as never);
    const result = await service.userLogin({ email: 'asha@x.in', password: 'Right@123' }, null);
    expect(result.user).toEqual({
      id: 'u1',
      name: 'Asha',
      email: 'asha@x.in',
      type: 'user',
      kind: 'staff',
      organization: { id: ORG, name: 'Sri Vidya' },
      roleNames: ['Principal'],
      mustChangePassword: true,
    });
    expect(db.user.update.mock.calls[0][0].data.lastLoginAt).toBeInstanceOf(Date);
    expect(db.loginSession.create.mock.calls[0][0].data.userId).toBe('u1');
  });

  it('refuses an unknown email, a deactivated account and a suspended organization', async () => {
    const { db, tenant, service } = setup();
    db.user.findUnique.mockResolvedValue(null);
    await expect(service.userLogin({ email: 'x@x.in', password: 'a' }, null)).rejects.toThrow(
      'Email or password is wrong',
    );
    db.user.findUnique.mockResolvedValue(orgUser({ status: 'INACTIVE' }));
    tenant.organization.mockResolvedValue({ status: 'ACTIVE' } as never);
    await expect(
      service.userLogin({ email: 'asha@x.in', password: 'Right@123' }, null),
    ).rejects.toThrow('Your account is deactivated');
    db.user.findUnique.mockResolvedValue(orgUser());
    tenant.organization.mockResolvedValue({ status: 'SUSPENDED' } as never);
    await expect(
      service.userLogin({ email: 'asha@x.in', password: 'Right@123' }, null),
    ).rejects.toThrow('Your organization is suspended');
    await expect(service.userLogin({ email: 'asha@x.in', password: 'bad' }, null)).rejects.toThrow(
      'Email or password is wrong',
    );
  });
});

describe('AuthService: logout and password change', () => {
  it('ends the session on logout', async () => {
    const { db, audit, service } = setup();
    await expect(service.logout(staff())).resolves.toEqual({ loggedOut: true });
    expect(db.loginSession.update.mock.calls[0][0].where).toEqual({ id: 'session-1' });
    await service.logout(superAdmin());
    expect(audit.log.mock.calls.map((c) => c[2].entity)).toEqual(['user', 'super_admin']);
  });

  it("changes a user's password and ends their other sessions", async () => {
    const { db, service } = setup();
    db.user.findUniqueOrThrow.mockResolvedValue({ passwordHash: HASH });
    await expect(service.changePassword(staff(), 'Right@123', 'New@12345')).resolves.toEqual({
      changed: true,
    });
    const data = db.user.update.mock.calls[0][0].data;
    expect(await bcrypt.compare('New@12345', data.passwordHash)).toBe(true);
    expect(data.mustChangePassword).toBe(false);
    expect(db.loginSession.updateMany.mock.calls[0][0].where).toEqual({
      userId: staff().id,
      id: { not: 'session-1' },
      endedAt: null,
    });
  });

  it("changes a super admin's password", async () => {
    const { db, service } = setup();
    db.superAdmin.findUniqueOrThrow.mockResolvedValue({ passwordHash: HASH });
    await service.changePassword(superAdmin(), 'Right@123', 'New@12345');
    expect(db.superAdmin.update).toHaveBeenCalled();
    expect(db.loginSession.updateMany.mock.calls[0][0].where.superAdminId).toBe(superAdmin().id);
  });

  it('refuses the same password and a wrong current one', async () => {
    const { db, service } = setup();
    await expect(service.changePassword(staff(), 'Same@123', 'Same@123')).rejects.toThrow(
      BadRequestException,
    );
    db.user.findUniqueOrThrow.mockResolvedValue({ passwordHash: HASH });
    await expect(service.changePassword(staff(), 'Wrong@123', 'New@12345')).rejects.toThrow(
      'The current password is wrong',
    );
  });
});

describe('CallerService', () => {
  function caller() {
    const prisma = fakePrisma();
    const tenant = fake<TenantClient>();
    const academic = fake<AcademicClient>();
    const students = fake<StudentsClient>();
    const service = new CallerService(jwt, prisma as never, tenant, academic, students);
    const session = {
      superAdminId: null,
      userId: 'u1',
      endedAt: null,
      expiresAt: new Date(Date.now() + 60_000),
    };
    prisma.db.loginSession.findUnique.mockResolvedValue(session);
    tenant.organization.mockResolvedValue({
      status: 'ACTIVE',
      enabledModules: ['students'],
    } as never);
    return { db: prisma.db, tenant, academic, students, service, session };
  }
  const token = (sub = 'u1', type = 'user', sid: string | undefined = 'sid1') =>
    jwt.sign({ sub, type, sid });

  it('resolves a staff user with roles at their places, leaving out inactive branches', async () => {
    const { db, academic, service } = caller();
    db.user.findUnique.mockResolvedValue(
      orgUser({
        roles: [
          {
            branchId: null,
            role: { name: 'Organization admin', permissions: ['a'], templateKey: 'org_admin' },
          },
          {
            branchId: BRANCH,
            role: { name: 'Branch admin', permissions: ['b'], templateKey: null },
          },
          { branchId: 'closed', role: { name: 'Faculty', permissions: ['c'], templateKey: null } },
        ],
      }),
    );
    academic.branches.mockResolvedValue([
      { id: BRANCH, status: 'ACTIVE' },
      { id: 'closed', status: 'INACTIVE' },
    ] as never);
    const user = await service.resolve(token());
    expect(user).toMatchObject({
      kind: 'staff',
      roleNames: ['Organization admin', 'Branch admin'],
      permissions: ['a', 'b'],
      isOrganizationAdmin: true,
      enabledModules: ['students'],
    });
    expect(user.grants.map((g) => g.branchId)).toEqual([null, BRANCH]);
  });

  it('resolves a staff user with only organization-wide roles without asking for branches', async () => {
    const { db, academic, service } = caller();
    db.user.findUnique.mockResolvedValue(orgUser({ roles: [] }));
    await expect(service.resolve(token())).resolves.toMatchObject({ isOrganizationAdmin: false });
    expect(academic.branches).not.toHaveBeenCalled();
  });

  it('resolves a parent with their children, and a student with themselves', async () => {
    const { db, students, service } = caller();
    db.user.findUnique.mockResolvedValue(orgUser({ kind: 'PARENT', guardianId: 'g1' }));
    students.guardianStudentIds.mockResolvedValue(['s1', 's2']);
    await expect(service.resolve(token())).resolves.toMatchObject({
      kind: 'parent',
      studentIds: ['s1', 's2'],
    });
    db.user.findUnique.mockResolvedValue(orgUser({ kind: 'STUDENT', studentId: 's3' }));
    await expect(service.resolve(token())).resolves.toMatchObject({
      kind: 'student',
      studentIds: ['s3'],
    });
  });

  it('resolves a super admin with the state of two-step login', async () => {
    const { db, session, service } = caller();
    session.superAdminId = 'sa1' as never;
    for (const [extra, twoFactor] of [
      [{ totpEnabled: true }, 'on'],
      [{ totpSecret: 'x' }, 'pending'],
      [{}, 'off'],
    ] as const) {
      db.superAdmin.findUnique.mockResolvedValue(admin(extra));
      await expect(service.resolve(token('sa1', 'super_admin'))).resolves.toMatchObject({
        twoFactor,
      });
    }
    db.superAdmin.findUnique.mockResolvedValue(admin({ isActive: false }));
    await expect(service.resolve(token('sa1', 'super_admin'))).rejects.toThrow(
      'Account is not active',
    );
  });

  it('refuses a bad token, an ended or foreign session, and inactive people or organizations', async () => {
    const { db, tenant, session, service } = caller();
    await expect(service.resolve('nonsense')).rejects.toThrow(UnauthorizedException);
    await expect(service.resolve(token('u1', 'user', ''))).rejects.toThrow(
      'Your session has ended',
    );
    await expect(service.resolve(token('u2'))).rejects.toThrow('Your session has ended');
    session.endedAt = new Date() as never;
    await expect(service.resolve(token())).rejects.toThrow('Your session has ended');
    session.endedAt = null;
    db.user.findUnique.mockResolvedValue(orgUser({ status: 'INACTIVE' }));
    await expect(service.resolve(token())).rejects.toThrow('Account is not active');
    db.user.findUnique.mockResolvedValue(orgUser());
    tenant.organization.mockResolvedValue({ status: 'SUSPENDED' } as never);
    await expect(service.resolve(token())).rejects.toThrow('Your organization is suspended');
  });
});

describe('TwoFactorController', () => {
  function twoFactor(state: object) {
    const prisma = fakePrisma();
    const audit = fake<AuditService>();
    prisma.db.superAdmin.findUniqueOrThrow.mockResolvedValue(admin(state));
    prisma.superAdmin.findUniqueOrThrow.mockResolvedValue(admin(state));
    return { db: prisma.db, audit, controller: new TwoFactorController(prisma as never, audit) };
  }
  const user = superAdmin();

  it('sets up a secret and shows it with a QR code', async () => {
    const secret = authenticator.generateSecret();
    const { db, controller } = twoFactor({ totpSecret: seal(secret) });
    const pending = await controller.setup(user);
    expect(pending.secret).toBe(secret);
    expect(pending.qrCode).toMatch(/^data:image\/png;base64,/);
    expect(db.superAdmin.update.mock.calls[0][0].data.totpSecret).toMatch(/^v1\./);
  });

  it('refuses a second setup and a pending view without one', async () => {
    await expect(twoFactor({ totpEnabled: true }).controller.setup(user)).rejects.toThrow(
      'already on',
    );
    await expect(twoFactor({}).controller.pending(user)).rejects.toThrow(
      'No two-step login setup is waiting',
    );
  });

  it('switches on with a right code only', async () => {
    const secret = authenticator.generateSecret();
    const { db, controller } = twoFactor({ totpSecret: seal(secret) });
    await expect(controller.enable(user, { code: '000000' })).rejects.toThrow(
      'That code is not right',
    );
    await expect(
      controller.enable(user, { code: authenticator.generate(secret) }),
    ).resolves.toEqual({ twoFactor: 'on' });
    expect(db.superAdmin.update).toHaveBeenCalledWith({
      where: { id: user.id },
      data: { totpEnabled: true },
    });
    await expect(
      twoFactor({ totpEnabled: true }).controller.enable(user, { code: '1' }),
    ).rejects.toThrow('already on');
    await expect(twoFactor({}).controller.enable(user, { code: '1' })).rejects.toThrow(
      'Start the setup first',
    );
  });

  it('switches off with the password and a right code', async () => {
    const secret = authenticator.generateSecret();
    const { db, controller } = twoFactor({ totpEnabled: true, totpSecret: seal(secret) });
    await expect(
      controller.disable(user, { password: 'bad', code: authenticator.generate(secret) }),
    ).rejects.toThrow('The password or the code is not right');
    await expect(
      controller.disable(user, { password: 'Right@123', code: authenticator.generate(secret) }),
    ).resolves.toEqual({ twoFactor: 'off' });
    expect(db.superAdmin.update.mock.calls[0][0].data).toEqual({
      totpEnabled: false,
      totpSecret: null,
    });
    await expect(
      twoFactor({}).controller.disable(user, { password: 'x', code: '1' }),
    ).rejects.toThrow('Two-step login is not on');
  });
});

describe('AuthController and CallerController', () => {
  it('hand every route to their service', async () => {
    const auth = fake<AuthService>();
    const user = staff();
    const login = { email: 'a@x.in', password: 'p' };
    const controller = new AuthController(auth);
    await routes(controller, auth as never, [
      ['superAdminLogin', [login, '1.1.1.1'], 'superAdminLogin', [login, '1.1.1.1']],
      ['login', [login, undefined], 'userLogin', [login, null]],
      [
        'changePassword',
        [user, { currentPassword: 'a', newPassword: 'b' }],
        'changePassword',
        [user, 'a', 'b'],
      ],
      ['logout', [user], 'logout', [user]],
    ]);
    expect(controller.me(user)).toBe(user);
    const callers = fake<CallerService>();
    await routes(new CallerController(callers), callers as never, [
      ['resolve', [{ token: 't' }], 'resolve', ['t']],
    ]);
  });
});
