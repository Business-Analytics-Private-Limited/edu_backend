/**
 * Sends the outbox's events to the services that listen (ADR-0040).
 *
 * Every half second (EVENT_RELAY_INTERVAL_MS) it takes the oldest unsent events and posts each
 * one to every listener's POST /internal/events. An event is marked sent only when every
 * listener accepted it; otherwise it is tried again later, with a growing pause, and the error
 * is kept in the row (last_error) for whoever investigates.
 *
 * Several copies of a service may run: each takes different rows (FOR UPDATE SKIP LOCKED).
 */
import { Logger, OnApplicationBootstrap, OnApplicationShutdown } from '@nestjs/common';
import { ServiceClient } from '../clients/service-client';
import { subscribersOf } from './subscriptions';

interface OutboxRow {
  id: string;
  name: string;
  payload: unknown;
  attempts: number;
}

/** The part of a service's Prisma client the relay needs. */
export interface OutboxStore {
  $transaction<T>(
    work: (db: OutboxStoreTx) => Promise<T>,
    options?: { timeout?: number; maxWait?: number },
  ): Promise<T>;
}
export interface OutboxStoreTx {
  $queryRaw<T>(query: TemplateStringsArray, ...values: unknown[]): Promise<T>;
  $executeRaw(query: TemplateStringsArray, ...values: unknown[]): Promise<number>;
}

const BATCH = 100;

export class OutboxRelay implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger('OutboxRelay');
  private timer: NodeJS.Timeout | null = null;
  private running: Promise<void> | null = null;

  constructor(
    private readonly store: OutboxStore,
    private readonly client: ServiceClient,
    private readonly intervalMs = Number(process.env.EVENT_RELAY_INTERVAL_MS ?? 500),
  ) {}

  onApplicationBootstrap() {
    if (process.env.EVENT_RELAY === 'off') return;
    this.timer = setInterval(() => void this.runOnce(), this.intervalMs);
    this.timer.unref();
  }

  async onApplicationShutdown() {
    if (this.timer) clearInterval(this.timer);
    await this.running;
  }

  /** Sends what is waiting now. Safe to call at any time; one run at a time. */
  runOnce(): Promise<void> {
    this.running ??= this.sendWaiting()
      .catch((error: Error) => this.logger.warn(`Relay run failed: ${error.message}`))
      .finally(() => (this.running = null));
    return this.running;
  }

  private async sendWaiting(): Promise<void> {
    await this.store.$transaction(
      async (db) => {
        // Rows that failed before wait 2^attempts seconds (at most about 17 minutes).
        const rows = await db.$queryRaw<OutboxRow[]>`
        select id, name, payload, attempts from outbox_events
        where sent_at is null
          and (attempts = 0 or last_tried_at < now() - make_interval(secs => power(2, least(attempts, 10))))
        order by created_at
        limit ${BATCH}
        for update skip locked`;
        for (const row of rows) {
          try {
            await this.deliver(row);
            await db.$executeRaw`update outbox_events set sent_at = now() where id = ${row.id}::uuid`;
          } catch (error) {
            const message = (error as Error).message.slice(0, 500);
            await db.$executeRaw`
            update outbox_events
            set attempts = attempts + 1, last_error = ${message}, last_tried_at = now()
            where id = ${row.id}::uuid`;
            this.logger.warn(`Event ${row.name} ${row.id} not delivered: ${message}`);
          }
        }
      },
      { timeout: 120_000 },
    );
  }

  private async deliver(row: OutboxRow): Promise<void> {
    for (const service of subscribersOf(row.name)) {
      await this.client.post(service, '/internal/events', {
        body: { id: row.id, name: row.name, payload: row.payload },
      });
    }
  }
}
