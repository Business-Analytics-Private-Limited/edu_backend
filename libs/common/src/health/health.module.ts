/**
 * The health check of one service (GET /api/v1/health).
 *
 * In the service's root module:   HealthModule.forService(PrismaService)
 * A service without a database:   HealthModule.forService()
 */
import { DynamicModule, Module, Type } from '@nestjs/common';
import { HealthCheck, type HealthDatabase } from './health-check';
import { HealthController } from './health.controller';

@Module({})
export class HealthModule {
  static forService(prisma?: Type<HealthDatabase>): DynamicModule {
    return {
      module: HealthModule,
      controllers: [HealthController],
      providers: [
        prisma
          ? { provide: HealthCheck, inject: [prisma], useFactory: (db) => new HealthCheck(db) }
          : { provide: HealthCheck, useValue: new HealthCheck(null) },
      ],
    };
  }
}
