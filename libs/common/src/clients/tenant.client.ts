/**
 * Calls to the Tenant service (organizations, their settings and modules; ADR-0040).
 */
import { Injectable } from '@nestjs/common';
import { ServiceClient } from './service-client';

@Injectable()
export class TenantClient {
  constructor(private readonly client: ServiceClient) {}

  /** Organization names by id (organizations that don't exist are left out). */
  async organizationNames(ids: string[]): Promise<Map<string, string>> {
    if (!ids.length) return new Map();
    const rows = await this.client.get<{ id: string; name: string }[]>(
      'tenant',
      '/internal/organizations/names',
      { query: { ids } },
    );
    return new Map(rows.map((row) => [row.id, row.name]));
  }
}
