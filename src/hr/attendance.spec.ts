import { describe, expect, it } from 'vitest';
import { type CoveringEvent, coveringEvent, DEFAULT_WORK_TIME, dayKind, monthDays, timing } from './attendance.js';

const wt = DEFAULT_WORK_TIME;
const none = new Set<string>();

describe('davomat qoidalari (Q5, Q13, Q14)', () => {
  it('kun turi: shanba-yakshanba dam olish, bayram ustun', () => {
    expect(dayKind('2026-12-14', wt, none)).toBe('work'); // dushanba
    expect(dayKind('2026-12-12', wt, none)).toBe('weekend'); // shanba
    expect(dayKind('2026-12-13', wt, none)).toBe('weekend'); // yakshanba
    expect(dayKind('2026-12-14', wt, new Set(['2026-12-14']))).toBe('holiday');
    expect(dayKind('2026-12-12', wt, new Set(['2026-12-12']))).toBe('holiday');
    expect(dayKind('2026-12-12', { ...wt, weekendDays: [0] }, none)).toBe('work');
  });

  it('kechikish va erta ketish ish vaqtidan', () => {
    expect(timing('09:20', '18:00', 'work', wt)).toEqual({ lateMinutes: 20, earlyMinutes: 0 });
    expect(timing('08:45', '17:30', 'work', wt)).toEqual({ lateMinutes: 0, earlyMinutes: 30 });
    expect(timing('10:05', '19:10', 'work', { ...wt, start: '10:00', end: '19:00' })).toEqual({ lateMinutes: 5, earlyMinutes: 0 });
    expect(timing(null, null, 'work', wt)).toEqual({ lateMinutes: 0, earlyMinutes: 0 });
  });

  it('dam olish va bayram kunida kechikish hisoblanmaydi', () => {
    expect(timing('11:00', '14:00', 'weekend', wt)).toEqual({ lateMinutes: 0, earlyMinutes: 0 });
    expect(timing('11:00', '14:00', 'holiday', wt)).toEqual({ lateMinutes: 0, earlyMinutes: 0 });
  });

  it('hodisa kodi: faqat faol, hisobot kutilayotgan yoki yakunlangan hodisa', () => {
    const ev = (status: CoveringEvent['status']): CoveringEvent => ({ type: 'vacation', status, start: '2026-12-10', end: '2026-12-20' });
    for (const s of ['active', 'report_due', 'closed'] as const) expect(coveringEvent('2026-12-15', [ev(s)])?.type).toBe('vacation');
    for (const s of ['draft', 'submitted', 'approved_l1', 'order_pending', 'rejected', 'cancelled'] as const) expect(coveringEvent('2026-12-15', [ev(s)])).toBeUndefined();
  });

  it("hodisa kodi: chegaralar kiradi, tashqarisi yo'q", () => {
    const e: CoveringEvent = { type: 'trip', status: 'active', start: '2026-12-10', end: '2026-12-12' };
    expect(coveringEvent('2026-12-10', [e])).toBe(e);
    expect(coveringEvent('2026-12-12', [e])).toBe(e);
    expect(coveringEvent('2026-12-09', [e])).toBeUndefined();
    expect(coveringEvent('2026-12-13', [e])).toBeUndefined();
  });

  it("bir kunda bir nechta hodisa: kasallik ta'tildan ustun", () => {
    const vacation: CoveringEvent = { type: 'vacation', status: 'active', start: '2026-12-01', end: '2026-12-28' };
    const sick: CoveringEvent = { type: 'sick', status: 'closed', start: '2026-12-14', end: '2026-12-16' };
    const dayOff: CoveringEvent = { type: 'day_off', status: 'active', start: '2026-12-15', end: '2026-12-15' };
    const trip: CoveringEvent = { type: 'trip', status: 'active', start: '2026-12-15', end: '2026-12-15' };
    expect(coveringEvent('2026-12-15', [vacation, sick])).toBe(sick);
    expect(coveringEvent('2026-12-15', [dayOff, trip])).toBe(trip);
    expect(coveringEvent('2026-12-15', [vacation, dayOff])).toBe(dayOff);
  });

  it('oy kunlari', () => {
    expect(monthDays('2026-02')).toHaveLength(28);
    expect(monthDays('2028-02')).toHaveLength(29);
    expect(monthDays('2026-12').at(-1)).toBe('2026-12-31');
  });
});
