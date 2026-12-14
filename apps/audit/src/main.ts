/**
 * Starts the Audit service, on the port in AUDIT_URL (default 3108). Reached through the gateway.
 */
import { Logger } from '@nestjs/common';
import { servicePort } from '@app/common/services';
import { createApp } from './app';

async function bootstrap() {
  const app = await createApp();
  const port = servicePort('audit');
  await app.listen(port);
  Logger.log(`Audit service on http://localhost:${port}`, 'Bootstrap');
}

void bootstrap();
