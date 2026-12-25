// Bugungi ishlar (FR-01…FR-03) va Sotuv paneli (FR-28…FR-31) — sof hisob-kitob.
// Service bitimlarni bog'liq yozuvlari bilan bir necha so'rovda oladi, raqamlar shu yerda hisoblanadi (unit testlari: sales-panel.spec.ts).
import { addDays } from '../common/dates.js';
import type { DealStage } from '../generated/prisma/enums.js';
import { isStalled, lastTouch, paymentState, pilotState, sum } from './deal-metrics.js';
import { STAGE_LABEL, STAGE_ORDER } from './sales.constants.js';

const DAY = 86_400_000;
const daysBetween = (from: Date, to: Date) => Math.round((to.getTime() - from.getTime()) / DAY);
export const inSpan = (d: Date | null | undefined, s: Span) => !!d && d >= s.from && d <= s.to;

export interface Span {
  from: Date;
  to: Date;
}

// Javobdagi bitim — kartochkaga o'tish va qatorni ko'rsatish uchun yetarli
export interface DealRef {
  id: string;
  stage: DealStage;
  status: string;
  organization: { id: string; name: string };
  product: { id: string; name: string };
  owner: { id: string; fullName: string };
}
export const ref = (d: DealRef): DealRef => ({ id: d.id, stage: d.stage, status: d.status, organization: d.organization, product: d.product, owner: d.owner });

// ---------- Bugungi ishlar ----------

// Ro'yxatga bugundan 14 kun oldinga bo'lgan va muddati o'tgan ishlar kiradi
export const AGENDA_HORIZON_DAYS = 14;

export type AgendaKind = 'next_step' | 'pilot_end' | 'pilot_overdue' | 'recontact' | 'payment' | 'contract_end';

export interface AgendaItem {
  id: string;
  kind: AgendaKind;
  date: Date;
  rule: string; // TZ 6-bo'lim eslatma kodi
  title: string;
  amount: bigint | null;
  overdue: boolean;
  deal: DealRef;
}

export interface AgendaDeal extends DealRef {
  stageChangedAt: Date;
  recontactDate: Date | null;
  activities: { id: string; at: Date; nextStep: string | null; nextStepDate: Date | null }[]; // eng so'nggisi birinchi
  pilots: { id: string; status: string; start: Date; end: Date }[];
  contracts: {
    id: string;
    number: string;
    end: Date;
    draft: boolean;
    renewals: { id: string }[];
    payments: { id: string; type: string; percent: number; amount: bigint; due: Date; status: string }[];
  }[];
}

const PAYMENT_LABEL: Record<string, string> = { advance: 'avans', balance: 'qoldiq', support: 'yillik support' };

// FR-01: keyingi qadam, test tugashi, qayta aloqa, to'lov muddati, shartnoma tugashi. FR-03: muddati o'tganlar tepada.
// nextSteps = false — faoliyatlarni ko'rmaydigan rol uchun (spec Q6)
export function buildAgenda(deals: AgendaDeal[], day: Date, opts: { nextSteps: boolean }): AgendaItem[] {
  const horizon = addDays(day, AGENDA_HORIZON_DAYS);
  const items: AgendaItem[] = [];
  const push = (it: Omit<AgendaItem, 'overdue'>) => items.push({ ...it, overdue: it.date < day });

  for (const d of deals) {
    const deal = ref(d);
    const last = d.activities[0];
    if (opts.nextSteps && d.status !== 'lost' && last?.nextStepDate && last.nextStepDate <= horizon) {
      push({ id: `n-${last.id}`, kind: 'next_step', date: last.nextStepDate, rule: 'R-01', title: last.nextStep || 'Keyingi qadam', amount: null, deal });
    }
    if (d.status === 'lost' && d.recontactDate && d.recontactDate <= horizon) {
      push({ id: `rc-${d.id}`, kind: 'recontact', date: d.recontactDate, rule: 'R-02', title: 'Qayta aloqa sanasi', amount: null, deal });
    }
    if (d.status === 'open') {
      for (const p of d.pilots) {
        const state = pilotState(p, day);
        if (state === 'overdue') push({ id: `po-${p.id}`, kind: 'pilot_overdue', date: p.end, rule: 'R-04', title: 'Test muddati tugadi — natija kiritilmagan', amount: null, deal });
        else if (state === 'active' && p.end <= horizon) push({ id: `pe-${p.id}`, kind: 'pilot_end', date: p.end, rule: 'R-03', title: 'Test tugashi — natijani kiritish', amount: null, deal });
      }
    }
    if (d.status === 'lost') continue;
    for (const c of d.contracts) {
      for (const p of c.payments) {
        if (p.status !== 'planned' || p.due > horizon) continue;
        const late = p.due < day;
        push({ id: `py-${p.id}`, kind: 'payment', date: p.due, rule: late ? 'R-07' : 'R-06', title: `To'lov muddati: ${PAYMENT_LABEL[p.type] ?? p.type} ${p.percent}% (${c.number})`, amount: p.amount, deal });
      }
      if (!c.draft && c.end >= day && c.end <= horizon) {
        const renewal = c.renewals.length > 0 ? ' — yangilanish 30%' : '';
        push({ id: `ce-${c.id}`, kind: 'contract_end', date: c.end, rule: 'R-08', title: `Shartnoma ${c.number} tugaydi${renewal}`, amount: null, deal });
      }
    }
  }
  return items.sort((a, b) => a.date.getTime() - b.date.getTime() || a.id.localeCompare(b.id));
}

