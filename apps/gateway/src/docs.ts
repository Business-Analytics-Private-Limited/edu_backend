/**
 * One API document for the whole platform at http://localhost:3000/api/docs, joined from every
 * service's own document, so the frontend team and Postman see one API as before.
 */
import type { OpenAPIObject } from '@nestjs/swagger';
import type { ServiceName } from '@app/common/services';
import type { OpenApiDocument } from './route-table';

type Doc = OpenApiDocument & {
  tags?: { name: string }[];
  components?: { schemas?: Record<string, unknown> };
};

export function joinDocuments(
  documents: Map<ServiceName, OpenApiDocument>,
  publicUrl: string,
): OpenAPIObject {
  const paths: Record<string, Record<string, unknown>> = {};
  const schemas: Record<string, unknown> = {};
  const tags = new Map<string, { name: string }>();
  for (const doc of documents.values() as Iterable<Doc>) {
    for (const [path, operations] of Object.entries(doc.paths ?? {})) {
      paths[path] = { ...(paths[path] ?? {}), ...operations };
    }
    Object.assign(schemas, doc.components?.schemas ?? {});
    for (const tag of doc.tags ?? []) tags.set(tag.name, tag);
  }
  return {
    openapi: '3.0.0',
    info: {
      title: 'EduPlatform API',
      description:
        'Log in with POST /auth/login (organization users) or /auth/super-admin/login, ' +
        'copy the accessToken, then press "Authorize" and paste it.',
      version: '0.3.0',
    },
    servers: [{ url: publicUrl, description: 'This server' }],
    tags: [...tags.values()],
    paths: paths as OpenAPIObject['paths'],
    components: {
      schemas: schemas as NonNullable<OpenAPIObject['components']>['schemas'],
      securitySchemes: { bearer: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' } },
    },
  };
}
