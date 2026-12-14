import { describe, expect, it } from 'vitest';
import type { EventType } from '../generated/prisma/enums.js';
import { DEFAULT_WORK_TIME, dayKind, monthDays } from './attendance.js';
import { type SheetRecord, timesheetRow } from './timesheet-rules.js';

const r = (checkIn: string | null, checkOut: string | null, lateMinutes = 0, earlyMinutes = 0, absent = false): SheetRecord => ({ checkIn, checkOut, absent, lateMinutes, earlyMinutes });
// 2026-12: 23 ish kuni (shanba-yakshanbasiz)
const days = (holidays: string[] = []) => monthDays('2026-12').map((date) => ({ date, kind: dayKind(date, DEFAULT_WORK_TIME, new Set(holidays)) }));
const allWorked = () => new Map(days().filter((d) => d.kind === 'work').map((d) => [d.date, r('09:00', '18:00')]));
const base = { hiredAt: '2020-01-01', dismissedAt: null, today: '2027-01-15', eventOn: (): EventType | undefined => undefined };

describe('tabel qatori (Q14, Q16)', () => {
  it('workDays bayram kunlarini hisobga oladi', () => {
    expect(timesheetRow({ ...base, days: days(), records: allWorked() })).toMatchObject({ workDays: 23, worked: 23, absent: 0, diff: null });
    expect(timesheetRow({ ...base, days: days(['2026-12-08', '2026-12-31']), records: allWorked() })).toMatchObject({ workDays: 21, worked: 21 });
  });

  it('hodisa kunlari tegishli ustunga, davomatsiz kun — absent', () => {
    const records = allWorked();
    records.delete('2026-12-03');
    records.set('2026-12-04', r(null, null, 0, 0, true));
    const eventOn = (d: string): EventType | undefined => (d >= '2026-12-07' && d <= '2026-12-09' ? 'vacation' : d === '2026-12-10' ? 'day_off' : undefined);
    const row = timesheetRow({ ...base, days: days(), records, eventOn });
    expect(row).toMatchObject({ workDays: 23, worked: 17, vacation: 3, dayOff: 1, absent: 2 });
    expect(row.diff).toBe('Sababsiz kelmagan: 03.12, 04.12');
  });

  it('kechikish va erta ketish diff da', () => {
    const records = allWorked();
    records.set('2026-12-01', r('09:20', '18:00', 20));
    records.set('2026-12-02', r('10:05', '17:00', 65, 60));
    expect(timesheetRow({ ...base, days: days(), records }).diff).toBe('2 ta kechikish (jami 1 soat 25 daq.); 1 ta erta ketish (jami 1 soat)');
  });

  it('ishga kirgan va ketgan kunidan tashqari kunlar hisoblanmaydi', () => {
    const row = timesheetRow({ ...base, hiredAt: '2026-12-14', dismissedAt: '2026-12-18', days: days(), records: allWorked() });
    expect(row).toMatchObject({ workDays: 5, worked: 5 });
  });

  it('oy tugamagan: kelajak kunlari faqat workDays da', () => {
    const row = timesheetRow({ ...base, today: '2026-12-14', days: days(), records: allWorked() });
    expect(row).toMatchObject({ workDays: 23, worked: 10, absent: 0 });
    expect(row.diff).toBe('Oy tugamagan: 13 ish kuni hali hisoblanmadi');
  });
});
