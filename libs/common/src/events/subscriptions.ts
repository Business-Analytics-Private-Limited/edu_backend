/**
 * WHO LISTENS TO WHICH EVENT (ADR-0040). A service that changes something tells the others by
 * writing an event in the same transaction (outbox.ts); the relay then delivers it to every
 * service listed here.
 *
 * To listen to an event: add your service here, and register a handler in that service:
 *   events.on('student.deleted', async (payload) => { … })   (EventHandlers, event-handlers.ts)
 * A handler may be called twice for the same event (after a retry), so it must be safe to
 * repeat: use the event id, an upsert, or "delete if it exists".
 */
import type { ServiceName } from '../services';

export const SUBSCRIBERS: Record<string, ServiceName[]> = {
  // Every change of business data, from every service (AuditService.log).
  'audit.entry': ['audit'],
  // Students and guardians that were deleted: Identity removes their portal logins.
  'portal.logins.remove': ['identity'],
};

/** Payload of "portal.logins.remove". */
export interface PortalLoginsRemoved {
  organizationId: string;
  studentIds: string[];
  guardianIds: string[];
}

/** The services that receive an event. */
export function subscribersOf(eventName: string): ServiceName[] {
  return SUBSCRIBERS[eventName] ?? [];
}