// Qotib qolgan bitimlar (R-05) — eng uzoq turgani birinchi
export function stalledDeals(deals: (DealRef & { stageChangedAt: Date; activities: { at: Date }[] })[], day: Date) {
  return deals
    .map((d) => {
      const touch = { status: d.status, stageChangedAt: d.stageChangedAt, lastActivityAt: d.activities[0]?.at ?? null };
      return { d, stalled: isStalled(touch, day), since: lastTouch(touch) };
    })
    .filter((x) => x.stalled)
    .map(({ d, since }) => ({ deal: ref(d), since, days: daysBetween(since, day) }))
    .sort((a, b) => b.days - a.days);
}

// ---------- Sotuv paneli ----------

// Oldingi davr (FR-28 solishtirish): butun oylar (oy, chorak, yil) — shuncha oy oldingisi; boshqa davr — shu uzunlikdagi oldingi kunlar
export function previousSpan({ from, to }: Span): Span {
  const lastOfMonth = (d: Date) => addDays(d, 1).getUTCDate() === 1;
  if (from.getUTCDate() === 1 && lastOfMonth(to)) {
    const months = (to.getUTCFullYear() - from.getUTCFullYear()) * 12 + to.getUTCMonth() - from.getUTCMonth() + 1;
    return { from: new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth() - months, 1)), to: addDays(from, -1) };
  }
  const len = daysBetween(from, to) + 1;
  return { from: addDays(from, -len), to: addDays(from, -1) };
}

export interface PanelDeal extends DealRef {
  orgId: string;
  productId: string;
  expectedAmount: bigint;
  stageChangedAt: Date;
  activities: { at: Date }[]; // eng so'nggisi birinchi
  pilots: { id: string; status: string; start: Date; end: Date }[];
  expenses: { amount: bigint; at: Date; pilotId: string | null }[];
  contracts: {
    id: string;
    number: string;
    end: Date;
    draft: boolean;
    payments: { id: string; type: string; amount: bigint; due: Date; status: string; paidAmount: bigint | null; paidAt: Date | null }[];
  }[];
  tender: { history: { id: string; at: Date; rollback: boolean; reason: string | null; from: { name: string } | null; to: { name: string } }[] } | null;
}

const revenueIn = (d: PanelDeal, s: Span) =>
  sum(d.contracts.flatMap((c) => c.payments.filter((p) => p.status === 'paid' && inSpan(p.paidAt, s)).map((p) => p.paidAmount ?? 0n)));
export const pct = (part: number, whole: number) => (whole ? Math.round((part / whole) * 100) : null);

