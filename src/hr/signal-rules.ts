import type { SignalKind } from '../generated/prisma/enums.js';
import type { DayKind } from './attendance.js';

// Signal qoidalari (spec Q15) — sof funksiyalar, DB'siz test qilinadi. Sanalar 'YYYY-MM-DD'.
// Bir xodimga bir kunda bir turdagi signal bitta (kind, employeeId, date) — generator qayta ishga tushsa takrorlanmaydi.

export interface SignalDraft {
  kind: SignalKind;
  employeeId: string;
  date: string;
  text: string;
}

// Kechikish va erta ketish signali shu daqiqadan boshlab
export const LATE_SIGNAL_MIN = 10;
export const EARLY_SIGNAL_MIN = 10;
// Sinov muddati tugashidan necha kun oldin ogohlantiriladi
export const PROBATION_NOTICE_DAYS = 14;

const DAY = 86_400_000;
export const dmy = (date: string) => `${date.slice(8, 10)}.${date.slice(5, 7)}.${date.slice(0, 4)}`;
const daysBetween = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / DAY);

export interface StaffDay {
  employeeId: string;
  record: { checkIn: string | null; checkOut: string | null; absent: boolean; lateMinutes: number; earlyMinutes: number } | null;
  // Kun faol/yakunlangan hodisa bilan qoplangan
  covered: boolean;
}

// Bir ish kuni davomatidan: sababsiz kelmaslik, kechikish, erta ketish. Dam olish va bayram kunlarida signal yo'q.
export function attendanceSignals(date: string, kind: DayKind, staff: readonly StaffDay[]): SignalDraft[] {
  if (kind !== 'work') return [];
  const out: SignalDraft[] = [];
  for (const s of staff) {
    if (s.covered) continue;
    const r = s.record;
    if (!r || r.absent || (!r.checkIn && !r.checkOut)) {
      out.push({ kind: 'absent_no_order', employeeId: s.employeeId, date, text: `${dmy(date)} ishga kelmadi, hodisa yoki buyruq yo'q` });
      continue;
    }
    if (r.lateMinutes >= LATE_SIGNAL_MIN) out.push({ kind: 'late', employeeId: s.employeeId, date, text: `${dmy(date)} ${r.lateMinutes} daqiqa kechikdi (keldi ${r.checkIn})` });
    if (r.earlyMinutes >= EARLY_SIGNAL_MIN) out.push({ kind: 'early_leave', employeeId: s.employeeId, date, text: `${dmy(date)} ${r.earlyMinutes} daqiqa erta ketdi (ketdi ${r.checkOut})` });
  }
  return out;
}

export interface DueReport {
  employeeId: string;
  due: string;
  typeName: string | null;
  place: string | null;
}

// Muddati o'tgan hodisa hisoboti — signal sanasi hisobot muddati (bitta hisobotga bitta signal)
export function reportSignals(today: string, reports: readonly DueReport[]): SignalDraft[] {
  return reports
    .filter((r) => r.due < today)
    .map((r) => ({
      kind: 'report_overdue' as const,
      employeeId: r.employeeId,
      date: r.due,
      text: `${[r.typeName ?? 'Hodisa', r.place].filter(Boolean).join(' — ')} hisoboti topshirilmadi (muddat ${dmy(r.due)})`,
    }));
}

// Sinov muddati tugashiga 14 kun yoki kamroq qolgan (yoki o'tib ketgan, lekin qaror qilinmagan) xodim —
// signal sanasi sinov tugash kuni (bitta sinov muddatiga bitta signal)
export function probationSignals(today: string, staff: readonly { employeeId: string; probationEnd: string }[]): SignalDraft[] {
  return staff
    .filter((s) => daysBetween(today, s.probationEnd) <= PROBATION_NOTICE_DAYS)
    .map((s) => {
      const left = daysBetween(today, s.probationEnd);
      const when = left > 0 ? `${left} kundan keyin tugaydi` : left === 0 ? 'bugun tugaydi' : 'tugagan';
      return { kind: 'probation' as const, employeeId: s.employeeId, date: s.probationEnd, text: `Sinov muddati ${when} (${dmy(s.probationEnd)}) — "Sinovdan o'tdi" yoki bo'shatish bo'yicha qaror kerak` };
    });
}
