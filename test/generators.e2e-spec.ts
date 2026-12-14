import { INestApplication, StandardSchemaValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from './../src/app.module.js';
import { today } from './../src/common/dates.js';
import { PrismaExceptionFilter } from './../src/common/prisma-exception.filter.js';
import { generateSignals } from './../src/hr/generators.js';
import { PrismaService } from './../src/prisma/prisma.service.js';

// HR zanjiri 09: signal va tabel generatorlari (spec Q15, Q16, Q30).
// Talab: `npm run db:up` va seed qilingan baza. Seed davomati noyabrda — test 2026-12 kunlaridan foydalanadi.
try {
  process.loadEnvFile();
} catch {
  /* muhitdan */
}

interface SheetRow {
  employeeId: string;
  workDays: number;
  worked: number;
  absent: number;
  vacation: number;
  diff: string | null;
}

describe('Signal va tabel generatorlari (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  const ids: Record<string, string> = {};
  const emp = (name: string) => ids[`${name}@datagaze.uz`];
  const as = (name: string) => ({ 'x-user-id': emp(name) });
  const http = () => request(app.getHttpServer());
  const d = (s: string) => new Date(`${s}T00:00:00Z`);
  let signalsBefore: string[] = [];
  const malikaSignals = () => prisma.signal.findMany({ where: { employeeId: emp('malika'), date: { gte: d('2026-12-01'), lte: d('2026-12-02') } }, orderBy: { date: 'asc' } });
  const malikaRow = (rows: SheetRow[]) => rows.find((r) => r.employeeId === emp('malika'))!;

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
    signalsBefore = (await prisma.signal.findMany({ select: { id: true } })).map((s) => s.id);
    await prisma.attendance.create({ data: { employeeId: emp('malika'), date: d('2026-12-02'), checkIn: '09:25', checkOut: '18:00', lateMinutes: 25 } });
    await prisma.holiday.create({ data: { date: d('2026-12-31'), name: 'E2E bayram' } });
  });

  afterAll(async () => {
    await prisma.signal.deleteMany({ where: { id: { notIn: signalsBefore } } });
    await prisma.timesheet.deleteMany({ where: { month: '2026-12' } });
    await prisma.attendance.deleteMany({ where: { employeeId: emp('malika'), date: { gte: d('2026-12-01'), lt: d('2027-01-01') } } });
    await prisma.holiday.deleteMany({ where: { name: { startsWith: 'E2E' } } });
    await app.close();
  });

  it('kelmagan kun — sababsiz kelmaslik, kechikkan kun — kechikish; qayta ishga tushirish takrorlamaydi', async () => {
    const first = await generateSignals(prisma, today(), ['2026-12-01', '2026-12-02']);
    expect(first).toBeGreaterThan(0);
    const s = await malikaSignals();
    expect(s.map((x) => x.kind)).toEqual(['absent_no_order', 'late']);
    expect(s[1].text).toContain('25 daqiqa kechikdi');

    expect(await generateSignals(prisma, today(), ['2026-12-01', '2026-12-02'])).toBe(0);
    expect(await malikaSignals()).toHaveLength(2);
  });

  it('yopilgan signal qayta yaratilmaydi; ochiq signallar ro\'yxatida ko\'rinadi', async () => {
    const [absent] = await malikaSignals();
    const open = await http().get('/api/hr/signals').query({ open: true }).set(as('hr')).expect(200);
    expect((open.body as { id: string }[]).some((x) => x.id === absent.id)).toBe(true);
    await http().post(`/api/hr/signals/${absent.id}/close`).set(as('hr')).send({ note: 'Otgul og\'zaki kelishilgan' }).expect(201);
    expect(await generateSignals(prisma, today(), ['2026-12-01'])).toBe(0);
    expect((await malikaSignals()).find((x) => x.id === absent.id)?.closedAt).not.toBeNull();
  });

  it('kelajakdagi kun uchun signal yaratilmaydi', async () => {
    const before = await prisma.signal.count();
    await generateSignals(prisma, new Date('2026-12-01T00:00:00Z'), ['2026-12-02', '2026-12-03']);
    expect(await prisma.signal.count()).toBe(before);
  });

  it("tabel tuzish: timesheet prepare | all; workDays bayram kunlarini hisobga oladi", async () => {
    await http().post('/api/hr/timesheets/2026-12').set(as('bekzod')).expect(403);
    await http().post('/api/hr/timesheets/2026-12').set(as('aziz')).expect(403);
    const res = await http().post('/api/hr/timesheets/2026-12').set(as('hr')).expect(201);
    expect(res.body.status).toBe('draft');
    const row = malikaRow(res.body.rows);
    // 2026-12: 23 ish kuni, 31-dekabr bayram → 22
    expect(row.workDays).toBe(22);
    expect(row.worked).toBe(1);
    expect(row.diff).toContain('Sababsiz kelmagan: 01.12');
    expect(row.diff).toContain('1 ta kechikish (jami 25 daq.)');
    const working = await prisma.employee.count({ where: { status: { notIn: ['dismissed', 'pending_hire', 'hire_cancelled'] } } });
    expect(res.body.rows.length).toBeGreaterThanOrEqual(working);
  });

  it("dashboard: oylik fond faqat maosh ruxsati bilan; kechikkan hisobotlar va bugungi hodisalar", async () => {
    const ceo = await http().get('/api/hr/dashboard').set(as('aziz')).expect(200);
    expect(typeof ceo.body.salaryFund).toBe('number');
    expect(ceo.body.salaryFund).toBeGreaterThan(0);
    expect(typeof ceo.body.overdueReports).toBe('number');
    expect(typeof ceo.body.topCandidates).toBe('number');
    expect(ceo.body.absentByType).toBeTypeOf('object');
    const hr = await http().get('/api/hr/dashboard').set(as('hr')).expect(200);
    expect(hr.body.salaryFund).toBeNull();
  });

  it('qoralamada qayta hisoblash; yopilgan va tasdiqlangan tabel — 409; kelajak oyi — 400', async () => {
    await prisma.attendance.create({ data: { employeeId: emp('malika'), date: d('2026-12-01'), checkIn: '09:00', checkOut: '18:00' } });
    const again = await http().post('/api/hr/timesheets/2026-12').set(as('hr')).expect(201);
    expect(malikaRow(again.body.rows)).toMatchObject({ worked: 2 });
    expect(await prisma.timesheetRow.count({ where: { timesheet: { month: '2026-12' } } })).toBe(again.body.rows.length);

    await http().post('/api/hr/timesheets/2026-12/status').set(as('hr')).send({ status: 'closed' }).expect(201);
    await http().post('/api/hr/timesheets/2026-12').set(as('hr')).expect(409);
    await http().post('/api/hr/timesheets/2026-10').set(as('hr')).expect(409);
    await http().post('/api/hr/timesheets/2099-01').set(as('hr')).expect(400);
  });
});
