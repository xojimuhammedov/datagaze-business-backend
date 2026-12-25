import { lostReport, pilotsReport, plusMinus, type ReportDeal, sourcesReport } from './sales-reports.js';

const d = (s: string) => new Date(`${s}T00:00:00Z`);
const YEAR = { from: d('2026-01-01'), to: d('2026-12-31') };

let n = 0;
const deal = (x: Partial<ReportDeal> = {}): ReportDeal => ({
  id: `d${++n}`,
  stage: 'lead',
  status: 'open',
  organization: { id: 'o1', name: 'Alfa', sourceId: 's1' },
  product: { id: 'p1', name: 'DLP' },
  owner: { id: 'e1', fullName: 'Nilufar' },
  createdAt: d('2026-02-01'),
  stageChangedAt: d('2026-02-01'),
  lostFrom: null,
  lostComment: null,
  lostReason: null,
  recontactDate: null,
  expectedAmount: 0n,
  pilots: [],
  expenses: [],
  contracts: [],
  ...x,
});
const paid = (amount: bigint, at: string, status = 'paid') => ({ payments: [{ status, paidAmount: amount, paidAt: d(at) }] });
const pilot = (start: string, end: string, x = {}) => ({ id: 't1', status: 'finished', start: d(start), end: d(end), users: 5, outcome: 'accepted', conclusion: 'Yaxshi', ...x });

describe('FR-33 plus/minus', () => {
  const a = deal({
    contracts: [paid(100n, '2026-03-10'), paid(50n, '2026-04-01'), paid(7n, '2025-12-31'), paid(9n, '2026-03-11', 'awaiting_confirm')],
    expenses: [{ amount: 30n, at: d('2026-03-01'), pilotId: 't1' }, { amount: 5n, at: d('2026-04-02'), pilotId: null }, { amount: 99n, at: d('2027-01-01'), pilotId: null }],
  });
  const b = deal({ product: { id: 'p2', name: 'SIEM' }, owner: { id: 'e2', fullName: 'Otabek' }, expenses: [{ amount: 40n, at: d('2026-03-05'), pilotId: 't2' }] });
  const idle = deal({ product: { id: 'p3', name: 'WAF' } });

  it("faqat tasdiqlangan to'lov va davr ichidagi xarajat; harakatsiz mahsulot chiqmaydi; jami = qatorlar yig'indisi", () => {
    const r = plusMinus([a, b, idle], YEAR, 'product');
    expect(r.rows).toEqual([
      { key: 'p1', label: 'DLP', deals: 1, revenue: 150n, testCost: 30n, otherCost: 5n, net: 115n },
      { key: 'p2', label: 'SIEM', deals: 1, revenue: 0n, testCost: 40n, otherCost: 0n, net: -40n },
    ]);
    expect(r.total).toEqual({ deals: 2, revenue: 150n, testCost: 70n, otherCost: 5n, net: 75n });
  });

  it("har kesimda jami bir xil; oy kesimi sana bo'yicha, ikki oyda uchragan bitim jamida bir marta", () => {
    const month = plusMinus([a, b], YEAR, 'month');
    expect(month.rows.map((r) => [r.key, r.label, r.deals, r.net])).toEqual([['2026-03', 'Mart 2026', 2, 30n], ['2026-04', 'Aprel 2026', 1, 45n]]);
    for (const by of ['product', 'org', 'owner'] as const) expect(plusMinus([a, b], YEAR, by).total).toEqual(month.total);
  });
});

it('FR-34 testlar: davr bilan kesishganlar, xarajat faqat shu testniki, muddati o\'tgan holat', () => {
  const x = deal({
    pilots: [pilot('2025-12-20', '2026-01-01'), pilot('2025-01-01', '2025-02-01', { id: 't0' }), pilot('2026-05-01', '2026-05-14', { id: 't2', status: 'active', outcome: null })],
    expenses: [{ amount: 10n, at: d('2025-12-25'), pilotId: 't1' }, { amount: 3n, at: d('2026-05-02'), pilotId: 't2' }, { amount: 1n, at: d('2026-05-02'), pilotId: null }],
  });
  expect(pilotsReport([x], YEAR, d('2026-06-01')).map((r) => [r.id, r.days, r.state, r.cost])).toEqual([['t2', 14, 'overdue', 3n], ['t1', 13, 'finished', 10n]]);
});

it("FR-35 rad etilganlar: davrda rad etilgan, sabab bo'yicha guruh, qayta aloqasi yaqini birinchi", () => {
  const lost = (x: Partial<ReportDeal>) => deal({ status: 'lost', stage: 'lost', lostFrom: 'pilot', lostReason: { id: 'r1', name: 'Narx' }, expectedAmount: 10n, ...x });
  const noDate = lost({});
  const late = lost({ recontactDate: d('2026-09-01') });
  const soon = lost({ recontactDate: d('2026-03-01'), lostReason: null, expectedAmount: 5n });
  const r = lostReport([noDate, late, soon, lost({ stageChangedAt: d('2025-06-01') }), deal()], YEAR);
  expect(r.rows.map((x) => x.deal.id)).toEqual([soon.id, late.id, noDate.id]);
  expect(r.rows[0].lostFromLabel).toBe('Test pilot');
  expect(r.reasons).toEqual([{ id: 'r1', name: 'Narx', count: 2, amount: 20n }, { id: null, name: "Sabab ko'rsatilmagan", count: 1, amount: 5n }]);
});

it("FR-36 manbalar: davrda kelgan lidlar natijasi; konversiya — yakunlanganlardan; bo'sh faolsiz manba chiqmaydi", () => {
  const rows = sourcesReport(
    [{ id: 's1', name: 'Baza', isActive: true }, { id: 's2', name: 'Trening', isActive: true }, { id: 's3', name: 'Eski', isActive: false }],
    [
      deal({ status: 'won', pilots: [pilot('2026-03-01', '2026-03-10')], contracts: [paid(100n, '2027-01-05')] }),
      deal({ status: 'lost' }),
      deal(),
      deal({ createdAt: d('2025-05-01'), status: 'won' }),
      deal({ organization: { id: 'o2', name: 'Beta', sourceId: null } }),
    ],
    YEAR,
  );
  expect(rows).toEqual([
    { id: 's1', name: 'Baza', leads: 3, tests: 1, sales: 1, lost: 1, conversion: 50, revenue: 100n },
    { id: null, name: "Manba ko'rsatilmagan", leads: 1, tests: 0, sales: 0, lost: 0, conversion: null, revenue: 0n },
    { id: 's2', name: 'Trening', leads: 0, tests: 0, sales: 0, lost: 0, conversion: null, revenue: 0n },
  ]);
});
