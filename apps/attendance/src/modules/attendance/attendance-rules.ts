/**
 * THE RULES OF ATTENDANCE as plain functions (no database), so they are easy to read and to
 * test (attendance-rules.spec.ts). ADR-0021, ADR-0039.
 *
 *   percentage(counts)                         86.7, or null when nothing is counted yet
 *   dayFromPeriods(['PRESENT', 'ABSENT', ...]) the day's status from period marks
 *   statusFromPunches(times, shift, timeZone)  PRESENT / LATE / HALF_DAY, in and out, early leave
 *   mergeWins(existing, incoming, rule)        does a new mark replace the current one?
 */
import type {
  AttendanceMergeRule,
  AttendanceSource,
  AttendanceStatus,
} from '@eduplatform/prisma-attendance';

export type Counts = Record<AttendanceStatus, number>;

export const emptyCounts = (): Counts =>
  ({
    PRESENT: 0,
    ABSENT: 0,
    LATE: 0,
    HALF_DAY: 0,
    ON_LEAVE: 0,
    HOLIDAY: 0,
  }) as Counts;

/**
 * Attendance percentage: present and late count fully, a half day half; days on leave don't
 * count against the student. null when there is nothing to count yet.
 */
export function percentage(c: Counts): number | null {
  const counted = c.PRESENT + c.LATE + c.HALF_DAY + c.ABSENT;
  if (counted === 0) return null;
  return Math.round(((c.PRESENT + c.LATE + c.HALF_DAY / 2) / counted) * 1000) / 10;
}

/**
 * The day's status when attendance is marked per period:
 *   - every period on leave                  -> ON_LEAVE
 *   - attended at least half of the periods  -> PRESENT (LATE if late in the first period)
 *   - attended some, but less than half      -> HALF_DAY
 *   - attended none                          -> ABSENT
 * "Attended" = present or late (a half day in a period counts half). Leave periods don't count.
 */
export function dayFromPeriods(statuses: AttendanceStatus[]): AttendanceStatus | null {
  if (statuses.length === 0) return null;
  const counted = statuses.filter((s) => s !== 'ON_LEAVE' && (s as string) !== 'HOLIDAY');
  if (counted.length === 0) {
    return statuses.includes('ON_LEAVE') ? 'ON_LEAVE' : ('HOLIDAY' as AttendanceStatus);
  }
  const attended = counted.reduce(
    (sum, s) => sum + (s === 'PRESENT' || s === 'LATE' ? 1 : s === 'HALF_DAY' ? 0.5 : 0),
    0,
  );
  if (attended === 0) return 'ABSENT';
  if (attended * 2 >= counted.length) return statuses[0] === 'LATE' ? 'LATE' : 'PRESENT';
  return 'HALF_DAY';
}

export interface ShiftRule {
  /** "09:00" */
  startsAt: string;
  endsAt: string;
  graceMinutes: number;
  halfDayAfterMinutes: number;
  earlyLeaveMinutes: number;
  minFullDayMinutes: number;
}

/** "09:30" -> 570 (minutes after midnight). */
export function minutesOf(time: string): number {
  const [h, m] = time.split(':').map(Number);
  return h * 60 + m;
}

/** Minutes after midnight of a moment, in a time zone. */
export function localMinutes(at: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(at);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0);
  return get('hour') * 60 + get('minute');
}

/** The calendar date ("YYYY-MM-DD") of a moment in a time zone. */
export function localDay(at: Date, timeZone: string): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone }).format(at);
}

export interface PunchResult {
  status: AttendanceStatus;
  inTime: Date;
  /** The last punch, when there is more than one. */
  outTime: Date | null;
  /** Words for the remark, e.g. "Late by 25 min; left early". */
  note: string | null;
}

/**
 * The day's status from one person's punches on one day:
 *   - first punch = in, last punch = out (when there are two or more);
 *   - in after start + grace -> LATE; after start + halfDayAfterMinutes -> HALF_DAY;
 *   - worked less than minFullDayMinutes (when it is set and there is an out punch) -> HALF_DAY;
 *   - out before end - earlyLeaveMinutes -> "left early" in the note (and HALF_DAY when the
 *     time worked is under the minimum).
 * Without a shift, any punch means PRESENT.
 */
/** Filters out punches closer than `duplicateWindowMinutes` to the previous kept punch. */
export function deduplicatePunches(punches: Date[], duplicateWindowMinutes = 0): Date[] {
  if (punches.length === 0) return [];
  const sorted = [...punches].sort((a, b) => a.getTime() - b.getTime());
  if (duplicateWindowMinutes <= 0) return sorted;
  const minGapMs = duplicateWindowMinutes * 60_000;
  const kept: Date[] = [sorted[0]];
  for (let i = 1; i < sorted.length; i++) {
    if (sorted[i].getTime() - kept[kept.length - 1].getTime() >= minGapMs) {
      kept.push(sorted[i]);
    }
  }
  return kept;
}

export interface PeriodRule {
  number: number;
  name: string;
  startsAt: string;
  endsAt: string;
  slotType?: string;
  trackBiometric?: boolean;
  graceMinutes?: number;
}

