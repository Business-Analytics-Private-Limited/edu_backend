/**
 * Builds the gateway's app. Used by main.ts and by the end-to-end tests.
 */
import type { INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { GatewayModule } from './gateway.module';
import { setupGateway } from './setup-gateway';

export async function createApp(options: { logger?: false } = {}): Promise<INestApplication> {
  // bodyParser off: the gateway passes request bodies on without reading them.
  const app = await NestFactory.create(GatewayModule, { ...options, bodyParser: false });
  await setupGateway(app);
  return app;
}
