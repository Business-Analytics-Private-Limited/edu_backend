/**
 * Starts the whole backend inside the test process: every service on a free port, then the
 * gateway in front of them, exactly as they run for real but without Docker. Tests call the
 * gateway, like the web app does.
 */
import type { INestApplication, Type } from '@nestjs/common';
import type { AddressInfo } from 'node:net';
import { SERVICES, type ServiceName } from '@app/common/services';
import { createApp as createGateway } from '../apps/gateway/src/app';
import { createApp as createCore } from '../apps/core/src/app';

type AppFactory = (options: { logger?: false }) => Promise<INestApplication>;

const factories: Record<string, AppFactory> = {
  core: createCore,
};

const running = new Map<ServiceName, INestApplication>();

/** Starts every service and the gateway; returns the gateway. */
export async function startPlatform(): Promise<INestApplication> {
  for (const info of SERVICES) {
    const app = await factories[info.name]({ logger: false });
    await app.listen(0, '127.0.0.1');
    const { port } = app.getHttpServer().address() as AddressInfo;
    process.env[info.urlSetting] = `http://127.0.0.1:${port}`;
    running.set(info.name, app);
  }
  const gateway = await createGateway({ logger: false });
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
  return new Proxy(gateway, {
    get: (target, property, receiver) =>
      property === 'close' ? closeAll : Reflect.get(target, property, receiver),
  });
}

/** Something from inside a running service, e.g. its PrismaService, for checks in tests. */
export function fromService<T>(service: ServiceName, token: Type<T>): T {
  const app = running.get(service);
  if (!app) throw new Error(`Service "${service}" is not running`);
  return app.get(token);
}
