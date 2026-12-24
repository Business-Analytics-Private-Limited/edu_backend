/**
 * Unit tests of a service's health check.
 */
import { HealthCheck } from './health-check';
import { HealthController } from './health.controller';
import { HealthModule } from './health.module';

describe('health', () => {
  it('is well when the database answers', async () => {
    const db = { $queryRaw: jest.fn().mockResolvedValue([1]) };
    const res = { status: jest.fn() };
    await expect(new HealthController(new HealthCheck(db)).check(res as never)).resolves.toEqual({
      status: 'ok',
      database: 'ok',
    });
    expect(res.status).not.toHaveBeenCalled();
  });

  it('answers 503 when the database does not', async () => {
    const db = { $queryRaw: jest.fn().mockRejectedValue(new Error('down')) };
    const res = { status: jest.fn() };
    await expect(new HealthController(new HealthCheck(db)).check(res as never)).resolves.toEqual({
      status: 'down',
      database: 'down',
    });
    expect(res.status).toHaveBeenCalledWith(503);
  });

  it('is well without a database (Portal)', async () => {
    await expect(new HealthCheck(null).run()).resolves.toEqual({ status: 'ok', database: 'none' });
  });

  it('wires the check with or without a database', () => {
    class Db {
      $queryRaw = jest.fn();
    }
    const withDb = HealthModule.forService(Db);
    const provider = withDb.providers![0] as { useFactory: (db: Db) => HealthCheck };
    expect(provider.useFactory(new Db())).toBeInstanceOf(HealthCheck);
    expect(
      (HealthModule.forService().providers![0] as { useValue: unknown }).useValue,
    ).toBeInstanceOf(HealthCheck);
  });
});
