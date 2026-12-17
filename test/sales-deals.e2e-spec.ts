import { INestApplication, StandardSchemaValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from './../src/app.module.js';
import { PrismaExceptionFilter } from './../src/common/prisma-exception.filter.js';
import { PrismaService } from './../src/prisma/prisma.service.js';

// Sales zanjiri 05: bitimlar — FR-08…FR-15 (bosqichlar, bitta ochiq bitim, filtrlar, Lenta, rad etish va qayta ochish, audit).
// Test o'z tashkilotini yaratadi (mas'ul — Nilufar) va afterAll'da o'chiradi.
try {
  process.loadEnvFile();
} catch {
  /* muhitdan */
}
(BigInt.prototype as unknown as { toJSON: () => number }).toJSON = function (this: bigint) {
  return Number(this);
};

type Row = { id: string; stage: string; status: string; isStalled: boolean; revenue: number; net: number; lastActivityAt: string | null };
type Item = { kind: 'activity' | 'stage' | 'transfer'; from?: string | null; to?: string | { id: string }; type?: string };

describe('Sales bitimlari (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  const ids: Record<string, string> = {};
  const emp = (name: string) => ids[`${name}@datagaze.uz`];
  const as = (name: string) => ({ 'x-user-id': emp(name) });
  const http = () => request(app.getHttpServer());
  let orgId = '';
  let dealId = '';

  const stage = (id: string, body: Record<string, unknown>, who = 'nilufar') => http().post(`/api/sales/deals/${id}/stage`).set(as(who)).send(body);
  const list = async (query: Record<string, string>, who = 'nilufar') => (await http().get('/api/sales/deals').query(query).set(as(who)).expect(200)).body as Row[];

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
    orgId = (await http().post('/api/sales/organizations').set(as('nilufar')).send({ name: 'E2E Bitimlar MChJ', sourceId: 'ls1', inn: '888000111' }).expect(201)).body.id;
  });

  afterAll(async () => {
    await prisma.deal.deleteMany({ where: { orgId } });
    await prisma.organization.deleteMany({ where: { id: orgId } });
    await prisma.auditLog.deleteMany({ where: { ref: orgId } });
    await app.close();
  });

  it('FR-11: bir tashkilot va mahsulotga bitta ochiq bitim — rad etilgach yangisi ochiladi, eskisini qayta ochib bo\'lmaydi', async () => {
    const first = (await http().post('/api/sales/deals').set(as('nilufar')).send({ orgId, productId: 'sp2' }).expect(201)).body;
    const dup = await http().post('/api/sales/deals').set(as('nilufar')).send({ orgId, productId: 'sp2' }).expect(409);
    expect(dup.body.message).toContain('ochiq bitim bor');
    expect(dup.body.existing).toMatchObject({ id: first.id, stage: 'lead' });

    await stage(first.id, { to: 'lost' }).expect(400); // sabab, izoh, sana majburiy
    await stage(first.id, { to: 'lost', reasonId: 'lr1', comment: 'Byudjet keyingi yil', recontactDate: '2027-03-01' }).expect(201);
    const second = (await http().post('/api/sales/deals').set(as('nilufar')).send({ orgId, productId: 'sp2' }).expect(201)).body;
    expect((await stage(first.id, { to: 'contact', activity: { type: 'call', result: 'x' } }).expect(409)).body.existing.id).toBe(second.id);
    await stage(first.id, { to: 'presentation' }).expect(400); // qayta ochish faqat Aloqaga

    // PATCH bilan mahsulot almashtirish ham tekshiriladi
    const third = (await http().post('/api/sales/deals').set(as('nilufar')).send({ orgId, productId: 'sp4' }).expect(201)).body;
    await http().patch(`/api/sales/deals/${third.id}`).set(as('nilufar')).send({ productId: 'sp2' }).expect(409);
  });

  it("asosiy yo'l: Lid → Aloqa → Prezentatsiya → Xarid yo'li → Shartnoma (30/70 to'lov rejasi)", async () => {
    dealId = (await http().post('/api/sales/deals').set(as('nilufar')).send({ orgId, productId: 'sp1', expectedAmount: 100_000_000 }).expect(201)).body.id;
    await stage(dealId, { to: 'presentation' }).expect(400); // sakrab o'tib bo'lmaydi
    await stage(dealId, { to: 'contact' }).expect(400); // qo'ng'iroq yoki xat kerak
    await stage(dealId, { to: 'contact', activity: { type: 'call', result: 'Tanishdik' } }).expect(201);
    await stage(dealId, { to: 'presentation', activity: { type: 'meeting', at: '2026-12-10T11:00', participants: 'IT direktor', result: 'Demo' } }).expect(201);
    await stage(dealId, { to: 'contact' }).expect(400); // orqaga — izohsiz yo'q
    await stage(dealId, { to: 'contact', comment: 'Qayta muzokara' }).expect(201);
    await stage(dealId, { to: 'presentation', activity: { type: 'meeting', at: '2026-12-11T11:00', participants: 'IT direktor', result: 'Demo 2' } }).expect(201);
    await stage(dealId, { to: 'purchase' }).expect(400); // xarid usuli majburiy
    await stage(dealId, { to: 'purchase', purchaseMethod: 'direct' }).expect(201);
    await stage(dealId, { to: 'tender', tender: { platform: 'x', lot: 'y', stageId: 'ts1' } }).expect(400); // to'g'ridan-to'g'ri
    await stage(dealId, { to: 'active' }).expect(400); // faqat avtomatik
    await stage(dealId, { to: 'contract', contract: { number: `E2E-${Date.now()}`, signedAt: '2026-12-15', amount: 100_000_000, start: '2026-12-15', end: '2027-12-14' } }).expect(201);

    const d = (await http().get(`/api/sales/deals/${dealId}`).set(as('nilufar')).expect(200)).body;
    expect(d).toMatchObject({ stage: 'contract', purchaseMethod: 'direct', hasCallOrLetter: true, revenue: 0, cost: 0, net: 0, canEdit: true });
    expect(d.contracts[0].payments.map((p: { amount: number }) => p.amount)).toEqual([30_000_000, 70_000_000]);
  });

  it("FR-13 Lenta: faoliyatlar, bosqichlar (qaytish ham), o'tkazish — yangisi birinchi; Finance'ga faoliyatsiz", async () => {
    await http().post(`/api/sales/deals/${dealId}/transfer`).set(as('dilshod')).send({ toOwnerId: emp('otabek'), reason: "Ta'til" }).expect(201);
    const items = (await http().get(`/api/sales/deals/${dealId}/timeline`).set(as('nilufar')).expect(200)).body as Item[];
    const stages = items.filter((i) => i.kind === 'stage').map((i) => i.to);
    expect(stages).toEqual(['contract', 'purchase', 'presentation', 'contact', 'presentation', 'contact', 'lead']);
    expect(items.filter((i) => i.kind === 'activity').length).toBe(3);
    expect(items.some((i) => i.kind === 'transfer')).toBe(true);

    const fin = (await http().get(`/api/sales/deals/${dealId}/timeline`).set(as('gulnora')).expect(200)).body as Item[];
    expect(fin.some((i) => i.kind === 'activity')).toBe(false);
    expect(fin.filter((i) => i.kind === 'stage').length).toBe(7);
  });

  it("ruxsatlar: endi Otabekniki — Nilufar o'zgartira olmaydi; Sales rahbari faqat izoh", async () => {
    await stage(dealId, { to: 'purchase', comment: 'x' }).expect(403);
    await http().post(`/api/sales/deals/${dealId}/activities`).set(as('nilufar')).send({ type: 'note', result: 'x' }).expect(403);
    await http().post(`/api/sales/deals/${dealId}/activities`).set(as('dilshod')).send({ type: 'note', result: 'Rahbar izohi' }).expect(201);
    await http().post(`/api/sales/deals/${dealId}/activities`).set(as('dilshod')).send({ type: 'call', result: 'x' }).expect(403);
    const d = (await http().get(`/api/sales/deals/${dealId}`).set(as('dilshod')).expect(200)).body;
    expect(d).toMatchObject({ canEdit: false, canComment: true, canAddActivity: false, canTransfer: true });
  });

  it('FR-10 filtrlar: manba, xarid yo\'li, qidiruv (STIR, mahsulot), harakatsizlar', async () => {
    const mine = (rows: Row[]) => rows.filter((r) => r.id === dealId);
    expect(mine(await list({ sourceId: 'ls1', purchaseMethod: 'direct' }))).toHaveLength(1);
    expect(mine(await list({ sourceId: 'ls2' }))).toHaveLength(0);
    expect(mine(await list({ purchaseMethod: 'tender' }))).toHaveLength(0);
    expect(mine(await list({ q: '888000111' }))).toHaveLength(1);
    expect(mine(await list({ q: 'dg dlp' }))).toHaveLength(1);

    // Bugun faoliyat bo'lgan bitim harakatsiz emas; 20 kun oldingi bosqich va faoliyatsiz — harakatsiz
    expect(mine(await list({ stalled: 'true' }))).toHaveLength(0);
    const old = (await http().post('/api/sales/deals').set(as('nilufar')).send({ orgId, productId: 'sp5' }).expect(201)).body.id;
    await prisma.deal.update({ where: { id: old }, data: { stageChangedAt: new Date(Date.now() - 20 * 86_400_000) } });
    const stalled = await list({ stalled: 'true' });
    expect(stalled.find((r) => r.id === old)).toMatchObject({ isStalled: true });
    expect(stalled.every((r) => r.isStalled)).toBe(true);
    expect((await list({ stalled: 'false' })).some((r) => r.id === old)).toBe(false);
  });

  it("Q13: PATCH — o'zgarishlar auditda \"eski → yangi\" (mahsulot nomi, summa)", async () => {
    const id = (await http().post('/api/sales/deals').set(as('nilufar')).send({ orgId, productId: 'sp6', expectedAmount: 5_000_000 }).expect(201)).body.id;
    await http().patch(`/api/sales/deals/${id}`).set(as('nilufar')).send({ expectedAmount: 7_500_000, productId: 'sp3' }).expect(200);
    await http().patch(`/api/sales/deals/${id}`).set(as('nilufar')).send({ expectedAmount: 7_500_000 }).expect(200); // o'zgarishsiz — yozuv yo'q
    const log = (await prisma.auditLog.findMany({ where: { dealId: id } })).map((l) => l.action).filter((x) => x.startsWith("Bitim o'zgartirildi"));
    expect(log).toHaveLength(1);
    expect(log[0]).toContain('Mahsulot: DG Mail Gateway → DG Endpoint');
    expect(log[0]).toMatch(/Kutilgan summa: 5[\s ]000[\s ]000 so'm → 7[\s ]500[\s ]000 so'm/);
  });
});
