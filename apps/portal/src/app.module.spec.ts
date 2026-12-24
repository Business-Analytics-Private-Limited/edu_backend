/**
 * The Portal service's wiring: every module, controller and service can be built together, as
 * when the service starts (the database is a test double).
 */
import { compileService } from '@app/common/testing/fakes';
import { AppModule } from './app.module';

describe('Portal service', () => {
  it('builds all its parts', async () => {
    const service = await compileService(AppModule, null);
    expect(service.get(AppModule)).toBeInstanceOf(AppModule);
    await service.close();
  });
});
