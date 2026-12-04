/**
 * Starts the core service. It is reached through the gateway (apps/gateway), on the port in
 * CORE_URL (default 3100).
 */
import { Logger } from '@nestjs/common';
import { servicePort } from '@app/common/services';
import { createApp } from './app';

async function bootstrap() {
  const app = await createApp();
  const port = servicePort('core');
  await app.listen(port);
  Logger.log(`Core service on http://localhost:${port}`, 'Bootstrap');
}

void bootstrap();
