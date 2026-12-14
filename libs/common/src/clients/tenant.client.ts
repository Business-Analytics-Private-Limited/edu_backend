/**
 * Calls to the Tenant service: organizations, their settings and their modules (ADR-0040).
 */
import { Injectable } from '@nestjs/common';
import type { CurrentUser } from '../current-user';
import { ServiceClient } from './service-client';

import type { OrganizationType } from '../organization-types';

export type { OrganizationType };

/** An organization with its settings, as other services need it. */
export interface OrganizationInfo {
  id: string;
  name: string;
  slug: string;
  code: string;
  type: OrganizationType;
  status: 'ACTIVE' | 'SUSPENDED';
  levelNames: string[];
  weeklyOffDays: number[];
  timeZone: string;
  admissionNumbering: 'MANUAL' | 'AUTOMATIC';
  admissionNoPattern: string | null;
  contactName: string | null;
  contactEmail: string | null;
  contactPhone: string | null;
  createdAt: string;
  updatedAt: string;
  /** Keys of the modules switched on, e.g. ["academic", "students"]. */
  enabledModules: string[];
}

/** Settings other services may change (each writes its own audit entry for the change). */
export type OrganizationSettings = Partial<
  Pick<
    OrganizationInfo,
    'levelNames' | 'weeklyOffDays' | 'timeZone' | 'admissionNumbering' | 'admissionNoPattern'
  >
>;

@Injectable()
export class TenantClient {
  constructor(private readonly client: ServiceClient) {}

  /** One organization with its settings and modules; 404 when it doesn't exist. */
  organization(id: string, as?: CurrentUser | null): Promise<OrganizationInfo> {
    return this.client.get<OrganizationInfo>('tenant', `/internal/organizations/${id}`, { as });
  }

  /** Changes settings; the caller writes the audit entry. Returns the organization. */
  updateSettings(
    id: string,
    settings: OrganizationSettings,
    as?: CurrentUser | null,
  ): Promise<OrganizationInfo> {
    return this.client.patch<OrganizationInfo>('tenant', `/internal/organizations/${id}/settings`, {
      as,
      body: settings,
    });
  }

  /** Ids of organizations, e.g. the active ones with a module switched on. */
  organizationIds(filter: { status?: 'ACTIVE' | 'SUSPENDED'; module?: string } = {}) {
    return this.client.get<string[]>('tenant', '/internal/organizations', { query: filter });
  }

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
