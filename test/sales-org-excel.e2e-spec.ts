import { INestApplication, StandardSchemaValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import ExcelJS from 'exceljs';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from './../src/app.module.js';
import { PrismaExceptionFilter } from './../src/common/prisma-exception.filter.js';
import { PrismaService } from './../src/prisma/prisma.service.js';

// Sales zanjiri 04: tashkilotlar Excel eksporti, shabloni va importi (TZ FR-04, FR-06; spec Q10).
// Seed: o1 — "Turon Invest Bank", STIR 301245781. Yaratilganlar nomi "E2E Excel" bilan boshlanadi va afterAll'da o'chiriladi.
try {
  process.loadEnvFile();
} catch {
  /* muhitdan */
}
(BigInt.prototype as unknown as { toJSON: () => number }).toJSON = function (this: bigint) {
  return Number(this);
};

const HEADER = ['Nomi *', 'STIR', 'Lid manbasi *', 'Soha', 'Hudud', 'Telefon', 'Email'];
type Cell = ExcelJS.CellValue;

async function xlsx(rows: Cell[][], header: string[] = HEADER): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Tashkilotlar');
  ws.addRow(header);
  for (const r of rows) ws.addRow(r);
  return Buffer.from(await wb.xlsx.writeBuffer());
}

async function open(buffer: Buffer) {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buffer as unknown as ExcelJS.Buffer);
  return wb;
}

