/**
 * Starts the Portal service, on the port in PORTAL_URL (default 3109). Reached through the gateway.
 */
import { Logger } from '@nestjs/common';
import { servicePort } from '@app/common/services';
import { createApp } from './app';

async function bootstrap() {
  const app = await createApp();
  const port = servicePort('portal');
  await app.listen(port);
  Logger.log(`Portal service on http://localhost:${port}`, 'Bootstrap');
}

void bootstrap();
