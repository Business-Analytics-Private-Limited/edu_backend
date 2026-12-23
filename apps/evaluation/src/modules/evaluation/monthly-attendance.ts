/**
 * A STUDENT'S ATTENDANCE PER MONTH, as report cards and progress reports print it (ADR-0042,
 * ADR-0043): days marked, present, absent and late, from the Attendance service.
 */
import type { AttendanceClient, StudentAttendance } from '@app/common/clients/attendance.client';

export type MonthlyAttendance = ReturnType<typeof monthly>;

/**
 * Attendance per month, oldest first, and the totals. A half day counts as half present. A late
 * day is a present day; `late` says how many of the present days were late.
 */
export function monthly(attendance: StudentAttendance) {
  const months = new Map<
    string,
    { marked: number; present: number; absent: number; late: number }
  >();
  for (const day of attendance.days) {
    const month = day.date.slice(0, 7);
    if (!months.has(month)) months.set(month, { marked: 0, present: 0, absent: 0, late: 0 });
    const m = months.get(month)!;
    m.marked++;
    if (day.status === 'PRESENT' || day.status === 'LATE') m.present++;
    else if (day.status === 'HALF_DAY') {
      m.present += 0.5;
      m.absent += 0.5;
    } else if (day.status === 'ABSENT') m.absent++;
    // ON_LEAVE: neither, as in the attendance percentage (ADR-0039).
    if (day.status === 'LATE') m.late++;
  }
  const rows = [...months.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([month, m]) => ({ month, ...m }));
  const sum = (key: 'marked' | 'present' | 'absent' | 'late') =>
    rows.reduce((n, r) => n + r[key], 0);
  return {
    months: rows,
    marked: sum('marked'),
    present: sum('present'),
    absent: sum('absent'),
    late: sum('late'),
    percentage: attendance.percentage,
  };
}

/** How many students are asked for at the same time. */
const AT_ONCE = 10;

/**
 * Many students' attendance between two days, by student id. A student without any is left out,
 * and so is everyone when the Attendance service doesn't answer: a card without attendance is
 * better than no card.
 */
export async function attendanceOf(
  client: AttendanceClient,
  organizationId: string,
  studentIds: string[],
  from: string,
  to: string,
): Promise<Map<string, MonthlyAttendance>> {
  const result = new Map<string, MonthlyAttendance>();
  for (let i = 0; i < studentIds.length; i += AT_ONCE) {
    await Promise.all(
      studentIds.slice(i, i + AT_ONCE).map(async (id) => {
        const found = await client.forStudent(organizationId, id, from, to).catch(() => null);
        if (found && found.days.length > 0) result.set(id, monthly(found));
      }),
    );
  }
  return result;
}
