import type { EventType } from '../generated/prisma/enums.js';
import type { DayKind } from './attendance.js';
import { dmy } from './signal-rules.js';

// Tabel qatori qoidalari (spec Q14, Q16) — sof funksiya, DB'siz test qilinadi. Sanalar 'YYYY-MM-DD'.

export interface SheetRecord {
  checkIn: string | null;
  checkOut: string | null;
  absent: boolean;
  lateMinutes: number;
  earlyMinutes: number;
}

export interface SheetInput {
  days: readonly { date: string; kind: DayKind }[];
  // Ishga qabul va oxirgi ish kuni — shu oraliqdan tashqaridagi kunlar hisobga olinmaydi
  hiredAt: string;
  dismissedAt: string | null;
  today: string;
  records: ReadonlyMap<string, SheetRecord>;
  eventOn: (date: string) => EventType | undefined;
}

export interface SheetRow {
  workDays: number;
  worked: number;
  vacation: number;
  sick: number;
  trip: number;
  dayOff: number;
  training: number;
  absent: number;
  diff: string | null;
}

const EVENT_FIELD: Record<EventType, 'vacation' | 'sick' | 'trip' | 'dayOff' | 'training'> = {
  vacation: 'vacation',
  sick: 'sick',
  trip: 'trip',
  day_off: 'dayOff',
  training: 'training',
};

// workDays — bayram va dam olish kunlarisiz, xodim ishlagan oraliqdagi ish kunlari.
// Har bir o'tgan ish kuni: hodisa → tegishli ustun; davomat bor → worked; aks holda → absent.
// Bugundan keyingi kunlar workDays ga kiradi, boshqa ustunlarga kirmaydi (oy tugamagan).
export function timesheetRow(input: SheetInput): SheetRow {
  const row: SheetRow = { workDays: 0, worked: 0, vacation: 0, sick: 0, trip: 0, dayOff: 0, training: 0, absent: 0, diff: null };
  const absentDays: string[] = [];
  let late = 0;
  let lateSum = 0;
  let early = 0;
  let earlySum = 0;
  let future = 0;
  for (const { date, kind } of input.days) {
    if (kind !== 'work' || date < input.hiredAt || (input.dismissedAt && date > input.dismissedAt)) continue;
    row.workDays++;
    if (date > input.today) {
      future++;
      continue;
    }
    const ev = input.eventOn(date);
    if (ev) {
      row[EVENT_FIELD[ev]]++;
      continue;
    }
    const r = input.records.get(date);
    if (!r || r.absent || (!r.checkIn && !r.checkOut)) {
      row.absent++;
      absentDays.push(dmy(date).slice(0, 5));
      continue;
    }
    row.worked++;
    if (r.lateMinutes > 0) {
      late++;
      lateSum += r.lateMinutes;
    }
    if (r.earlyMinutes > 0) {
      early++;
      earlySum += r.earlyMinutes;
    }
  }
  const notes = [
    absentDays.length ? `Sababsiz kelmagan: ${absentDays.join(', ')}` : null,
    late ? `${late} ta kechikish (jami ${duration(lateSum)})` : null,
    early ? `${early} ta erta ketish (jami ${duration(earlySum)})` : null,
    future ? `Oy tugamagan: ${future} ish kuni hali hisoblanmadi` : null,
  ].filter(Boolean);
  row.diff = notes.length ? notes.join('; ') : null;
  return row;
}

const duration = (min: number) => (min < 60 ? `${min} daq.` : min % 60 ? `${Math.floor(min / 60)} soat ${min % 60} daq.` : `${min / 60} soat`);
