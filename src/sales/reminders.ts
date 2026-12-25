// Eslatma qoidalari (TZ 6-bo'lim, R-01…R-11; FR-38) — sof funksiyalar, bazasiz. Cron, saqlash va API: reminders.service.ts.
// Har safar bitimning joriy holatidan hisoblanadi: bitim yopilsa yoki sana o'zgarsa, keyingi kuni eski eslatma chiqmaydi.
import { addDays } from '../common/dates.js';
import { isStalled, lastTouch, pilotState } from './deal-metrics.js';
import { som } from './sales.constants.js';

export const RULE_CODES = ['R-01', 'R-02', 'R-03', 'R-04', 'R-05', 'R-06', 'R-07', 'R-08', 'R-09', 'R-10', 'R-11'] as const;
export type RuleCode = (typeof RULE_CODES)[number];

export interface RuleSettings {
  enabled: boolean;
  days: number[]; // R-03, R-06, R-08 — necha kun oldin; R-05 — necha kun harakatsiz; qolganlarida bo'sh
  managerAfter: number | null; // R-04, R-07 — kechikish shuncha kunga yetganda Sales rahbari ham oladi
  toOwner: boolean; // bitim mas'uli
  toManager: boolean; // Sales darajasi «manager» bo'lganlar
}

const rule = (toOwner: boolean, toManager: boolean, days: number[] = [], managerAfter: number | null = null): RuleSettings => ({ enabled: true, days, managerAfter, toOwner, toManager });

export const DEFAULT_RULES: Record<RuleCode, RuleSettings> = {
  'R-01': rule(true, false),
  'R-02': rule(true, false),
  'R-03': rule(true, false, [3]),
  'R-04': rule(true, true, [], 3),
  'R-05': rule(true, true, [14]),
  'R-06': rule(true, false, [3]),
  'R-07': rule(true, true, [], 3),
  'R-08': rule(true, true, [14, 7]),
  'R-09': rule(false, true),
  'R-10': rule(true, false),
  'R-11': rule(false, true),
};

export type Rules = Record<RuleCode, RuleSettings>;

// Kuniga bittadan chiqadigan qoidalar: yangisi chiqqanda oldingi o'qilmagani yopiladi
export const DAILY_RULES: readonly RuleCode[] = ['R-04', 'R-07'];

// Server o'chib qolib 09:00 dagi eslatma o'tib ketsa, shuncha kungacha kech bo'lsa ham yuboriladi
const CATCH_UP_DAYS = 2;

const DAY = 86_400_000;
const daysBetween = (from: Date, to: Date) => Math.round((to.getTime() - from.getTime()) / DAY);
export const dmy = (d: Date) => d.toISOString().slice(0, 10).split('-').reverse().join('.');

export interface Reminder {
  rule: RuleCode;
  ref: string;
  date: Date;
  text: string; // sanalar aniq yoziladi — eslatma keyin ham o'qilishi mumkin
  dealId: string | null;
  ownerId: string | null; // mas'ulga yuboriladigan bo'lsa
  toManager: boolean;
}

export interface ReminderDeal {
  id: string;
  ownerId: string;
  status: string;
  stageChangedAt: Date;
  recontactDate: Date | null;
  activities: { id: string; at: Date; nextStep: string | null; nextStepDate: Date | null }[]; // eng so'nggisi birinchi
  pilots: { id: string; status: string; start: Date; end: Date }[];
  contracts: {
    id: string;
    number: string;
    end: Date;
    draft: boolean;
    renewals: { draft: boolean }[];
    payments: { id: string; type: string; percent: number; amount: bigint; due: Date; status: string }[];
  }[];
}

const PAYMENT_LABEL: Record<string, string> = { advance: 'Avans', balance: 'Qoldiq', support: 'Yillik support' };

