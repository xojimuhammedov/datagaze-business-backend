import { INestApplication, StandardSchemaValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from './../src/app.module.js';
import { PrismaExceptionFilter } from './../src/common/prisma-exception.filter.js';
import { PrismaService } from './../src/prisma/prisma.service.js';

// HR zanjiri 01: server ruxsatlari, maoshni yashirish, ko'rish doirasi, boshlang'ich sozlash.
// Seed'da to'liq admin rolli xodim yo'q — fayl boshida tizim "sozlanmagan". Malika'ga admin roli vaqtincha beriladi.
// Talab: `npm run db:up` va seed qilingan baza
try {
  process.loadEnvFile();
} catch {
  /* muhitdan */
}
(BigInt.prototype as unknown as { toJSON: () => number }).toJSON = function (this: bigint) {
  return Number(this);
};

type Row = Record<string, unknown> & { id: string };

describe('HR ruxsatlari (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  const ids: Record<string, string> = {};
  const emp = (name: string) => ids[`${name}@datagaze.uz`];
  const http = () => request(app.getHttpServer());
  const as = (name: string) => ({ 'x-user-id': emp(name) });
  const created = { departments: [] as string[], employees: [] as string[] };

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
    await prisma.employee.deleteMany({ where: { id: { in: created.employees } } });
    await prisma.department.deleteMany({ where: { id: { in: created.departments } } });
    await prisma.employee.update({ where: { id: emp('malika') }, data: { roleId: null } });
    await app.close();
  });

  it('brief: actorsiz, maoshsiz, email bilan', async () => {
    const res = await http().get('/api/hr/employees/brief').expect(200);
    const row = (res.body as Row[]).find((e) => e.id === emp('aziz'));
    expect(row).toMatchObject({ email: 'aziz@datagaze.uz', departmentId: 'd1', roleId: 'ceo' });
    expect(row).not.toHaveProperty('salary');
  });

  describe("boshlang'ich sozlash", () => {
    it("admin xodim yo'q — sarlavhasiz bo'lim yaratiladi", async () => {
      const res = await http().post('/api/hr/departments').send({ name: 'E2E sozlash' }).expect(201);
      created.departments.push(res.body.id);
    });

    it("admin xodim paydo bo'lgach — sarlavhasiz 400, adminsiz 403, admin bilan 201", async () => {
      await prisma.employee.update({ where: { id: emp('malika') }, data: { roleId: 'admin' } });
      await http().post('/api/hr/departments').send({ name: 'E2E 2' }).expect(400);
      await http().post('/api/hr/departments').set(as('hr')).send({ name: 'E2E 2' }).expect(403);
      await http().post('/api/admin/roles').set(as('hr')).send({ name: 'E2E rol' }).expect(403);
      const res = await http().post('/api/hr/departments').set(as('malika')).send({ name: 'E2E 2' }).expect(201);
      created.departments.push(res.body.id);
    });
  });

  describe('maosh', () => {
    it("ro'yxat: maosh ruxsatisiz — salary yo'q; Finance (view) — bor; sarlavhasiz — 400", async () => {
      await http().get('/api/hr/employees').expect(400);
      const hr = await http().get('/api/hr/employees').set(as('hr')).expect(200);
      expect((hr.body as Row[]).every((e) => !('salary' in e))).toBe(true);
      const fin = await http().get('/api/hr/employees').set(as('gulnora')).expect(200);
      expect((fin.body as Row[]).some((e) => typeof e.salary === 'number')).toBe(true);
    });

    it("batafsil: salaryHistory ham yashiriladi", async () => {
      const res = await http().get(`/api/hr/employees/${emp('otabek')}`).set(as('hr')).expect(200);
      expect(res.body).not.toHaveProperty('salary');
      expect(res.body).not.toHaveProperty('salaryHistory');
    });

    it("buyruq va cheklist ichidagi xodimda maosh yo'q", async () => {
      const order = await http().get('/api/hr/orders/o8').set(as('aziz')).expect(200);
      expect(order.body.employee).not.toHaveProperty('salary');
      const lists = await http().get('/api/hr/checklists').set(as('aziz')).expect(200);
      expect((lists.body as { employee: Row }[]).every((c) => !('salary' in c.employee))).toBe(true);
    });

    it("maosh o'zgarishi — faqat salary: 'edit'", async () => {
      await http().post(`/api/hr/employees/${emp('otabek')}/salary`).set(as('hr')).send({ amount: 1, date: '2026-12-01', reason: 'raise' }).expect(403);
    });

    it("edit ruxsatisiz yaratilgan xodim maoshsiz, edit bilan — maosh va tarix", async () => {
      const base = { departmentId: 'd2', positionId: 'p3', hiredAt: '2026-12-01', phone: '+998 90 000 00 00' };
      const a = await http().post('/api/hr/employees').set(as('hr')).send({ ...base, fullName: 'E2E HR', email: 'e2e-hr@datagaze.uz', salary: 9000000 }).expect(201);
      created.employees.push(a.body.id);
      expect((await prisma.employee.findUniqueOrThrow({ where: { id: a.body.id } })).salary).toBeNull();
      const b = await http().post('/api/hr/employees').set(as('aziz')).send({ ...base, fullName: 'E2E CEO', email: 'e2e-ceo@datagaze.uz', salary: 9000000 }).expect(201);
      created.employees.push(b.body.id);
      expect(b.body.salary).toBe(9000000);
      expect(await prisma.salaryHistory.count({ where: { employeeId: b.body.id } })).toBe(1);
      await prisma.salaryHistory.deleteMany({ where: { employeeId: b.body.id } });
    });
  });

  describe("xodimni boshqarish", () => {
    it("rolni faqat to'liq admin beradi (HR o'ziga admin bera olmaydi)", async () => {
      await http().patch(`/api/hr/employees/${emp('hr')}`).set(as('hr')).send({ roleId: 'admin' }).expect(403);
    });

    it("addEmployee yo'q — 403", async () => {
      await http().patch(`/api/hr/employees/${emp('otabek')}`).set(as('dilshod')).send({ phone: '+998 90 111 11 11' }).expect(403);
    });

    it("hodisa yoki davomati bor xodim o'chirilmaydi — 409", async () => {
      const res = await http().delete(`/api/hr/employees/${emp('otabek')}`).set(as('hr')).expect(409);
      expect(res.body.message).toContain('ishdan bo');
    });
  });

  describe("bo'lim doirasi", () => {
    it("bo'lim boshlig'i faqat o'z bo'limi xodimlari va buyruqlarini ko'radi", async () => {
      const list = await http().get('/api/hr/employees?departmentId=d3').set(as('dilshod')).expect(200);
      expect((list.body as Row[]).length).toBeGreaterThan(0);
      expect((list.body as Row[]).every((e) => e.departmentId === 'd2')).toBe(true);
      const orders = await http().get('/api/hr/orders').set(as('dilshod')).expect(200);
      const depts = await prisma.employee.findMany({ where: { id: { in: (orders.body as { employeeId: string }[]).map((o) => o.employeeId) } }, select: { departmentId: true } });
      expect(depts.every((d) => d.departmentId === 'd2')).toBe(true);
    });

    it("boshqa bo'lim xodimi — 403", async () => {
      await http().get(`/api/hr/employees/${emp('malika')}`).set(as('dilshod')).expect(403);
    });
  });

  describe('buyruq, hisobot, tabel, signal, nomzod', () => {
    it("signOrder siz imzolash — 403", async () => {
      await http().post('/api/hr/orders/o8/sign').set(as('hr')).expect(403);
    });

    it('buyruq belgilari: HR — tekshiradi, imzolamaydi; CEO — imzolaydi', async () => {
      const hr = await http().get('/api/hr/orders').set(as('hr')).expect(200);
      expect((hr.body as Row[]).find((o) => o.id === 'o8')).toMatchObject({ canReview: true, canEdit: true, canSign: false, canCancel: true });
      expect((hr.body as Row[]).find((o) => o.id === 'o1')).toMatchObject({ canEdit: false, canCancel: false });
      const ceo = await http().get('/api/hr/orders/o7').set(as('aziz')).expect(200);
      expect(ceo.body).toMatchObject({ canReview: false, canSign: true });
      expect(typeof ceo.body.text).toBe('string'); // shablondan oldingi buyruq — ko'rsatish uchun shablon
    });

    it("buyruq matni: imzolanguncha editOrder bilan; imzolangani — 409", async () => {
      await http().patch('/api/hr/orders/o8').set(as('nilufar')).send({ text: 'x' }).expect(403);
      await http().patch('/api/hr/orders/o1').set(as('hr')).send({ text: 'x' }).expect(409);
      const before = await prisma.order.findUniqueOrThrow({ where: { id: 'o8' } });
      try {
        const res = await http().patch('/api/hr/orders/o8').set(as('hr')).send({ text: '1. Yangi matn' }).expect(200);
        expect(res.body.text).toBe('1. Yangi matn');
      } finally {
        await prisma.order.update({ where: { id: 'o8' }, data: { text: before.text } });
      }
    });

    it("qo'lda yaratilgan buyruqda matn bor; imzolanganini HR bekor qila olmaydi", async () => {
      const c = await http().post('/api/hr/orders').set(as('hr')).send({ type: 'salary', employeeId: emp('otabek'), date: '2026-12-14' }).expect(201);
      try {
        expect(c.body.text).toContain('Otabek Ergashev');
        await http().post(`/api/hr/orders/${c.body.id}/sign`).set(as('aziz')).expect(201);
        await http().post(`/api/hr/orders/${c.body.id}/cancel`).set(as('hr')).send({}).expect(403);
        await http().post(`/api/hr/orders/${c.body.id}/cancel`).set(as('aziz')).send({}).expect(201);
      } finally {
        await prisma.order.delete({ where: { id: c.body.id } });
      }
    });

    it("hodisa hisobotini egasi yoki yaratuvchidan boshqasi topshira olmaydi — 403", async () => {
      await http().post('/api/hr/reports/r1/submit').set(as('otabek')).send({ text: 'x' }).expect(403);
    });

    it("hisobotni reviewReport siz yoki boshqa bo'lim boshlig'i qabul qila olmaydi — 403", async () => {
      await http().post('/api/hr/reports/r4/accept').set(as('hr')).expect(403);
      await http().post('/api/hr/reports/r4/accept').set(as('sardor')).expect(403);
    });

    it("tabel: Finance draft → closed qila olmaydi — 403", async () => {
      await http().post('/api/hr/timesheets/2026-11/status').set(as('gulnora')).send({ status: 'closed' }).expect(403);
    });

    it("closeFlag siz signal yopilmaydi — 403", async () => {
      await http().post('/api/hr/signals/sg1/close').set(as('nilufar')).send({}).expect(403);
    });

    it("candidate: 'propose' nomzod yarata olmaydi — 403", async () => {
      await http().post('/api/hr/candidates').set(as('dilshod')).send({ fullName: 'E2E nomzod' }).expect(403);
    });
  });
});
