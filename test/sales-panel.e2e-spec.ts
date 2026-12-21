import { INestApplication, StandardSchemaValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from './../src/app.module.js';
import { PrismaExceptionFilter } from './../src/common/prisma-exception.filter.js';
import { PrismaService } from './../src/prisma/prisma.service.js';

// Sales zanjiri 10: Bugungi ishlar (FR-01…FR-03) va Sotuv paneli (FR-28…FR-32).
// Test o'z mahsuloti va tashkilotida ma'lum bitimlar to'plamini yaratadi va panelni shu mahsulot bilan so'raydi:
// raqamlar qo'lda hisoblangan qiymatlarga to'liq mos kelishi kerak (TZ qabul mezoni). afterAll'da o'chiriladi.
try {
  process.loadEnvFile();
} catch {
  /* muhitdan */
}
(BigInt.prototype as unknown as { toJSON: () => number }).toJSON = function (this: bigint) {
  return Number(this);
};

const DAY = 86_400_000;
const todayUtc = () => new Date(`${new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tashkent' }).format(new Date())}T00:00:00Z`);
const T = todayUtc();
const at = (days: number) => new Date(T.getTime() + days * DAY);
const iso = (days: number) => at(days).toISOString().slice(0, 10);
const M = 1_000_000n;

type Item = { kind: string; rule: string; overdue: boolean; amount: number | null; deal: { id: string; product: { id: string } } };
type Stage = { stage: string; count: number; amount: number };

describe('Sales bugungi ishlar va Sotuv paneli (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  const ids: Record<string, string> = {};
  const emp = (name: string) => ids[`${name}@datagaze.uz`];
  const as = (name: string) => ({ 'x-user-id': emp(name) });
  const http = () => request(app.getHttpServer());
  const tag = `E2E-10-${Date.now()}`;
  let productId = '';
  let orgId = '';
  const deal: Record<'won' | 'lost' | 'testing' | 'next', string> = { won: '', lost: '', testing: '', next: '' };

  const get = (path: string, who: string, query: Record<string, string> = {}) => http().get(`/api/sales/${path}`).query(query).set(as(who));
  const period = { from: iso(-5), to: iso(0) };

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleFixture.createNestApplication();
    app.setGlobalPrefix('api', { exclude: ['health'] });
    app.useGlobalPipes(new StandardSchemaValidationPipe());
    app.useGlobalFilters(new PrismaExceptionFilter());
    await app.init();
    prisma = app.get(PrismaService);
    const res = await http().get('/api/hr/employees/brief').expect(200);
    for (const e of res.body as { id: string; email: string }[]) ids[e.email] = e.id;

    productId = (await prisma.product.create({ data: { name: `${tag} mahsulot` } })).id;
    orgId = (await prisma.organization.create({ data: { name: `${tag} MChJ` } })).id;
    const categoryId = (await prisma.expenseCategory.findFirstOrThrow()).id;
    const common = { orgId, productId };
    const support = emp('bekzod');

    // A: Faol mijoz (Nilufar) — yakunlangan test, avans davrda tasdiqlangan, qoldiq kechikkan, shartnoma 12 kunda tugaydi
    const won = await prisma.deal.create({
      data: {
        ...common,
        ownerId: emp('nilufar'),
        stage: 'active',
        status: 'won',
        expectedAmount: 100n * M,
        stageChangedAt: at(-1),
        pilots: { create: { start: at(-90), end: at(-60), users: 5, supportId: support, status: 'finished', outcome: 'accepted', conclusion: 'Oladi' } },
        contracts: {
          create: {
            number: `${tag}-SH`,
            amount: 100n * M,
            start: at(-345),
            end: at(12),
            payments: {
              create: [
                { type: 'advance', percent: 30, amount: 30n * M, due: at(-2), status: 'paid', paidAmount: 30n * M, paidAt: at(-1) },
                { type: 'balance', percent: 70, amount: 70n * M, due: at(-6), status: 'planned' },
              ],
            },
          },
        },
      },
      include: { pilots: true },
    });
    deal.won = won.id;
    await prisma.expense.createMany({
      data: [
        { dealId: won.id, pilotId: won.pilots[0].id, categoryId, amount: 5n * M, at: at(-2) }, // test xarajati, davrda
        { dealId: won.id, pilotId: won.pilots[0].id, categoryId, amount: 7n * M, at: at(-400) }, // davrdan tashqarida
        { dealId: won.id, categoryId, amount: 3n * M, at: at(-3) }, // tender/boshqa — test xarajati emas, mahsulot xarajatiga kiradi
      ],
    });

    // B: Rad etildi (Otabek) — yakunlangan test "olmaydi", qayta aloqa 3 kundan keyin
    deal.lost = (
      await prisma.deal.create({
        data: {
          ...common,
          ownerId: emp('otabek'),
          stage: 'lost',
          status: 'lost',
          expectedAmount: 40n * M,
          recontactDate: at(3),
          pilots: { create: { start: at(-90), end: at(-60), users: 3, supportId: support, status: 'finished', outcome: 'rejected', conclusion: 'Olmaydi' } },
        },
      })
    ).id;

    // C: Test pilot (Nilufar) — 30 kundan beri harakatsiz, test 2 kundan keyin tugaydi
    deal.testing = (
      await prisma.deal.create({
        data: {
          ...common,
          ownerId: emp('nilufar'),
          stage: 'pilot',
          expectedAmount: 60n * M,
          stageChangedAt: at(-30),
          pilots: { create: { start: at(-10), end: at(2), users: 10, supportId: support, status: 'active' } },
        },
      })
    ).id;

    // D: Aloqa (Nilufar) — keyingi qadam kecha edi
    deal.next = (
      await prisma.deal.create({
        data: {
          ...common,
          ownerId: emp('nilufar'),
          stage: 'contact',
          stageChangedAt: at(0),
          activities: { create: { type: 'call', at: at(-2), result: 'Gaplashdik', nextStep: 'Taklif yuborish', nextStepDate: at(-1), byId: emp('nilufar') } },
        },
      })
    ).id;
  });

  afterAll(async () => {
    await prisma.deal.deleteMany({ where: { productId } });
    await prisma.organization.deleteMany({ where: { id: orgId } });
    await prisma.product.deleteMany({ where: { id: productId } });
    await app.close();
  });

  const mine = (items: Item[]) => items.filter((i) => i.deal.product.id === productId);

  it("FR-01, FR-03: bugungi ishlar — keyingi qadam, test, to'lov, shartnoma; muddati o'tganlar tepada; Sales xodimi — faqat o'ziniki", async () => {
    const body = (await get('today', 'nilufar', { ownerId: emp('otabek') }).expect(200)).body as { scope: string; items: Item[]; stalled: { deal: { id: string }; days: number }[] };
    expect(body.scope).toBe('own');
    expect(mine(body.items).map((i) => [i.deal.id, i.kind, i.rule, i.overdue])).toEqual([
      [deal.won, 'payment', 'R-07', true],
      [deal.next, 'next_step', 'R-01', true],
      [deal.testing, 'pilot_end', 'R-03', false],
      [deal.won, 'contract_end', 'R-08', false],
    ]);
    expect(mine(body.items)[0].amount).toBe(70_000_000);
    expect(mine(body.items).every((i) => (i as Item & { canAddActivity: boolean }).canAddActivity)).toBe(true);
    // ro'yxat sanasi bo'yicha: muddati o'tganlar boshida
    const overdue = body.items.map((i) => i.overdue);
    expect(overdue.indexOf(false) === -1 || overdue.lastIndexOf(true) < overdue.indexOf(false)).toBe(true);
    expect(body.stalled.find((s) => s.deal.id === deal.testing)?.days).toBe(30);
    // Otabekning rad etilgan bitimi Nilufarga ko'rinmaydi, rahbarga — ko'rinadi
    expect(body.items.some((i) => i.deal.id === deal.lost)).toBe(false);
    const head = (await get('today', 'dilshod').expect(200)).body as { scope: string; items: Item[] };
    expect(head.scope).toBe('all');
    expect(mine(head.items).find((i) => i.deal.id === deal.lost)).toMatchObject({ kind: 'recontact', rule: 'R-02', overdue: false, canAddActivity: false });
  });

  it('FR-28: KPI — davr tushumi, oldingi davr, testdagi tashkilotlar, test xarajati, konversiya', async () => {
    const k = (await get('dashboard/kpi', 'dilshod', { ...period, productId }).expect(200)).body;
    expect(k).toMatchObject({
      scope: 'all',
      revenue: 30_000_000,
      prevRevenue: 0,
      revenueChange: null,
      orgsInTest: 1,
      plannedTests: 0,
      testCost: 5_000_000,
      finishedTests: 2,
      convertedTests: 1,
      conversion: 50,
    });
    expect(k.previous.from.slice(0, 10)).toBe(iso(-11));
    expect(k.previous.to.slice(0, 10)).toBe(iso(-6));
  });

  it('FR-29: voronka — bosqich bo‘yicha soni va kutilgan summa', async () => {
    const f = (await get('dashboard/funnel', 'dilshod', { productId }).expect(200)).body as Stage[];
    const by = Object.fromEntries(f.map((s) => [s.stage, [s.count, s.amount]]));
    expect(by).toMatchObject({ contact: [1, 0], pilot: [1, 60_000_000], active: [1, 100_000_000], lost: [1, 40_000_000], lead: [0, 0] });
    expect(f.at(-1)?.stage).toBe('lost');
  });

  it('FR-30: mahsulotlar kesimi — sof natija = tushum − xarajat (davr ichida)', async () => {
    const rows = (await get('dashboard/products', 'dilshod', { ...period, productId }).expect(200)).body;
    expect(rows).toEqual([
      { id: productId, name: `${tag} mahsulot`, deals: 4, tests: 3, sales: 1, open: 2, revenue: 30_000_000, cost: 8_000_000, net: 22_000_000 },
    ]);
  });

  it("FR-31: xavflar — qotib qolgan, kechikkan to'lov, 30 kunda tugaydigan shartnoma", async () => {
    const r = (await get('dashboard/risks', 'dilshod', { productId }).expect(200)).body;
    expect(r.stalled.map((x: { deal: { id: string }; days: number }) => [x.deal.id, x.days])).toEqual([[deal.testing, 30]]);
    expect(r.overduePayments.map((x: { deal: { id: string }; days: number }) => [x.deal.id, x.days])).toEqual([[deal.won, 6]]);
    expect(r.endingContracts.map((x: { contract: { number: string }; days: number }) => [x.contract.number, x.days])).toEqual([[`${tag}-SH`, 12]]);
    expect(r.tenderRollbacks).toEqual([]);
  });

  it("FR-32 va ruxsatlar: xodim filtri; Sales xodimi — faqat o'zi; Finance — 403; noto'g'ri davr — 400", async () => {
    const funnel = async (who: string, q: Record<string, string> = {}) =>
      Object.fromEntries(((await get('dashboard/funnel', who, { productId, ...q }).expect(200)).body as Stage[]).map((s) => [s.stage, s.count]));
    expect(await funnel('dilshod', { ownerId: emp('otabek') })).toMatchObject({ lost: 1, active: 0, pilot: 0 });
    expect(await funnel('nilufar', { ownerId: emp('otabek') })).toMatchObject({ lost: 0, active: 1, pilot: 1, contact: 1 });
    const own = (await get('dashboard/kpi', 'otabek', { ...period, productId }).expect(200)).body;
    expect(own).toMatchObject({ scope: 'own', revenue: 0, finishedTests: 1, convertedTests: 0, conversion: 0 });

    await get('today', 'gulnora').expect(403);
    await get('dashboard/kpi', 'gulnora', period).expect(403);
    await get('dashboard/risks', 'gulnora').expect(403);
    await get('dashboard/kpi', 'dilshod', { from: iso(0), to: iso(-1) }).expect(400);
    await get('dashboard/kpi', 'dilshod').expect(400); // davr majburiy
  });
});
