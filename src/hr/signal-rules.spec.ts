import { describe, expect, it } from 'vitest';
import { attendanceSignals, probationSignals, reportSignals, type StaffDay } from './signal-rules.js';

const rec = (checkIn: string | null, checkOut: string | null, lateMinutes = 0, earlyMinutes = 0, absent = false) => ({ checkIn, checkOut, absent, lateMinutes, earlyMinutes });
const kinds = (date: string, kind: 'work' | 'weekend' | 'holiday', staff: StaffDay[]) => attendanceSignals(date, kind, staff).map((s) => `${s.employeeId}:${s.kind}`);

describe('signal qoidalari (Q15)', () => {
  it('ish kuni: davomat yo\'q yoki absent — sababsiz kelmaslik', () => {
    expect(kinds('2026-12-14', 'work', [{ employeeId: 'a', record: null, covered: false }])).toEqual(['a:absent_no_order']);
    expect(kinds('2026-12-14', 'work', [{ employeeId: 'a', record: rec(null, null, 0, 0, true), covered: false }])).toEqual(['a:absent_no_order']);
  });

  it('hodisa bilan qoplangan kun, dam olish va bayram — signal yo\'q', () => {
    expect(kinds('2026-12-14', 'work', [{ employeeId: 'a', record: null, covered: true }])).toEqual([]);
    expect(kinds('2026-12-13', 'weekend', [{ employeeId: 'a', record: null, covered: false }])).toEqual([]);
    expect(kinds('2026-12-14', 'holiday', [{ employeeId: 'a', record: null, covered: false }])).toEqual([]);
  });

  it('kechikish va erta ketish — 10 daqiqadan', () => {
    expect(kinds('2026-12-14', 'work', [{ employeeId: 'a', record: rec('09:09', '18:00', 9), covered: false }])).toEqual([]);
    expect(kinds('2026-12-14', 'work', [{ employeeId: 'a', record: rec('09:20', '17:45', 20, 15), covered: false }])).toEqual(['a:late', 'a:early_leave']);
    const [s] = attendanceSignals('2026-12-14', 'work', [{ employeeId: 'a', record: rec('09:20', '18:00', 20), covered: false }]);
    expect(s).toMatchObject({ date: '2026-12-14', text: '14.12.2026 20 daqiqa kechikdi (keldi 09:20)' });
  });

  it('muddati o\'tgan hisobot: sana — hisobot muddati; bugungi muddat hali signal emas', () => {
    const r = reportSignals('2026-12-14', [
      { employeeId: 'a', due: '2026-12-10', typeName: 'Xizmat safari', place: 'Nukus' },
      { employeeId: 'b', due: '2026-12-14', typeName: null, place: null },
    ]);
    expect(r).toEqual([{ kind: 'report_overdue', employeeId: 'a', date: '2026-12-10', text: 'Xizmat safari — Nukus hisoboti topshirilmadi (muddat 10.12.2026)' }]);
  });

  it('sinov muddati: 14 kun qolganda va o\'tib ketganda; sana — sinov tugash kuni', () => {
    const p = probationSignals('2026-12-14', [
      { employeeId: 'a', probationEnd: '2026-12-28' },
      { employeeId: 'b', probationEnd: '2026-12-29' },
      { employeeId: 'c', probationEnd: '2026-12-09' },
    ]);
    expect(p.map((s) => [s.employeeId, s.date])).toEqual([['a', '2026-12-28'], ['c', '2026-12-09']]);
    expect(p[0].text).toContain('14 kundan keyin tugaydi');
    expect(p[1].text).toContain('tugagan');
  });
});
