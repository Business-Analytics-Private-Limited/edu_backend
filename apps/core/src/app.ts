/**
 * Builds the core service's app (the part of the old single backend not yet moved to its own
 * service, ADR-0040). Used by main.ts and by the end-to-end tests.
 */
import type { INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { setupApp } from './setup-app';

export async function createApp(options: { logger?: false } = {}): Promise<INestApplication> {
  const app = await NestFactory.create(AppModule, options);
  setupApp(app);
  return app;
}
