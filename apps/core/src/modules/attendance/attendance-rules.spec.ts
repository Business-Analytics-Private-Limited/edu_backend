// Unit tests of the attendance rules that need no database (ADR-0021, ADR-0039): percentages,
// period marks, device punches against a shift, the manual / biometric merge rule, and reading
// imports, device lines and exports.
import {
  atLocalTime,
  dayFromPeriods,
  emptyCounts,
  mergeWins,
  percentage,
  readStatus,
  statusFromPunches,
  timeOf,
  type ShiftRule,
} from './attendance-rules';
import { readDay } from './attendance-import.service';
import { readIclockLines } from './punches.service';
import { toCsv } from './report-export';

const IST = 'Asia/Kolkata';
const at = (time: string) => atLocalTime('2026-12-03', time, IST);
const shift: ShiftRule = {
  startsAt: '09:00',
  endsAt: '16:00',
  graceMinutes: 10,
  halfDayAfterMinutes: 120,
  earlyLeaveMinutes: 15,
  minFullDayMinutes: 240,
};

describe('percentage', () => {
  it('is null when nothing is counted, and leave does not count against the student', () => {
    expect(percentage(emptyCounts())).toBeNull();
    expect(percentage({ ...emptyCounts(), ON_LEAVE: 4 })).toBeNull();
    expect(percentage({ ...emptyCounts(), PRESENT: 3, ABSENT: 1, ON_LEAVE: 5 })).toBe(75);
  });

  it('counts late fully and a half day half', () => {
    expect(percentage({ ...emptyCounts(), LATE: 1, HALF_DAY: 1, ABSENT: 1 })).toBe(50);
    expect(percentage({ ...emptyCounts(), PRESENT: 2, ABSENT: 1 })).toBe(66.7);
  });
});

describe('dayFromPeriods', () => {
  it('works out the day from its periods', () => {
    expect(dayFromPeriods([])).toBeNull();
    expect(dayFromPeriods(['ON_LEAVE', 'ON_LEAVE'])).toBe('ON_LEAVE');
    expect(dayFromPeriods(['ABSENT', 'ABSENT'])).toBe('ABSENT');
    expect(dayFromPeriods(['PRESENT', 'ABSENT'])).toBe('PRESENT');
    expect(dayFromPeriods(['LATE', 'PRESENT', 'ABSENT'])).toBe('LATE');
    expect(dayFromPeriods(['PRESENT', 'ABSENT', 'ABSENT'])).toBe('HALF_DAY');
    expect(dayFromPeriods(['HALF_DAY', 'ABSENT'])).toBe('HALF_DAY');
    expect(dayFromPeriods(['ON_LEAVE', 'PRESENT', 'ABSENT'])).toBe('PRESENT');
  });
});

describe('statusFromPunches', () => {
  it('without a shift any punch is present; first punch in, last punch out', () => {
    const r = statusFromPunches([at('17:00'), at('08:55'), at('12:00')], null, IST);
    expect(r).toMatchObject({ status: 'PRESENT', note: null });
    expect(timeOf(r!.inTime, IST)).toBe('08:55');
    expect(timeOf(r!.outTime!, IST)).toBe('17:00');
    expect(statusFromPunches([], shift, IST)).toBeNull();
  });

  it('applies grace, late and half day by arrival', () => {
    expect(statusFromPunches([at('09:10')], shift, IST)!.status).toBe('PRESENT');
    expect(statusFromPunches([at('09:25')], shift, IST)).toMatchObject({
      status: 'LATE',
      note: 'Late by 25 min',
      outTime: null,
    });
    expect(statusFromPunches([at('11:30')], shift, IST)!.status).toBe('HALF_DAY');
  });

  it('notes an early leave, and makes a short day a half day', () => {
    const early = statusFromPunches([at('09:00'), at('15:30')], shift, IST)!;
    expect(early).toMatchObject({ status: 'PRESENT', note: 'Left 30 min early' });
    const short = statusFromPunches([at('09:00'), at('12:00')], shift, IST)!;
    expect(short.status).toBe('HALF_DAY');
    expect(short.note).toContain('Worked 180 min');
  });
});

describe('mergeWins', () => {
  it('lets a person replace anything and keeps approved leave from devices', () => {
    expect(mergeWins(null, 'BIOMETRIC', 'MANUAL_WINS')).toBe(true);
    expect(mergeWins('BIOMETRIC', 'MANUAL', 'BIOMETRIC_WINS')).toBe(true);
    expect(mergeWins('LEAVE', 'BIOMETRIC', 'BIOMETRIC_WINS')).toBe(false);
    expect(mergeWins('BIOMETRIC', 'BIOMETRIC', 'MANUAL_WINS')).toBe(true);
  });

  it('follows the organization rule between a person and a device', () => {
    expect(mergeWins('MANUAL', 'BIOMETRIC', 'MANUAL_WINS')).toBe(false);
    expect(mergeWins('IMPORT', 'BIOMETRIC', 'MANUAL_WINS')).toBe(false);
    expect(mergeWins('MANUAL', 'BIOMETRIC', 'BIOMETRIC_WINS')).toBe(true);
  });
});

describe('reading imports and devices', () => {
  it('reads statuses in many spellings', () => {
    expect(readStatus(' p ')).toBe('PRESENT');
    expect(readStatus('Half day')).toBe('HALF_DAY');
    expect(readStatus('half-day')).toBe('HALF_DAY');
    expect(readStatus('LV')).toBe('ON_LEAVE');
    expect(readStatus('maybe')).toBeNull();
  });

  it('reads days as dd/mm/yyyy or yyyy-mm-dd', () => {
    expect(readDay('3/12/2026')).toBe('2026-12-03');
    expect(readDay('03-12-2026')).toBe('2026-12-03');
    expect(readDay('2026-12-03')).toBe('2026-12-03');
    expect(readDay('31/02/2026')).toBeNull();
    expect(readDay('yesterday')).toBeNull();
  });

  it('turns a wall-clock time in India into the right moment', () => {
    expect(atLocalTime('2026-12-03', '09:05', IST).toISOString()).toBe('2026-12-03T03:35:00.000Z');
    expect(atLocalTime('2026-12-03', '00:10:30', IST).toISOString()).toBe(
      '2026-12-02T18:40:30.000Z',
    );
  });

  it('reads ZKTeco / eSSL ATTLOG lines and skips anything else', () => {
    const body =
      '1042\t2026-12-03 09:02:11\t0\t1\r\nbad line\n\t2026-12-03 09:00:00\n7\t2026-12-03 9:00\n';
    const punches = readIclockLines(body, IST);
    expect(punches).toHaveLength(1);
    expect(punches[0].deviceUserId).toBe('1042');
    expect(punches[0].punchedAt.toISOString()).toBe('2026-12-03T03:32:11.000Z');
  });
});

describe('CSV export', () => {
  it('starts with a BOM, quotes commas and makes formulas safe', () => {
    const csv = toCsv({
      title: 'T',
      subtitle: '',
      columns: [
        { key: 'name', label: 'Name' },
        { key: 'n', label: 'Days' },
      ],
      rows: [
        { name: '=HYPERLINK("x")', n: -1 },
        { name: 'Rao, Anil', n: 3 },
      ],
    }).toString('utf8');
    expect(csv.charCodeAt(0)).toBe(0xfeff);
    expect(csv).toContain(`"'=HYPERLINK(""x"")",-1`);
    expect(csv).toContain('"Rao, Anil",3');
  });
});
