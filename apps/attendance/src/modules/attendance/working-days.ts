/**
 * Dates for attendance (plain functions).
 *
 *   todayIn('Asia/Kolkata')   -> "2026-10-02" (the date where the organization is)
 *   parseDay('2026-10-02')    -> Date at midnight UTC
 *
 * Which days are working days is decided by AttendanceSettingsService.dayInfo (weekly off days,
 * Academic holidays, the branch's exceptions).
 * Dates are calendar dates ("2026-10-02"), stored as midnight UTC, so their weekday is getUTCDay().
 */

export const WEEKDAYS = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
];

/** Today's date ("YYYY-MM-DD") in a time zone. */
export function todayIn(timeZone: string): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone }).format(new Date());
}

/** "2026-10-02" -> Date at midnight UTC, or null if it isn't a real date. */
export function parseDay(value: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value ? null : date;
}

export function isoDay(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/** The date `days` days before `day` ("YYYY-MM-DD"). */
export function daysBefore(day: string, days: number): string {
  const date = parseDay(day)!;
  date.setUTCDate(date.getUTCDate() - days);
  return isoDay(date);
}

/** Is a time zone name valid (e.g. "Asia/Kolkata")? */
export function isTimeZone(timeZone: string): boolean {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone });
    return true;
  } catch {
    return false;
  }
}

/** The day `days` days after `date` (a new Date). */
export function addDays(date: Date, days: number): Date {
  const next = new Date(date);
  next.setUTCDate(next.getUTCDate() + days);
  return next;
}

/** Every date from `from` to `to`, both included. */
export function eachDay(from: Date, to: Date): Date[] {
  const days: Date[] = [];
  for (let d = new Date(from); d <= to; d = addDays(d, 1)) days.push(d);
  return days;
}
