import type { EventStatus, EventType } from '../generated/prisma/enums.js';

// Davomat qoidalari (spec Q5, Q13, Q14) — sof funksiyalar, DB'siz test qilinadi.
// Sanalar 'YYYY-MM-DD' satr ko'rinishida; hafta kuni getUTCDay bo'yicha (0 — yakshanba).

export interface WorkTimeRule {
  start: string;
  end: string;
  weekendDays: number[];
}

export const DEFAULT_WORK_TIME: WorkTimeRule = { start: '09:00', end: '18:00', weekendDays: [0, 6] };

export const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;

export const toMinutes = (t: string) => {
  const [h, m] = t.split(':').map(Number);
  return h * 60 + m;
};

export type DayKind = 'work' | 'weekend' | 'holiday';

// Bayram dam olish kunidan ustun: bayram shanbaga tushsa ham 'holiday'
export function dayKind(date: string, wt: WorkTimeRule, holidays: ReadonlySet<string>): DayKind {
  if (holidays.has(date)) return 'holiday';
  return wt.weekendDays.includes(new Date(`${date}T00:00:00Z`).getUTCDay()) ? 'weekend' : 'work';
}

// Kechikish va erta ketish (daqiqa) — faqat ish kunida; ish vaqtidan oldin kelish yoki keyin ketish 0
export function timing(checkIn: string | null, checkOut: string | null, kind: DayKind, wt: WorkTimeRule) {
  if (kind !== 'work') return { lateMinutes: 0, earlyMinutes: 0 };
  return {
    lateMinutes: checkIn ? Math.max(0, toMinutes(checkIn) - toMinutes(wt.start)) : 0,
    earlyMinutes: checkOut ? Math.max(0, toMinutes(wt.end) - toMinutes(checkOut)) : 0,
  };
}

// Kunni qoplaydigan hodisalar: faol, hisobot kutilayotgan yoki yakunlangan
export const COVERING_STATUSES: readonly EventStatus[] = ['active', 'report_due', 'closed'];
// Bir kunga bir nechta hodisa tushsa: kasallik ta'tilni bo'ladi, safar va trening ish vazifasi sifatida otguldan ustun
export const CODE_PRIORITY: readonly EventType[] = ['sick', 'trip', 'training', 'day_off', 'vacation'];

export interface CoveringEvent {
  type: EventType;
  status: EventStatus;
  start: string;
  end: string;
}

export function coveringEvent<T extends CoveringEvent>(date: string, events: readonly T[]): T | undefined {
  return events
    .filter((e) => COVERING_STATUSES.includes(e.status) && e.start <= date && date <= e.end)
    .sort((x, y) => CODE_PRIORITY.indexOf(x.type) - CODE_PRIORITY.indexOf(y.type))[0];
}

// 'YYYY-MM' oyining barcha kunlari
export function monthDays(month: string): string[] {
  const [y, m] = month.split('-').map(Number);
  const n = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return Array.from({ length: n }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`);
}
