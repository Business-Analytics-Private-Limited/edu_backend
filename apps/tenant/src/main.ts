/**
 * Starts the Tenant service, on the port in TENANT_URL (default 3101). Reached through the gateway.
 */
import { Logger } from '@nestjs/common';
import { servicePort } from '@app/common/services';
import { createApp } from './app';

async function bootstrap() {
  const app = await createApp();
  const port = servicePort('tenant');
  await app.listen(port);
  Logger.log(`Tenant service on http://localhost:${port}`, 'Bootstrap');
}

void bootstrap();
