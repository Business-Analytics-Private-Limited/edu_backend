/**
 * Keeps the gateway's route table (route-table.ts) up to date.
 *
 * At start it reads every service's Swagger document (GET <service>/api/docs-json). A service
 * that isn't up yet is asked again later: a request for a path no service has makes the gateway
 * read the documents again (at most every few seconds), so starting the services in any order
 * works.
 */
import { Injectable, Logger } from '@nestjs/common';
import { SERVICES, serviceUrl, type ServiceName } from '@app/common/services';
import { assertNoClashes, findRoute, OpenApiDocument, Route, routesOf } from './route-table';

/** Reads one service's Swagger document. Replaced in tests. */
export type DocumentFetcher = (service: ServiceName) => Promise<OpenApiDocument>;

const fetchDocument: DocumentFetcher = async (service) => {
  const res = await fetch(`${serviceUrl(service)}/api/docs-json`, {
    signal: AbortSignal.timeout(5000),
  });
  if (!res.ok) throw new Error(`answered ${res.status}`);
  return (await res.json()) as OpenApiDocument;
};

@Injectable()
export class RouteTableService {
  private readonly logger = new Logger('Routes');
  private routes: Route[] = [];
  /** Each service's last Swagger document, joined into one at /api/docs (docs.ts). */
  readonly documents = new Map<ServiceName, OpenApiDocument>();
  private loaded = new Set<ServiceName>();
  private lastRefresh = 0;
  private refreshing: Promise<void> | null = null;

  /** Services the gateway sends requests to. */
  services: ServiceName[] = SERVICES.map((s) => s.name);
  /** How often a missing route may trigger a new read of the documents. */
  refreshEveryMs = 3000;
  fetcher: DocumentFetcher = fetchDocument;

  /** The route for a request; reads the documents again if nothing matches. */
  async find(method: string, path: string): Promise<Route | undefined> {
    const route = findRoute(this.routes, method, path);
    if (route) return route;
    if (Date.now() - this.lastRefresh >= this.refreshEveryMs || this.loaded.size === 0) {
      await this.refresh();
      return findRoute(this.routes, method, path);
    }
    return undefined;
  }

  /**
   * Every service's document for /api/docs. A service that hadn't started when the gateway did
   * is asked again first, so the documentation is never left empty after a start in any order.
   */
  async currentDocuments(): Promise<Map<ServiceName, OpenApiDocument>> {
    const missing = this.loaded.size < this.services.length;
    if (missing && Date.now() - this.lastRefresh >= this.refreshEveryMs) await this.refresh();
    return this.documents;
  }

  /** Reads every service's document again. Services that don't answer keep their old routes. */
  refresh(): Promise<void> {
    this.refreshing ??= this.load().finally(() => {
      this.refreshing = null;
      this.lastRefresh = Date.now();
    });
    return this.refreshing;
  }

  private async load(): Promise<void> {
    const byService = new Map<ServiceName, Route[]>();
    for (const route of this.routes) {
      byService.set(route.service, [...(byService.get(route.service) ?? []), route]);
    }
    await Promise.all(
      this.services.map(async (service) => {
        try {
          const doc = await this.fetcher(service);
          this.documents.set(service, doc);
          byService.set(service, routesOf(service, doc));
          if (!this.loaded.has(service)) this.logger.log(`Routes of "${service}" loaded`);
          this.loaded.add(service);
        } catch (error) {
          this.logger.warn(`Service "${service}" not reachable: ${(error as Error).message}`);
        }
      }),
    );
    const routes = [...byService.values()].flat();
    assertNoClashes(routes);
    this.routes = routes;
  }
}
