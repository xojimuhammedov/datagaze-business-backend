import { describe, expect, it } from 'vitest';
import { type AgendaDeal, buildAgenda, type PanelDeal, panelFunnel, panelKpi, panelProducts, panelRisks, previousSpan } from './sales-panel.js';

const day = (s: string) => new Date(`${s}T00:00:00Z`);
const TODAY = day('2026-12-21');
const base = {
  stage: 'contact' as const,
  status: 'open',
  organization: { id: 'o1', name: 'Bank' },
  product: { id: 'p1', name: 'DLP' },
  owner: { id: 'u1', fullName: 'Nilufar' },
  stageChangedAt: day('2026-12-15'),
};

const agendaDeal = (over: Partial<AgendaDeal>): AgendaDeal => ({ ...base, id: 'd1', recontactDate: null, activities: [], pilots: [], contracts: [], ...over });

describe('buildAgenda (FR-01, FR-03)', () => {
  it("keyingi qadam, test, qayta aloqa, to'lov va shartnoma — sanasi bo'yicha, muddati o'tganlar tepada", () => {
    const items = buildAgenda(
      [
        agendaDeal({ id: 'd1', activities: [{ id: 'a1', at: day('2026-12-10'), nextStep: "Qo'ng'iroq", nextStepDate: day('2026-12-21') }] }),
        agendaDeal({ id: 'd2', pilots: [{ id: 'p1', status: 'active', start: day('2026-12-01'), end: day('2026-12-19') }] }),
        agendaDeal({ id: 'd3', status: 'lost', stage: 'lost', recontactDate: day('2026-12-30') }),
        agendaDeal({
          id: 'd4',
          status: 'won',
          stage: 'active',
          contracts: [
            {
              id: 'c1',
              number: 'SH-1',
              end: day('2027-01-02'),
              draft: false,
              renewals: [],
              payments: [{ id: 'pay1', type: 'balance', percent: 70, amount: 70n, due: day('2026-12-18'), status: 'planned' }],
            },
          ],
        }),
      ],
      TODAY,
      { nextSteps: true },
    );
    expect(items.map((i) => [i.kind, i.rule, i.overdue])).toEqual([
      ['payment', 'R-07', true],
      ['pilot_overdue', 'R-04', true],
      ['next_step', 'R-01', false],
      ['recontact', 'R-02', false],
      ['contract_end', 'R-08', false],
    ]);
    expect(items[0].amount).toBe(70n);
  });

  it("14 kundan keyingisi, to'langan/kutilayotgan to'lov, qoralama shartnoma kirmaydi", () => {
    const items = buildAgenda(
      [
        agendaDeal({ activities: [{ id: 'a1', at: day('2026-12-10'), nextStep: 'Uzoq', nextStepDate: day('2027-01-05') }] }),
        agendaDeal({
          id: 'd2',
          contracts: [
            { id: 'c1', number: 'SH-1', end: day('2026-12-25'), draft: true, renewals: [], payments: [{ id: 'x', type: 'advance', percent: 30, amount: 1n, due: day('2026-12-20'), status: 'awaiting_confirm' }] },
          ],
        }),
      ],
      TODAY,
      { nextSteps: true },
    );
    expect(items).toEqual([]);
  });

  it("faoliyatni ko'rmaydigan rolga keyingi qadam berilmaydi (spec Q6)", () => {
    const d = agendaDeal({ activities: [{ id: 'a1', at: day('2026-12-10'), nextStep: 'X', nextStepDate: TODAY }] });
    expect(buildAgenda([d], TODAY, { nextSteps: false })).toEqual([]);
  });

  it("rejadagi test boshlanish kuni o'tgan bo'lsa — faol (cron yetmagan bo'lsa ham)", () => {
    const d = agendaDeal({ pilots: [{ id: 'p1', status: 'planned', start: day('2026-12-20'), end: day('2026-12-24') }] });
    expect(buildAgenda([d], TODAY, { nextSteps: true }).map((i) => i.kind)).toEqual(['pilot_end']);
  });
});

describe('previousSpan (FR-28 solishtirish)', () => {
  const span = (a: string, b: string) => ({ from: day(a), to: day(b) });
  it('oy, chorak, yil — oldingi kalendar davr', () => {
    expect(previousSpan(span('2026-12-01', '2026-12-31'))).toEqual(span('2026-11-01', '2026-11-30'));
    expect(previousSpan(span('2026-10-01', '2026-12-31'))).toEqual(span('2026-07-01', '2026-09-30'));
    expect(previousSpan(span('2026-01-01', '2026-12-31'))).toEqual(span('2025-01-01', '2025-12-31'));
    expect(previousSpan(span('2026-03-01', '2026-03-31'))).toEqual(span('2026-02-01', '2026-02-28'));
  });
  it("ixtiyoriy davr — shu uzunlikdagi oldingi kunlar", () => {
    expect(previousSpan(span('2026-12-10', '2026-12-19'))).toEqual(span('2026-11-30', '2026-12-09'));
  });
});

const panelDeal = (over: Partial<PanelDeal>): PanelDeal => ({
  ...base,
  id: 'd1',
  orgId: 'o1',
  productId: 'p1',
  expectedAmount: 0n,
  activities: [{ at: day('2026-12-20') }],
  pilots: [],
  expenses: [],
  contracts: [],
  tender: null,
  ...over,
});

