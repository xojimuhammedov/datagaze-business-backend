import { INestApplication, StandardSchemaValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from './../src/app.module.js';
import { addDays, today, ymd } from './../src/common/dates.js';
import { PrismaExceptionFilter } from './../src/common/prisma-exception.filter.js';
import type { Prisma } from './../src/generated/prisma/client.js';
import { PrismaService } from './../src/prisma/prisma.service.js';

// HR zanjiri 07: nomzod → baholash → saralash → suhbat → taklif → "Ishga olindi" → imzo (spec Q2, Q10, Q24, Q31, Q32).
// Talab: `npm run db:up` va seed qilingan baza
try {
  process.loadEnvFile();
} catch {
  /* muhitdan */
}
(BigInt.prototype as unknown as { toJSON: () => number }).toJSON = function (this: bigint) {
  return Number(this);
};

describe('Rekrutment (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  const ids: Record<string, string> = {};
  const emp = (name: string) => ids[`${name}@datagaze.uz`];
  const as = (name: string) => ({ 'x-user-id': emp(name) });
  const day = (n: number) => ymd(addDays(today(), n));
  const http = () => request(app.getHttpServer());
  let vacancyId = '';
  const candidates: string[] = [];
  let hrCan: Prisma.JsonValue = null;

  const newApplication = async (tag: string) => {
    const c = await http()
      .post('/api/hr/candidates')
      .set(as('aziz'))
      .send({ fullName: `E2E Nomzod ${tag}`, phone: '+998 90 111 22 33', email: `e2e-rec-${tag}@mail.uz`, vacancyId, expectedSalary: 15000000 })
      .expect(201);
    candidates.push(c.body.id);
    return c.body.applications[0].id as string;
  };
  const toOffer = async (appId: string) => {
    await http().post(`/api/hr/applications/${appId}/status`).set(as('aziz')).send({ status: 'scored', score: 82, summary: "Tajribasi mos" }).expect(201);
    await http().post(`/api/hr/applications/${appId}/status`).set(as('aziz')).send({ status: 'shortlisted' }).expect(201);
    await http().post(`/api/hr/applications/${appId}/interviews`).set(as('aziz')).send({ at: `${day(1)}T10:00:00.000Z`, format: 'Ofis', participantIds: [emp('dilshod')] }).expect(201);
    await http().post(`/api/hr/applications/${appId}/status`).set(as('aziz')).send({ status: 'offer' }).expect(201);
  };
  const hireBody = (tag: string) => ({ startDate: day(7), probationEnd: day(97), phone: '+998 90 111 22 33', email: `e2e-rec-${tag}@datagaze.uz` });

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
    const v = await prisma.vacancy.create({
      data: { title: 'E2E dasturchi', departmentId: 'd2', positionId: 'p3', status: 'open', openedAt: today(), requestedById: emp('dilshod'), mustHave: [], niceToHave: [] },
    });
    vacancyId = v.id;
    // HR: nomzod bilan to'liq ishlaydi, lekin maosh huquqisiz (maosh 403 tekshiruvi uchun)
    const hr = await prisma.role.findUniqueOrThrow({ where: { id: 'hr' } });
    hrCan = hr.can;
    await prisma.role.update({ where: { id: 'hr' }, data: { can: { ...(hr.can as object), candidate: 'full' } } });
  });

  afterAll(async () => {
    await prisma.role.update({ where: { id: 'hr' }, data: { can: hrCan as Prisma.InputJsonValue } });
    const orders = await prisma.order.findMany({ where: { application: { vacancyId } }, select: { employeeId: true } });
    await prisma.order.deleteMany({ where: { application: { vacancyId } } });
    await prisma.employee.deleteMany({ where: { id: { in: orders.map((o) => o.employeeId) } } });
    await prisma.candidate.deleteMany({ where: { id: { in: candidates } } });
    await prisma.vacancy.delete({ where: { id: vacancyId } });
    await prisma.inboundMessage.updateMany({ where: { id: { in: ['m1', 'm2'] } }, data: { status: 'failed', candidateId: null } });
    await app.close();
  });

  it("o'tishlar jadvali: sakrash, interview va hired qo'lda — 400; baholash ball va izohsiz — 400", async () => {
    const appId = await newApplication('rules');
    const post = (body: object) => http().post(`/api/hr/applications/${appId}/status`).set(as('aziz')).send(body);
    await post({ status: 'shortlisted' }).expect(400);
    await post({ status: 'hired' }).expect(400);
    await post({ status: 'scored', score: 70 }).expect(400);
    await http().post(`/api/hr/applications/${appId}/interviews`).set(as('aziz')).send({ at: `${day(1)}T10:00:00.000Z`, format: 'Ofis', participantIds: [emp('dilshod')] }).expect(400);
    const r = await post({ status: 'scored', score: 75, summary: 'Mos' }).expect(201);
    expect(r.body).toMatchObject({ status: 'scored', score: 75, next: ['shortlisted', 'reserve'], canHire: false });
    await post({ status: 'interview' }).expect(400);
    await post({ status: 'reserve', rejectReason: 'Tajriba yetarli emas' }).expect(201);
    expect((await prisma.candidate.findUniqueOrThrow({ where: { id: candidates.at(-1) } })).isReserve).toBe(true);
    await post({ status: 'shortlisted' }).expect(201);
    expect((await prisma.candidate.findUniqueOrThrow({ where: { id: candidates.at(-1) } })).isReserve).toBe(false);
    // Bo'lim boshlig'i (propose) — o'zgartira olmaydi
    await post({ status: 'reserve', rejectReason: 'Tajriba yetarli emas' }).set(as('dilshod')).expect(403);
  });

  it('kutgan maosh — faqat maosh huquqi bilan; bo\'lim boshlig\'i faqat o\'z bo\'limi', async () => {
    await newApplication('scope');
    const ceo = (await http().get(`/api/hr/candidates/${candidates.at(-1)}`).set(as('aziz')).expect(200)).body;
    expect(ceo.expectedSalary).toBe(15000000);
    const hr = (await http().get(`/api/hr/candidates/${candidates.at(-1)}`).set(as('hr')).expect(200)).body;
    expect(hr).not.toHaveProperty('expectedSalary');
    await http().get(`/api/hr/candidates/${candidates.at(-1)}`).set(as('dilshod')).expect(200); // d2
    await http().get(`/api/hr/candidates/${candidates.at(-1)}`).set(as('bekzod')).expect(404); // boshqa bo'lim
  });

  it('"Ishga olindi" → Qabul kutilmoqda, buyruq qoralamasi, onboarding; imzo → sinov', async () => {
    const appId = await newApplication('hire');
    await toOffer(appId);
    await http().post(`/api/hr/applications/${appId}/hire`).set(as('hr')).send({ ...hireBody('hire'), salary: 15000000 }).expect(403);
    const order = (await http().post(`/api/hr/applications/${appId}/hire`).set(as('aziz')).send({ ...hireBody('hire'), salary: 15000000 }).expect(201)).body;
    expect(order).toMatchObject({ type: 'hire', status: 'draft', applicationId: appId, employee: { status: 'pending_hire' } });
    expect(order.text).toContain('ishga qabul qilinsin');
    await http().post(`/api/hr/applications/${appId}/hire`).set(as('aziz')).send(hireBody('hire')).expect(409);

    const e = await prisma.employee.findUniqueOrThrow({ where: { id: order.employee.id }, include: { salaryHistory: true, checklists: true } });
    expect(e).toMatchObject({ departmentId: 'd2', positionId: 'p3', fullName: 'E2E Nomzod hire' });
    expect(e.salaryHistory).toEqual([expect.objectContaining({ reason: 'hire' })]);
    expect(e.checklists).toEqual([expect.objectContaining({ kind: 'onboarding', orderId: order.id, status: 'in_progress' })]);

    await http().post(`/api/hr/orders/${order.id}/sign`).set(as('aziz')).expect(201);
    expect((await prisma.employee.findUniqueOrThrow({ where: { id: e.id } })).status).toBe('probation');
    await http().post(`/api/hr/orders/${order.id}/cancel`).set(as('aziz')).send({}).expect(409); // imzolangan, xodim ishlayapti
  });

  it('ishga qabul bekor → ariza taklifga, xodim "Qabul bekor qilindi", cheklist bekor; qayta "Ishga olindi" — o\'sha yozuv', async () => {
    const appId = await newApplication('cancel');
    await toOffer(appId);
    const o1 = (await http().post(`/api/hr/applications/${appId}/hire`).set(as('hr')).send(hireBody('cancel')).expect(201)).body;
    await http().post(`/api/hr/orders/${o1.id}/cancel`).set(as('hr')).send({}).expect(201);
    expect((await prisma.application.findUniqueOrThrow({ where: { id: appId } })).status).toBe('offer');
    expect((await prisma.employee.findUniqueOrThrow({ where: { id: o1.employee.id } })).status).toBe('hire_cancelled');
    expect((await prisma.checklist.findFirstOrThrow({ where: { orderId: o1.id } })).status).toBe('cancelled');
    const list = (await http().get('/api/hr/checklists').set(as('hr')).expect(200)).body as { orderId: string }[];
    expect(list.some((c) => c.orderId === o1.id)).toBe(false);

    const o2 = (await http().post(`/api/hr/applications/${appId}/hire`).set(as('hr')).send(hireBody('cancel')).expect(201)).body;
    expect(o2.employee).toMatchObject({ id: o1.employee.id, status: 'pending_hire' });
  });

  it('kiruvchi xabar: faqat candidate full; nomzod yaratiladi, xabar qayta ishlangan; ikkinchi marta — 409', async () => {
    await http().get('/api/hr/inbox').set(as('dilshod')).expect(403);
    const c = (await http().post('/api/hr/inbox/m1/candidate').set(as('aziz')).send({ fullName: 'E2E Xabardan', vacancyId }).expect(201)).body;
    candidates.push(c.id);
    const m = await prisma.inboundMessage.findUniqueOrThrow({ where: { id: 'm1' } });
    expect(m).toMatchObject({ status: 'processed', candidateId: c.id });
    await http().post('/api/hr/inbox/m1/candidate').set(as('aziz')).send({ fullName: 'Yana' }).expect(409);
    await http().post('/api/hr/inbox/m2/ignore').set(as('aziz')).expect(201);
    expect((await prisma.inboundMessage.findUniqueOrThrow({ where: { id: 'm2' } })).status).toBe('ignored');
  });

  it("GET /interviews: kun suhbatlari — nomzod va vakansiya bilan; boshqa bo'lim boshlig'iga ko'rinmaydi", async () => {
    const appId = await newApplication('day');
    await toOffer(appId); // suhbat ertaga 10:00 UTC (Toshkent 15:00)
    const list = async (who: string, date: string) => {
      const r = await http().get(`/api/hr/interviews?date=${date}`).set(as(who)).expect(200);
      return (r.body as { candidate: { fullName: string }; vacancy: { title: string }; participants: { id: string }[] }[]).filter((i) => i.candidate.fullName === 'E2E Nomzod day');
    };
    const rows = await list('aziz', day(1));
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ format: 'Ofis', vacancy: { title: 'E2E dasturchi' }, participants: [{ id: emp('dilshod') }] });
    expect(await list('aziz', day(2))).toHaveLength(0);
    expect(await list('dilshod', day(1))).toHaveLength(1);
    expect(await list('sardor', day(1))).toHaveLength(0); // Dasturlash bo'limi
    await http().get('/api/hr/interviews').set(as('aziz')).expect(400);
  });
});
