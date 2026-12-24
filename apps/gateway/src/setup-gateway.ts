/**
 * Settings of the gateway. Used by main.ts and by the end-to-end tests.
 */
import type { INestApplication } from '@nestjs/common';
import { SwaggerModule } from '@nestjs/swagger';
import type { NextFunction, Request, Response } from 'express';
import helmet from 'helmet';
import { joinDocuments } from './docs';
import { GatewayService } from './gateway.service';
import { platformHealth } from './health';
import { playground } from './playground';
import { RouteTableService } from './route-table.service';

export async function setupGateway(app: INestApplication) {
  // Security headers on every answer.
  app.use(helmet());

  // The web apps' servers forward the visitor's address; believed only from these addresses.
  (app.getHttpAdapter().getInstance() as { set(name: string, value: unknown): void }).set(
    'trust proxy',
    process.env.TRUST_PROXY ?? 'loopback',
  );

  // Browsers may call the API only from our frontends (CORS_ORIGINS in .env).
  const origins = (process.env.CORS_ORIGINS ?? '').split(',').filter(Boolean);
  app.enableCors({ origin: origins });

  const routes = app.get(RouteTableService);
  await routes.refresh();

  // The whole API's documentation, joined from every service:
  //   http://localhost:3000/api/docs        Swagger UI
  //   http://localhost:3000/api/docs-json   the same as JSON (import into Postman)
  const publicUrl = process.env.API_PUBLIC_URL ?? `http://localhost:${process.env.PORT ?? 3000}`;
  // Built on every request (not once), so services started after the gateway still appear.
  SwaggerModule.setup('api/docs', app, () => joinDocuments(routes.documents, publicUrl), {
    swaggerOptions: { persistAuthorization: true },
    patchDocumentOnRequest: async () => joinDocuments(await routes.currentDocuments(), publicUrl),
  });

  // Every endpoint in the order of use, to try out: http://localhost:3000/api/playground
  app.use(playground());

  // The whole backend's health: the gateway asks every service (health.ts).
  app.use('/api/v1/health', (req: Request, res: Response, next: NextFunction) => {
    if (req.method !== 'GET' || (req.path !== '/' && req.path !== '')) return next();
    platformHealth()
      .then((health) => res.status(health.status === 'ok' ? 200 : 503).json(health))
      .catch(next);
  });

  // Everything else goes to a service.
  const gateway = app.get(GatewayService);
  app.use((req: Request, res: Response, next: NextFunction) => {
    if (req.path.startsWith('/api/docs')) return next();
    gateway.handle(req, res).catch(next);
  });
}
