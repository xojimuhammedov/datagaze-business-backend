import { INestApplication, StandardSchemaValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from './../src/app.module.js';
import { PrismaExceptionFilter } from './../src/common/prisma-exception.filter.js';
import type { Prisma } from './../src/generated/prisma/client.js';
import { PrismaService } from './../src/prisma/prisma.service.js';

// HR zanjiri 08: ish vaqti, bayram kunlari, davomatni kiritish (spec Q5, Q13, Q14, Q26).
// Talab: `npm run db:up` va seed qilingan baza. Seed davomati noyabr oyida — test 2026-12 kunlaridan foydalanadi.
try {
  process.loadEnvFile();
} catch {
  /* muhitdan */
}

interface Day {
  date: string;
  checkIn: string | null;
  checkOut: string | null;
  lateMinutes: number;
  earlyMinutes: number;
  absent: boolean;
  eventType: string | null;
  code: string | null;
}
interface Grid {
  workTime: { start: string; end: string; weekendDays: number[] };
  days: { date: string; kind: string; holiday: string | null }[];
  employees: { id: string; fullName: string; days: Day[] }[];
}

describe('Davomat asosi (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  const ids: Record<string, string> = {};
  const emp = (name: string) => ids[`${name}@datagaze.uz`];
  const as = (name: string) => ({ 'x-user-id': emp(name) });
  const http = () => request(app.getHttpServer());
  const put = (name: string, records: object[]) => http().put('/api/hr/attendance').set(as(name)).send({ records });
  const rec = (date: string, checkIn: string | null, checkOut: string | null, absent = false) => ({ employeeId: emp('malika'), date, checkIn, checkOut, absent });
  const malikaDays = async () => {
    const res = await http().get('/api/hr/attendance').query({ month: '2026-12', employeeId: emp('malika') }).set(as('aziz')).expect(200);
    const g = res.body as Grid;
    return { grid: g, day: (date: string) => g.employees[0].days.find((d) => d.date === date)! };
  };
  let hrCan: Prisma.JsonValue = null;
  let eventId = '';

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
    hrCan = (await prisma.role.findUniqueOrThrow({ where: { id: 'hr' } })).can;
    // Malika: 7–9 dekabr ta'tilda (faol hodisa)
    const ev = await prisma.event.create({
      data: { employeeId: emp('malika'), type: 'vacation', start: new Date('2026-12-07T00:00:00Z'), end: new Date('2026-12-09T00:00:00Z'), days: 3, status: 'active' },
    });
    eventId = ev.id;
  });

  afterAll(async () => {
    await prisma.role.update({ where: { id: 'hr' }, data: { can: hrCan as Prisma.InputJsonValue } });
    await prisma.attendance.deleteMany({ where: { employeeId: emp('malika'), date: { gte: new Date('2026-12-01T00:00:00Z'), lt: new Date('2027-01-01T00:00:00Z') } } });
    await prisma.event.delete({ where: { id: eventId } });
    await prisma.holiday.deleteMany({ where: { name: { startsWith: 'E2E' } } });
    await prisma.workTime.deleteMany();
    await app.close();
  });

  it('ish vaqti: standart 09:00–18:00, shanba-yakshanba; tahrirlash faqat admin: all', async () => {
    const wt = await http().get('/api/hr/settings/work-time').set(as('malika')).expect(200);
    expect(wt.body).toEqual({ start: '09:00', end: '18:00', weekendDays: [0, 6] });
    await http().patch('/api/hr/settings/work-time').set(as('aziz')).send({ start: '10:00' }).expect(403);
    await http().patch('/api/hr/settings/work-time').set(as('hr')).send({ start: '10:00' }).expect(403);
    await http().post('/api/hr/holidays').set(as('hr')).send({ date: '2026-12-02', name: 'E2E bayram' }).expect(403);
  });

  it('davomat kiritish: timesheet prepare | all; boshqalar 403', async () => {
    await put('bekzod', [rec('2026-12-01', '09:20', '18:00')]).expect(403);
    await put('gulnora', [rec('2026-12-01', '09:20', '18:00')]).expect(403);
    await put('aziz', [rec('2026-12-01', '09:20', '18:00')]).expect(403);
  });

  it('09:20 kelgan xodimda lateMinutes = 20, 17:30 ketganda earlyMinutes = 30', async () => {
    const res = await put('hr', [rec('2026-12-01', '09:20', '18:00'), rec('2026-12-04', '08:50', '17:30')]).expect(200);
    expect(res.body[0]).toMatchObject({ date: '2026-12-01', lateMinutes: 20, earlyMinutes: 0 });
    expect(res.body[1]).toMatchObject({ date: '2026-12-04', lateMinutes: 0, earlyMinutes: 30 });
    // Qayta kiritish — yangilaydi
    const again = await put('hr', [rec('2026-12-01', '09:05', '18:10')]).expect(200);
    expect(again.body[0]).toMatchObject({ lateMinutes: 5, earlyMinutes: 0 });
    await put('hr', [rec('2026-12-01', '09:20', '18:00')]).expect(200);
  });

  it('dam olish kunida kechikish hisoblanmaydi; kelmagan kun', async () => {
    const res = await put('hr', [rec('2026-12-05', '11:00', '14:00'), rec('2026-12-03', null, null, true)]).expect(200);
    expect(res.body[0]).toMatchObject({ lateMinutes: 0, earlyMinutes: 0 });
    expect(res.body[1]).toMatchObject({ absent: true, checkIn: null, lateMinutes: 0 });
  });

  it("noto'g'ri yozuvlar — 400; yopilgan tabel oyi — 409", async () => {
    await put('hr', [rec('2026-12-02', '09:00', '18:00', true)]).expect(400);
    await put('hr', [rec('2026-12-02', '18:00', '09:00')]).expect(400);
    await put('hr', [rec('2026-12-02', '9:00', '18:00')]).expect(400);
    await put('hr', [rec('2099-01-02', '09:00', '18:00')]).expect(400);
    await put('hr', [rec('2026-12-02', '09:00', '18:00'), rec('2026-12-02', '09:10', '18:00')]).expect(400);
    await put('hr', [{ ...rec('2026-12-02', '09:00', '18:00'), employeeId: '00000000-0000-4000-8000-000000000000' }]).expect(404);
    await put('hr', [rec('2026-10-15', '09:00', '18:00')]).expect(409); // 2026-10 tabeli tasdiqlangan
  });

  it("oy jadvali: dam olish kunlari belgilanadi, ta'til kunlari O kodi bilan keladi", async () => {
    const { grid, day } = await malikaDays();
    expect(grid.days).toHaveLength(31);
    expect(grid.days.find((d) => d.date === '2026-12-05')?.kind).toBe('weekend');
    expect(grid.days.find((d) => d.date === '2026-12-01')?.kind).toBe('work');
    expect(day('2026-12-01')).toMatchObject({ checkIn: '09:20', lateMinutes: 20, code: null });
    for (const d of ['2026-12-07', '2026-12-08', '2026-12-09']) expect(day(d)).toMatchObject({ code: 'O', eventType: 'vacation', checkIn: null });
    expect(day('2026-12-10').code).toBeNull();
  });

  it("oy jadvali: bo'lim boshlig'i faqat o'z bo'limini ko'radi", async () => {
    const res = await http().get('/api/hr/attendance').query({ month: '2026-12' }).set(as('dilshod')).expect(200);
    const names = (res.body as Grid).employees.map((e) => e.fullName);
    expect(names).toContain('Nilufar Qodirova');
    expect(names).not.toContain('Malika Yusupova');
  });

  it("admin: ish vaqti va bayram kuni kechikish hisobiga ta'sir qiladi", async () => {
    await prisma.role.update({ where: { id: 'hr' }, data: { can: { ...(hrCan as object), admin: 'all' } } });
    await http().patch('/api/hr/settings/work-time').set(as('hr')).send({ start: '18:00' }).expect(400);
    const wt = await http().patch('/api/hr/settings/work-time').set(as('hr')).send({ start: '10:00', end: '19:00' }).expect(200);
    expect(wt.body).toEqual({ start: '10:00', end: '19:00', weekendDays: [0, 6] });
    const late = await put('hr', [rec('2026-12-10', '10:05', '18:30')]).expect(200);
    expect(late.body[0]).toMatchObject({ lateMinutes: 5, earlyMinutes: 30 });

    const h = await http().post('/api/hr/holidays').set(as('hr')).send({ date: '2026-12-02', name: 'E2E bayram' }).expect(201);
    expect(h.body).toMatchObject({ date: '2026-12-02', name: 'E2E bayram' });
    await http().post('/api/hr/holidays').set(as('hr')).send({ date: '2026-12-02', name: 'E2E takror' }).expect(409);
    const list = await http().get('/api/hr/holidays').query({ year: 2026 }).set(as('malika')).expect(200);
    expect((list.body as { date: string }[]).some((x) => x.date === '2026-12-02')).toBe(true);
    const onHoliday = await put('hr', [rec('2026-12-02', '11:00', '15:00')]).expect(200);
    expect(onHoliday.body[0]).toMatchObject({ lateMinutes: 0, earlyMinutes: 0 });
    const { grid } = await malikaDays();
    expect(grid.days.find((d) => d.date === '2026-12-02')).toMatchObject({ kind: 'holiday', holiday: 'E2E bayram' });

    await http().delete(`/api/hr/holidays/${h.body.id}`).set(as('hr')).expect(200);
    await http().delete(`/api/hr/holidays/${h.body.id}`).set(as('hr')).expect(404);
  });

  it("vaqtlarsiz yozuv o'sha kun davomatini o'chiradi", async () => {
    const res = await put('hr', [rec('2026-12-02', null, null)]).expect(200);
    expect(res.body[0]).toMatchObject({ deleted: true });
    expect(await prisma.attendance.count({ where: { employeeId: emp('malika'), date: new Date('2026-12-02T00:00:00Z') } })).toBe(0);
  });
});
