/**
 * Starts the Students service, on the port in STUDENTS_URL (default 3104). Reached through the gateway.
 */
import { Logger } from '@nestjs/common';
import { servicePort } from '@app/common/services';
import { createApp } from './app';

async function bootstrap() {
  const app = await createApp();
  const port = servicePort('students');
  await app.listen(port);
  Logger.log(`Students service on http://localhost:${port}`, 'Bootstrap');
}

void bootstrap();
