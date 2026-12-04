/**
 * Works out WHO is calling, once, at the gateway (ADR-0040). Filled in when the Identity
 * service exists; until then every service checks the login token itself.
 */
import { Injectable } from '@nestjs/common';
import type { IncomingMessage } from 'node:http';

@Injectable()
export class CallerContextService {
  /** Headers that tell the service who is calling. */
  async headersFor(_req: IncomingMessage): Promise<Record<string, string>> {
    return {};
  }
}