// Kunlik qoidalar R-01…R-08. Shartlar «Bugungi ishlar» (buildAgenda) bilan bir xil
export function dealReminders(deals: ReminderDeal[], day: Date, rules: Rules): Reminder[] {
  const out: Reminder[] = [];
  const arrived = (d: Date) => d <= day && d >= addDays(day, -CATCH_UP_DAYS);

  for (const d of deals) {
    const add = (code: RuleCode, ref: string, date: Date, text: string, late?: number) => {
      const r = rules[code];
      if (!r.enabled) return;
      const toManager = r.toManager && (r.managerAfter === null || (late ?? 0) >= r.managerAfter);
      if (!r.toOwner && !toManager) return;
      out.push({ rule: code, ref, date, text, dealId: d.id, ownerId: r.toOwner ? d.ownerId : null, toManager });
    };

    if (d.status === 'lost') {
      if (d.recontactDate && arrived(d.recontactDate)) add('R-02', d.id, d.recontactDate, `Rad etilgan bitim: qayta aloqa sanasi ${dmy(d.recontactDate)}`);
      continue;
    }

    const last = d.activities[0];
    if (last?.nextStepDate && arrived(last.nextStepDate)) add('R-01', last.id, last.nextStepDate, `Keyingi qadam (${dmy(last.nextStepDate)}): ${last.nextStep || 'sana keldi'}`);

    if (d.status === 'open') {
      for (const p of d.pilots) {
        const state = pilotState(p, day);
        const left = daysBetween(day, p.end);
        if (state === 'active' && left <= rules['R-03'].days[0]) add('R-03', p.id, p.end, `Test ${dmy(p.end)} da tugaydi — natijani tayyorlang`);
        if (state === 'overdue') add('R-04', p.id, day, `Test muddati ${dmy(p.end)} da tugagan, natija kiritilmagan`, -left);
      }
      const touch = { status: d.status, stageChangedAt: d.stageChangedAt, lastActivityAt: last?.at ?? null };
      // Kalit — oxirgi harakat sanasi: har «qotib qolish»ga bitta eslatma
      if (isStalled(touch, day, rules['R-05'].days[0])) add('R-05', d.id, lastTouch(touch), `Bitimda ${dmy(lastTouch(touch))} dan beri faoliyat yo'q`);
    }

    for (const c of d.contracts) {
      for (const p of c.payments) {
        if (p.status !== 'planned') continue;
        const left = daysBetween(day, p.due);
        const what = `${PAYMENT_LABEL[p.type] ?? p.type} ${p.percent}% (${c.number}), ${som(p.amount)}`;
        if (left < 0) add('R-07', p.id, day, `To'lov kechikdi: ${what} — muddati ${dmy(p.due)} edi`, -left);
        else if (left <= rules['R-06'].days[0]) add('R-06', p.id, p.due, `To'lov muddati ${dmy(p.due)}: ${what}`);
      }
      // Keyingi yil shartnomasi faollashgan bo'lsa, eslatish kerak emas
      if (c.draft || c.renewals.some((r) => !r.draft)) continue;
      const left = daysBetween(day, c.end);
      const threshold = left < 0 ? undefined : [...rules['R-08'].days].sort((a, b) => a - b).find((n) => left <= n);
      if (threshold !== undefined) add('R-08', c.id, addDays(c.end, -threshold), `Shartnoma ${c.number} ${dmy(c.end)} da tugaydi`);
    }
  }
  return out;
}

// ---------- R-09, R-10: hodisa paytida ----------

function instant(rules: Rules, code: RuleCode, ref: string, day: Date, text: string, deal: { id: string; ownerId: string }): Reminder[] {
  const r = rules[code];
  if (!r.enabled || (!r.toOwner && !r.toManager)) return [];
  return [{ rule: code, ref, date: day, text, dealId: deal.id, ownerId: r.toOwner ? deal.ownerId : null, toManager: r.toManager }];
}

// ref — bosqich o'zgarishi yozuvi: bir kunda ikki marta qaytsa, ikkita eslatma
export const tenderRollback = (rules: Rules, day: Date, x: { changeId: string; from: string; to: string; reason: string }, deal: { id: string; ownerId: string }) =>
  instant(rules, 'R-09', x.changeId, day, `Tender orqaga qaytdi: ${x.from} → ${x.to}. Sabab: ${x.reason}`, deal);

export const clickupClosed = (rules: Rules, day: Date, t: { id: string; title: string }, deal: { id: string; ownerId: string }) =>
  instant(rules, 'R-10', t.id, day, `ClickUp vazifasi yopildi: ${t.title}`, deal);

// ---------- R-11: haftalik xulosa ----------

// Xulosa yuboriladigan dushanba (kech qolsa — seshanba, chorshanba ham); boshqa kunlarda null
export function summaryMonday(day: Date): Date | null {
  const since = (day.getUTCDay() + 6) % 7;
  return since <= CATCH_UP_DAYS ? addDays(day, -since) : null;
}

export interface WeekStats {
  revenue: bigint;
  created: number;
  won: number;
  lost: number;
  overduePayments: number;
  stalled: number;
}

export function weeklySummary(rules: Rules, monday: Date, s: WeekStats): Reminder[] {
  const r = rules['R-11'];
  if (!r.enabled || !r.toManager) return [];
  const text = `Haftalik xulosa ${dmy(addDays(monday, -7))} — ${dmy(addDays(monday, -1))}: tushum ${som(s.revenue)}, yangi bitim ${s.created}, sotuv ${s.won}, rad etilgan ${s.lost}. Kechikkan to'lov ${s.overduePayments}, qotib qolgan bitim ${s.stalled}`;
  return [{ rule: 'R-11', ref: 'week', date: monday, text, dealId: null, ownerId: null, toManager: true }];
}

// ---------- Qabul qiluvchilar ----------

// staff — tizimga kira oladigan Sales xodimlari. Mas'ul ishdan ketgan (yoki rolsiz) bo'lsa, eslatma yo'qolmasin — rahbarga boradi
export function recipients(r: Reminder, staff: { id: string; sales: string }[]): string[] {
  const owner = r.ownerId && staff.some((s) => s.id === r.ownerId) ? r.ownerId : null;
  const managers = r.toManager || (r.ownerId && !owner) ? staff.filter((s) => s.sales === 'manager').map((s) => s.id) : [];
  return [...new Set([...(owner ? [owner] : []), ...managers])];
}
