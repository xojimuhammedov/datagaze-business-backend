import { INestApplication, StandardSchemaValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from './../src/app.module.js';
import { PrismaExceptionFilter } from './../src/common/prisma-exception.filter.js';
import { PrismaService } from './../src/prisma/prisma.service.js';

// Sales zanjiri 01: server ruxsatlari (spec "Ruxsatlar jadvali"). Seed: Nilufar, Otabek — Sales xodimi; Dilshod — Sales rahbari;
// Gulnora — Finance; Sardor — Bo'lim boshlig'i (Sales'siz). Test o'z tashkiloti va bitimini yaratadi, afterAll'da o'chiradi.
try {
  process.loadEnvFile();
} catch {
  /* muhitdan */
}
(BigInt.prototype as unknown as { toJSON: () => number }).toJSON = function (this: bigint) {
  return Number(this);
};

describe('Sales ruxsatlari (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  const ids: Record<string, string> = {};
  const emp = (name: string) => ids[`${name}@datagaze.uz`];
  const as = (name: string) => ({ 'x-user-id': emp(name) });
  const http = () => request(app.getHttpServer());
  let orgId = '';
  let dealId = ''; // Nilufarning bitimi
  let otabekDeal = '';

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
    otabekDeal = (await prisma.deal.findFirstOrThrow({ where: { ownerId: emp('otabek'), status: 'open' } })).id;
  });

  afterAll(async () => {
    if (dealId) await prisma.deal.delete({ where: { id: dealId } });
    if (orgId) await prisma.organization.delete({ where: { id: orgId } });
    await prisma.auditLog.deleteMany({ where: { ref: orgId } });
    await app.close();
  });

  it("Sales darajasi yo'q rol (Bo'lim boshlig'i) — hammasiga 403", async () => {
    for (const path of ['/api/sales/deals', '/api/sales/organizations', '/api/sales/lead-sources', '/api/sales/dictionaries', '/api/sales/today']) {
      await http().get(path).set(as('sardor')).expect(403);
    }
  });

  it("Sales xodimi: hamma bitimni ko'radi, faqat o'zinikini o'zgartiradi", async () => {
    const org = await http().post('/api/sales/organizations').set(as('nilufar')).send({ name: 'E2E Sales MChJ', inn: '999000111', industry: 'IT', region: 'Toshkent', sourceId: 'ls1' }).expect(201);
    orgId = org.body.id;
    await http().post('/api/sales/deals').set(as('nilufar')).send({ orgId, productId: 'sp1', ownerId: emp('otabek') }).expect(403);
    const d = await http().post('/api/sales/deals').set(as('nilufar')).send({ orgId, productId: 'sp1' }).expect(201);
    dealId = d.body.id;
    expect(d.body.ownerId).toBe(emp('nilufar'));

    const list = await http().get('/api/sales/deals').set(as('nilufar')).expect(200);
    const flags = (id: string) => (list.body as { id: string; canEdit: boolean }[]).find((x) => x.id === id)?.canEdit;
    expect(flags(dealId)).toBe(true);
    expect(flags(otabekDeal)).toBe(false);

    await http().patch(`/api/sales/deals/${dealId}`).set(as('nilufar')).send({ expectedAmount: 200000000 }).expect(200);
    await http().post(`/api/sales/deals/${dealId}/activities`).set(as('nilufar')).send({ type: 'call', result: 'Tanishuv' }).expect(201);
    await http().patch(`/api/sales/deals/${otabekDeal}`).set(as('nilufar')).send({ expectedAmount: 1 }).expect(403);
    await http().post(`/api/sales/deals/${otabekDeal}/stage`).set(as('nilufar')).send({ to: 'lost' }).expect(403);
    await http().post(`/api/sales/deals/${otabekDeal}/activities`).set(as('nilufar')).send({ type: 'note', result: 'x' }).expect(403);
    await http().post(`/api/sales/deals/${otabekDeal}/transfer`).set(as('nilufar')).send({ toOwnerId: emp('nilufar'), reason: 'x' }).expect(403);
  });

  it("Sales rahbari: o'zgartirmaydi, mas'ulni almashtiradi, faqat izoh yozadi", async () => {
    await http().patch(`/api/sales/deals/${dealId}`).set(as('dilshod')).send({ expectedAmount: 1 }).expect(403);
    await http().post(`/api/sales/deals/${dealId}/stage`).set(as('dilshod')).send({ to: 'contact' }).expect(403);
    await http().post('/api/sales/organizations').set(as('dilshod')).send({ name: 'E2E X', inn: '999000112', industry: 'IT', region: 'Toshkent', sourceId: 'ls1' }).expect(403);
    await http().post(`/api/sales/deals/${dealId}/activities`).set(as('dilshod')).send({ type: 'call', result: 'x' }).expect(403);
    await http().post(`/api/sales/deals/${dealId}/activities`).set(as('dilshod')).send({ type: 'note', result: 'Narxni kelishing' }).expect(201);
    await http().post(`/api/sales/deals/${dealId}/transfer`).set(as('dilshod')).send({ toOwnerId: emp('sardor'), reason: 'x' }).expect(400); // Sales xodimi emas
    const t = await http().post(`/api/sales/deals/${dealId}/transfer`).set(as('dilshod')).send({ toOwnerId: emp('otabek'), reason: "Ta'til" }).expect(201);
    expect(t.body.ownerId).toBe(emp('otabek'));
    await http().patch(`/api/sales/deals/${dealId}`).set(as('nilufar')).send({ expectedAmount: 1 }).expect(403); // endi Otabekniki
  });

  it("To'lov: Sales xodimi tasdiqlay olmaydi, Finance tasdiqlaydi, lekin \"keldi\" demaydi", async () => {
    const planned = await prisma.payment.findFirstOrThrow({ where: { status: 'planned' }, include: { contract: { select: { deal: { select: { ownerId: true } } } } } });
    const owner = Object.keys(ids).find((k) => ids[k] === planned.contract.deal.ownerId)?.split('@')[0] ?? '';
    const stranger = owner === 'nilufar' ? 'otabek' : 'nilufar';
    await http().post(`/api/sales/payments/${planned.id}/received`).set(as(stranger)).send({ paidAmount: 1, paidAt: '2026-12-01' }).expect(403);
    await http().post(`/api/sales/payments/${planned.id}/received`).set(as('gulnora')).send({ paidAmount: 1, paidAt: '2026-12-01' }).expect(403);
    await http().post(`/api/sales/payments/${planned.id}/confirm`).set(as(owner)).expect(403);
    // Ruxsat o'tdi — xato faqat holatda (rejadagi to'lov tasdiqlanmaydi)
    await http().post(`/api/sales/payments/${planned.id}/confirm`).set(as('gulnora')).expect(400);
    const list = await http().get('/api/sales/payments').set(as('gulnora')).expect(200);
    expect((list.body as { canConfirm: boolean; canMarkPaid: boolean }[]).every((p) => p.canConfirm && !p.canMarkPaid)).toBe(true);
  });

  it("Finance faoliyatlarni ko'rmaydi; Bugungi ishlar — Sales xodimiga faqat o'ziniki", async () => {
    const d = await http().get(`/api/sales/deals/${otabekDeal}`).set(as('gulnora')).expect(200);
    expect(d.body.activities).toEqual([]);
    expect(d.body.canEdit).toBe(false);
    await http().get(`/api/sales/deals/${otabekDeal}/activities`).set(as('gulnora')).expect(403);
    const today = await http().get(`/api/sales/today?ownerId=${emp('otabek')}`).set(as('nilufar')).expect(200);
    const owners = [...today.body.items, ...today.body.stalled].map((x: { deal: { owner: { id: string } } }) => x.deal.owner.id);
    expect(owners.every((o) => o === emp('nilufar'))).toBe(true);
    // Finance'da Bugungi ishlar sahifasi yo'q — faoliyatlardagi keyingi qadamlar ham unga berilmaydi (spec Q6)
    await http().get('/api/sales/today').set(as('gulnora')).expect(403);
  });

  it("mas'ullar ro'yxati va spravochniklar", async () => {
    const owners = await http().get('/api/sales/deals/owners').set(as('dilshod')).expect(200);
    const names = (owners.body as { id: string }[]).map((o) => o.id);
    expect(names).toEqual(expect.arrayContaining([emp('nilufar'), emp('otabek')]));
    expect(names).not.toContain(emp('dilshod'));

    await http().post('/api/sales/dictionaries/tender-stages').set(as('gulnora')).send({ name: 'E2E', order: 99 }).expect(403);
    const c = await http().post('/api/sales/dictionaries/expense-categories').set(as('gulnora')).send({ name: 'E2E toifa' }).expect(201);
    await http().post('/api/sales/dictionaries/expense-categories').set(as('nilufar')).send({ name: 'E2E 2' }).expect(403);
    await http().delete(`/api/sales/dictionaries/expense-categories/${c.body.id}`).set(as('gulnora')).expect(200);
  });
});
