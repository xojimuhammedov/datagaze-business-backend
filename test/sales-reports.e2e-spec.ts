import { INestApplication, StandardSchemaValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import ExcelJS from 'exceljs';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from './../src/app.module.js';
import { PrismaExceptionFilter } from './../src/common/prisma-exception.filter.js';
import { PrismaService } from './../src/prisma/prisma.service.js';

// Sales zanjiri 11: hisobotlar (FR-33…FR-36) va Excel. Test o'z mahsuloti, manbasi va bitimlarini yaratadi, raqamlar qo'lda
// hisoblangan; hisob-kitob chegaralari — src/sales/sales-reports.spec.ts. afterAll'da o'chiriladi.
try {
  process.loadEnvFile();
} catch {
  /* muhitdan */
}
(BigInt.prototype as unknown as { toJSON: () => number }).toJSON = function (this: bigint) {
  return Number(this);
};

const M = 1_000_000n;
const d = (s: string) => new Date(`${s}T00:00:00Z`);
type Json = string | number | null;

describe('Sales hisobotlari (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  const ids: Record<string, string> = {};
  const emp = (name: string) => ids[`${name}@datagaze.uz`];
  const http = () => request(app.getHttpServer());
  const tag = `E2E-11-${Date.now()}`;
  let productId = '';
  let sourceId = '';
  let orgId = '';
  const period = { from: '2026-01-01', to: '2026-12-31' };
  const get = (kind: string, who: string, q: Record<string, string> = {}) =>
    http().get(`/api/sales/reports/${kind}`).query({ ...period, productId, ...q }).set({ 'x-user-id': emp(who) });
  // Excel → sarlavhasiz qatorlar (sana — YYYY-MM-DD)
  const sheets = async (kind: string, who: string, q: Record<string, string> = {}) => {
    const res = await get(kind, who, { ...q, format: 'xlsx' }).buffer(true).parse((r, cb) => {
      const chunks: Buffer[] = [];
      r.on('data', (c: Buffer) => chunks.push(c));
      r.on('end', () => cb(null, Buffer.concat(chunks)));
    }).expect(200);
    expect(res.headers['content-type']).toContain('spreadsheetml.sheet');
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(res.body as ExcelJS.Buffer);
    return wb.worksheets.map((ws) => {
      const rows: Json[][] = [];
      ws.eachRow((r, i) => {
        if (i > 1) rows.push(Array.from({ length: ws.columnCount }, (_, c) => r.getCell(c + 1).value).map((v) => (v instanceof Date ? v.toISOString().slice(0, 10) : (v as Json))));
      });
      return rows;
    });
  };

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
    sourceId = (await prisma.leadSource.create({ data: { name: `${tag} manba` } })).id;
    orgId = (await prisma.organization.create({ data: { name: `${tag} G'alla MChJ`, sourceId } })).id;
    const categoryId = (await prisma.expenseCategory.findFirstOrThrow()).id;
    const reason = await prisma.lostReason.findFirstOrThrow();
    // Nilufar: sotilgan — 30 mln tasdiqlangan, 70 mln «keldi» (tushum emas), test 5 mln, tender 3 mln
    const won = await prisma.deal.create({
      data: {
        orgId, productId, ownerId: emp('nilufar'), stage: 'active', status: 'won', createdAt: d('2026-02-01'),
        pilots: { create: { start: d('2026-02-10'), end: d('2026-02-23'), users: 12, supportId: emp('bekzod'), status: 'finished', outcome: 'accepted', conclusion: "Ma'qul" } },
        contracts: { create: { number: `${tag}-SH`, amount: 100n * M, start: d('2026-03-01'), end: d('2027-02-28'), payments: { create: [
          { type: 'advance', percent: 30, amount: 30n * M, due: d('2026-03-05'), status: 'paid', paidAmount: 30n * M, paidAt: d('2026-03-04') },
          { type: 'balance', percent: 70, amount: 70n * M, due: d('2026-04-05'), status: 'awaiting_confirm', paidAmount: 70n * M, paidAt: d('2026-04-04') },
        ] } } },
      },
      include: { pilots: true },
    });
    await prisma.expense.createMany({ data: [
      { dealId: won.id, pilotId: won.pilots[0].id, categoryId, amount: 5n * M, at: d('2026-02-15') },
      { dealId: won.id, categoryId, amount: 3n * M, at: d('2026-03-01') },
    ] });
    // Otabek: rad etilgan
    await prisma.deal.create({
      data: { orgId, productId, ownerId: emp('otabek'), stage: 'lost', status: 'lost', createdAt: d('2026-03-01'), stageChangedAt: d('2026-05-05'), lostFrom: 'presentation', lostReasonId: reason.id, lostComment: 'Qimmat', recontactDate: d('2026-11-01'), expectedAmount: 40n * M },
    });
  });

  afterAll(async () => {
    await prisma.deal.deleteMany({ where: { productId } });
    await prisma.organization.deleteMany({ where: { id: orgId } });
    await prisma.leadSource.deleteMany({ where: { id: sourceId } });
    await prisma.product.deleteMany({ where: { id: productId } });
    await app.close();
  });

  it("FR-33: plus/minus — tushum 30, xarajat 5 + 3, sof natija 22 mln; Excel'da ham shu raqamlar va Jami", async () => {
    const r = (await get('plus-minus', 'dilshod').expect(200)).body;
    const row = { deals: 1, revenue: 30_000_000, testCost: 5_000_000, otherCost: 3_000_000, net: 22_000_000 };
    expect(r).toEqual({ scope: 'all', by: 'product', rows: [{ key: productId, label: `${tag} mahsulot`, ...row }], total: row });
    const cells = Object.values(row);
    expect(await sheets('plus-minus', 'dilshod')).toEqual([[[`${tag} mahsulot`, ...cells], ['Jami', ...cells]]]);

    const months = (await get('plus-minus', 'dilshod', { by: 'month' }).expect(200)).body.rows as { label: string; net: number }[];
    expect(months.map((x) => [x.label, x.net])).toEqual([['Fevral 2026', -5_000_000], ['Mart 2026', 27_000_000]]);
  });

  it('FR-34: testlar — muddat, foydalanuvchilar, xarajat, natija, xulosa; Excel bilan bir xil', async () => {
    const { rows } = (await get('pilots', 'dilshod').expect(200)).body;
    expect(rows).toEqual([expect.objectContaining({ days: 14, users: 12, state: 'finished', outcome: 'accepted', cost: 5_000_000, conclusion: "Ma'qul" })]);
    const owner = rows[0].deal.owner.fullName as string;
    expect(await sheets('pilots', 'dilshod')).toEqual([[[`${tag} G'alla MChJ`, `${tag} mahsulot`, owner, '2026-02-10', '2026-02-23', 14, 12, 'Yakunlangan', 'Oladi', 5_000_000, "Ma'qul"]]]);
  });

  it("FR-35: rad etilganlar — sabab va qayta aloqa; Excel'da ikki varaq", async () => {
    const r = (await get('lost', 'dilshod').expect(200)).body;
    expect(r.reasons).toEqual([expect.objectContaining({ count: 1, amount: 40_000_000 })]);
    expect(r.rows[0]).toMatchObject({ comment: 'Qimmat', lostFromLabel: 'Prezentatsiya', amount: 40_000_000 });
    const [list, reasons] = await sheets('lost', 'dilshod');
    expect(list[0].slice(3)).toEqual(['2026-05-05', 'Prezentatsiya', r.reasons[0].name, 'Qimmat', '2026-11-01', 40_000_000]);
    expect(reasons).toEqual([[r.reasons[0].name, 1, 40_000_000]]);
  });

  it('FR-36: lid manbalari — lid, test, sotuv, tushum; Excel bilan bir xil', async () => {
    const { rows } = (await get('sources', 'dilshod').expect(200)).body as { rows: Record<string, Json>[] };
    expect(rows[0]).toEqual({ id: sourceId, name: `${tag} manba`, leads: 2, tests: 1, sales: 1, lost: 1, conversion: 50, revenue: 30_000_000 });
    expect(await sheets('sources', 'dilshod')).toEqual([rows.map(({ id: _id, ...x }) => Object.values(x))]);
  });

  it("ruxsatlar: Sales xodimi — faqat o'zi (Excel'da ham); Finance — faqat plus/minus; Sales'siz — 403; davrsiz — 400", async () => {
    const own = (await get('sources', 'nilufar', { ownerId: emp('otabek') }).expect(200)).body;
    expect(own.scope).toBe('own');
    expect(own.rows[0]).toMatchObject({ leads: 1, lost: 0 });
    expect((await sheets('lost', 'nilufar', { ownerId: emp('otabek') }))[0]).toEqual([]);
    expect((await get('lost', 'dilshod', { ownerId: emp('nilufar') }).expect(200)).body.rows).toEqual([]);

    expect((await get('plus-minus', 'gulnora').expect(200)).body.total.net).toBe(22_000_000);
    for (const kind of ['pilots', 'lost', 'sources']) {
      await get(kind, 'gulnora').expect(403);
      await get(kind, 'gulnora', { format: 'xlsx' }).expect(403);
    }
    await get('plus-minus', 'malika').expect(403);
    await http().get('/api/sales/reports/plus-minus').set({ 'x-user-id': emp('dilshod') }).expect(400);
    await get('lost', 'dilshod', { from: '2026-12-31', to: '2026-01-01' }).expect(400);
  });
});
