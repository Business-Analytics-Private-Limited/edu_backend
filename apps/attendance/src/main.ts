/**
 * Starts the Attendance service, on the port in ATTENDANCE_URL (default 3105). Reached through
 * the gateway; biometric devices call it directly on /iclock/... (see app.ts).
 */
import { Logger } from '@nestjs/common';
import { servicePort } from '@app/common/services';
import { createApp } from './app';

async function bootstrap() {
  const app = await createApp();
  const port = servicePort('attendance');
  await app.listen(port);
  Logger.log(`Attendance service on http://localhost:${port}`, 'Bootstrap');
}

void bootstrap();
