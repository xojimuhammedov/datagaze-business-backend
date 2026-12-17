import { randomUUID } from 'node:crypto';
import { mkdir, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { INestApplication, StandardSchemaValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from './../src/app.module.js';
import { UPLOADS_DIR } from './../src/common/uploads.js';
import { PrismaExceptionFilter } from './../src/common/prisma-exception.filter.js';
import { PrismaService } from './../src/prisma/prisma.service.js';

// HR sahifasiz rol (seed: "Sales xodimi" — Nilufar, Otabek): HR API yopiq (HrAccessGuard), hodisa va hisobotlarda faqat o'ziniki.
// Bo'limlar, xodimlarning qisqa ro'yxati, tasdiqlar, ish vaqti va bayramlar — layout va hodisa sanalari uchun ochiq
try {
  process.loadEnvFile();
} catch {
  /* muhitdan */
}

// Pul summalari BigInt — main.ts dagidek (test ilovasi main.ts ni ishga tushirmaydi)
(BigInt.prototype as unknown as { toJSON: () => number }).toJSON = function (this: bigint) {
  return Number(this);
};

type Row = { employeeId: string; createdById?: string | null; event?: { createdById: string | null } | null };

describe('HR sahifasi ruxsati (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  const ids: Record<string, string> = {};
  const as = (name: string) => ({ 'x-user-id': ids[`${name}@datagaze.uz`] });
  const http = () => request(app.getHttpServer());
  const pdf = `${randomUUID()}.pdf`;
  let eventId = '';
  let otabekRole = '';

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

    // Malika (Dasturlash) kasallik varaqasi — fayli bilan
    const event = await prisma.event.create({ data: { employeeId: ids['malika@datagaze.uz'], type: 'sick', start: new Date('2026-12-01'), end: new Date('2026-12-02'), days: 2, status: 'submitted', createdById: ids['malika@datagaze.uz'] } });
    eventId = event.id;
    await mkdir(join(UPLOADS_DIR, 'events'), { recursive: true });
    await writeFile(join(UPLOADS_DIR, 'events', pdf), '%PDF-1.4 e2e');
    await prisma.eventFile.create({ data: { eventId, name: 'kasallik varaqasi.pdf', url: `/uploads/events/${pdf}`, size: 12, uploadedById: ids['malika@datagaze.uz'] } });
    otabekRole = (await prisma.employee.findUniqueOrThrow({ where: { id: ids['otabek@datagaze.uz'] } })).roleId ?? '';
  });

  afterAll(async () => {
    await prisma.event.delete({ where: { id: eventId } });
    await prisma.employee.update({ where: { id: ids['otabek@datagaze.uz'] }, data: { roleId: otabekRole || null } });
    await prisma.role.deleteMany({ where: { id: 'e2e_sales_admin' } });
    await unlink(join(UPLOADS_DIR, 'events', pdf)).catch(() => undefined);
    await app.close();
  });

  it("Sales xodimi HR ro'yxatlarini ololmaydi — 403", async () => {
    const closed = [
      'employees',
      `employees/${ids['malika@datagaze.uz']}`,
      'candidates',
      'vacancies',
      'inbox',
      'orders',
      'signals',
      'checklists',
      'timesheets',
      'dashboard',
      'dictionaries',
      'ai-log',
      'event-types',
      'reject-reasons',
      'positions',
      'attendance?month=2026-12',
      'interviews?from=2026-12-01&to=2026-12-31',
    ];
    for (const path of closed) {
      const r = await http().get(`/api/hr/${path}`).set(as('nilufar'));
      expect([path, r.status]).toEqual([path, 403]);
    }
  });

  it('layout va hodisa sanalari uchun ochiq endpointlar — 200', async () => {
    for (const path of ['employees/brief', 'departments', 'approvals', 'settings/work-time', 'holidays?year=2026']) {
      const r = await http().get(`/api/hr/${path}`).set(as('nilufar'));
      expect([path, r.status]).toEqual([path, 200]);
    }
  });

  it("hodisa va hisobotlar: faqat o'ziniki; begona kasallik varaqasi va fayli — 403", async () => {
    const me = ids['nilufar@datagaze.uz'];
    const events = (await http().get('/api/hr/events').set(as('nilufar')).expect(200)).body as Row[];
    expect(events.every((e) => e.employeeId === me || e.createdById === me)).toBe(true);
    const reports = (await http().get('/api/hr/reports').set(as('nilufar')).expect(200)).body as Row[];
    expect(reports.every((r) => r.employeeId === me || r.event?.createdById === me)).toBe(true);

    await http().get(`/api/hr/events/${eventId}`).set(as('nilufar')).expect(403);
    await http().get(`/api/files/events/${pdf}`).set(as('nilufar')).expect(403);
    await http().get(`/api/files/events/${pdf}`).set(as('otabek')).expect(403);
    await http().get(`/api/files/events/${pdf}`).set(as('sardor')).expect(200); // Dasturlash boshlig'i
  });

  it("o'z arizasi: HR sahifasiz rol ham o'ziga hodisa yaratadi, boshqaga — yo'q", async () => {
    const body = (employeeId: string) => ({ employeeId, type: 'day_off', start: '2027-03-10', end: '2027-03-10', draft: true });
    const own = await http().post('/api/hr/events').set(as('nilufar')).send(body(ids['nilufar@datagaze.uz'])).expect(201);
    await http().post('/api/hr/events').set(as('nilufar')).send(body(ids['malika@datagaze.uz'])).expect(403);
    await prisma.event.delete({ where: { id: (own.body as { id: string }).id } });
  });

  it("HR roli o'zgarmaydi: HR xodimi hammasini ko'radi", async () => {
    await http().get('/api/hr/employees').set(as('hr')).expect(200);
    await http().get('/api/hr/candidates').set(as('hr')).expect(200);
    const events = (await http().get('/api/hr/events').set(as('hr')).expect(200)).body as { id: string }[];
    expect(events.some((e) => e.id === eventId)).toBe(true);
    await http().get(`/api/files/events/${pdf}`).set(as('hr')).expect(200);
  });

  it("Sales admin (HR sahifasiz) — xodimlar ro'yxati ochiq (Sales admin \"Foydalanuvchilar\" tabi), boshqasi yopiq", async () => {
    await prisma.role.create({ data: { id: 'e2e_sales_admin', name: 'E2E Sales admin', description: '', isActive: true, scope: 'all', sales: 'admin', pages: [], can: {} } });
    await prisma.employee.update({ where: { id: ids['otabek@datagaze.uz'] }, data: { roleId: 'e2e_sales_admin' } });
    await http().get('/api/hr/employees').set(as('otabek')).expect(200);
    await http().get('/api/hr/candidates').set(as('otabek')).expect(403);
  });
});