describe('Sotuv paneli (FR-28 … FR-31)', () => {
  const dec = { from: day('2026-12-01'), to: day('2026-12-31') };
  const paid = (id: string, amount: bigint, paidAt: string) => ({ id, type: 'advance', amount, due: day(paidAt), status: 'paid', paidAmount: amount, paidAt: day(paidAt) });
  const deals = [
    panelDeal({
      id: 'won',
      stage: 'active',
      status: 'won',
      expectedAmount: 100n,
      pilots: [{ id: 'p1', status: 'finished', start: day('2026-10-01'), end: day('2026-10-30') }],
      expenses: [
        { amount: 5n, at: day('2026-12-05'), pilotId: 'p1' },
        { amount: 7n, at: day('2026-11-05'), pilotId: 'p1' },
        { amount: 3n, at: day('2026-12-06'), pilotId: null },
      ],
      contracts: [
        {
          id: 'c1',
          number: 'SH-1',
          end: day('2027-01-10'),
          draft: false,
          payments: [paid('a', 30n, '2026-12-10'), paid('b', 20n, '2026-11-10'), { id: 'c', type: 'balance', amount: 70n, due: day('2026-12-15'), status: 'planned', paidAmount: null, paidAt: null }],
        },
      ],
    }),
    panelDeal({
      id: 'lost',
      orgId: 'o2',
      stage: 'lost',
      status: 'lost',
      expectedAmount: 40n,
      pilots: [{ id: 'p2', status: 'finished', start: day('2026-10-01'), end: day('2026-10-30') }],
    }),
    panelDeal({
      id: 'testing',
      orgId: 'o3',
      productId: 'p2',
      stage: 'pilot',
      expectedAmount: 60n,
      stageChangedAt: day('2026-11-01'),
      activities: [],
      pilots: [
        { id: 'p3', status: 'active', start: day('2026-12-01'), end: day('2026-12-30') },
        { id: 'p4', status: 'planned', start: day('2027-01-05'), end: day('2027-02-05') },
      ],
      tender: { history: [{ id: 'h1', at: day('2026-12-01'), rollback: true, reason: 'Hujjat', from: { name: 'Baholash' }, to: { name: "E'lon" } }] },
    }),
  ];

  it('KPI: tushum va test xarajati davr ichida, konversiya yakunlangan testlardan', () => {
    const k = panelKpi(deals, dec, TODAY);
    expect(k.revenue).toBe(30n);
    expect(k.prevRevenue).toBe(20n);
    expect(k.revenueChange).toBe(50);
    expect(k.orgsInTest).toBe(1);
    expect(k.plannedTests).toBe(1);
    expect(k.testCost).toBe(5n); // tender/boshqa xarajat (pilotId yo'q) va noyabrdagisi kirmaydi
    expect([k.convertedTests, k.finishedTests, k.conversion]).toEqual([1, 2, 50]);
  });

  it("KPI: oldingi davrda tushum bo'lmasa o'zgarish — null", () => {
    expect(panelKpi(deals, { from: day('2026-11-01'), to: day('2026-11-30') }, TODAY).revenueChange).toBeNull();
  });

  it('voronka: har bosqich soni va kutilgan summasi, rad etilganlar oxirida', () => {
    const f = panelFunnel(deals);
    expect(f.at(-1)).toMatchObject({ stage: 'lost', count: 1, amount: 40n });
    expect(f.find((x) => x.stage === 'active')).toMatchObject({ count: 1, amount: 100n });
    expect(f.find((x) => x.stage === 'pilot')).toMatchObject({ count: 1, amount: 60n });
    expect(f.reduce((n, x) => n + x.count, 0)).toBe(3);
  });

  it("mahsulotlar kesimi: sof natija = davr tushumi − davr xarajati; nofaol va bitimsiz mahsulot ko'rsatilmaydi", () => {
    const rows = panelProducts(
      [
        { id: 'p1', name: 'DLP', isActive: true },
        { id: 'p2', name: 'SIEM', isActive: false },
        { id: 'p3', name: 'Eski', isActive: false },
      ],
      deals,
      dec,
    );
    expect(rows.map((r) => r.id)).toEqual(['p1', 'p2']);
    expect(rows[0]).toMatchObject({ deals: 2, tests: 2, sales: 1, open: 0, revenue: 30n, cost: 8n, net: 22n });
    expect(rows[1]).toMatchObject({ deals: 1, tests: 2, sales: 0, open: 1, revenue: 0n, cost: 0n, net: 0n });
  });

  it("xavflar: qotib qolgan, kechikkan to'lov, 30 kunda tugaydigan shartnoma, tender qaytishi", () => {
    const r = panelRisks(deals, TODAY);
    expect(r.stalled.map((x) => [x.deal.id, x.days])).toEqual([['testing', 50]]);
    expect(r.overduePayments.map((x) => [x.payment.id, x.days])).toEqual([['c', 6]]);
    expect(r.endingContracts.map((x) => [x.contract.number, x.days])).toEqual([['SH-1', 20]]);
    expect(r.tenderRollbacks.map((x) => [x.from, x.to])).toEqual([['Baholash', "E'lon"]]);
  });
});
