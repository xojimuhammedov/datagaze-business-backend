import { INestApplication, StandardSchemaValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { unlink } from 'node:fs/promises';
import { join } from 'node:path';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from './../src/app.module.js';
import { addDays, today, ymd } from './../src/common/dates.js';
import { PrismaExceptionFilter } from './../src/common/prisma-exception.filter.js';
import { EventsService } from './../src/hr/events.service.js';
import { UPLOADS_DIR } from './../src/hr/staff.service.js';
import { PrismaService } from './../src/prisma/prisma.service.js';

// HR zanjiri 05: hodisa hisoboti — trening imzodan "Yakunlandi" gacha (spec Q23).
// Talab: `npm run db:up` va seed qilingan baza
try {
  process.loadEnvFile();
} catch {
  /* muhitdan */
}
(BigInt.prototype as unknown as { toJSON: () => number }).toJSON = function (this: bigint) {
  return Number(this);
};

const PDF = Buffer.from('%PDF-1.4\n%test\n');

describe('Hodisa hisoboti (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  const ids: Record<string, string> = {};
  const emp = (name: string) => ids[`${name}@datagaze.uz`];
  const as = (name: string) => ({ 'x-user-id': emp(name) });
  const day = (n: number) => ymd(addDays(today(), n));
  const http = () => request(app.getHttpServer());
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
  });

  afterAll(async () => {
    if (eventId) {
      const files = await prisma.reportFile.findMany({ where: { report: { eventId } } });
      for (const f of files) if (f.url) await unlink(join(UPLOADS_DIR, f.url.slice('/uploads/'.length))).catch(() => undefined);
      await prisma.report.deleteMany({ where: { eventId } });
      await prisma.order.deleteMany({ where: { eventId } });
      await prisma.event.delete({ where: { id: eventId } });
    }
    await app.close();
  });

  it('trening: imzo → faol → muddat o\'tadi → topshirish → qaytarish → qayta topshirish → qabul → Yakunlandi', async () => {
    const c = await http()
      .post('/api/hr/events')
      .set(as('otabek'))
      .send({ employeeId: emp('otabek'), type: 'training', start: day(10), end: day(11), title: 'E2E kurs', place: 'Toshkent' })
      .expect(201);
    eventId = c.body.id;
    await http().post(`/api/hr/events/${eventId}/approve`).set(as('dilshod')).expect(201);
    const l2 = await http().post(`/api/hr/events/${eventId}/approve`).set(as('aziz')).expect(201);
    await http().post(`/api/hr/orders/${l2.body.order.id}/sign`).set(as('aziz')).expect(201);

    // Hodisa tugadi, hisobot muddati o'tdi — cron report_due qiladi
    await prisma.event.update({ where: { id: eventId }, data: { start: addDays(today(), -12), end: addDays(today(), -10) } });
    await prisma.report.updateMany({ where: { eventId }, data: { due: addDays(today(), -1) } });
    await app.get(EventsService).refreshStatuses();
    const ev = await http().get(`/api/hr/events/${eventId}`).set(as('otabek')).expect(200);
    expect(ev.body.status).toBe('report_due');
    const r = ev.body.reports[0];
    expect(r).toMatchObject({ status: 'due', canSubmit: true, canReview: false, files: [] });

    // Boshqa xodim topshira olmaydi, fayl ham yuklay olmaydi
    await http().post(`/api/hr/reports/${r.id}/submit`).set(as('nilufar')).send({ text: 'x' }).expect(403);
    await http().post(`/api/hr/reports/${r.id}/files`).set(as('nilufar')).attach('file', PDF, { filename: 'a.pdf', contentType: 'application/pdf' }).expect(403);

    // Egasi: fayl yuklaydi, o'chiradi, yana yuklaydi; noto'g'ri tur — 400
    await http().post(`/api/hr/reports/${r.id}/files`).set(as('otabek')).attach('file', Buffer.from('x'), { filename: 'a.txt', contentType: 'text/plain' }).expect(400);
    const f1 = await http().post(`/api/hr/reports/${r.id}/files`).set(as('otabek')).attach('file', PDF, { filename: 'sertifikat.pdf', contentType: 'application/pdf' }).expect(201);
    expect(f1.body).toMatchObject({ name: 'sertifikat.pdf', uploadedBy: { id: emp('otabek') } });
    await http().delete(`/api/hr/reports/${r.id}/files/${f1.body.id}`).set(as('otabek')).expect(200);
    await http().post(`/api/hr/reports/${r.id}/files`).set(as('otabek')).attach('file', PDF, { filename: 'sertifikat.pdf', contentType: 'application/pdf' }).expect(201);

    const s1 = await http().post(`/api/hr/reports/${r.id}/submit`).set(as('otabek')).send({ text: "Kurs o'tildi" }).expect(201);
    expect(s1.body).toMatchObject({ status: 'submitted', canSubmit: false, files: [{ name: 'sertifikat.pdf' }] });
    await http().post(`/api/hr/reports/${r.id}/files`).set(as('otabek')).attach('file', PDF, { filename: 'b.pdf', contentType: 'application/pdf' }).expect(403);

    // Ko'rib chiqish: egasi, boshqa bo'lim boshlig'i — 403; o'z bo'limi boshlig'i qaytaradi
    await http().post(`/api/hr/reports/${r.id}/accept`).set(as('otabek')).expect(403);
    await http().post(`/api/hr/reports/${r.id}/accept`).set(as('bekzod')).expect(403);
    const list = await http().get('/api/hr/reports').set(as('dilshod')).expect(200);
    expect((list.body as { id: string; canReview: boolean }[]).find((x) => x.id === r.id)?.canReview).toBe(true);
    const ret = await http().post(`/api/hr/reports/${r.id}/return`).set(as('dilshod')).expect(201);
    expect(ret.body).toMatchObject({ status: 'returned', canReview: false });

    // Qaytarilgani qayta topshiriladi va qabul qilinadi → hodisa yakunlanadi
    await http().post(`/api/hr/reports/${r.id}/submit`).set(as('otabek')).send({ text: "Kurs o'tildi, sertifikat ilova" }).expect(201);
    const acc = await http().post(`/api/hr/reports/${r.id}/accept`).set(as('dilshod')).expect(201);
    expect(acc.body.status).toBe('accepted');
    const done = await http().get(`/api/hr/events/${eventId}`).set(as('dilshod')).expect(200);
    expect(done.body.status).toBe('closed');
  });
});
