// Sales hisobotlari (TZ FR-33…FR-36) — sof hisob-kitob. Ekran ham, Excel ham shu natijadan quriladi (unit testlari: sales-reports.spec.ts).
import type { DealStage } from '../generated/prisma/enums.js';
import { pilotState, revenueOf, sum } from './deal-metrics.js';
import { type DealRef, inSpan, pct, ref, type Span } from './sales-panel.js';
import { STAGE_LABEL } from './sales.constants.js';

const DAY = 86_400_000;

export interface ReportDeal extends DealRef {
  createdAt: Date;
  stageChangedAt: Date;
  lostFrom: DealStage | null;
  lostComment: string | null;
  lostReason: { id: string; name: string } | null;
  recontactDate: Date | null;
  expectedAmount: bigint;
  organization: { id: string; name: string; sourceId: string | null };
  pilots: { id: string; status: string; start: Date; end: Date; users: number; outcome: string | null; conclusion: string | null }[];
  expenses: { amount: bigint; at: Date; pilotId: string | null }[];
  contracts: { payments: { status: string; paidAmount: bigint | null; paidAt: Date | null }[] }[];
}

const orgName = (d: ReportDeal) => ({ id: d.organization.id, name: d.organization.name });
const dealRef = (d: ReportDeal): DealRef => ({ ...ref(d), organization: orgName(d) });

// ---------- FR-33. Plus/minus ----------

export const PLUS_MINUS_BY = ['product', 'org', 'owner', 'month'] as const;
export type PlusMinusBy = (typeof PLUS_MINUS_BY)[number];

const MONTHS = ['Yanvar', 'Fevral', 'Mart', 'Aprel', 'May', 'Iyun', 'Iyul', 'Avgust', 'Sentabr', 'Oktabr', 'Noyabr', 'Dekabr'];

export interface PlusMinusRow {
  key: string;
  label: string;
  deals: number; // davrda tushumi yoki xarajati bo'lgan bitimlar
  revenue: bigint;
  testCost: bigint;
  otherCost: bigint; // tender va boshqa (testga bog'lanmagan) xarajatlar
  net: bigint;
}

// Tushum — tasdiqlangan to'lov sanasi, xarajat — xarajat sanasi bo'yicha. Davrda harakati bo'lmagan guruh qatorga chiqmaydi
export function plusMinus(deals: ReportDeal[], span: Span, by: PlusMinusBy) {
  const groups = new Map<string, { label: string; deals: Set<string>; revenue: bigint; testCost: bigint; otherCost: bigint }>();
  const all = new Set<string>();
  const groupOf = (d: ReportDeal, at: Date) => {
    const [key, label] =
      by === 'product'
        ? [d.product.id, d.product.name]
        : by === 'org'
          ? [d.organization.id, d.organization.name]
          : by === 'owner'
            ? [d.owner.id, d.owner.fullName]
            : [at.toISOString().slice(0, 7), `${MONTHS[at.getUTCMonth()]} ${at.getUTCFullYear()}`];
    const g = groups.get(key) ?? { label, deals: new Set<string>(), revenue: 0n, testCost: 0n, otherCost: 0n };
    groups.set(key, g);
    g.deals.add(d.id);
    all.add(d.id);
    return g;
  };
  for (const d of deals) {
    for (const p of d.contracts.flatMap((c) => c.payments)) {
      if (p.status === 'paid' && p.paidAt && inSpan(p.paidAt, span)) groupOf(d, p.paidAt).revenue += p.paidAmount ?? 0n;
    }
    for (const x of d.expenses) {
      if (inSpan(x.at, span)) groupOf(d, x.at)[x.pilotId ? 'testCost' : 'otherCost'] += x.amount;
    }
  }
  const rows: PlusMinusRow[] = [...groups].map(([key, g]) => ({ key, ...g, deals: g.deals.size, net: g.revenue - g.testCost - g.otherCost }));
  rows.sort((a, b) => (by === 'month' ? a.key.localeCompare(b.key) : Number(b.net - a.net) || a.label.localeCompare(b.label)));
  const revenue = sum(rows.map((r) => r.revenue));
  const testCost = sum(rows.map((r) => r.testCost));
  const otherCost = sum(rows.map((r) => r.otherCost));
  // Bitim bir necha oyda uchrashi mumkin — jami qatorlar yig'indisi emas, takrorsiz soni
  return { by, rows, total: { deals: all.size, revenue, testCost, otherCost, net: revenue - testCost - otherCost } };
}

