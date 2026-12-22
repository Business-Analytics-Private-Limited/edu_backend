/**
 * Writes an event to the service's outbox, IN THE SAME TRANSACTION as the change it describes:
 *
 *   await this.prisma.forOrganization(organizationId, async (db) => {
 *     const student = await db.student.update(…);
 *     await publishEvent(db, 'student.updated', { id: student.id, … });
 *   });
 *
 * So the event exists if and only if the change was saved. The relay (outbox-relay.ts) sends it
 * to the services that listen (subscriptions.ts) a moment later, and again until they accept it.
 */

/** The part of a service's Prisma client that writes outbox rows (table outbox_events). */
export interface OutboxWriter {
  outboxEvent: {
    create(args: { data: { name: string; payload: object } }): Promise<{ id: string }>;
  };
}

/** Returns the event's id. */
export async function publishEvent(
  db: OutboxWriter,
  name: string,
  payload: object,
): Promise<string> {
  const event = await db.outboxEvent.create({ data: { name, payload } });
  return event.id;
}
