/**
 * WHICH SERVICE ANSWERS A REQUEST. Built from every service's Swagger document, so adding an
 * endpoint to a service is enough: the gateway learns it without a list to keep up to date.
 *
 *   GET /api/v1/students/7f3c…/attendance  →  matches "/api/v1/students/{id}/attendance"
 *                                            (attendance service)
 *
 * When two templates match, the one with more fixed words wins, e.g. "/students/import-runs"
 * (fixed) beats "/students/{id}". Two services with the same method and template are a mistake;
 * the gateway refuses to start then, instead of sending requests to the wrong one.
 */
import type { ServiceName } from '@app/common/services';

export interface Route {
  service: ServiceName;
  method: string; // GET, POST, ...
  template: string; // /api/v1/students/{id}
  pattern: RegExp;
  /** Number of fixed path parts: the higher, the more specific. */
  fixedParts: number;
}

/** The part of a Swagger (OpenAPI) document the gateway reads. */
export interface OpenApiDocument {
  paths?: Record<string, Record<string, unknown>>;
}

const METHODS = ['get', 'post', 'put', 'patch', 'delete'];

/** The routes of one service, from its Swagger document. */
export function routesOf(service: ServiceName, doc: OpenApiDocument): Route[] {
  const routes: Route[] = [];
  for (const [template, operations] of Object.entries(doc.paths ?? {})) {
    for (const method of Object.keys(operations)) {
      if (!METHODS.includes(method)) continue;
      routes.push({
        service,
        method: method.toUpperCase(),
        template,
        pattern: templateToPattern(template),
        fixedParts: template.split('/').filter((part) => part && !part.startsWith('{')).length,
      });
    }
  }
  return routes;
}

/** "/api/v1/students/{id}" → /^\/api\/v1\/students\/[^/]+\/?$/ */
export function templateToPattern(template: string): RegExp {
  const escaped = template
    .split(/\{[^}]+\}/)
    .map((piece) => piece.replace(/[.*+?^$()|[\]\\]/g, '\\$&'))
    .join('[^/]+');
  return new RegExp(`^${escaped}/?$`);
}

/** Throws when two services claim the same method and path. */
export function assertNoClashes(routes: Route[]): void {
  const seen = new Map<string, ServiceName>();
  for (const route of routes) {
    const key = `${route.method} ${route.template.replace(/\{[^}]+\}/g, '{}')}`;
    const other = seen.get(key);
    if (other && other !== route.service) {
      throw new Error(`${key} is offered by both ${other} and ${route.service}`);
    }
    seen.set(key, route.service);
  }
}

/** The route for a request, or undefined when no service has it. */
export function findRoute(routes: Route[], method: string, path: string): Route | undefined {
  // HEAD is answered like GET by every service.
  const wanted = method.toUpperCase() === 'HEAD' ? 'GET' : method.toUpperCase();
  let best: Route | undefined;
  for (const route of routes) {
    if (route.method !== wanted || !route.pattern.test(path)) continue;
    if (!best || route.fixedParts > best.fixedParts) best = route;
  }
  return best;
}

/** Any route with this path, whatever the method (to answer 405-like requests the same way). */
export function findAnyService(routes: Route[], path: string): ServiceName | undefined {
  return routes.find((route) => route.pattern.test(path))?.service;
}
