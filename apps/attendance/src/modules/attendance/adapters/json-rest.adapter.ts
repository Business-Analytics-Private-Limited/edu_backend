/**
 * JSON/REST Biometric Adapter: polls REST APIs returning JSON attendance logs.
 * Configurable via `adapterConfig`:
 *   method ("GET" | "POST"), authType ("bearer" | "basic" | "none"),
 *   dataPath ("data" | "logs" | "punches"), userIdField, timestampField, tzOffset, headers.
 */
import { Injectable } from '@nestjs/common';
import {
  parseDeviceTimestamp,
  type BiometricAdapter,
  type BiometricPullResult,
  type BiometricPunchPayload,
  type PullDeviceConfig,
} from './biometric-adapter.interface';

const USER_FIELDS = [
  'deviceUserId',
  'admNo',
  'adm_no',
  'admissionNo',
  'empCode',
  'userId',
  'UserID',
  'pin',
];
const TIME_FIELDS = [
  'punchedAt',
  'punchTime',
  'punch_time',
  'timestamp',
  'LogDate',
  'dateTime',
  'time',
];

function pickField(
  row: Record<string, unknown>,
  preferred: string | undefined,
  fallbacks: string[],
): string {
  if (preferred && row[preferred] !== undefined && row[preferred] !== null) {
    return String(row[preferred]).trim();
  }
  for (const k of fallbacks) {
    if (row[k] !== undefined && row[k] !== null) return String(row[k]).trim();
  }
  return '';
}

@Injectable()
export class JsonRestAdapter implements BiometricAdapter {
  readonly protocol = 'JSON_REST';

  async pullLogs(
    device: PullDeviceConfig,
    fromDate: string,
    toDate: string,
  ): Promise<BiometricPullResult> {
    const started = Date.now();
    const cfg = (device.adapterConfig ?? {}) as Record<string, unknown>;
    const method = String(cfg.method ?? 'GET').toUpperCase() === 'POST' ? 'POST' : 'GET';
    const authType = String(cfg.authType ?? (device.apiUsername ? 'basic' : 'none')).toLowerCase();
    const tzOffset = String(cfg.tzOffset ?? '+05:30');
    const timeoutMs = Number(cfg.timeoutMs ?? 30_000);

    const headers: Record<string, string> = {
      Accept: 'application/json',
      ...((cfg.headers as Record<string, string>) ?? {}),
    };
    if (authType === 'bearer' && device.apiPassword) {
      headers.Authorization = `Bearer ${device.apiPassword}`;
    } else if (authType === 'basic' && (device.apiUsername || device.apiPassword)) {
      const token = Buffer.from(`${device.apiUsername ?? ''}:${device.apiPassword ?? ''}`).toString(
        'base64',
      );
      headers.Authorization = `Basic ${token}`;
    }

    let url = device.pullUrl;
    let body: string | undefined;
    if (method === 'GET') {
      const sep = url.includes('?') ? '&' : '?';
      url = `${url}${sep}serialNo=${encodeURIComponent(device.serialNo)}&fromDate=${encodeURIComponent(fromDate)}&toDate=${encodeURIComponent(toDate)}`;
    } else {
      headers['Content-Type'] = 'application/json';
      body = JSON.stringify({
        serialNo: device.serialNo,
        fromDate,
        toDate,
      });
    }

    try {
      const res = await fetch(url, {
        method,
        headers,
        body,
        signal: AbortSignal.timeout(timeoutMs),
      });
      const json = (await res.json()) as unknown;
      return this.parseJsonResponse(res.status, json, Date.now() - started, cfg, tzOffset);
    } catch (error) {
      return {
        ok: false,
        httpStatus: 0,
        durationMs: Date.now() - started,
        message: error instanceof Error ? error.message.slice(0, 250) : 'JSON pull failed',
        punches: [],
      };
    }
  }

  /** Exposed for unit testing with arbitrary JSON payloads. */
  parseJsonResponse(
    httpStatus: number,
    payload: unknown,
    durationMs = 0,
    cfg: Record<string, unknown> = {},
    tzOffset = '+05:30',
  ): BiometricPullResult {
    const ok = httpStatus >= 200 && httpStatus < 300;
    let rows: unknown[] = [];
    if (Array.isArray(payload)) {
      rows = payload;
    } else if (payload && typeof payload === 'object') {
      const obj = payload as Record<string, unknown>;
      const dataPath = typeof cfg.dataPath === 'string' ? cfg.dataPath : undefined;
      const candidate = dataPath
        ? obj[dataPath]
        : (obj.punches ?? obj.logs ?? obj.data ?? obj.records ?? obj.items);
      if (Array.isArray(candidate)) rows = candidate;
    }

    const userField = typeof cfg.userIdField === 'string' ? cfg.userIdField : undefined;
    const timeField = typeof cfg.timestampField === 'string' ? cfg.timestampField : undefined;
    const punches: BiometricPunchPayload[] = [];
    for (const item of rows) {
      if (!item || typeof item !== 'object') continue;
      const rec = item as Record<string, unknown>;
      const deviceUserId = pickField(rec, userField, USER_FIELDS);
      const timeStr = pickField(rec, timeField, TIME_FIELDS);
      const punchedAt = parseDeviceTimestamp(timeStr, tzOffset);
      if (!deviceUserId || !punchedAt) continue;
      punches.push({ deviceUserId, punchedAt });
    }

    return {
      ok,
      httpStatus,
      durationMs,
      message: ok ? `Fetched ${punches.length} log(s)` : `HTTP ${httpStatus}`,
      punches,
    };
  }
}