describe('Sales tashkilotlari Excel (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  const ids: Record<string, string> = {};
  const as = (name: string) => ({ 'x-user-id': ids[`${name}@datagaze.uz`] });
  const http = () => request(app.getHttpServer());
  const mine = () => prisma.organization.findMany({ where: { name: { startsWith: 'E2E Excel' } }, orderBy: { name: 'asc' } });
  const upload = (file: Buffer, query = '', who = 'nilufar', name = 'tashkilotlar.xlsx') =>
    http().post(`/api/sales/organizations/import${query}`).set(as(who)).attach('file', file, name);
  const download = async (path: string, who = 'nilufar') => {
    const res = await http().get(path).set(as(who)).buffer(true).parse((r, cb) => {
      const chunks: Buffer[] = [];
      r.on('data', (c: Buffer) => chunks.push(c));
      r.on('end', () => cb(null, Buffer.concat(chunks)));
    }).expect(200);
    expect(res.headers['content-type']).toContain('spreadsheetml.sheet');
    return open(res.body as Buffer);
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
  });

  afterAll(async () => {
    const created = (await mine()).map((o) => o.id);
    await prisma.auditLog.deleteMany({ where: { ref: { in: created } } });
    await prisma.organization.deleteMany({ where: { id: { in: created } } });
    await app.close();
  });

  it("3 qator, bittasi STIR takrori: tekshiruv hech narsa saqlamaydi, apply 2 tasini auditi bilan saqlaydi", async () => {
    const file = await xlsx([
      ["E2E Excel Farg'ona Don", 399000001, 'Baza', 'Agrosanoat', "Farg'ona", 998901112233, { text: 'info@don.uz', hyperlink: 'mailto:info@don.uz' }],
      ['E2E Excel Takror', '301245781', 'Baza'],
      [],
      ['E2E Excel Gʻijduvon', '', 'Tanishlar'],
    ]);
    const check = (await upload(file).expect(200)).body;
    expect(check).toMatchObject({ total: 3, valid: 2, invalid: 1, created: 0 });
    expect(check.rows[1]).toMatchObject({ row: 3, inn: '301245781', errors: [expect.stringContaining('Turon Invest Bank')] });
    expect(check.rows[2].row).toBe(5); // bo'sh qator o'tkazildi, raqam Excel'dagidek
    expect(await mine()).toEqual([]);

    expect((await upload(file, '?apply=true').expect(200)).body).toMatchObject({ valid: 2, invalid: 1, created: 2 });
    const saved = await mine();
    expect(saved).toHaveLength(2);
    const don = saved.find((o) => o.inn === '399000001');
    expect(don).toMatchObject({ name: "E2E Excel Farg'ona Don", sourceId: 'ls1', region: "Farg'ona", phone: '998901112233', email: 'info@don.uz' });
    const log = await prisma.auditLog.findMany({ where: { ref: { in: saved.map((o) => o.id) } } });
    expect(log).toHaveLength(2);
    expect(log.every((l) => l.byId === ids['nilufar@datagaze.uz'] && l.action.includes('Excel import'))).toBe(true);

    // Shu faylni qayta yuklash: STIR'li qator endi takror
    expect((await upload(file).expect(200)).body.rows[0].errors).toHaveLength(1);
  });

  it("noto'g'ri fayl — 400: buzuq, boshqa tur, majburiy ustunsiz, fayl yo'q", async () => {
    const bad = await upload(Buffer.from('bu excel emas')).expect(400);
    expect(bad.body.message).toContain('.xlsx');
    await upload(Buffer.from('a,b'), '', 'nilufar', 'x.csv').expect(400);
    const noCol = await upload(await xlsx([['A']], ['Nomi'])).expect(400);
    expect(noCol.body.message).toContain('Lid manbasi');
    await http().post('/api/sales/organizations/import').set(as('nilufar')).expect(400);
  });

  it("ruxsat: import va shablon — tashkilot yarata oladiganga; eksport — Sales darajasi bor har kimga", async () => {
    const file = await xlsx([['E2E Excel Ruxsatsiz', '', 'Baza']]);
    for (const who of ['dilshod', 'gulnora']) {
      await upload(file, '?apply=true', who).expect(403);
      await http().get('/api/sales/organizations/import-template').set(as(who)).expect(403);
      await http().get('/api/sales/organizations/export').set(as(who)).expect(200);
    }
    await http().get('/api/sales/organizations/export').set(as('malika')).expect(403);
  });

  it("eksport: ro'yxat bilan bir xil filtr va raqamlar, o'zbek harflari buzilmaydi", async () => {
    const ws = (await download('/api/sales/organizations/export')).worksheets[0];
    const header = (ws.getRow(1).values as Cell[]).slice(1) as string[];
    const col = (h: string) => header.indexOf(h) + 1;
    const rows = new Map<string, ExcelJS.Row>();
    ws.eachRow((r, i) => i > 1 && rows.set(r.getCell(col('Nomi')).text, r));
    const list = (await http().get('/api/sales/organizations').set(as('nilufar')).expect(200)).body as { id: string; name: string; revenue: number }[];
    expect(rows.size).toBe(list.length);
    for (const o of list) expect(rows.get(o.name)?.getCell(col("Tushum (so'm)")).value).toBe(o.revenue);
    const turon = rows.get(list.find((o) => o.id === 'o1')!.name)!;
    expect(turon.getCell(col('STIR')).value).toBe('301245781'); // matn, son emas
    expect(turon.getCell(col("Qo'shilgan")).value).toBeInstanceOf(Date);
    expect(rows.get('E2E Excel Gʻijduvon')).toBeDefined();

    const filtered = (await download(`/api/sales/organizations/export?q=${encodeURIComponent('E2E Excel')}&region=${encodeURIComponent("Farg'ona")}`)).worksheets[0];
    expect(filtered.rowCount).toBe(2);
  });

  it("shablon: to'ldirib qayta yuklasa bo'ladi; bo'sh shablon — 0 qator", async () => {
    const wb = await download('/api/sales/organizations/import-template');
    const ws = wb.worksheets[0];
    for (const cell of ['C2', 'D2', 'E2001']) expect(ws.getCell(cell).dataValidation).toMatchObject({ type: 'list' });
    expect(wb.worksheets[1].getColumn(1).values).toContain('Baza');
    const buf = async () => Buffer.from(await wb.xlsx.writeBuffer());
    expect((await upload(await buf()).expect(200)).body).toMatchObject({ total: 0, valid: 0 });
    ws.getCell('A2').value = 'E2E Excel Shablon';
    ws.getCell('C2').value = "Kiruvchi so'rov";
    expect((await upload(await buf()).expect(200)).body).toMatchObject({ total: 1, valid: 1, invalid: 0 });
  });
});
