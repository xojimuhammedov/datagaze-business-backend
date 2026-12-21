import { INestApplication, StandardSchemaValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from './../src/app.module.js';
import { PrismaExceptionFilter } from './../src/common/prisma-exception.filter.js';
import { PrismaService } from './../src/prisma/prisma.service.js';
import { RenewalService } from './../src/sales/renewal.service.js';

// Sales zanjiri 08: yillik yangilanish (FR-27, spec Q14). Test o'z tashkiloti va faol bitimlarini yaratadi,
// cron metodini to'g'ridan-to'g'ri chaqiradi va afterAll'da hammasini o'chiradi.
try {
  process.loadEnvFile();
} catch {
  /* muhitdan */
}
(BigInt.prototype as unknown as { toJSON: () => number }).toJSON = function (this: bigint) {
  return Number(this);
};

const DAY = 86_400_000;
const T = new Date(`${new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tashkent' }).format(new Date())}T00:00:00Z`);
const at = (days: number) => new Date(T.getTime() + days * DAY);
const iso = (days: number) => at(days).toISOString().slice(0, 10);
const M = 1_000_000n;

describe('Sales yillik yangilanish (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let renewals: RenewalService;
  const ids: Record<string, string> = {};
  const emp = (name: string) => ids[`${name}@datagaze.uz`];
  const as = (name: string) => ({ 'x-user-id': emp(name) });
  const http = () => request(app.getHttpServer());
  const tag = `E2E-08-${Date.now()}`;
  let orgId = '';

  // Faol mijoz: 1-yil shartnomasi (avans va qoldiq to'langan), tugashi — `endIn` kundan keyin
  async function activeDeal(endIn: number, suffix: string) {
    const deal = await prisma.deal.create({
      data: {
        orgId,
        productId: 'sp1',
        ownerId: emp('nilufar'),
        stage: 'active',
        status: 'won',
        expectedAmount: 100n * M,
        stageChangedAt: at(-300),
        contracts: {
          create: {
            number: `${tag}-${suffix}`,
            signedAt: at(-370),
            amount: 100n * M,
            start: at(endIn - 364),
            end: at(endIn),
            payments: {
              create: [
                { type: 'advance', percent: 30, amount: 30n * M, due: at(-360), status: 'paid', paidAmount: 30n * M, paidAt: at(-360) },
                { type: 'balance', percent: 70, amount: 70n * M, due: at(-300), status: 'paid', paidAmount: 70n * M, paidAt: at(-300) },
              ],
            },
          },
        },
      },
    });
    return deal.id;
  }
  const detail = async (id: string, who = 'nilufar') => (await http().get(`/api/sales/deals/${id}`).set(as(who)).expect(200)).body;
  type Contract = { id: string; number: string; amount: number; yearNo: number; draft: boolean; start: string; end: string; payments: { id: string; type: string; amount: number; due: string; status: string }[] };

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleFixture.createNestApplication();
    app.setGlobalPrefix('api', { exclude: ['health'] });
    app.useGlobalPipes(new StandardSchemaValidationPipe());
    app.useGlobalFilters(new PrismaExceptionFilter());
    await app.init();
    prisma = app.get(PrismaService);
    renewals = app.get(RenewalService);
    const res = await http().get('/api/hr/employees/brief').expect(200);
    for (const e of res.body as { id: string; email: string }[]) ids[e.email] = e.id;
    orgId = (await prisma.organization.create({ data: { name: `${tag} MChJ` } })).id;
  });

  afterAll(async () => {
    const deals = await prisma.deal.findMany({ where: { orgId }, select: { id: true } });
    await prisma.auditLog.deleteMany({ where: { dealId: { in: deals.map((d) => d.id) } } });
    // Yangilanish shartnomasi 1-yilga parentId bilan bog'langan — avval qoralamalar
    await prisma.contract.deleteMany({ where: { deal: { orgId }, parentId: { not: null } } });
    await prisma.deal.deleteMany({ where: { orgId } });
    await prisma.organization.deleteMany({ where: { id: orgId } });
    await app.close();
  });

  it("TZ qabul mezoni: 14 kun qolganda 30 mln lik 2-yil qoralamasi; takroriy ishga tushirish ikkinchisini yaratmaydi; support tasdiqlangach 2-yil faol", async () => {
    const id = await activeDeal(14, 'A');
    const later = await activeDeal(15, 'B'); // hali erta

    expect(await renewals.createRenewals()).toContain(id);
    expect(await renewals.createRenewals()).not.toContain(id); // takror — hech narsa

    let d = await detail(id);
    expect(d.stage).toBe('renewal');
    expect(d.status).toBe('won');
    const contracts = d.contracts as Contract[];
    expect(contracts).toHaveLength(2);
    const draft = contracts[1];
    expect(draft).toMatchObject({ number: `${tag}-A-2`, yearNo: 2, amount: 30_000_000, draft: true });
    expect(draft.start.slice(0, 10)).toBe(iso(15));
    expect(draft.payments).toHaveLength(1);
    expect(draft.payments[0]).toMatchObject({ type: 'support', amount: 30_000_000, status: 'planned' });
    expect(draft.payments[0].due.slice(0, 10)).toBe(iso(14));
    expect(d.history.at(-1)).toMatchObject({ from: 'active', to: 'renewal', by: null });
    expect((await detail(later)).stage).toBe('active');

    // Sales «keldi» deydi, Finance tasdiqlaydi → qoralama faollashadi, bitim yana «Faol mijoz»
    const pid = draft.payments[0].id;
    await http().post(`/api/sales/payments/${pid}/received`).set(as('nilufar')).send({ paidAmount: 30_000_000, paidAt: iso(0) }).expect(201);
    expect((await detail(id)).contracts[1].draft).toBe(true); // tasdiqsiz — hali qoralama
    await http().post(`/api/sales/payments/${pid}/confirm`).set(as('gulnora')).expect(201);
    d = await detail(id);
    expect(d.stage).toBe('active');
    expect(d.contracts[1]).toMatchObject({ yearNo: 2, draft: false });
    expect(d.history.at(-1)).toMatchObject({ from: 'renewal', to: 'active', comment: '2-yil faollashdi' });
    expect(d.revenue).toBe(130_000_000);
  });

  it("jarayon har yili takrorlanadi: 3-yil summasi ham 1-yilning 30% i, raqam 1-yildan", async () => {
    const id = await activeDeal(10, 'C');
    await renewals.createRenewals();
    let d = await detail(id);
    const y2 = (d.contracts as Contract[])[1];
    await http().post(`/api/sales/payments/${y2.payments[0].id}/received`).set(as('nilufar')).send({ paidAmount: 30_000_000, paidAt: iso(0) }).expect(201);
    await http().post(`/api/sales/payments/${y2.payments[0].id}/confirm`).set(as('gulnora')).expect(201);
    // 2-yil ham tugashiga yaqinlashdi
    await prisma.contract.update({ where: { id: y2.id }, data: { end: at(5) } });
    expect(await renewals.createRenewals()).toContain(id);
    d = await detail(id);
    expect(d.stage).toBe('renewal');
    expect((d.contracts as Contract[]).at(-1)).toMatchObject({ number: `${tag}-C-3`, yearNo: 3, amount: 30_000_000, draft: true });
  });
});
