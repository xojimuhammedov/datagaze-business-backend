import { INestApplication, StandardSchemaValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from './../src/app.module.js';
import { addDays, today, ymd } from './../src/common/dates.js';
import { PrismaExceptionFilter } from './../src/common/prisma-exception.filter.js';
import { EventsService } from './../src/hr/events.service.js';
import { PrismaService } from './../src/prisma/prisma.service.js';

// HR: ruxsatlar, hodisa oqimi, vakansiyalar, spravochniklar.
// Testlar o'zi yaratgan yozuvlarni afterAll'da o'chiradi; Malika'ga vaqtincha admin roli beriladi va qaytariladi.
// Talab: `npm run db:up` va seed qilingan baza
try {
  process.loadEnvFile();
} catch {
  /* muhitdan */
}
(BigInt.prototype as unknown as { toJSON: () => number }).toJSON = function (this: bigint) {
  return Number(this);
};

describe('HR (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  const ids: Record<string, string> = {};
  const emp = (name: string) => ids[`${name}@datagaze.uz`];
  const created = { events: [] as string[], vacancies: [] as string[], reasons: [] as string[] };
  let otabekLeave = 0;
  let sickId = '';
  const day = (n: number) => ymd(addDays(today(), n));
  const http = () => request(app.getHttpServer());
  const as = (name: string) => ({ 'x-user-id': emp(name) });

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
    // Seed'da admin rolli xodim yo'q — spravochnik testlari uchun vaqtincha
    await prisma.employee.update({ where: { id: emp('malika') }, data: { roleId: 'admin' } });
    otabekLeave = (await prisma.employee.findUniqueOrThrow({ where: { id: emp('otabek') } })).leaveBalance;
  });

  afterAll(async () => {
    await prisma.order.deleteMany({ where: { eventId: { in: created.events } } });
    await prisma.event.deleteMany({ where: { id: { in: created.events } } });
    await prisma.vacancy.deleteMany({ where: { id: { in: created.vacancies } } });
    await prisma.rejectReason.deleteMany({ where: { id: { in: created.reasons } } });
    await prisma.aiLog.deleteMany({ where: { action: 'rescore', entity: { in: created.vacancies.map((v) => `vacancy:${v}`) } } });
    await prisma.eventTypeConfig.update({ where: { type: 'day_off' }, data: { isActive: true } });
    await prisma.employee.update({ where: { id: emp('malika') }, data: { roleId: null } });
    await prisma.employee.update({ where: { id: emp('otabek') }, data: { leaveBalance: otabekLeave } });
    await app.close();
  });

  // ---------- Ruxsatlar ----------
  it('x-user-id bo‘lmasa hodisalar ro‘yxati → 400', () => http().get('/api/hr/events').expect(400));

  it('ownEventsOnly — faqat o‘z hodisalari', async () => {
    const res = await http().get('/api/hr/events').set(as('gulnora')).expect(200);
    for (const e of res.body) expect(e.employeeId).toBe(emp('gulnora'));
  });

  it("scope=dept — faqat o'z bo'limi xodimlari, canApprove hisoblanadi", async () => {
    const res = await http().get('/api/hr/events').set(as('dilshod')).expect(200);
    expect(res.body.length).toBeGreaterThan(0);
    for (const e of res.body) expect(e.employee.departmentId).toBe('d2');
    const flags = ['canEdit', 'canSubmit', 'canCancel', 'canExtend', 'canApprove', 'canReject'];
    for (const e of res.body) for (const f of flags) expect(typeof e[f]).toBe('boolean');
    expect(res.body[0].canSee).toBeUndefined();
  });

  // ---------- Hodisa oqimi ----------
  it('safar: yaratish → 1-tasdiq → 2-tasdiq → buyruq, audit maydonlari', async () => {
    const body = { employeeId: emp('otabek'), type: 'trip', start: day(10), end: day(12), place: 'Samarqand', purpose: 'Test' };
    const c = await http().post('/api/hr/events').set(as('dilshod')).send(body).expect(201);
    created.events.push(c.body.id);
    expect(c.body.status).toBe('submitted');
    expect(c.body.days).toBe(3);
    expect(c.body.createdById).toBe(emp('dilshod'));
    expect(Array.isArray(c.body.warnings)).toBe(true);

    // O'z hodisasini tasdiqlay olmaydi, ruxsatsiz — 403
    await http().post(`/api/hr/events/${c.body.id}/approve`).set(as('otabek')).expect(403);
    await http().post(`/api/hr/events/${c.body.id}/approve`).set(as('bekzod')).expect(403); // boshqa bo'lim boshlig'i

    const l1 = await http().post(`/api/hr/events/${c.body.id}/approve`).set(as('dilshod')).expect(201);
    expect(l1.body.status).toBe('approved_l1');
    expect(l1.body.approvedL1ById).toBe(emp('dilshod'));
    expect(l1.body.approvedL1At).toBeTruthy();

    await http().post(`/api/hr/events/${c.body.id}/approve`).set(as('dilshod')).expect(403); // approveL2 yo'q
    const l2 = await http().post(`/api/hr/events/${c.body.id}/approve`).set(as('aziz')).expect(201);
    expect(l2.body.status).toBe('order_pending');
    expect(l2.body.approvedL2ById).toBe(emp('aziz'));
    expect(l2.body.order.eventId).toBe(c.body.id);
    // Buyruq matni shablondan: xodim, bo'lim, joy, maqsad, sanalar
    const ord = await prisma.order.findUniqueOrThrow({ where: { eventId: c.body.id } });
    expect(ord.text).toContain('Otabek Ergashev');
    expect(ord.text).toContain("Sotuv bo'limi");
    expect(ord.text).toContain('Samarqand');
    expect(ord.text).toContain('Safar maqsadi: Test');

    // Muallif faqat draft/submitted'ni bekor qiladi
    await http().post(`/api/hr/events/${c.body.id}/cancel`).set(as('dilshod')).expect(403);
    await http().post(`/api/hr/events/${c.body.id}/approve`).set(as('aziz')).expect(400);
  });

  it('turga xos majburiy maydon va o‘tgan sana → 400', async () => {
    await http().post('/api/hr/events').set(as('dilshod')).send({ employeeId: emp('otabek'), type: 'trip', start: day(10), end: day(11) }).expect(400);
    await http()
      .post('/api/hr/events')
      .set(as('dilshod'))
      .send({ employeeId: emp('otabek'), type: 'trip', start: day(-3), end: day(-1), place: 'X', purpose: 'Y' })
      .expect(400);
  });

  it('ownEventsOnly xodim boshqaga hodisa yarata olmaydi → 403', () =>
    http().post('/api/hr/events').set(as('gulnora')).send({ employeeId: emp('otabek'), type: 'day_off', start: day(5), purpose: 'X' }).expect(403));

  it('kasallik: o‘tgan sana mumkin, kelajak sana — yo‘q; end berilmasa = start', async () => {
    const c = await http().post('/api/hr/events').set(as('dilshod')).send({ employeeId: emp('otabek'), type: 'sick', start: day(-2) }).expect(201);
    created.events.push(c.body.id);
    sickId = c.body.id;
    expect(c.body.end).toBe(c.body.start);
    await http().post('/api/hr/events').set(as('dilshod')).send({ employeeId: emp('otabek'), type: 'sick', start: day(2) }).expect(400);
  });

  it('qoralama: saqlash → submit (maydon yetishmaydi) → PATCH → submit → rad etish', async () => {
    const c = await http().post('/api/hr/events').set(as('otabek')).send({ employeeId: emp('otabek'), type: 'day_off', start: day(7), draft: true }).expect(201);
    created.events.push(c.body.id);
    expect(c.body.status).toBe('draft');
    expect(c.body).toMatchObject({ canEdit: true, canSubmit: true, canCancel: true, canApprove: false, canReject: false });
    await http().post(`/api/hr/events/${c.body.id}/reject`).set(as('dilshod')).send({ reason: 'X' }).expect(400); // qoralama rad etilmaydi
    await http().post(`/api/hr/events/${c.body.id}/submit`).set(as('otabek')).expect(400);
    await http().patch(`/api/hr/events/${c.body.id}`).set(as('nilufar')).send({ purpose: 'Oilaviy' }).expect(403);
    await http().patch(`/api/hr/events/${c.body.id}`).set(as('otabek')).send({ purpose: 'Oilaviy' }).expect(200);
    const s = await http().post(`/api/hr/events/${c.body.id}/submit`).set(as('otabek')).expect(200);
    expect(s.body.status).toBe('submitted');

    await http().post(`/api/hr/events/${c.body.id}/reject`).set(as('hr')).send({ reason: 'Yo‘q' }).expect(403); // otgul 1-tasdig'i — Bo'lim boshlig'i
    const r = await http().post(`/api/hr/events/${c.body.id}/reject`).set(as('dilshod')).send({ reason: 'Band davr' }).expect(201);
    expect(r.body.status).toBe('rejected');
    expect(r.body.rejectedById).toBe(emp('dilshod'));
  });

  it('fayl: yuklash (PDF) → ro‘yxatda → o‘chirish; noto‘g‘ri tur → 400', async () => {
    const up = await http()
      .post(`/api/hr/events/${sickId}/files`)
      .set(as('dilshod'))
      .attach('file', Buffer.from('%PDF-1.4 e2e'), { filename: 'varaqa.pdf', contentType: 'application/pdf' })
      .expect(201);
    expect(up.body.url).toMatch(/^\/uploads\/events\/.+\.pdf$/);
    const d = await http().get(`/api/hr/events/${sickId}`).set(as('dilshod')).expect(200);
    expect(d.body.files.map((f: { id: string }) => f.id)).toContain(up.body.id);
    await http().delete(`/api/hr/events/${sickId}/files/${up.body.id}`).set(as('nilufar')).expect(403);
    await http().delete(`/api/hr/events/${sickId}/files/${up.body.id}`).set(as('dilshod')).expect(200);
    await http()
      .post(`/api/hr/events/${sickId}/files`)
      .set(as('dilshod'))
      .attach('file', Buffer.from('salom'), { filename: 'a.txt', contentType: 'text/plain' })
      .expect(400);
  });

  it("ta'til: imzolanganda qoldiqdan ayiriladi, bekor qilinganda qaytadi", async () => {
    const c = await http().post('/api/hr/events').set(as('dilshod')).send({ employeeId: emp('otabek'), type: 'vacation', start: day(30), end: day(34) }).expect(201);
    created.events.push(c.body.id);
    await http().post(`/api/hr/events/${c.body.id}/approve`).set(as('dilshod')).expect(201);
    const l2 = await http().post(`/api/hr/events/${c.body.id}/approve`).set(as('aziz')).expect(201);
    expect(l2.body.status).toBe('order_pending');
    const before = (await prisma.employee.findUniqueOrThrow({ where: { id: emp('otabek') } })).leaveBalance;

    await http().post(`/api/hr/orders/${l2.body.order.id}/sign`).set(as('aziz')).expect(201);
    const act = await http().get(`/api/hr/events/${c.body.id}`).set(as('aziz')).expect(200);
    expect(act.body.status).toBe('active');
    expect((await prisma.employee.findUniqueOrThrow({ where: { id: emp('otabek') } })).leaveBalance).toBe(before - 5);

    await http().post(`/api/hr/events/${c.body.id}/cancel`).set(as('aziz')).expect(403); // admin emas
    const cn = await http().post(`/api/hr/events/${c.body.id}/cancel`).set(as('malika')).expect(201);
    expect(cn.body.status).toBe('cancelled');
    expect((await prisma.employee.findUniqueOrThrow({ where: { id: emp('otabek') } })).leaveBalance).toBe(before);
  });

  it("Rahbarning o'z ta'tili: zaxira 1-tasdiq beradi, 2-tasdiq o'tkaziladi", async () => {
    const c = await http().post('/api/hr/events').set(as('aziz')).send({ employeeId: emp('aziz'), type: 'vacation', start: day(60), end: day(61) }).expect(201);
    created.events.push(c.body.id);
    expect(c.body.status).toBe('submitted');
    await http().post(`/api/hr/events/${c.body.id}/approve`).set(as('aziz')).expect(403);
    const l1 = await http().post(`/api/hr/events/${c.body.id}/approve`).set(as('malika')).expect(201);
    expect(l1.body.status).toBe('order_pending');
    expect(l1.body.l1Skipped).toBe(false);
    expect(l1.body.l2Skipped).toBe(true);
    expect(l1.body.approvedL2ById).toBeNull();
  });

  it('parallel so‘rovlar: bitta hodisani ikki kishi tasdiqlasa — bittasi o‘tadi; buyruq raqamlari takrorlanmaydi', async () => {
    const mk = async (start: number) => {
      const c = await http().post('/api/hr/events').set(as('dilshod')).send({ employeeId: emp('otabek'), type: 'trip', start: day(start), end: day(start), place: 'Buxoro', purpose: 'Test' }).expect(201);
      created.events.push(c.body.id);
      return c.body.id as string;
    };
    const [x, y] = [await mk(80), await mk(82)];

    const race = await Promise.all([x, x].map((id, i) => http().post(`/api/hr/events/${id}/approve`).set(as(i ? 'malika' : 'dilshod'))));
    expect(race.filter((r) => r.status === 201)).toHaveLength(1);
    expect(race.find((r) => r.status !== 201)?.status).toBeOneOf([400, 409]);

    await http().post(`/api/hr/events/${y}/approve`).set(as('dilshod')).expect(201);
    const [ox, oy] = await Promise.all([x, y].map((id) => http().post(`/api/hr/events/${id}/approve`).set(as('aziz')).expect(201)));
    expect(ox.body.order.number).not.toBe(oy.body.order.number);
  });

  it('kunlik holat yangilash ishlaydi', async () => {
    const r = await app.get(EventsService).refreshStatuses();
    expect(typeof r.reportDue).toBe('number');
    expect(typeof r.closed).toBe('number');
  });

  // ---------- Hodisa turlari ----------
  it('hodisa turlari: ro‘yxat, ruxsat, buyruqsiz tur, faolsiz tur', async () => {
    const res = await http().get('/api/hr/event-types').expect(200);
    expect(res.body.map((t: { type: string }) => t.type).sort()).toEqual(['day_off', 'sick', 'training', 'trip', 'vacation']);
    await http().patch('/api/hr/event-types/trip').set(as('dilshod')).send({ color: 'blue' }).expect(403);
    await http().patch('/api/hr/event-types/sick').set(as('malika')).send({ orderRequired: true }).expect(400);
    await http().patch('/api/hr/event-types/nope').set(as('malika')).send({ color: 'x' }).expect(400);
    await http().patch('/api/hr/event-types/trip').set(as('malika')).send({ l2Approver: 'hr' }).expect(400); // 2-tasdiq faqat Rahbar

    await http().patch('/api/hr/event-types/day_off').set(as('malika')).send({ isActive: false }).expect(200);
    await http().post('/api/hr/events').set(as('otabek')).send({ employeeId: emp('otabek'), type: 'day_off', start: day(5), purpose: 'X' }).expect(400);
    await http().patch('/api/hr/event-types/day_off').set(as('malika')).send({ isActive: true }).expect(200);
  });

  // ---------- Rad sabablari ----------
  it('rad sabablari CRUD: ruxsat, takror nom → 409, faolsiz sabab arizada → 400', async () => {
    await http().post('/api/hr/reject-reasons').set(as('aziz')).send({ name: 'E2E sabab' }).expect(403);
    const c = await http().post('/api/hr/reject-reasons').set(as('malika')).send({ name: 'E2E sabab', sortOrder: 99 }).expect(201);
    created.reasons.push(c.body.id);
    expect(c.body.isActive).toBe(true);
    await http().post('/api/hr/reject-reasons').set(as('malika')).send({ name: 'E2E sabab' }).expect(409);
    await http().patch(`/api/hr/reject-reasons/${c.body.id}`).set(as('malika')).send({ isActive: false }).expect(200);

    const active = await http().get('/api/hr/reject-reasons?active=true').expect(200);
    expect(active.body.some((r: { id: string }) => r.id === c.body.id)).toBe(false);
    const dict = await http().get('/api/hr/dictionaries').expect(200);
    expect(dict.body.rejectReasons.some((r: { id: string }) => r.id === c.body.id)).toBe(false);
    expect(dict.body.eventTypes.trip.code).toBe('S');

    await http().post('/api/hr/applications/a1/status').send({ status: 'reserve', rejectReason: 'E2E sabab' }).expect(400);
    await http().delete(`/api/hr/reject-reasons/${c.body.id}`).set(as('malika')).expect(200);
    created.reasons.pop();
  });

  // ---------- Vakansiyalar ----------
  it('vakansiya ro‘yxati: bo‘lim doirasi va maosh yashirish', async () => {
    const head = await http().get('/api/hr/vacancies').set(as('dilshod')).expect(200);
    for (const v of head.body) {
      expect(v.departmentId).toBe('d2');
      expect(v).not.toHaveProperty('salaryMin');
    }
    const ceo = await http().get('/api/hr/vacancies').set(as('aziz')).expect(200);
    expect(ceo.body.some((v: object) => 'salaryMin' in v)).toBe(true);
    const ranged = await http().get('/api/hr/vacancies?from=2000-01-01').set(as('aziz')).expect(200);
    expect(ranged.body.every((v: { openedAt: string | null }) => v.openedAt !== null)).toBe(true);
  });

  it("vakansiya so'rovi: ruxsat, bo'lim, lavozim, title, rad etish sababi, rescore", async () => {
    await http().post('/api/hr/vacancies').set(as('otabek')).send({ departmentId: 'd2', positionId: 'p3' }).expect(403);
    await http().post('/api/hr/vacancies').set(as('dilshod')).send({ departmentId: 'd3', positionId: 'p5' }).expect(403);
    await http().post('/api/hr/vacancies').set(as('aziz')).send({ departmentId: 'd2', positionId: 'p5' }).expect(400);

    const c = await http().post('/api/hr/vacancies').set(as('dilshod')).send({ departmentId: 'd2', positionId: 'p3', salaryMin: 1, salaryMax: 2 }).expect(201);
    created.vacancies.push(c.body.id);
    expect(c.body.title).toBe('Sotuv menejeri');
    expect(c.body.status).toBe('requested');
    const raw = await prisma.vacancy.findUniqueOrThrow({ where: { id: c.body.id } });
    expect(raw.salaryMin).toBeNull(); // boshliqda maosh ruxsati yo'q

    await http().post(`/api/hr/vacancies/${c.body.id}/status`).set(as('dilshod')).send({ status: 'open' }).expect(403);
    await http().post(`/api/hr/vacancies/${c.body.id}/status`).set(as('aziz')).send({ status: 'closed' }).expect(400);
    const closed = await http().post(`/api/hr/vacancies/${c.body.id}/status`).set(as('aziz')).send({ status: 'closed', note: 'Byudjet yo‘q' }).expect(201);
    expect(closed.body.closeNote).toBe('Byudjet yo‘q');

    const rs = await http().post(`/api/hr/vacancies/${c.body.id}/rescore`).set(as('aziz')).expect(202);
    expect(rs.body).toEqual({ queued: 0 });
  });
});