// ---------- FR-34. Test pilotlar ----------

// Davrga tushgan (kesishgan) testlar; xarajat — testning butun xarajati, davrdan qat'i nazar
export function pilotsReport(deals: ReportDeal[], span: Span, day: Date) {
  return deals
    .flatMap((d) =>
      d.pilots
        .filter((p) => p.start <= span.to && p.end >= span.from)
        .map((p) => ({
          id: p.id,
          deal: dealRef(d),
          start: p.start,
          end: p.end,
          days: Math.round((p.end.getTime() - p.start.getTime()) / DAY) + 1,
          users: p.users,
          state: pilotState(p, day),
          outcome: p.outcome,
          conclusion: p.conclusion,
          cost: sum(d.expenses.filter((x) => x.pilotId === p.id).map((x) => x.amount)),
        })),
    )
    .sort((a, b) => b.start.getTime() - a.start.getTime() || a.id.localeCompare(b.id));
}

// ---------- FR-35. Rad etilganlar ----------

// Davrda rad etilgan bitimlar (rad etilgan sana — oxirgi bosqich o'zgarishi). Qayta ochilganlar kirmaydi
export function lostReport(deals: ReportDeal[], span: Span) {
  const rows = deals
    .filter((d) => d.status === 'lost' && inSpan(d.stageChangedAt, span))
    .map((d) => ({
      deal: dealRef(d),
      lostAt: d.stageChangedAt,
      reason: d.lostReason,
      comment: d.lostComment,
      lostFrom: d.lostFrom,
      lostFromLabel: d.lostFrom ? STAGE_LABEL[d.lostFrom] : null,
      recontactDate: d.recontactDate,
      amount: d.expectedAmount,
    }))
    // Qayta aloqasi yaqini birinchi, sanasizlar oxirida
    .sort((a, b) => (a.recontactDate?.getTime() ?? Infinity) - (b.recontactDate?.getTime() ?? Infinity) || a.deal.id.localeCompare(b.deal.id));
  const groups = new Map<string, { id: string | null; name: string; count: number; amount: bigint }>();
  for (const r of rows) {
    const g = groups.get(r.reason?.id ?? '') ?? { id: r.reason?.id ?? null, name: r.reason?.name ?? "Sabab ko'rsatilmagan", count: 0, amount: 0n };
    g.count++;
    g.amount += r.amount;
    groups.set(r.reason?.id ?? '', g);
  }
  return { reasons: [...groups.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)), rows };
}

// ---------- FR-36. Lid manbalari ----------

// Davrda yaratilgan bitimlar (lidlar) va ularning hozirgacha natijasi: test, sotuv, tushum.
// Konversiya = sotuv / yakunlangan (sotilgan + rad etilgan) bitimlar
export function sourcesReport(sources: { id: string; name: string; isActive: boolean }[], deals: ReportDeal[], span: Span) {
  const cohort = deals.filter((d) => inSpan(d.createdAt, span));
  const rowOf = (id: string | null, name: string) => {
    const list = cohort.filter((d) => d.organization.sourceId === id);
    const sales = list.filter((d) => d.status === 'won').length;
    return {
      id,
      name,
      leads: list.length,
      tests: list.filter((d) => d.pilots.length > 0).length,
      sales,
      lost: list.filter((d) => d.status === 'lost').length,
      conversion: pct(sales, list.filter((d) => d.status !== 'open').length),
      revenue: sum(list.map(revenueOf)),
    };
  };
  const rows = sources.map((s) => ({ row: rowOf(s.id, s.name), keep: s.isActive }));
  rows.push({ row: rowOf(null, "Manba ko'rsatilmagan"), keep: false });
  return rows
    .filter((x) => x.keep || x.row.leads > 0)
    .map((x) => x.row)
    .sort((a, b) => Number(b.revenue - a.revenue) || b.leads - a.leads || a.name.localeCompare(b.name));
}
