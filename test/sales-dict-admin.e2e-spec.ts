import { INestApplication, StandardSchemaValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from './../src/app.module.js';
import { PrismaExceptionFilter } from './../src/common/prisma-exception.filter.js';
import { PrismaService } from './../src/prisma/prisma.service.js';

// Sales zanjiri 12: tender bosqichlari (tartibli) va xarajat toifalari — to'liq CRUD (FR-37).
// Tender bosqichi — faqat Sales admin; xarajat toifasi — admin va Finance (spec Q6).
try {
  process.loadEnvFile();
} catch {
  /* muhitdan */
}
(BigInt.prototype as unknown as { toJSON: () => number }).toJSON = function (this: bigint) {
  return Number(this);
};

type Stage = { id: string; name: string; order: number; isActive: boolean };

describe('Sales admin: tender bosqichlari va xarajat toifalari (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  const ids: Record<string, string> = {};
  const emp = (name: string) => ids[`${name}@datagaze.uz`];
  const as = (name: string) => ({ 'x-user-id': emp(name) });
  const http = () => request(app.getHttpServer());
  const tag = `E2E-12-${Date.now().toString(36)}`;
  const stages: string[] = [];
  const categories: string[] = [];
  let rustamRole: string | null = null;
  const URL = '/api/sales/dictionaries';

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
    await prisma.expense.deleteMany({ where: { categoryId: { in: categories } } });
    await prisma.tenderStage.deleteMany({ where: { id: { in: stages } } });
    await prisma.expenseCategory.deleteMany({ where: { id: { in: categories } } });
    await prisma.employee.update({ where: { id: emp('rustam') }, data: { roleId: rustamRole } });
    await app.close();
  });

  it("tender bosqichlari: oxiriga qo'shiladi, nom takrori 409, tahrir, faolsizlantirish, surish, o'chirish", async () => {
    const a = (await http().post(`${URL}/tender-stages`).set(as('rustam')).send({ name: `${tag} A` }).expect(201)).body as Stage;
    const b = (await http().post(`${URL}/tender-stages`).set(as('rustam')).send({ name: `${tag} B` }).expect(201)).body as Stage;
    stages.push(a.id, b.id);
    expect(b.order).toBe(a.order + 1);
    await http().post(`${URL}/tender-stages`).set(as('rustam')).send({ name: `${tag} a` }).expect(409);
    await http().post(`${URL}/tender-stages`).set(as('rustam')).send({ name: '  ' }).expect(400);

    const renamed = (await http().patch(`${URL}/tender-stages/${a.id}`).set(as('rustam')).send({ name: `${tag} A2`, isActive: false }).expect(200)).body as Stage;
    expect(renamed).toMatchObject({ name: `${tag} A2`, isActive: false, order: a.order });

    // B yuqoriga — A bilan o'rin almashadi
    const list = (await http().post(`${URL}/tender-stages/${b.id}/move`).set(as('rustam')).send({ dir: 'up' }).expect(201)).body as Stage[];
    const pos = (id: string) => list.find((s) => s.id === id)!.order;
    expect([pos(b.id), pos(a.id)]).toEqual([a.order, b.order]);
    // Eng pastdagisini pastga surish — o'zgarishsiz
    const same = (await http().post(`${URL}/tender-stages/${a.id}/move`).set(as('rustam')).send({ dir: 'down' }).expect(201)).body as Stage[];
    expect(same.find((s) => s.id === a.id)!.order).toBe(b.order);
    await http().post(`${URL}/tender-stages/${a.id}/move`).set(as('rustam')).send({ dir: 'left' }).expect(400);

    // Umumiy ro'yxatda faolsizi ham bor (mavjud tenderda nomi ko'rinishi uchun)
    const all = (await http().get(URL).set(as('nilufar')).expect(200)).body as { tenderStages: Stage[] };
    expect(all.tenderStages.find((s) => s.id === a.id)).toMatchObject({ isActive: false });

    await http().delete(`${URL}/tender-stages/${a.id}`).set(as('rustam')).expect(200);
    stages.splice(stages.indexOf(a.id), 1);
    await http().delete(`${URL}/tender-stages/${a.id}`).set(as('rustam')).expect(404);
  });

  it("ishlatilgan tender bosqichi o'chirilmaydi — 409; ruxsatlar: Finance va Sales xodimi — 403", async () => {
    const used = await prisma.tender.findFirst({ select: { stageId: true } });
    if (used) await http().delete(`${URL}/tender-stages/${used.stageId}`).set(as('rustam')).expect(409);
    const s = (await http().post(`${URL}/tender-stages`).set(as('rustam')).send({ name: `${tag} C` }).expect(201)).body as Stage;
    stages.push(s.id);
    await http().post(`${URL}/tender-stages`).set(as('gulnora')).send({ name: `${tag} X` }).expect(403);
    await http().patch(`${URL}/tender-stages/${s.id}`).set(as('nilufar')).send({ name: 'x' }).expect(403);
    await http().post(`${URL}/tender-stages/${s.id}/move`).set(as('dilshod')).send({ dir: 'up' }).expect(403);
    await http().delete(`${URL}/tender-stages/${s.id}`).set(as('gulnora')).expect(403);
  });

  it("xarajat toifalari: Finance yaratadi va faolsizlantiradi; ishlatilgani o'chirilmaydi — 409; Sales xodimi — 403", async () => {
    const c = (await http().post(`${URL}/expense-categories`).set(as('gulnora')).send({ name: `${tag} toifa`, sortOrder: 7 }).expect(201)).body as { id: string; isActive: boolean; sortOrder: number };
    categories.push(c.id);
    expect(c).toMatchObject({ isActive: true, sortOrder: 7 });
    await http().post(`${URL}/expense-categories`).set(as('rustam')).send({ name: `${tag} TOIFA` }).expect(409);
    await http().post(`${URL}/expense-categories`).set(as('nilufar')).send({ name: `${tag} 2` }).expect(403);
    await http().patch(`${URL}/expense-categories/${c.id}`).set(as('gulnora')).send({ isActive: false }).expect(200);

    const active = (await http().get(`${URL}/expense-categories?active=true`).set(as('nilufar')).expect(200)).body as { id: string }[];
    expect(active.some((x) => x.id === c.id)).toBe(false);

    // Xarajatda ishlatilgan toifa
    const deal = await prisma.deal.findFirstOrThrow({ select: { id: true } });
    await prisma.expense.create({ data: { dealId: deal.id, categoryId: c.id, amount: 1n, at: new Date() } });
    const res = await http().delete(`${URL}/expense-categories/${c.id}`).set(as('gulnora')).expect(409);
    expect(res.body.message).toContain('faolsizlantiring');
  });
});
