/**
 * SENDING AN ALERT on one channel (ADR-0039).
 *
 *   APP    shown in the portal and on the alerts screen: always "SENT".
 *   EMAIL  no email provider is chosen yet: kept as "LOGGED" (shown, not delivered).
 *   SMS    no SMS provider is chosen yet (e.g. MSG91): kept as "LOGGED".
 *
 * When the owner picks providers, add them here (read their keys from .env); nothing else in
 * the module changes. Provider-neutral on purpose (CLAUDE.md: hosting is undecided).
 */
import { Injectable, Logger } from '@nestjs/common';
import type { AttendanceAlertChannel, AttendanceAlertStatus } from '@eduplatform/prisma-attendance';

@Injectable()
export class AlertSender {
  private readonly logger = new Logger(AlertSender.name);

  async send(
    channel: AttendanceAlertChannel,
    recipient: string | null,
    message: string,
  ): Promise<AttendanceAlertStatus> {
    if (channel === 'APP') return 'SENT';
    if (!recipient) return 'FAILED';
    // No provider yet: say so in the server log (without the message, which names a child).
    this.logger.log(`${channel} alert kept (no provider set up yet), ${message.length} characters`);
    return 'LOGGED';
  }
}
