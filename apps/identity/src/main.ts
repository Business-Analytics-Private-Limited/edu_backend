/**
 * Starts the Identity service, on the port in IDENTITY_URL (default 3102). Reached through the gateway.
 */
import { Logger } from '@nestjs/common';
import { servicePort } from '@app/common/services';
import { createApp } from './app';

async function bootstrap() {
  const app = await createApp();
  const port = servicePort('identity');
  await app.listen(port);
  Logger.log(`Identity service on http://localhost:${port}`, 'Bootstrap');
}

void bootstrap();
