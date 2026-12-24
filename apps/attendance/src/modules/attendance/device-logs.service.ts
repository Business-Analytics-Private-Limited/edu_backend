import { Injectable } from '@nestjs/common';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

export interface CachedPoll {
  ok: boolean;
  message: string | null;
  punchCount: number;
  polledAt: Date;
}

export interface BranchLogsStatus {
  branchId: string;
  version: number;
  lastUpdatedAt: string;
}

export interface ArchivedPunchRow {
  id: string;
  organizationId: string;
  branchId: string;
  deviceId: string;
  deviceUserId: string;
  punchedAt: Date | string;
  state: 'PROCESSED' | 'UNMAPPED' | 'IGNORED';
  note: string | null;
  receivedAt: Date | string;
  deviceName?: string | null;
}

/**
 * Dedicated in-memory cache and change-tracker for biometric device logs & polls,
 * plus read helpers for past-day `.jsonl` archive files on disk.
 */
@Injectable()
export class DeviceLogsService {
  private readonly branchVersions = new Map<string, { version: number; lastUpdatedAt: string }>();
  private readonly punchCache = new Map<string, unknown[]>();
  private readonly pollCache = new Map<string, CachedPoll>();

  private archiveDir(organizationId: string): string {
    const root = process.env.PUNCH_ARCHIVE_DIR || join(process.cwd(), 'storage', 'punches');
    return join(root, organizationId);
  }

  /** Current cached version & timestamp for a branch (zero DB hit). */
  getStatus(branchId: string): BranchLogsStatus {
    const entry = this.branchVersions.get(branchId);
    if (!entry) {
      return { branchId, version: 0, lastUpdatedAt: new Date(0).toISOString() };
    }
    return { branchId, ...entry };
  }

  /** Bumps the branch version and invalidates its cached punch lists when data changes. */
  markUpdated(branchId: string): BranchLogsStatus {
    const prev = this.branchVersions.get(branchId);
    const next = {
      version: (prev?.version ?? 0) + 1,
      lastUpdatedAt: new Date().toISOString(),
    };
    this.branchVersions.set(branchId, next);
    for (const key of this.punchCache.keys()) {
      if (key.startsWith(`${branchId}|`)) {
        this.punchCache.delete(key);
      }
    }
    return { branchId, ...next };
  }

  /** Returns cached punch rows for (branchId, cacheKey), loading only on cache miss. */
  async getCachedPunches<T>(
    branchId: string,
    cacheKey: string,
    loader: () => Promise<T[]>,
  ): Promise<T[]> {
    const key = `${branchId}|${cacheKey || 'ALL'}`;
    const cached = this.punchCache.get(key) as T[] | undefined;
    if (cached) return cached;
    const fresh = await loader();
    this.punchCache.set(key, fresh);
    return fresh;
  }

  /** Returns a fresh-enough cached poll for a device (checking memory before DB). */
  async getLatestPoll(
    deviceId: string,
    maxAgeSec: number,
    loader: () => Promise<CachedPoll | null>,
  ): Promise<CachedPoll | null> {
    let poll = this.pollCache.get(deviceId) ?? null;
    if (!poll) {
      poll = await loader();
      if (poll) this.pollCache.set(deviceId, poll);
    }
    if (poll && Date.now() - poll.polledAt.getTime() < maxAgeSec * 1000) {
      return poll;
    }
    return null;
  }

  /** Records a completed poll in memory and bumps branch version if status or count changed. */
  recordPoll(deviceId: string, branchId: string, poll: CachedPoll): boolean {
    const prev = this.pollCache.get(deviceId);
    this.pollCache.set(deviceId, poll);
    const changed =
      !prev ||
      prev.ok !== poll.ok ||
      prev.punchCount !== poll.punchCount ||
      prev.message !== poll.message;
    if (changed) {
      this.markUpdated(branchId);
    }
    return changed;
  }

  /** Lists archived past dates (`YYYY-MM-DD`, newest first) available on disk for an org. */
  listArchivedDays(organizationId: string): string[] {
    const dir = this.archiveDir(organizationId);
    if (!existsSync(dir)) return [];
    return readdirSync(dir)
      .filter((name) => /^\d{4}-\d{2}-\d{2}\.jsonl$/.test(name))
      .map((name) => name.slice(0, 10))
      .sort((a, b) => b.localeCompare(a));
  }

  /** Reads archived punches for one past date (`YYYY-MM-DD`) and branch from disk. */
  readArchivedDay(
    organizationId: string,
    branchId: string,
    day: string,
    deviceNames: Map<string, string>,
    state?: string,
  ): ArchivedPunchRow[] {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return [];
    const file = join(this.archiveDir(organizationId), `${day}.jsonl`);
    if (!existsSync(file)) return [];
    const lines = readFileSync(file, 'utf8').split(/\r?\n/).filter(Boolean);
    const rows: ArchivedPunchRow[] = [];
    for (const line of lines) {
      try {
        const parsed = JSON.parse(line) as ArchivedPunchRow;
        if (parsed.branchId !== branchId) continue;
        if (state && parsed.state !== state) continue;
        rows.push({
          ...parsed,
          deviceName: deviceNames.get(parsed.deviceId) ?? null,
        });
      } catch {
        // Ignore malformed archive line
      }
    }
    rows.sort((a, b) => new Date(b.punchedAt).getTime() - new Date(a.punchedAt).getTime());
    return rows;
  }
}
