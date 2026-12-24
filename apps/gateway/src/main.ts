/**
 * Starts the API gateway on http://localhost:3000 (ADR-0040). The web and admin apps call only
 * this address; it sends each request to the right service.
 */
import { Logger } from '@nestjs/common';
import { createApp } from './app';

async function bootstrap() {
  const app = await createApp();
  const port = Number(process.env.PORT ?? 3000);
  await app.listen(port);
  Logger.log(`Gateway on http://localhost:${port}/api/v1`, 'Bootstrap');
  Logger.log(`API documentation on http://localhost:${port}/api/docs`, 'Bootstrap');
  Logger.log(`API playground on http://localhost:${port}/api/playground`, 'Bootstrap');
}

void bootstrap();
