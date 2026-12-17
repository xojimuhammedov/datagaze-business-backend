import { INestApplication, StandardSchemaValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from './../src/app.module.js';
import { PrismaExceptionFilter } from './../src/common/prisma-exception.filter.js';
import { PrismaService } from './../src/prisma/prisma.service.js';

// Sales spravochniklari: lid manbalari, rad sabablari, mahsulotlar (docs: sales-dictionaries-api.md).
// Testlar o'zi yaratgan yozuvlarni afterAll'da o'chiradi; Rustam'ga (HR testi ishlatmaydi) vaqtincha Sales admin roli beriladi va qaytariladi.
// Talab: `npm run db:up` va seed qilingan baza
try {
  process.loadEnvFile();
} catch {
  /* muhitdan */
}
(BigInt.prototype as unknown as { toJSON: () => number }).toJSON = function (this: bigint) {
  return Number(this);
};

type Row = { id: string; name: string; isActive: boolean; sortOrder: number; createdAt: string; updatedAt: string };

describe('Sales spravochniklari (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  const ids: Record<string, string> = {};
  const emp = (name: string) => ids[`${name}@datagaze.uz`];
  const created = { sources: [] as string[], reasons: [] as string[], products: [] as string[] };
  const tag = `E2E-${Date.now().toString(36)}`;
  const http = () => request(app.getHttpServer());
  const as = (name: string) => ({ 'x-user-id': emp(name) });
  let rustamRole: string | null = null;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleFixture.createNestApplication();
    app.setGlobalPrefix('api', { exclude: ['health'] });
    app.useGlobalPipes(new StandardSchemaValidationPipe());
    app.useGlobalFilters(new PrismaExceptionFilter());
    await app.init();
    prisma = app.get(PrismaService);
    const res = await http().get('/api/hr/employees/brief');
    for (const e of res.body as { id: string; email: string }[]) ids[e.email] = e.id;
    // Seed'da Sales admin rolli xodim yo'q — vaqtincha beriladi
    rustamRole = (await prisma.employee.findUniqueOrThrow({ where: { id: emp('rustam') } })).roleId;
    await prisma.employee.update({ where: { id: emp('rustam') }, data: { roleId: 'admin' } });
  });

  afterAll(async () => {
    await prisma.leadSource.deleteMany({ where: { id: { in: created.sources } } });
    await prisma.lostReason.deleteMany({ where: { id: { in: created.reasons } } });
    await prisma.product.deleteMany({ where: { id: { in: created.products } } });
    await prisma.employee.update({ where: { id: emp('rustam') }, data: { roleId: rustamRole } });
    await app.close();
  });

  describe('lid manbalari', () => {
    it("GET — o'ramsiz massiv, sortOrder → name tartibida", async () => {
      const res = await http().get('/api/sales/lead-sources').set(as('nilufar')).expect(200);
      const rows = res.body as Row[];
      expect(Array.isArray(rows)).toBe(true);
      expect(rows.length).toBeGreaterThanOrEqual(6);
      const sorted = [...rows].sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name));
      expect(rows.map((r) => r.id)).toEqual(sorted.map((r) => r.id));
      expect(rows[0]).toMatchObject({ isActive: expect.any(Boolean), sortOrder: expect.any(Number), createdAt: expect.any(String), updatedAt: expect.any(String) });
    });

    it("yozish: faqat Sales admin; finance va sales xodimi — 403, x-user-id'siz — 400", async () => {
      await http().post('/api/sales/lead-sources').set(as('gulnora')).send({ name: `${tag} manba` }).expect(403);
      await http().post('/api/sales/lead-sources').set(as('nilufar')).send({ name: `${tag} manba` }).expect(403);
      await http().post('/api/sales/lead-sources').send({ name: `${tag} manba` }).expect(400);
      await http().patch('/api/sales/lead-sources/ls1').set(as('gulnora')).send({ isActive: false }).expect(403);
      await http().delete('/api/sales/lead-sources/ls1').set(as('gulnora')).expect(403);
    });

    it('POST → 201 + obyekt (isActive default true); nom trim qilinadi', async () => {
      const res = await http().post('/api/sales/lead-sources').set(as('rustam')).send({ name: `  ${tag} Ko'rgazma  `, sortOrder: 6 }).expect(201);
      created.sources.push(res.body.id);
      expect(res.body).toMatchObject({ name: `${tag} Ko'rgazma`, isActive: true, sortOrder: 6 });
      expect(res.body.id).toMatch(/^[0-9a-f-]{36}$/);
    });

    it('nom takrorlansa (katta-kichik harf, bo‘shliqlar farqsiz) — 409', async () => {
      const res = await http().post('/api/sales/lead-sources').set(as('rustam')).send({ name: ' BAZA ' }).expect(409);
      expect(res.body.message).toBe('Bunday nomli manba allaqachon bor');
      // PATCH'da boshqa yozuv nomiga o'zgartirish ham 409, o'z nomini qayta yozish — mumkin
      const id = created.sources[0];
      await http().patch(`/api/sales/lead-sources/${id}`).set(as('rustam')).send({ name: 'tanishlar' }).expect(409);
      await http().patch(`/api/sales/lead-sources/${id}`).set(as('rustam')).send({ name: `${tag} KO'RGAZMA` }).expect(200);
    });

    it("validatsiya — o'zbekcha xabarlar", async () => {
      const empty = await http().post('/api/sales/lead-sources').set(as('rustam')).send({ name: '   ' }).expect(400);
      expect(JSON.stringify(empty.body.message)).toContain('Nomini kiriting');
      const missing = await http().post('/api/sales/lead-sources').set(as('rustam')).send({}).expect(400);
      expect(JSON.stringify(missing.body.message)).toContain('Nomini kiriting');
      const long = await http().post('/api/sales/lead-sources').set(as('rustam')).send({ name: 'x'.repeat(121) }).expect(400);
      expect(JSON.stringify(long.body.message)).toContain('Nom 120 belgidan oshmasin');
      const neg = await http().post('/api/sales/lead-sources').set(as('rustam')).send({ name: `${tag} x`, sortOrder: -1 }).expect(400);
      expect(JSON.stringify(neg.body.message)).toContain('Tartib — 0 yoki musbat butun son');
      await http().post('/api/sales/lead-sources').set(as('rustam')).send({ name: `${tag} x`, sortOrder: 1.5 }).expect(400);
    });

    it("PATCH { isActive:false } → to'liq obyekt; ?active=true da yo'q, filtrsiz — bor", async () => {
      const id = created.sources[0];
      const res = await http().patch(`/api/sales/lead-sources/${id}`).set(as('rustam')).send({ isActive: false }).expect(200);
      expect(res.body).toMatchObject({ id, isActive: false, sortOrder: 6, name: `${tag} KO'RGAZMA` });
      const active = (await http().get('/api/sales/lead-sources?active=true').set(as('nilufar')).expect(200)).body as Row[];
      expect(active.some((r) => r.id === id)).toBe(false);
      expect(active.every((r) => r.isActive)).toBe(true);
      const all = (await http().get('/api/sales/lead-sources').set(as('nilufar')).expect(200)).body as Row[];
      expect(all.find((r) => r.id === id)?.isActive).toBe(false);
    });

    it("ID topilmasa — 404", async () => {
      const res = await http().patch('/api/sales/lead-sources/yoq-id').set(as('rustam')).send({ isActive: true }).expect(404);
      expect(res.body.message).toBe('Lid manbasi topilmadi');
      await http().delete('/api/sales/lead-sources/yoq-id').set(as('rustam')).expect(404);
    });

    it("tashkilotda ishlatilgan manba o'chirilmaydi — 409 'faolsizlantiring'", async () => {
      const n = await prisma.organization.count({ where: { sourceId: 'ls1' } });
      expect(n).toBeGreaterThan(0);
      const res = await http().delete('/api/sales/lead-sources/ls1').set(as('rustam')).expect(409);
      expect(res.body.message).toBe(`Bu manba ${n} ta tashkilotda ishlatilmoqda — o'chirish o'rniga faolsizlantiring`);
      expect(await prisma.leadSource.findUnique({ where: { id: 'ls1' } })).not.toBeNull();
    });

    it('ishlatilmagan manba — DELETE → { id }', async () => {
      const id = created.sources[0];
      const res = await http().delete(`/api/sales/lead-sources/${id}`).set(as('rustam')).expect(200);
      expect(res.body).toEqual({ id });
    });
  });

  describe('rad sabablari', () => {
    it('CRUD va bitimda ishlatilganini o‘chirishda 409', async () => {
      await http().post('/api/sales/lost-reasons').set(as('gulnora')).send({ name: `${tag} sabab` }).expect(403);
      const res = await http().post('/api/sales/lost-reasons').set(as('rustam')).send({ name: `${tag} sabab` }).expect(201);
      created.reasons.push(res.body.id);
      expect(res.body).toMatchObject({ isActive: true, sortOrder: 0 });
      await http().post('/api/sales/lost-reasons').set(as('rustam')).send({ name: "byudjet YO'Q" }).expect(409);

      const used = await prisma.deal.findFirst({ where: { lostReasonId: { not: null } }, select: { lostReasonId: true } });
      if (used?.lostReasonId) {
        const del = await http().delete(`/api/sales/lost-reasons/${used.lostReasonId}`).set(as('rustam')).expect(409);
        expect(del.body.message).toMatch(/ta bitimda ishlatilmoqda — o'chirish o'rniga faolsizlantiring$/);
      }
      await http().patch(`/api/sales/lost-reasons/${res.body.id}`).set(as('rustam')).send({ isActive: false }).expect(200);
      const active = (await http().get('/api/sales/lost-reasons?active=true').set(as('nilufar')).expect(200)).body as Row[];
      expect(active.some((r) => r.id === res.body.id)).toBe(false);
      expect((await http().delete(`/api/sales/lost-reasons/${res.body.id}`).set(as('rustam')).expect(200)).body).toEqual({ id: res.body.id });
    });
  });

  describe('mahsulotlar', () => {
    it('basePrice JSON’da number; project bo‘sh string → null', async () => {
      const res = await http()
        .post('/api/sales/products')
        .set(as('rustam'))
        .send({ name: `${tag} DLP`, project: '', basePrice: 120000000, sortOrder: 9 })
        .expect(201);
      created.products.push(res.body.id);
      expect(res.body).toMatchObject({ name: `${tag} DLP`, project: null, basePrice: 120000000, isActive: true, sortOrder: 9 });
      expect(typeof res.body.basePrice).toBe('number');

      const list = (await http().get('/api/sales/products').set(as('nilufar')).expect(200)).body as { id: string; basePrice: unknown }[];
      expect(list.every((p) => typeof p.basePrice === 'number')).toBe(true);
    });

    it("PATCH: berilmagan project o'zgarmaydi; narx yangilanadi", async () => {
      const id = created.products[0];
      await http().patch(`/api/sales/products/${id}`).set(as('rustam')).send({ project: 'PRJ-X' }).expect(200);
      const res = await http().patch(`/api/sales/products/${id}`).set(as('rustam')).send({ basePrice: 1 }).expect(200);
      expect(res.body).toMatchObject({ project: 'PRJ-X', basePrice: 1 });
    });

    it('validatsiya: basePrice majburiy, butun son >= 0; project 50 belgigacha', async () => {
      const noPrice = await http().post('/api/sales/products').set(as('rustam')).send({ name: `${tag} Y` }).expect(400);
      expect(JSON.stringify(noPrice.body.message)).toContain('Narx — 0 yoki musbat butun son');
      await http().post('/api/sales/products').set(as('rustam')).send({ name: `${tag} Y`, basePrice: -5 }).expect(400);
      await http().post('/api/sales/products').set(as('rustam')).send({ name: `${tag} Y`, basePrice: 10.5 }).expect(400);
      await http().post('/api/sales/products').set(as('rustam')).send({ name: `${tag} Y`, basePrice: 1, project: 'x'.repeat(51) }).expect(400);
    });

    it('nom takrori — 409, bitimda ishlatilgan — 409, finance — 403', async () => {
      await http().post('/api/sales/products').set(as('rustam')).send({ name: 'dg dlp', basePrice: 1 }).expect(409);
      const del = await http().delete('/api/sales/products/sp1').set(as('rustam')).expect(409);
      expect(del.body.message).toMatch(/^Bu mahsulot \d+ ta bitimda ishlatilmoqda — o'chirish o'rniga faolsizlantiring$/);
      await http().patch(`/api/sales/products/${created.products[0]}`).set(as('gulnora')).send({ basePrice: 2 }).expect(403);
      expect((await http().delete(`/api/sales/products/${created.products[0]}`).set(as('rustam')).expect(200)).body).toEqual({ id: created.products[0] });
    });
  });

  it('GET /sales/dictionaries — faol yozuvlar bitta so‘rovda', async () => {
    const res = await http().get('/api/sales/dictionaries').set(as('nilufar')).expect(200);
    expect(res.body.leadSources[0]).toEqual({ id: expect.any(String), name: expect.any(String) });
    expect(res.body.lostReasons.length).toBeGreaterThan(0);
    expect(res.body.products[0]).toEqual({ id: expect.any(String), name: expect.any(String), basePrice: expect.any(Number) });
  });
});
