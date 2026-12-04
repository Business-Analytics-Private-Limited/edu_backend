/**
 * Writes the audit log: who changed what, and when (CLAUDE.md rule 6). It is MANDATORY for every
 * change (ADR-0027): each service's audit-coverage test fails when a method changes data without
 * calling it.
 *
 * Call it inside the same database transaction as the change:
 *
 *   await this.prisma.forOrganization(organizationId, async (db) => {
 *     const subject = await db.subject.create({ data });
 *     await this.audit.log(db, user, { action: 'create', entity: 'subject', entityId: subject.id });
 *   });
 *
 * Since the split into services (ADR-0040) the entry is written to the service's outbox in that
 * transaction, and the Audit service stores it a moment later (event "audit.entry"). So it is
 * still saved if and only if the change is.
 */
import { Injectable } from '@nestjs/common';
import { OutboxWriter, publishEvent } from '../events/outbox';

/**
 * Who did it. Usually the logged-in user (CurrentUser fits). For a login attempt it is the person
 * the email belongs to, or "unknown" with no id when the email belongs to nobody.
 */
export interface AuditActor {
  type: 'super_admin' | 'user' | 'unknown';
  id: string | null;
  name: string | null;
  organizationId: string | null;
}

/** Any JSON value (details of a change). */
export type AuditDetails =
  string | number | boolean | null | { readonly [key: string]: unknown } | readonly unknown[];

export interface AuditEntry {
  action: string; // "create", "update", "delete", "suspend", ...
  entity: string; // "organization", "branch", "user", ...
  entityId?: string;
  /** The organization the change belongs to. Defaults to the user's own organization. */
  organizationId?: string | null;
  /** The branch it happened at, if it belongs to one. Branch admins see only their branch's log. */
  branchId?: string | null;
  /** Anything useful to understand the change later. Never passwords. */
  details?: AuditDetails;
}

/** The "audit.entry" event, as the Audit service receives it. */
export interface AuditEntryEvent {
  organizationId: string | null;
  actorType: AuditActor['type'];
  actorId: string | null;
  actorName: string | null;
  branchId: string | null;
  action: string;
  entity: string;
  entityId: string | null;
  details: AuditDetails | null;
  /** When it happened (ISO time), not when the Audit service received it. */
  at: string;
}

@Injectable()
export class AuditService {
  async log(db: OutboxWriter, actor: AuditActor, entry: AuditEntry): Promise<void> {
    const event: AuditEntryEvent = {
      organizationId:
        entry.organizationId !== undefined ? entry.organizationId : actor.organizationId,
      actorType: actor.type,
      actorId: actor.id,
      actorName: actor.name,
      branchId: entry.branchId ?? null,
      action: entry.action,
      entity: entry.entity,
      entityId: entry.entityId ?? null,
      details: entry.details ?? null,
      at: new Date().toISOString(),
    };
    await publishEvent(db, 'audit.entry', event);
  }
}
