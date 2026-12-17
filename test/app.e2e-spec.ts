import { INestApplication, StandardSchemaValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from './../src/app.module.js';
import { PrismaExceptionFilter } from './../src/common/prisma-exception.filter.js';

// Seed qilingan bazaga qarshi faqat o'qish va rad etiladigan so'rovlar (ma'lumot o'zgarmaydi).
// Talab: `npm run db:up && npm run db:seed`
try {
  process.loadEnvFile();
} catch {
  /* muhitdan */
}
(BigInt.prototype as unknown as { toJSON: () => number }).toJSON = function (this: bigint) {
  return Number(this);
};

describe('Datagaze CRM API (e2e)', () => {
  let app: INestApplication<App>;
  // Xodim ID'lari UUID va har seed'da yangilanadi — testlar xodimni email bo'yicha topadi
  const ids: Record<string, string> = {};
  const emp = (email: string) => ids[email];

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleFixture.createNestApplication();
    app.setGlobalPrefix('api', { exclude: ['health'] });
    app.useGlobalPipes(new StandardSchemaValidationPipe());
    app.useGlobalFilters(new PrismaExceptionFilter());
    await app.init();
    const res = await request(app.getHttpServer()).get('/api/hr/employees/brief');
    for (const e of res.body as { id: string; email: string }[]) ids[e.email] = e.id;
  });

  afterAll(async () => {
    await app.close();
  });

  it('GET /health — baza ulangan', () => {
    return request(app.getHttpServer()).get('/health').expect(200).expect({ status: 'ok', db: 'up' });
  });

  it('GET /api/sales/deals — seed bitimlari', async () => {
    const res = await request(app.getHttpServer()).get('/api/sales/deals').set('x-user-id', emp('nilufar@datagaze.uz')).expect(200);
    expect(res.body.length).toBeGreaterThanOrEqual(26);
    expect(typeof res.body[0].expectedAmount).toBe('number');
  });

  it('GET /api/hr/employees?status=dismissed', async () => {
    const res = await request(app.getHttpServer()).get('/api/hr/employees?status=dismissed').expect(200);
    expect(res.body.map((e: { id: string }) => e.id)).toContain(emp('feruza@datagaze.uz'));
  });

  it('bosqichdan sakrab o‘tish rad etiladi (lead → pilot)', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/sales/deals/dl1/stage')
      .set('x-user-id', emp('otabek@datagaze.uz'))
      .send({ to: 'pilot' });
    // dl1 seed'da lead bosqichida; boshqa test uni o'zgartirgan bo'lsa ham pilot'ga to'g'ridan-to'g'ri o'tish mumkin emas
    expect(res.status).toBe(400);
  });

  it('x-user-id bo‘lmasa amal rad etiladi', () => {
    return request(app.getHttpServer()).post('/api/sales/payments/py1/confirm').expect(400);
  });

  it('noto‘g‘ri body — 400 va maydon nomi', async () => {
    const res = await request(app.getHttpServer()).post('/api/sales/deals/dl1/stage').set('x-user-id', emp('otabek@datagaze.uz')).send({ to: 'xyz' }).expect(400);
    expect(String(res.body.message)).toContain('to:');
  });

  it('mavjud bo‘lmagan bitim — 404', () => {
    return request(app.getHttpServer()).get('/api/sales/deals/nope').set('x-user-id', emp('nilufar@datagaze.uz')).expect(404);
  });
  // ---------- Admin: rollar, bo'limlar, lavozimlar ----------
  it('GET /api/admin/roles — seed rollari va xodim soni', async () => {
    const res = await request(app.getHttpServer()).get('/api/admin/roles').expect(200);
    const head = res.body.find((r: { id: string }) => r.id === 'head');
    expect(head._count.employees).toBe(3); // Dilshod — "Sotuv bo'limi boshlig'i" (sales-zanjir Q5)
    expect(head.isSystem).toBe(true);
  });

  it('rol ruxsatida noma’lum kalit yoki qiymat → 400', async () => {
    await request(app.getHttpServer()).post('/api/admin/roles').send({ name: 'X', can: { admn: 'all' } }).expect(400);
    await request(app.getHttpServer()).post('/api/admin/roles').send({ name: 'X', pages: ['nope'] }).expect(400);
  });

  it('tizim rolini o‘chirib bo‘lmaydi, yagona admin rolni faolsizlantirib bo‘lmaydi', async () => {
    await request(app.getHttpServer()).delete('/api/admin/roles/head').expect(400);
    await request(app.getHttpServer()).patch('/api/admin/roles/admin').send({ isActive: false }).expect(409);
  });

  it('bog‘langan yozuvlari bor bo‘lim o‘chirilmaydi → 409', async () => {
    const res = await request(app.getHttpServer()).delete('/api/hr/departments/d3').expect(409);
    expect(res.body.message).toContain('xodim');
  });

  it('PATCH xodim — yuborilmagan maydonlar default qiymatga qaytmaydi', async () => {
    // Dilshod seed'da active, ta'til qoldig'i 12 kun; rol o'zgarmaydi (keyingi testlar Sales rahbari sifatida ishlatadi)
    const res = await request(app.getHttpServer()).patch(`/api/hr/employees/${emp('dilshod@datagaze.uz')}`).send({ roleId: 'sales_head' }).expect(200);
    expect(res.body.status).toBe('active');
    expect(res.body.leaveBalance).toBe(12);
  });

  it('boshqa bo‘limning lavozimi xodimga berilmaydi → 400', async () => {
    // Malika — Dasturlash (d3), p8 — Moliya (d5) lavozimi
    await request(app.getHttpServer()).patch(`/api/hr/employees/${emp('malika@datagaze.uz')}`).send({ positionId: 'p8' }).expect(400);
  });

  it('xodim ID UUID bo‘lmasa → 400 (500 emas)', async () => {
    await request(app.getHttpServer()).get('/api/hr/employees/e2').expect(400);
    await request(app.getHttpServer()).post('/api/hr/departments').send({ name: 'Test', headId: 'e2' }).expect(400);
  });
});
