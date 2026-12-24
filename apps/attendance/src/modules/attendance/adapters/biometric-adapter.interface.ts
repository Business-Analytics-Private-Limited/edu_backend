/**
 * Pluggable interface for PULL-based biometric attendance adapters (SOAP/XML, JSON/REST, etc.).
 * New device models or protocols only need a new class implementing `BiometricAdapter`.
 */
export interface PullDeviceConfig {
  id: string;
  serialNo: string;
  protocol: string;
  pullUrl: string;
  apiUsername?: string | null;
  apiPassword?: string | null;
  adapterConfig?: Record<string, unknown> | null;
}

export interface BiometricPunchPayload {
  deviceUserId: string;
  punchedAt: Date;
}

export interface BiometricPullResult {
  ok: boolean;
  httpStatus: number;
  durationMs: number;
  message: string;
  punches: BiometricPunchPayload[];
}

export interface BiometricAdapter {
  readonly protocol: string;
  pullLogs(
    device: PullDeviceConfig,
    fromDate: string,
    toDate: string,
  ): Promise<BiometricPullResult>;
}

/** Parses a timestamp string, appending `defaultTz` (e.g. "+05:30") if no offset is present. */
export function parseDeviceTimestamp(raw: string, defaultTz = '+05:30'): Date | null {
  const s = raw.trim();
  if (!s) return null;
  const hasZone = /([Zz]|[+-]\d{2}:?\d{2})$/.test(s);
  const normalized = s.includes('T') ? s : s.replace(' ', 'T');
  const d = new Date(hasZone ? normalized : `${normalized}${defaultTz}`);
  return Number.isNaN(d.getTime()) ? null : d;
}
