/**
 * THE FILES SERVICE (ADR-0023, ADR-0040): stores uploaded files (student documents, the report
 * card logo) and gives them back. Only other services call it (files.controller.ts).
 */
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ThrottlerModule } from '@nestjs/throttler';
import { EventsModule } from '@app/common/events/events.module';
import { SERVICE_GUARDS } from '@app/common/guards/service-guards';
import { FilesController } from './files/files.controller';
import { FilesService } from './files/files.service';
import { Storage } from './files/storage';
import { PrismaModule } from './prisma/prisma.module';
import { PrismaService } from './prisma/prisma.service';
import { HealthModule } from '@app/common/health/health.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 300 }]),
    PrismaModule,
    EventsModule.forService(PrismaService),
    HealthModule.forService(PrismaService),
  ],
  controllers: [FilesController],
  providers: [Storage, FilesService, ...SERVICE_GUARDS],
})
export class AppModule {}
