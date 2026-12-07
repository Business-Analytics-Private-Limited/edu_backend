/**
 * Starts the Academic service, on the port in ACADEMIC_URL (default 3103). Reached through the gateway.
 */
import { Logger } from '@nestjs/common';
import { servicePort } from '@app/common/services';
import { createApp } from './app';

async function bootstrap() {
  const app = await createApp();
  const port = servicePort('academic');
  await app.listen(port);
  Logger.log(`Academic service on http://localhost:${port}`, 'Bootstrap');
}

void bootstrap();
