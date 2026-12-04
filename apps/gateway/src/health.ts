/**
 * GET /api/v1/health on the gateway: is the whole backend well? Asks every service's own
 * /api/v1/health at once (libs/common/src/health) and answers
 *   200 { status: 'ok',       database: 'ok',   services: { tenant: 'ok', … } }
 *   503 { status: 'degraded', database: 'down', services: { tenant: 'ok', students: 'down', … } }
 * Used by hosting platforms and by the frontend to show "backend connected".
 */
import { SERVICES, serviceUrl, type ServiceName } from '@app/common/services';

export type ServiceHealth = 'ok' | 'down';

/** Asks one service; anything but a quick 200 counts as down. Replaced in tests. */
export async function askService(service: ServiceName): Promise<ServiceHealth> {
  try {
    const res = await fetch(`${serviceUrl(service)}/api/v1/health`, {
      signal: AbortSignal.timeout(3000),
    });
    return res.ok ? 'ok' : 'down';
  } catch {
    return 'down';
  }
}

export async function platformHealth(
  ask: (service: ServiceName) => Promise<ServiceHealth> = askService,
) {
  const names = SERVICES.map((s) => s.name);
  const answers = await Promise.all(names.map((name) => ask(name)));
  const services = Object.fromEntries(names.map((name, i) => [name, answers[i]])) as Record<
    ServiceName,
    ServiceHealth
  >;
  const ok = answers.every((a) => a === 'ok');
  return {
    status: ok ? ('ok' as const) : ('degraded' as const),
    database: ok ? ('ok' as const) : ('down' as const),
    services,
  };
}
