/**
 * Starts the Files service, on the port in FILES_URL (default 3107). Called by other services only.
 */
import { Logger } from '@nestjs/common';
import { servicePort } from '@app/common/services';
import { createApp } from './app';

async function bootstrap() {
  const app = await createApp();
  const port = servicePort('files');
  await app.listen(port);
  Logger.log(`Files service on http://localhost:${port}`, 'Bootstrap');
}

void bootstrap();
