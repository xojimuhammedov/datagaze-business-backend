import { addDays, monthRange, ymd } from '../common/dates.js';
import type { PrismaClient } from '../generated/prisma/client.js';
import { COVERING_STATUSES, coveringEvent, DEFAULT_WORK_TIME, dayKind, monthDays, type WorkTimeRule } from './attendance.js';
import { NOT_HIRED } from './employee-status.js';
import { attendanceSignals, probationSignals, reportSignals, type SignalDraft } from './signal-rules.js';
import { type SheetRow, timesheetRow } from './timesheet-rules.js';

// Signal va tabel generatorlari (spec Q15, Q16, Q30): bazadan yuklaydi va sof qoidalarni chaqiradi.
// Nest servisi ham, seed ham shu funksiyalardan foydalanadi.

export async function loadWorkTime(db: PrismaClient): Promise<WorkTimeRule> {
  const row = await db.workTime.findUnique({ where: { id: 1 } });
  return row ? { start: row.start, end: row.end, weekendDays: row.weekendDays } : DEFAULT_WORK_TIME;
}

// [from, to) oralig'idagi bayramlar: sana → nom
export async function loadHolidays(db: PrismaClient, from: Date, to: Date) {
  const rows = await db.holiday.findMany({ where: { date: { gte: from, lt: to } }, select: { date: true, name: true } });
  return new Map(rows.map((h) => [ymd(h.date), h.name]));
}

// Xodimlar [from, to) oralig'ida: shu oraliqda ishlaganlar, davomati va kunni qoplaydigan hodisalari bilan
async function loadStaff(db: PrismaClient, from: Date, to: Date) {
  const rows = await db.employee.findMany({
    where: { status: { notIn: [...NOT_HIRED] }, hiredAt: { lt: to }, OR: [{ dismissedAt: null }, { dismissedAt: { gte: from } }] },
    select: {
      id: true,
      hiredAt: true,
      dismissedAt: true,
      attendance: { where: { date: { gte: from, lt: to } } },
      events: { where: { status: { in: [...COVERING_STATUSES] }, start: { lt: to }, end: { gte: from } }, select: { type: true, status: true, start: true, end: true } },
    },
  });
  return rows.map((e) => ({
    id: e.id,
    hiredAt: ymd(e.hiredAt),
    dismissedAt: e.dismissedAt ? ymd(e.dismissedAt) : null,
    records: new Map(e.attendance.map((r) => [ymd(r.date), r])),
    events: e.events.map((ev) => ({ ...ev, start: ymd(ev.start), end: ymd(ev.end) })),
  }));
}

// Signallar: `dates` kunlari davomatidan (odatda kechagi va undan oldingi bir necha kun — server o'chib qolgan kunlarni ham
// yopadi) hamda bugungi holatdan (muddati o'tgan hisobotlar, tugayotgan sinov muddati).
// (kind, employeeId, date) bo'yicha takrorlanmaydi — yopilgan signal ham qayta yaratilmaydi.
export async function generateSignals(db: PrismaClient, today: Date, dates: readonly string[]): Promise<number> {
  const drafts: SignalDraft[] = [];
  const t = ymd(today);
  const past = [...dates].filter((d) => d < t).sort();
  if (past.length) {
    const from = new Date(`${past[0]}T00:00:00Z`);
    const to = addDays(new Date(`${past[past.length - 1]}T00:00:00Z`), 1);
    const [wt, holidays, staff] = await Promise.all([loadWorkTime(db), loadHolidays(db, from, to), loadStaff(db, from, to)]);
    const hs = new Set(holidays.keys());
    for (const date of past) {
      const employed = staff.filter((e) => e.hiredAt <= date && (!e.dismissedAt || date <= e.dismissedAt));
      drafts.push(
        ...attendanceSignals(
          date,
          dayKind(date, wt, hs),
          employed.map((e) => ({ employeeId: e.id, record: e.records.get(date) ?? null, covered: !!coveringEvent(date, e.events) })),
        ),
      );
    }
  }
  const [reports, probation] = await Promise.all([
    db.report.findMany({
      where: { status: { in: ['due', 'returned'] }, due: { lt: today }, employee: { status: { notIn: ['dismissed', ...NOT_HIRED] } } },
      select: { employeeId: true, due: true, typeName: true, place: true },
    }),
    db.employee.findMany({
      where: { probationEnd: { not: null }, OR: [{ status: 'probation' }, { status: 'on_leave', statusBeforeLeave: 'probation' }] },
      select: { id: true, probationEnd: true },
    }),
  ]);
  drafts.push(...reportSignals(t, reports.map((r) => ({ ...r, due: ymd(r.due) }))));
  drafts.push(...probationSignals(t, probation.map((p) => ({ employeeId: p.id, probationEnd: ymd(p.probationEnd as Date) }))));
  if (!drafts.length) return 0;
  const { count } = await db.signal.createMany({
    data: drafts.map((s) => ({ ...s, date: new Date(`${s.date}T00:00:00Z`) })),
    skipDuplicates: true,
  });
  return count;
}

// Oy tabeli qatorlari: davomat, hodisalar, ish vaqti va bayram kunlaridan
export async function timesheetRows(db: PrismaClient, month: string, today: Date): Promise<({ employeeId: string } & SheetRow)[]> {
  const [from, to] = monthRange(month);
  const [wt, holidays, staff] = await Promise.all([loadWorkTime(db), loadHolidays(db, from, to), loadStaff(db, from, to)]);
  const hs = new Set(holidays.keys());
  const days = monthDays(month).map((date) => ({ date, kind: dayKind(date, wt, hs) }));
  return staff.map((e) => ({
    employeeId: e.id,
    ...timesheetRow({ days, hiredAt: e.hiredAt, dismissedAt: e.dismissedAt, today: ymd(today), records: e.records, eventOn: (d) => coveringEvent(d, e.events)?.type }),
  }));
}
