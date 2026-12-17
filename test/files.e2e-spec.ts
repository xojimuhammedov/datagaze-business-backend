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

// Sales zanjiri 02: yuklangan fayllar faqat GET /api/files orqali, ruxsat bilan (statik /uploads main.ts da olib tashlandi).
// Test o'z fayllarini yaratadi va afterAll'da o'chiradi
try {
  process.loadEnvFile();
} catch {
  /* muhitdan */
}

describe('Fayllar (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  const ids: Record<string, string> = {};
  const as = (name: string) => ({ 'x-user-id': ids[`${name}@datagaze.uz`] });
  const http = () => request(app.getHttpServer());
  const pdf = `${randomUUID()}.pdf`;
  const photo = `${randomUUID()}.png`;
  let fileId = '';
  let photoOwner = '';
  let oldPhoto: string | null = null;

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

    // Malika (Dasturlash) hodisasiga fayl; Rustam rasmi
    const event = await prisma.event.create({ data: { employeeId: ids['malika@datagaze.uz'], type: 'sick', start: new Date('2026-12-01'), end: new Date('2026-12-02'), days: 2, status: 'submitted', createdById: ids['malika@datagaze.uz'] } });
    await mkdir(join(UPLOADS_DIR, 'events'), { recursive: true });
    await mkdir(join(UPLOADS_DIR, 'employees'), { recursive: true });
    await writeFile(join(UPLOADS_DIR, 'events', pdf), '%PDF-1.4 e2e');
    await writeFile(join(UPLOADS_DIR, 'employees', photo), 'png');
    fileId = (await prisma.eventFile.create({ data: { eventId: event.id, name: 'kasallik varaqasi.pdf', url: `/uploads/events/${pdf}`, size: 12, uploadedById: ids['malika@datagaze.uz'] } })).id;
    photoOwner = ids['rustam@datagaze.uz'];
    oldPhoto = (await prisma.employee.findUniqueOrThrow({ where: { id: photoOwner } })).photoUrl;
    await prisma.employee.update({ where: { id: photoOwner }, data: { photoUrl: `/uploads/employees/${photo}` } });
  });

  afterAll(async () => {
    const f = await prisma.eventFile.findUnique({ where: { id: fileId } });
    if (f) await prisma.event.delete({ where: { id: f.eventId } });
    await prisma.employee.update({ where: { id: photoOwner }, data: { photoUrl: oldPhoto } });
    await unlink(join(UPLOADS_DIR, 'events', pdf)).catch(() => undefined);
    await unlink(join(UPLOADS_DIR, 'employees', photo)).catch(() => undefined);
    await app.close();
  });

  it("hodisa fayli: egasi va o'z bo'lim boshlig'i ochadi, boshqa bo'lim boshlig'i — 403", async () => {
    const url = `/api/files/events/${pdf}`;
    const r = await http().get(url).set(as('malika')).expect(200);
    expect(r.headers['content-type']).toContain('application/pdf');
    expect(r.headers['content-disposition']).toContain(encodeURIComponent('kasallik varaqasi.pdf'));
    expect(r.headers['x-content-type-options']).toBe('nosniff');
    await http().get(url).set(as('sardor')).expect(200); // Dasturlash boshlig'i
    await http().get(url).set(as('bekzod')).expect(403); // Texnik yordam boshlig'i
    await http().get(url).expect(400); // actorsiz (dev rejimida ham)
  });

  it('xodim rasmi — har qanday kirgan xodimga; noma\'lum yoki noto\'g\'ri nom — 404 / 400', async () => {
    await http().get(`/api/files/employees/${photo}`).set(as('bekzod')).expect(200);
    await http().get(`/api/files/events/${randomUUID()}.pdf`).set(as('malika')).expect(404);
    await http().get('/api/files/events/..%2F..%2F.env').set(as('malika')).expect(400);
    await http().get('/api/files/secret/x.pdf').set(as('malika')).expect(400);
  });
});
