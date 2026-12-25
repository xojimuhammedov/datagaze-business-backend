import { INestApplication, StandardSchemaValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from './../src/app.module.js';
import { PrismaExceptionFilter } from './../src/common/prisma-exception.filter.js';
import { PrismaService } from './../src/prisma/prisma.service.js';

// Sales zanjiri 03: tashkilotlar va kontaktlar (TZ FR-04, FR-05, FR-07; spec Q12, Q13).
// Seed: o1 — "Turon Invest Bank" (ochiq + faol bitim, 2 ta tasdiqlangan to'lov = 62 mln, kontakt +998 93 410 55 66), o18 — faqat rad etilgan.
// Test o'z tashkilotlarini yaratadi va afterAll'da o'chiradi; Sales admin roli vaqtincha Otabekka beriladi.
try {
  process.loadEnvFile();
} catch {
  /* muhitdan */
}
(BigInt.prototype as unknown as { toJSON: () => number }).toJSON = function (this: bigint) {
  return Number(this);
};

type OrgRow = { id: string; name: string; inn: string | null; revenue: number; openDeals: number; wonDeals: number; dealCount: number };

describe('Sales tashkilotlari (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  const ids: Record<string, string> = {};
  const as = (name: string) => ({ 'x-user-id': ids[`${name}@datagaze.uz`] });
  const http = () => request(app.getHttpServer());
  const created: string[] = [];
  let otabekRole = '';

  const list = async (query: Record<string, string>, who = 'nilufar') => (await http().get('/api/sales/organizations').query(query).set(as(who)).expect(200)).body as OrgRow[];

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
    otabekRole = (await prisma.employee.findUniqueOrThrow({ where: { id: ids['otabek@datagaze.uz'] } })).roleId ?? '';
  });

  afterAll(async () => {
    await prisma.organization.deleteMany({ where: { id: { in: created } } });
    await prisma.auditLog.deleteMany({ where: { ref: { in: created } } });
    await prisma.employee.update({ where: { id: ids['otabek@datagaze.uz'] }, data: { roleId: otabekRole || null } });
    await prisma.role.deleteMany({ where: { id: 'e2e_sales_admin' } });
    await app.close();
  });

  it("FR-05: majburiy — nom va lid manbasi; STIR ixtiyoriy, takrorlansa 409 mavjud tashkilot nomi bilan", async () => {
    await http().post('/api/sales/organizations').set(as('nilufar')).send({ name: 'E2E Manbasiz' }).expect(400);
    const a = await http().post('/api/sales/organizations').set(as('nilufar')).send({ name: 'E2E STIRsiz 1', sourceId: 'ls1', inn: '', email: '' }).expect(201);
    const b = await http().post('/api/sales/organizations').set(as('nilufar')).send({ name: 'E2E STIRsiz 2', sourceId: 'ls1' }).expect(201);
    created.push(a.body.id, b.body.id);
    expect(a.body).toMatchObject({ inn: null, email: null, industry: null });

    const dup = await http().post('/api/sales/organizations').set(as('nilufar')).send({ name: 'E2E Dublikat', sourceId: 'ls1', inn: '301245781' }).expect(409);
    expect(dup.body.message).toContain('Turon Invest Bank');
    expect(dup.body.existing).toMatchObject({ id: 'o1' });
    await http().patch(`/api/sales/organizations/${a.body.id}`).set(as('nilufar')).send({ inn: '301245781' }).expect(409);
    await http().post('/api/sales/organizations').set(as('nilufar')).send({ name: 'E2E', sourceId: 'ls1', inn: '12345' }).expect(400);
  });

  it("ruxsatlar: Sales rahbari va Finance faqat ko'radi; Finance'ga faoliyatlar yo'q", async () => {
    for (const who of ['dilshod', 'gulnora']) {
      await http().post('/api/sales/organizations').set(as(who)).send({ name: 'E2E', sourceId: 'ls1' }).expect(403);
      await http().patch('/api/sales/organizations/o1').set(as(who)).send({ note: 'x' }).expect(403);
      await http().post('/api/sales/organizations/o1/contacts').set(as(who)).send({ fullName: 'E2E' }).expect(403);
    }
    const fin = (await http().get('/api/sales/organizations/o1').set(as('gulnora')).expect(200)).body;
    expect(fin).toMatchObject({ canEdit: false, canDelete: false, activities: [] });
    const rep = (await http().get('/api/sales/organizations/o1').set(as('nilufar')).expect(200)).body;
    expect(rep.canEdit).toBe(true);
    expect(rep.activities.length).toBeGreaterThan(0);
  });

  it("FR-04: qidiruv — nom, STIR, kontakt telefoni raqamlar bo'yicha (formatlanmagan)", async () => {
    expect((await list({ q: 'turon invest' })).map((o) => o.id)).toEqual(['o1']);
    expect((await list({ q: '301245781' })).map((o) => o.id)).toEqual(['o1']);
    expect((await list({ q: '934105566' })).map((o) => o.id)).toEqual(['o1']); // kontakt: +998 93 410 55 66
    expect((await list({ q: '71 200 11 22' })).map((o) => o.id)).toEqual(['o1']); // tashkilot telefoni
    expect(await list({ q: '%' })).toEqual([]);
  });

  it('FR-04: filtrlar — manba, bitim holati; tushum faqat tasdiqlangan to\'lovlar (FR-26)', async () => {
    const all = await list({});
    const o1 = all.find((o) => o.id === 'o1');
    expect(o1).toMatchObject({ revenue: 62_000_000, openDeals: 1, wonDeals: 1, dealCount: 2 });
    expect(all.find((o) => o.id === 'o12')?.revenue).toBe(0); // faqat kutilmoqda tasdiq va reja

    expect((await list({ dealStatus: 'lost' })).map((o) => o.id)).toEqual(['o18']);
    const none = (await list({ dealStatus: 'none' })).map((o) => o.id);
    expect(none).toEqual(expect.arrayContaining(created));
    expect(none).not.toContain('o1');
    expect((await list({ dealStatus: 'won' })).every((o) => o.wonDeals > 0)).toBe(true);
    expect((await list({ dealStatus: 'open' })).every((o) => o.openDeals > 0)).toBe(true);
    expect((await list({ sourceId: 'ls1' })).length).toBeLessThan(all.length);
  });

  it("mijozlar bazasi: holat, muhimlik, teg va sotib olgan/olmagan filtrlari; holati yo'q tashkilot \"olmagan\"da qoladi", async () => {
    const b = created[1];
    const a = (await http().post('/api/sales/organizations').set(as('nilufar')).send({ name: 'E2E Mijoz holati', sourceId: 'ls1' }).expect(201)).body.id as string;
    created.push(a);
    await http().patch(`/api/sales/organizations/${a}`).set(as('nilufar')).send({ clientStatus: 'support', priority: 'high', tags: ['OneNet', 'OneNet'] }).expect(200);
    await http().patch(`/api/sales/organizations/${a}`).set(as('nilufar')).send({ clientStatus: 'xato' }).expect(400);

    const idsOf = async (q: Record<string, string>) => (await list(q)).map((o) => o.id);
    const [all, sold, unsold] = [await idsOf({}), await idsOf({ sold: 'true' }), await idsOf({ sold: 'false' })];
    expect([...sold, ...unsold].sort()).toEqual([...all].sort());
    expect(sold).toEqual(expect.arrayContaining([a, 'o1'])); // holati bo'yicha va yutilgan bitimi bo'yicha
    expect(unsold).toEqual(expect.arrayContaining([b, 'o18']));
    expect(await idsOf({ clientStatus: 'support', priority: 'high', tag: 'OneNet' })).toContain(a);
    expect(await idsOf({ clientStatus: 'none' })).toContain(b);
    expect(await idsOf({ clientStatus: 'none' })).not.toContain(a);

    const at = new Date('2026-01-02T10:00:00Z');
    await prisma.organizationComment.create({ data: { orgId: a, at, authorName: 'E2E', text: 'Izoh' } });
    expect((await list({ sold: 'true' })).find((o) => o.id === a)).toMatchObject({ sold: true, tags: ['OneNet'], lastCommentAt: at.toISOString(), lastComment: 'Izoh' });
    expect((await list({ sold: 'true' }, 'gulnora')).find((o) => o.id === a)).toMatchObject({ lastComment: null });
    expect((await http().get(`/api/sales/organizations/${a}`).set(as('nilufar')).expect(200)).body).toMatchObject({ sold: true, comments: [{ text: 'Izoh', authorName: 'E2E' }] });
    expect((await http().get(`/api/sales/organizations/${a}`).set(as('gulnora')).expect(200)).body.comments).toEqual([]); // Finance faoliyatlarni ko'rmaydi
    const log = await prisma.auditLog.findMany({ where: { ref: a } });
    expect(log.some((l) => l.action.includes('Mijoz holati: — → Texnik yordamda') && l.action.includes('Teglar: — → OneNet'))).toBe(true);
  });

  it("FR-07 va Q13: kartochka, kontakt qo'shish va tahrirlash, o'zgarishlar auditda \"eski → yangi\"", async () => {
    const id = created[0];
    const c = await http().post(`/api/sales/organizations/${id}/contacts`).set(as('nilufar')).send({ fullName: 'E2E Kontakt', phone: '+998 90 000 00 01' }).expect(201);
    await http().patch(`/api/sales/contacts/${c.body.id}`).set(as('nilufar')).send({ position: 'Direktor' }).expect(200);
    expect((await http().patch(`/api/sales/contacts/${c.body.id}`).set(as('nilufar')).send({})).body.isDecisionMaker).toBe(false);
    await http().patch(`/api/sales/organizations/${id}`).set(as('nilufar')).send({ phone: '+998 71 000 00 00', sourceId: 'ls2', name: 'E2E STIRsiz 1' }).expect(200);

    const card = (await http().get(`/api/sales/organizations/${id}`).set(as('nilufar')).expect(200)).body;
    expect(card).toMatchObject({ phone: '+998 71 000 00 00', revenue: 0, deals: [], canDelete: false });
    expect(card.contacts).toEqual([expect.objectContaining({ fullName: 'E2E Kontakt', position: 'Direktor' })]);

    const log = await prisma.auditLog.findMany({ where: { ref: id }, orderBy: { at: 'asc' } });
    const changed = log.find((l) => l.action.startsWith("Tashkilot o'zgartirildi"))?.action ?? '';
    expect(changed).toContain('Telefon: — → +998 71 000 00 00');
    expect(changed).toMatch(/Lid manbasi: \S.* → \S/);
    expect(changed).not.toContain('Nomi'); // o'zgarmagan maydon yozilmaydi
    expect(log.some((l) => l.action.includes('Lavozim: — → Direktor'))).toBe(true);

    await http().delete(`/api/sales/contacts/${c.body.id}`).set(as('nilufar')).expect(200);
    await http().delete(`/api/sales/contacts/${c.body.id}`).set(as('nilufar')).expect(404);
    await http().patch('/api/sales/organizations/nope').set(as('nilufar')).send({ note: 'x' }).expect(404);
  });

  it("Q12: o'chirish — faqat Sales admin, faqat bitimsiz (aks holda 409)", async () => {
    await http().delete(`/api/sales/organizations/${created[1]}`).set(as('nilufar')).expect(403);
    await prisma.role.create({ data: { id: 'e2e_sales_admin', name: 'E2E Sales admin', description: '', isActive: true, scope: 'all', sales: 'admin', pages: [], can: {} } });
    await prisma.employee.update({ where: { id: ids['otabek@datagaze.uz'] }, data: { roleId: 'e2e_sales_admin' } });
    expect((await http().get(`/api/sales/organizations/${created[1]}`).set(as('otabek')).expect(200)).body.canDelete).toBe(true);
    expect((await http().get('/api/sales/organizations/o1').set(as('otabek')).expect(200)).body.canDelete).toBe(false);
    const busy = await http().delete('/api/sales/organizations/o1').set(as('otabek')).expect(409);
    expect(busy.body.message).toContain('bitim');
    await http().delete(`/api/sales/organizations/${created[1]}`).set(as('otabek')).expect(200);
    await http().get(`/api/sales/organizations/${created[1]}`).set(as('otabek')).expect(404);
  });
});
