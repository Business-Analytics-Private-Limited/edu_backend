/**
 * Starts the Evaluation service, on the port in EVALUATION_URL (default 3106). Reached through the gateway.
 */
import { Logger } from '@nestjs/common';
import { servicePort } from '@app/common/services';
import { createApp } from './app';

async function bootstrap() {
  const app = await createApp();
  const port = servicePort('evaluation');
  await app.listen(port);
  Logger.log(`Evaluation service on http://localhost:${port}`, 'Bootstrap');
}

void bootstrap();
