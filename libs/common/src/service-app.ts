/**
 * Builds a service's app with the settings every service shares (ADR-0040). Each service's
 * app.ts calls it; main.ts and the end-to-end tests use that.
 *
 *   export const createApp = (options = {}) =>
 *     createServiceApp(AuditModule, { name: 'audit', title: 'Audit service', ...options });
 *
 * Not here, because the gateway does them for the whole platform: security headers, CORS, the
 * joined API documentation.
 */
import { INestApplication, RequestMethod, Type, ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { json, urlencoded } from 'express';
import { requestContextMiddleware } from './context/request-context';
import { RequestLoggerMiddleware } from './middleware/request-logger.middleware';
import { PrismaExceptionFilter } from './filters/prisma-exception.filter';
import type { ServiceName } from './services';

export interface ServiceAppOptions {
  name: ServiceName;
  /** Shown in the service's own API document, e.g. "Students service". */
  title: string;
  /** false = no logs (tests). */
  logger?: false;
  /** Largest JSON body accepted (default 1mb). */
  bodyLimit?: string;
  /** Paths served WITHOUT the /api/v1 prefix, besides internal/* (e.g. devices' iclock/*). */
  unprefixedPaths?: string[];
  /** Runs before the body is read, e.g. a plain-text parser for a path. */
  beforeBodyParsers?: (app: INestApplication) => void;
}

export async function createServiceApp(
  module: Type<unknown>,
  options: ServiceAppOptions,
): Promise<INestApplication> {
  process.env.SERVICE_NAME ??= options.name;
  const app = await NestFactory.create(module, {
    ...(options.logger === false ? { logger: false } : {}),
    bodyParser: false,
  });

  app.use(requestContextMiddleware);
  // One log line per request: GET /api/v1/students 200 12ms (silent when logger is false).
  const requestLogger = new RequestLoggerMiddleware();
  app.use(requestLogger.use.bind(requestLogger));
  options.beforeBodyParsers?.(app);
  app.use(json({ limit: options.bodyLimit ?? '1mb' }));
  app.use(urlencoded({ extended: true, limit: options.bodyLimit ?? '1mb' }));

  // Public routes start with /api/v1, like before the split. Internal routes (/internal/...)
  // are only for other parts of the backend; the gateway never sends requests there.
  const unprefixed = ['internal/*path', ...(options.unprefixedPaths ?? [])];
  app.setGlobalPrefix('api/v1', {
    exclude: unprefixed.map((path) => ({ path, method: RequestMethod.ALL })),
  });

  // The gateway passes on the visitor's address in X-Forwarded-For; believe it only from there.
  (app.getHttpAdapter().getInstance() as { set(name: string, value: unknown): void }).set(
    'trust proxy',
    process.env.TRUST_PROXY ?? 'loopback',
  );

  // Checks every request body and query against its DTO class:
  //   whitelist            drops fields the DTO doesn't declare
  //   forbidNonWhitelisted  ...and answers 400 if someone sends them anyway
  //   transform            turns "2" into 2 where the DTO says number
  app.useGlobalPipes(
    new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }),
  );

  // Database errors like "email already used" become clear 409 / 404 answers.
  app.useGlobalFilters(new PrismaExceptionFilter(app.getHttpAdapter()));

  // The service's own API document. The gateway reads it to learn the service's routes and joins
  // all of them at http://localhost:3000/api/docs.
  const document = SwaggerModule.createDocument(
    app,
    new DocumentBuilder().setTitle(options.title).setVersion('0.3.0').addBearerAuth().build(),
  );
  SwaggerModule.setup('api/docs', app, document);
  return app;
}