// FR-28. Tushum va test xarajati — davr ichida; testdagi tashkilotlar va konversiya — hozirgi holat
export function panelKpi(deals: PanelDeal[], cur: Span, day: Date) {
  const prev = previousSpan(cur);
  const revenue = sum(deals.map((d) => revenueIn(d, cur)));
  const prevRevenue = sum(deals.map((d) => revenueIn(d, prev)));
  const pilots = deals.flatMap((d) => d.pilots.map((p) => ({ p, d, state: pilotState(p, day) })));
  const testing = pilots.filter((x) => x.state === 'active' || x.state === 'overdue');
  const finished = pilots.filter((x) => x.p.status === 'finished');
  const converted = finished.filter((x) => x.d.status === 'won').length;
  return {
    period: cur,
    previous: prev,
    revenue,
    prevRevenue,
    revenueChange: prevRevenue ? pct(Number(revenue - prevRevenue), Number(prevRevenue)) : null,
    orgsInTest: new Set(testing.map((x) => x.d.orgId)).size,
    plannedTests: pilots.filter((x) => x.state === 'planned').length,
    testCost: sum(deals.flatMap((d) => d.expenses.filter((x) => x.pilotId && inSpan(x.at, cur)).map((x) => x.amount))),
    finishedTests: finished.length,
    convertedTests: converted,
    conversion: pct(converted, finished.length),
  };
}

// FR-29. Har bosqichda bitimlar soni va kutilgan summa (hozirgi holat; rad etilganlar oxirida)
export function panelFunnel(deals: PanelDeal[]) {
  return [...STAGE_ORDER, 'lost' as const].map((stage) => {
    const list = deals.filter((d) => d.stage === stage);
    return { stage, label: STAGE_LABEL[stage], count: list.length, amount: sum(list.map((d) => d.expectedAmount)) };
  });
}

// FR-30. Mahsulotlar kesimi: test va sotuv soni — hozirgi holat; tushum, xarajat (test + tender), sof natija — davr ichida
export function panelProducts(products: { id: string; name: string; isActive: boolean }[], deals: PanelDeal[], cur: Span) {
  return products
    .map((p) => {
      const list = deals.filter((d) => d.productId === p.id);
      const revenue = sum(list.map((d) => revenueIn(d, cur)));
      const cost = sum(list.flatMap((d) => d.expenses.filter((x) => inSpan(x.at, cur)).map((x) => x.amount)));
      return {
        id: p.id,
        name: p.name,
        deals: list.length,
        tests: list.reduce((n, d) => n + d.pilots.length, 0),
        sales: list.filter((d) => d.status === 'won').length,
        open: list.filter((d) => d.status === 'open').length,
        revenue,
        cost,
        net: revenue - cost,
      };
    })
    .filter((r, i) => products[i].isActive || r.deals > 0);
}

// FR-31. Xavflar: qotib qolgan (14 kun), kechikkan to'lovlar, 30 kunda tugaydigan shartnomalar, oxirgi 30 kundagi tender qaytishlari
export const RISK_WINDOW_DAYS = 30;

export function panelRisks(deals: PanelDeal[], day: Date) {
  const soon = addDays(day, RISK_WINDOW_DAYS);
  const recent = addDays(day, -RISK_WINDOW_DAYS);
  const stalled = stalledDeals(deals, day);
  const overduePayments = deals
    .filter((d) => d.status !== 'lost')
    .flatMap((d) =>
      d.contracts.flatMap((c) =>
        c.payments
          .filter((p) => paymentState(p, day) === 'overdue')
          .map((p) => ({ deal: ref(d), payment: { id: p.id, type: p.type, amount: p.amount, due: p.due, contract: c.number }, days: daysBetween(p.due, day) })),
      ),
    )
    .sort((a, b) => b.days - a.days);
  const endingContracts = deals
    .flatMap((d) => d.contracts.filter((c) => !c.draft && c.end >= day && c.end <= soon).map((c) => ({ deal: ref(d), contract: { id: c.id, number: c.number, end: c.end }, days: daysBetween(day, c.end) })))
    .sort((a, b) => a.days - b.days);
  const tenderRollbacks = deals
    .flatMap((d) =>
      (d.tender?.history ?? [])
        .filter((h) => h.rollback && h.at >= recent && h.at <= day)
        .map((h) => ({ deal: ref(d), id: h.id, at: h.at, from: h.from?.name ?? null, to: h.to.name, reason: h.reason })),
    )
    .sort((a, b) => b.at.getTime() - a.at.getTime());
  return { stalled, overduePayments, endingContracts, tenderRollbacks };
}
