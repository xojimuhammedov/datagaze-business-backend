import { INestApplication, StandardSchemaValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from './../src/app.module.js';
import { addDays, today, ymd } from './../src/common/dates.js';
import { PrismaExceptionFilter } from './../src/common/prisma-exception.filter.js';
import { EventsService } from './../src/hr/events.service.js';
import { PrismaService } from './../src/prisma/prisma.service.js';

// HR zanjiri 06: xodim holatlari — ishga qabul / bo'shatish buyruq orqali, ta'til, sinovdan o'tish (ADR-0002).
// Talab: `npm run db:up` va seed qilingan baza
try {
  process.loadEnvFile();
} catch {
  /* muhitdan */
}
(BigInt.prototype as unknown as { toJSON: () => number }).toJSON = function (this: bigint) {
  return Number(this);
};

describe('Xodim holatlari (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let events: EventsService;
  const ids: Record<string, string> = {};
  const emp = (name: string) => ids[`${name}@datagaze.uz`];
  const as = (name: string) => ({ 'x-user-id': emp(name) });
  const day = (n: number) => ymd(addDays(today(), n));
  const http = () => request(app.getHttpServer());
  const created: string[] = [];

  // Bo'lim d2 dagi yangi xodim (sinovda)
  const newEmployee = async (tag: string) => {
    const body = { fullName: `E2E ${tag}`, email: `e2e-st-${tag}@datagaze.uz`, departmentId: 'd2', positionId: 'p3', hiredAt: day(-30), phone: '+998 90 000 00 00' };
    const res = await http().post('/api/hr/employees').set(as('hr')).send(body).expect(201);
    created.push(res.body.id);
    return res.body.id as string;
  };
  const status = async (id: string) => (await prisma.employee.findUniqueOrThrow({ where: { id } })).status;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleFixture.createNestApplication();
    app.setGlobalPrefix('api', { exclude: ['health'] });
    app.useGlobalPipes(new StandardSchemaValidationPipe());
    app.useGlobalFilters(new PrismaExceptionFilter());
    await app.init();
    prisma = app.get(PrismaService);
    events = app.get(EventsService);
    const res = await http().get('/api/hr/employees/brief').expect(200);
    for (const e of res.body as { id: string; email: string }[]) ids[e.email] = e.id;
  });

  afterAll(async () => {
    await prisma.order.deleteMany({ where: { employeeId: { in: created } } });
    await prisma.employee.deleteMany({ where: { id: { in: created } } });
    await app.close();
  });

  it("bo'shatish: qoralama + cheklist, holat o'zgarmaydi; ikkinchisi 409; bekor qilinsa cheklist ham", async () => {
    const id = await newEmployee('dismiss1');
    const res = await http().post(`/api/hr/employees/${id}/dismiss`).set(as('hr')).send({ date: day(10), reason: "O'z xohishi" }).expect(201);
    expect(res.body).toMatchObject({ type: 'dismiss', status: 'draft', employeeId: id });
    expect(res.body.text).toContain('mehnat shartnomasi');
    expect(await status(id)).toBe('probation');
    const cl = await prisma.checklist.findUniqueOrThrow({ where: { orderId: res.body.id }, include: { items: true } });
    expect(cl).toMatchObject({ kind: 'offboarding', status: 'in_progress' });
    expect(cl.items.map((i) => i.owner)).toContain("Bo'lim boshlig'i");

    await http().post(`/api/hr/employees/${id}/dismiss`).set(as('hr')).send({ date: day(10), reason: 'x' }).expect(409);
    await http().post('/api/hr/orders').set(as('hr')).send({ type: 'dismiss', employeeId: id, date: day(10) }).expect(400);
    await http().post(`/api/hr/employees/${id}/dismiss`).set(as('malika')).send({ date: day(10), reason: 'x' }).expect(403);

    await http().post(`/api/hr/orders/${res.body.id}/cancel`).set(as('hr')).send({}).expect(201);
    expect((await prisma.checklist.findUniqueOrThrow({ where: { orderId: res.body.id } })).status).toBe('cancelled');
    // Bekor qilingandan keyin yangisini boshlash mumkin
    await http().post(`/api/hr/employees/${id}/dismiss`).set(as('hr')).send({ date: day(12), reason: 'x' }).expect(201);
  });

  it("bo'shatish: imzodan keyin ham ishlaydi, oxirgi ish kuni o'tgach cron → dismissed; endi bekor qilib bo'lmaydi", async () => {
    const id = await newEmployee('dismiss2');
    const o = (await http().post(`/api/hr/employees/${id}/dismiss`).set(as('hr')).send({ date: day(0), reason: 'x' }).expect(201)).body;
    await http().post(`/api/hr/orders/${o.id}/sign`).set(as('aziz')).expect(201);
    expect(await status(id)).toBe('probation');
    await events.refreshStatuses();
    expect(await status(id)).toBe('probation'); // oxirgi ish kuni — bugun, hali ishlaydi

    await prisma.order.update({ where: { id: o.id }, data: { date: new Date(`${day(-1)}T00:00:00Z`) } });
    await events.refreshStatuses();
    const e = await prisma.employee.findUniqueOrThrow({ where: { id } });
    expect(e.status).toBe('dismissed');
    expect(ymd(e.dismissedAt as Date)).toBe(day(-1));
    await http().post(`/api/hr/orders/${o.id}/cancel`).set(as('aziz')).send({}).expect(409);
  });

  it('Qabul kutilmoqda: actor emas (403), ro\'yxatdan tashqari; buyruq imzosi → sinov, bekor → Qabul bekor qilindi', async () => {
    const a = await newEmployee('hire1');
    const b = await newEmployee('hire2');
    await prisma.employee.updateMany({ where: { id: { in: [a, b] } }, data: { status: 'pending_hire' } });

    await http().get('/api/hr/approvals').set({ 'x-user-id': a }).expect(403);
    const brief = (await http().get('/api/hr/employees/brief').expect(200)).body as { id: string }[];
    expect(brief.some((e) => e.id === a)).toBe(false);
    await http().post('/api/hr/events').set(as('dilshod')).send({ employeeId: a, type: 'day_off', start: day(3), end: day(3), purpose: 'x' }).expect(400);

    const oa = (await http().post('/api/hr/orders').set(as('hr')).send({ type: 'hire', employeeId: a, date: day(0) }).expect(201)).body;
    await http().post(`/api/hr/orders/${oa.id}/sign`).set(as('aziz')).expect(201);
    expect(await status(a)).toBe('probation');

    const ob = (await http().post('/api/hr/orders').set(as('hr')).send({ type: 'hire', employeeId: b, date: day(0) }).expect(201)).body;
    await http().post(`/api/hr/orders/${ob.id}/cancel`).set(as('hr')).send({}).expect(201);
    expect(await status(b)).toBe('hire_cancelled');
    const list = (await http().get('/api/hr/employees').set(as('aziz')).expect(200)).body as { id: string }[];
    expect(list.some((e) => e.id === b)).toBe(false);
    const cancelled = (await http().get('/api/hr/employees?status=hire_cancelled').set(as('aziz')).expect(200)).body as { id: string }[];
    expect(cancelled.some((e) => e.id === b)).toBe(true);
  });

  it("ta'til: faol ta'til kuni → on_leave, tugagach oldingi holatga", async () => {
    const id = await newEmployee('leave');
    const ev = await prisma.event.create({ data: { employeeId: id, type: 'vacation', start: new Date(`${day(-1)}T00:00:00Z`), end: new Date(`${day(1)}T00:00:00Z`), days: 3, status: 'active' } });
    await events.refreshStatuses();
    const e = await prisma.employee.findUniqueOrThrow({ where: { id } });
    expect(e).toMatchObject({ status: 'on_leave', statusBeforeLeave: 'probation' });

    await prisma.event.update({ where: { id: ev.id }, data: { end: new Date(`${day(-1)}T00:00:00Z`) } });
    await events.refreshStatuses();
    expect(await prisma.employee.findUniqueOrThrow({ where: { id } })).toMatchObject({ status: 'probation', statusBeforeLeave: null });
  });

  it("sinovdan o'tdi: maosh faqat 'edit' bilan va izoh bilan; tarixga probation_end", async () => {
    const id = await newEmployee('pass');
    await http().post(`/api/hr/employees/${id}/probation-pass`).set(as('hr')).send({ salary: 9000000, note: 'x' }).expect(403);
    await http().post(`/api/hr/employees/${id}/probation-pass`).set(as('aziz')).send({ salary: 9000000 }).expect(400);
    await http().post(`/api/hr/employees/${id}/probation-pass`).set(as('malika')).send({}).expect(403);
    await http().post(`/api/hr/employees/${id}/probation-pass`).set(as('aziz')).send({ salary: 9000000, note: 'Sinov natijasi yaxshi' }).expect(201);
    const e = await prisma.employee.findUniqueOrThrow({ where: { id }, include: { salaryHistory: true } });
    expect(e.status).toBe('active');
    expect(e.salaryHistory).toEqual([expect.objectContaining({ reason: 'probation_end', note: 'Sinov natijasi yaxshi' })]);
    await http().post(`/api/hr/employees/${id}/probation-pass`).set(as('hr')).send({}).expect(409);

    // Maossiz — HR ham qila oladi
    const id2 = await newEmployee('pass2');
    await http().post(`/api/hr/employees/${id2}/probation-pass`).set(as('hr')).send({}).expect(201);
    expect(await status(id2)).toBe('active');
  });
});
