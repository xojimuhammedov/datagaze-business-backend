// Yillik yangilanish (TZ FR-27, spec Q14) — sof hisob-kitob. Cron va tasdiq: renewal.service.ts, execution.service.ts.
import { addDays } from '../common/dates.js';

// Shartnoma tugashiga shuncha kun (yoki kamroq) qolganda keyingi yil qoralamasi yaratiladi
export const RENEWAL_DAYS_BEFORE = 14;
// Yillik support — 1-yil summasining 30%
export const RENEWAL_PERCENT = 30;

export interface RenewalContract {
  id: string;
  number: string;
  amount: bigint;
  start: Date;
  end: Date;
  yearNo: number;
  parentId: string | null;
  draft: boolean;
}

// Joriy shartnoma — faollashgan (qoralama emas) eng so'nggi yil
export function currentContract<C extends RenewalContract>(contracts: C[]): C | null {
  return contracts.filter((c) => !c.draft).reduce<C | null>((best, c) => (!best || c.yearNo > best.yearNo ? c : best), null);
}

// 1-yil shartnomasi — parentId zanjiri bo'yicha yuqoriga
export function rootContract<C extends RenewalContract>(contracts: C[], c: C): C {
  let cur = c;
  for (let guard = 0; cur.parentId && guard < 100; guard++) {
    const parent = contracts.find((x) => x.id === cur.parentId);
    if (!parent) break;
    cur = parent;
  }
  return cur;
}

// start + 1 yil − 1 kun (29-fevral bo'lmagan yilda 28-fevral)
export function yearEnd(start: Date): Date {
  return addDays(new Date(Date.UTC(start.getUTCFullYear() + 1, start.getUTCMonth(), start.getUTCDate())), -1);
}

export interface RenewalDraft {
  parentId: string;
  number: string;
  yearNo: number;
  amount: bigint;
  start: Date;
  end: Date;
  supportDue: Date;
}

// Faol bitim uchun keyingi yil qoralamasi kerakmi; kerak bo'lsa — uning maydonlari. Kerak emas — null:
// bitim faol emas, joriy shartnoma yo'q, tugashiga 14 kundan ko'p qolgan yoki qoralama allaqachon bor.
// Pastki chegara yo'q: server ishlamay qolgan kunlar o'tib ketgan bo'lsa ham qoralama yaratiladi.
export function renewalFor(deal: { stage: string }, contracts: RenewalContract[], day: Date): RenewalDraft | null {
  if (deal.stage !== 'active') return null;
  const cur = currentContract(contracts);
  if (!cur || cur.end > addDays(day, RENEWAL_DAYS_BEFORE)) return null;
  if (contracts.some((c) => c.parentId === cur.id)) return null;
  const root = rootContract(contracts, cur);
  const yearNo = cur.yearNo + 1;
  const start = addDays(cur.end, 1);
  return {
    parentId: cur.id,
    number: `${root.number}-${yearNo}`,
    yearNo,
    amount: (root.amount * BigInt(RENEWAL_PERCENT)) / 100n,
    start,
    end: yearEnd(start),
    supportDue: cur.end,
  };
}
