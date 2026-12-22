/**
 * Unit tests of events between services: publishing to the outbox, the relay that delivers them
 * to the listeners (and retries), and the receiving side.
 */
import { fake } from '../testing/fakes';
import type { ServiceClient } from '../clients/service-client';
import { EventHandlers } from './event-handlers';
import { EventsController } from './events.controller';
import { publishEvent } from './outbox';
import { OutboxRelay } from './outbox-relay';
import { subscribersOf } from './subscriptions';

describe('publishEvent', () => {
  it('writes the event to the outbox and returns its id', async () => {
    const create = jest.fn().mockResolvedValue({ id: 'e1' });
    await expect(publishEvent({ outboxEvent: { create } }, 'audit.entry', { a: 1 })).resolves.toBe(
      'e1',
    );
    expect(create).toHaveBeenCalledWith({ data: { name: 'audit.entry', payload: { a: 1 } } });
  });
});

describe('subscribersOf', () => {
  it('lists who listens to an event', () => {
    expect(subscribersOf('audit.entry')).toEqual(['audit']);
    expect(subscribersOf('portal.logins.remove')).toEqual(['identity']);
    expect(subscribersOf('nobody.listens')).toEqual([]);
  });
});

describe('OutboxRelay', () => {
  function setup(rows: unknown[]) {
    const tx = { $queryRaw: jest.fn().mockResolvedValue(rows), $executeRaw: jest.fn() };
    const store = { $transaction: jest.fn((work: (db: typeof tx) => unknown) => work(tx)) };
    const client = fake<ServiceClient>();
    const relay = new OutboxRelay(store as never, client, 10);
    return { tx, client, relay };
  }

  it('posts each waiting event to every listener and marks it sent', async () => {
    const { tx, client, relay } = setup([{ id: 'e1', name: 'audit.entry', payload: { a: 1 } }]);
    client.post.mockResolvedValue(undefined);
    await relay.runOnce();
    expect(client.post).toHaveBeenCalledWith('audit', '/internal/events', {
      body: { id: 'e1', name: 'audit.entry', payload: { a: 1 } },
    });
    expect(tx.$executeRaw.mock.calls[0][0].join('?')).toContain('set sent_at = now()');
  });

  it('keeps a failed event for later, with the error', async () => {
    const { tx, client, relay } = setup([{ id: 'e1', name: 'audit.entry', payload: {} }]);
    client.post.mockRejectedValue(new Error('audit down'));
    await relay.runOnce();
    const [sql, ...values] = tx.$executeRaw.mock.calls[0];
    expect(sql.join('?')).toContain('attempts = attempts + 1');
    expect(values).toContain('audit down');
  });

  it('survives a failed run and runs one at a time', async () => {
    const { tx, relay } = setup([]);
    tx.$queryRaw.mockRejectedValue(new Error('db down'));
    const first = relay.runOnce();
    expect(relay.runOnce()).toBe(first);
    await expect(first).resolves.toBeUndefined();
  });

  it('runs on a timer unless switched off, and stops on shutdown', async () => {
    jest.useFakeTimers();
    const { tx, relay } = setup([]);
    relay.onApplicationBootstrap();
    jest.advanceTimersByTime(25);
    expect(tx.$queryRaw).toHaveBeenCalled();
    await relay.onApplicationShutdown();
    jest.useRealTimers();

    process.env.EVENT_RELAY = 'off';
    const off = setup([]);
    off.relay.onApplicationBootstrap();
    await off.relay.onApplicationShutdown();
    expect(off.tx.$queryRaw).not.toHaveBeenCalled();
    delete process.env.EVENT_RELAY;
  });
});

describe('EventHandlers and EventsController', () => {
  it('hands a delivered event to every handler of its name', async () => {
    const handlers = new EventHandlers();
    const first = jest.fn();
    const second = jest.fn();
    handlers.on('student.deleted', first);
    handlers.on('student.deleted', second);
    await new EventsController(handlers).receive({
      id: 'e1',
      name: 'student.deleted',
      payload: { x: 1 },
    });
    expect(first).toHaveBeenCalledWith({ x: 1 }, 'e1');
    expect(second).toHaveBeenCalledWith({ x: 1 }, 'e1');
  });

  it('accepts an event nobody handles (only a warning)', async () => {
    await expect(
      new EventHandlers().dispatch({ id: 'e', name: 'x', payload: {} }),
    ).resolves.toBeUndefined();
  });
});