/** Evaluates punches against a single dynamic period window. */
export function periodStatusFromPunches(
  punches: Date[],
  period: PeriodRule,
  timeZone: string,
  duplicateWindowMinutes = 0,
): PunchResult | null {
  if (period.trackBiometric === false) return null;
  if (period.slotType === 'BREAK' || period.slotType === 'LUNCH') return null;
  const sorted = deduplicatePunches(punches, duplicateWindowMinutes);
  const start = minutesOf(period.startsAt);
  const end = minutesOf(period.endsAt);
  const grace = period.graceMinutes ?? 10;
  // Allow punches up to 15 min before period start (arrival for class) until period end.
  const matching = sorted.filter((p) => {
    const m = localMinutes(p, timeZone);
    return m >= start - 15 && m <= end;
  });
  if (matching.length === 0) return null;
  const inTime = matching[0];
  const outTime = matching.length > 1 ? matching[matching.length - 1] : null;
  const arrived = localMinutes(inTime, timeZone);
  const status: AttendanceStatus = arrived > start + grace ? 'LATE' : 'PRESENT';
  const note = status === 'LATE' ? `Late by ${arrived - start} min` : null;
  return { status, inTime, outTime, note };
}

export function statusFromPunches(
  punches: Date[],
  shift: ShiftRule | null,
  timeZone: string,
  duplicateWindowMinutes = 0,
): PunchResult | null {
  const sorted = deduplicatePunches(punches, duplicateWindowMinutes);
  if (sorted.length === 0) return null;
  const inTime = sorted[0];
  const outTime = sorted.length > 1 ? sorted[sorted.length - 1] : null;
  if (!shift) return { status: 'PRESENT', inTime, outTime, note: null };

  const notes: string[] = [];
  const start = minutesOf(shift.startsAt);
  const end = minutesOf(shift.endsAt);
  const arrived = localMinutes(inTime, timeZone);
  let status: AttendanceStatus = 'PRESENT';
  if (arrived > start + shift.halfDayAfterMinutes) {
    status = 'HALF_DAY';
    notes.push(`Arrived ${arrived - start} min late`);
  } else if (arrived > start + shift.graceMinutes) {
    status = 'LATE';
    notes.push(`Late by ${arrived - start} min`);
  }
  if (outTime) {
    const left = localMinutes(outTime, timeZone);
    if (left < end - shift.earlyLeaveMinutes) notes.push(`Left ${end - left} min early`);
    const worked = Math.round((outTime.getTime() - inTime.getTime()) / 60_000);
    if (shift.minFullDayMinutes > 0 && worked < shift.minFullDayMinutes) {
      status = 'HALF_DAY';
      notes.push(`Worked ${worked} min`);
    }
  }
  return { status, inTime, outTime, note: notes.length ? notes.join('; ') : null };
}

/**
 * Does an incoming mark replace the current record of the same day?
 *   - nothing yet: yes;
 *   - approved leave is never replaced by a device;
 *   - a person (MANUAL / IMPORT) and a device: MANUAL_WINS keeps the person's mark (the default:
 *     a teacher saw the student), BIOMETRIC_WINS lets the device replace it;
 *   - a device and a device: yes (later punches update the times);
 *   - a person's mark always replaces anything (it is a correction with a reason when needed).
 */
export function mergeWins(
  existing: AttendanceSource | null,
  incoming: AttendanceSource,
  rule: AttendanceMergeRule,
): boolean {
  if (!existing) return true;
  if (incoming !== 'BIOMETRIC') return true;
  if (existing === 'LEAVE') return false;
  if (existing === 'BIOMETRIC') return true;
  return rule === 'BIOMETRIC_WINS';
}

/** Accepts "P", "present", "Half day", "LV" ... for imports. null = not a status. */
export function readStatus(value: string): AttendanceStatus | null {
  const v = value
    .trim()
    .toUpperCase()
    .replace(/[\s-]+/g, '_');
  const words: Record<string, AttendanceStatus> = {
    P: 'PRESENT',
    PRESENT: 'PRESENT',
    A: 'ABSENT',
    ABSENT: 'ABSENT',
    L: 'LATE',
    LATE: 'LATE',
    H: 'HALF_DAY',
    HD: 'HALF_DAY',
    HALF_DAY: 'HALF_DAY',
    HALFDAY: 'HALF_DAY',
    LV: 'ON_LEAVE',
    LEAVE: 'ON_LEAVE',
    ON_LEAVE: 'ON_LEAVE',
    HOL: 'HOLIDAY' as AttendanceStatus,
    HOLIDAY: 'HOLIDAY' as AttendanceStatus,
  };
  return words[v] ?? null;
}

/** Short letters for registers and exports. */
export const SHORT: Record<string, string> = {
  PRESENT: 'P',
  ABSENT: 'A',
  LATE: 'L',
  HALF_DAY: 'H',
  ON_LEAVE: 'Lv',
  HOLIDAY: 'Hd',
};

/** The moment of a wall-clock time ("09:05" or "09:05:30") on a day ("2026-12-03") in a time zone. */
export function atLocalTime(day: string, time: string, timeZone: string): Date {
  const [y, m, d] = day.split('-').map(Number);
  const [h, mi, sec = 0] = time.split(':').map(Number);
  const guess = Date.UTC(y, m - 1, d, h, mi, sec);
  // How far the zone is from UTC at that moment (e.g. +330 minutes for India).
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date(guess));
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0);
  const asUtc = Date.UTC(
    get('year'),
    get('month') - 1,
    get('day'),
    get('hour'),
    get('minute'),
    sec,
  );
  return new Date(guess - (asUtc - guess));
}

/** "09:05" of a moment in a time zone. */
export function timeOf(at: Date, timeZone: string): string {
  const minutes = localMinutes(at, timeZone);
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
}
