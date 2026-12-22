/**
 * Starts the whole backend inside the test process: every service on a free port, then the
 * gateway in front of them, exactly as they run for real but without Docker. Tests call the
 * gateway, like the web app does.
 */
import type { INestApplication, Type } from '@nestjs/common';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { OutboxRelay } from '@app/common/events/outbox-relay';
import { SERVICES, type ServiceName } from '@app/common/services';
import { createApp as createGateway } from '../apps/gateway/src/app';
import { createApp as createAcademic } from '../apps/academic/src/app';
import { createApp as createAttendance } from '../apps/attendance/src/app';
import { createApp as createAudit } from '../apps/audit/src/app';
import { createApp as createEvaluation } from '../apps/evaluation/src/app';
import { createApp as createFiles } from '../apps/files/src/app';
import { createApp as createIdentity } from '../apps/identity/src/app';
import { createApp as createPortal } from '../apps/portal/src/app';
import { createApp as createStudents } from '../apps/students/src/app';
import { createApp as createTenant } from '../apps/tenant/src/app';

type AppFactory = (options: { logger?: false }) => Promise<INestApplication>;

const factories: Record<string, AppFactory> = {
  tenant: createTenant,
  identity: createIdentity,
  academic: createAcademic,
  students: createStudents,
  attendance: createAttendance,
  evaluation: createEvaluation,
  files: createFiles,
  audit: createAudit,
  portal: createPortal,
};

const running = new Map<ServiceName, INestApplication>();

/** Starts every service and the gateway; returns the gateway. */
export async function startPlatform(): Promise<INestApplication> {
  for (const info of SERVICES) {
    const app = await factories[info.name]({ logger: process.env.E2E_LOG ? undefined : false } as {
      logger?: false;
    });
    await app.listen(0, '127.0.0.1');
    const { port } = app.getHttpServer().address() as AddressInfo;
    process.env[info.urlSetting] = `http://127.0.0.1:${port}`;
    running.set(info.name, app);
  }
  const gateway = await createGateway({ logger: process.env.E2E_LOG ? undefined : false } as {
    logger?: false;
  });
  await gateway.init();

  // Closing the gateway (afterAll in every test file) stops the services too.
  const closeAll = async () => {
    await gateway.close();
    for (const app of running.values()) {
      // Open keep-alive connections from the gateway would keep close() waiting.
      app.getHttpServer().closeAllConnections();
      await app.close();
    }
    running.clear();
  };

  // Events (e.g. audit entries) reach other services a moment after the change. Before a test
  // reads the audit log, every outbox is sent, so the test sees what a person would a second
  // later instead of racing the relay.
  const handle = gateway.getHttpAdapter().getInstance() as (
    req: IncomingMessage,
    res: ServerResponse,
  ) => void;
  const server = createServer((req, res) => {
    if (!req.url?.includes('/audit-logs')) return handle(req, res);
    void flushEvents().then(() => handle(req, res));
  });

  return new Proxy(gateway, {
    get: (target, property, receiver) => {
      if (property === 'close') return closeAll;
      if (property === 'getHttpServer') return () => server;
      return Reflect.get(target, property, receiver);
    },
  });
}

/** Sends every service's waiting events now (twice: handling one may create another). */
export async function flushEvents(): Promise<void> {
  for (let round = 0; round < 2; round++) {
    for (const [name, app] of running) {
      // The Portal service has no database, so no outbox.
      if (name !== 'portal') await app.get(OutboxRelay).runOnce();
    }
  }
}

/** Something from inside a running service, e.g. its PrismaService, for checks in tests. */
export function fromService<T>(service: ServiceName, token: Type<T>): T {
  const app = running.get(service);
  if (!app) throw new Error(`Service "${service}" is not running`);
  return app.get(token);
}
