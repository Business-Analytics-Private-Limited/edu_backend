/**
 * The event handlers of one service, by event name. The relay of another service delivers an
 * event to POST /internal/events (events.controller.ts), which calls the handler here.
 *
 *   constructor(events: EventHandlers) {
 *     events.on('audit.entry', (payload, eventId) => this.save(payload, eventId));
 *   }
 */
import { Injectable, Logger } from '@nestjs/common';

export type EventHandler = (payload: unknown, eventId: string) => Promise<void>;

export interface DeliveredEvent {
  id: string;
  name: string;
  payload: unknown;
}

@Injectable()
export class EventHandlers {
  private readonly logger = new Logger('Events');
  private readonly handlers = new Map<string, EventHandler[]>();

  on(name: string, handler: EventHandler): void {
    this.handlers.set(name, [...(this.handlers.get(name) ?? []), handler]);
  }

  /** Runs every handler of the event. An event nobody here handles is accepted and ignored. */
  async dispatch(event: DeliveredEvent): Promise<void> {
    const handlers = this.handlers.get(event.name) ?? [];
    if (!handlers.length) this.logger.warn(`No handler for "${event.name}"`);
    for (const handler of handlers) await handler(event.payload, event.id);
  }
}
