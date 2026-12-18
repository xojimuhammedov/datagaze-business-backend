import { rm } from 'node:fs/promises';
import { join } from 'node:path';
import { INestApplication, StandardSchemaValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from './../src/app.module.js';
import { PrismaExceptionFilter } from './../src/common/prisma-exception.filter.js';
import { UPLOADS_DIR } from './../src/common/uploads.js';
import { PrismaService } from './../src/prisma/prisma.service.js';
import { ExecutionService } from './../src/sales/execution.service.js';

// Sales zanjiri 06: test pilot — FR-16…FR-20, FR-23 (ochish, holat cron'i, uzaytirish, yopish, xarajat va chek, ClickUp vazifasi).
// Test o'z tashkilotini yaratadi (mas'ul — Nilufar) va afterAll'da o'chiradi.
try {
  process.loadEnvFile();
} catch {
  /* muhitdan */
}
(BigInt.prototype as unknown as { toJSON: () => number }).toJSON = function (this: bigint) {
  return Number(this);
};

const PDF = Buffer.from('%PDF-1.4 chek');
const iso = (d: Date) => d.toISOString().slice(0, 10);
const shift = (days: number) => iso(new Date(Date.now() + days * 86_400_000));

type PilotRow = { id: string; dealId: string; state: string; expenseTotal: number; tasks: { total: number; open: number }; canEdit: boolean };

describe('Sales test pilot (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  const ids: Record<string, string> = {};
  const emp = (name: string) => ids[`${name}@datagaze.uz`];
  const as = (name: string) => ({ 'x-user-id': emp(name) });
  const http = () => request(app.getHttpServer());
  let orgId = '';
  const files: string[] = [];

  const stage = (id: string, body: Record<string, unknown>, who = 'nilufar') => http().post(`/api/sales/deals/${id}/stage`).set(as(who)).send(body);
  const detail = async (id: string, who = 'nilufar') => (await http().get(`/api/sales/deals/${id}`).set(as(who)).expect(200)).body;

  // Lid → Aloqa → Prezentatsiya → Test pilot
  async function dealInPilot(productId: string, start: string, end: string) {
    const id = (await http().post('/api/sales/deals').set(as('nilufar')).send({ orgId, productId }).expect(201)).body.id as string;
    await stage(id, { to: 'contact', activity: { type: 'call', result: 'Tanishdik' } }).expect(201);
    await stage(id, { to: 'presentation', activity: { type: 'meeting', at: '2026-12-10T11:00', participants: 'IT bo‘limi', result: 'Demo' } }).expect(201);
    await stage(id, { to: 'pilot' }).expect(400); // test ma'lumotlarisiz yo'q
    await stage(id, { to: 'pilot', pilot: { start, end, users: 25, supportId: emp('rustam') } }).expect(201);
    const pilot = (await detail(id)).pilots.at(-1) as { id: string; status: string };
    return { id, pilotId: pilot.id, status: pilot.status };
  }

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
    orgId = (await http().post('/api/sales/organizations').set(as('nilufar')).send({ name: 'E2E Pilot MChJ', sourceId: 'ls1', inn: '888000222' }).expect(201)).body.id;
  });

  afterAll(async () => {
    await prisma.deal.deleteMany({ where: { orgId } });
    await prisma.organization.deleteMany({ where: { id: orgId } });
    await prisma.auditLog.deleteMany({ where: { ref: orgId } });
    for (const f of files) await rm(join(UPLOADS_DIR, 'expenses', f), { force: true });
    await app.close();
  });

  it('rejadagi test boshlanish kunida cron bilan «Faol»ga o‘tadi; boshlanmagan testni yopib bo‘lmaydi', async () => {
    const d = await dealInPilot('sp1', shift(5), shift(20));
    expect(d.status).toBe('planned');
    const row = () => http().get('/api/sales/pilots').set(as('nilufar')).expect(200).then((r) => (r.body as PilotRow[]).find((p) => p.id === d.pilotId)!);
    expect((await row()).state).toBe('planned');
    await http().post(`/api/sales/pilots/${d.pilotId}/close`).set(as('nilufar')).send({ outcome: 'accepted', conclusion: 'x' }).expect(400);

    // Boshlanish sanasi keldi: ro'yxat darhol «Faol» ko'rsatadi, cron bazani yangilaydi
    await prisma.pilot.update({ where: { id: d.pilotId }, data: { start: new Date(`${shift(0)}T00:00:00Z`) } });
    expect((await row()).state).toBe('active');
    expect(await app.get(ExecutionService).activatePilots()).toBeGreaterThanOrEqual(1);
    expect((await prisma.pilot.findUniqueOrThrow({ where: { id: d.pilotId } })).status).toBe('active');

    // Bitta bitimda bir vaqtda bitta ochiq test
    await http().post(`/api/sales/deals/${d.id}/pilots`).set(as('nilufar')).send({ start: shift(0), end: shift(10), users: 5, supportId: emp('rustam') }).expect(400);
  });

  it("FR-19, FR-20: uzaytirish (sabab, tarix), «Olmaydi» — faqat Rad etildi; «Oladi» — Xarid yo'li", async () => {
    const d = await dealInPilot('sp2', shift(-10), shift(-1));
    expect(d.status).toBe('active');
    const ext = (body: Record<string, unknown>, who = 'nilufar') => http().post(`/api/sales/pilots/${d.pilotId}/extend`).set(as(who)).send(body);
    await ext({ to: shift(-2), reason: 'x' }).expect(400); // joriy tugashdan oldin
    await ext({ to: shift(7) }).expect(400); // sabab majburiy
    await ext({ to: shift(7), reason: 'x' }, 'otabek').expect(403);
    await ext({ to: shift(7), reason: 'x' }, 'gulnora').expect(403);
    await ext({ to: shift(7), reason: 'Mijoz qo‘shimcha modul so‘radi' }).expect(201);
    const p = (await detail(d.id)).pilots.at(-1);
    expect(p.end.slice(0, 10)).toBe(shift(7));
    expect(p.extensions).toHaveLength(1);
    expect(p.extensions[0]).toMatchObject({ from: `${shift(-1)}T00:00:00.000Z`, reason: 'Mijoz qo‘shimcha modul so‘radi', by: { fullName: expect.any(String) } });

    const close = (body: Record<string, unknown>) => http().post(`/api/sales/pilots/${d.pilotId}/close`).set(as('nilufar')).send(body);
    await close({ outcome: 'rejected' }).expect(400); // xulosa majburiy
    await close({ outcome: 'rejected', conclusion: 'Integratsiya talablariga mos kelmadi' }).expect(201);
    await close({ outcome: 'accepted', conclusion: 'x' }).expect(400); // allaqachon yopilgan
    await ext({ to: shift(9), reason: 'x' }).expect(400);
    expect((await stage(d.id, { to: 'purchase', purchaseMethod: 'direct' }).expect(400)).body.message).toContain('Olmaydi');
    await stage(d.id, { to: 'lost', reasonId: 'lr1', comment: 'Test natijasi salbiy', recontactDate: '2027-06-01' }).expect(201);

    const ok = await dealInPilot('sp3', shift(-3), shift(10));
    await stage(ok.id, { to: 'purchase', purchaseMethod: 'direct' }).expect(400); // test yopilmagan
    await http().post(`/api/sales/pilots/${ok.pilotId}/close`).set(as('nilufar')).send({ outcome: 'accepted', conclusion: 'Hammasi ishladi' }).expect(201);
    await stage(ok.id, { to: 'purchase', purchaseMethod: 'direct' }).expect(201);
    await http().post(`/api/sales/pilots/${ok.pilotId}/extend`).set(as('nilufar')).send({ to: shift(20), reason: 'x' }).expect(400);
  });

  it('FR-17, FR-23: xarajat — pilot shu bitimniki, toifa bor; chek faqat yuklash orqali, ko‘rish Sales darajasi bilan', async () => {
    const a = await dealInPilot('sp4', shift(-2), shift(12));
    const b = await dealInPilot('sp5', shift(-2), shift(12));
    const add = (body: Record<string, unknown>, who = 'nilufar') => http().post(`/api/sales/deals/${a.id}/expenses`).set(as(who)).send(body);
    const base = { categoryId: 'ec1', amount: 1_500_000, at: shift(0), pilotId: a.pilotId };
    await add({ ...base, pilotId: b.pilotId }).expect(400); // boshqa bitimning testi
    await add({ ...base, categoryId: 'yoq' }).expect(400);
    await add(base, 'otabek').expect(403);
    const x = (await add({ ...base, comment: 'Server ijarasi', file: '/uploads/events/soxta.pdf' }).expect(201)).body;
    expect(x.file).toBeNull(); // yo'l mijozdan qabul qilinmaydi

    const upload = (who: string, body = PDF, name = 'chek.pdf', type = 'application/pdf') =>
      http().post(`/api/sales/expenses/${x.id}/file`).set(as(who)).attach('file', body, { filename: name, contentType: type });
    await upload('otabek').expect(403);
    await upload('nilufar', Buffer.from('x'), 'a.txt', 'text/plain').expect(400);
    const up = (await upload('nilufar').expect(201)).body;
    expect(up).toMatchObject({ fileName: 'chek.pdf', file: expect.stringMatching(/^\/uploads\/expenses\//) });
    const name = (up.file as string).split('/').pop()!;
    files.push(name);
    await http().get(`/api/files/expenses/${name}`).set(as('nilufar')).expect(200);
    await http().get(`/api/files/expenses/${name}`).set(as('gulnora')).expect(200); // Finance
    await http().get(`/api/files/expenses/${name}`).set(as('sardor')).expect(403); // Sales darajasi yo'q

    const dl = await detail(a.id);
    expect(dl.cost).toBe(1_500_000);
    expect(dl.expenses[0]).toMatchObject({ comment: 'Server ijarasi', fileName: 'chek.pdf', category: { name: expect.any(String) } });
    const row = ((await http().get('/api/sales/pilots').set(as('gulnora')).expect(200)).body as PilotRow[]).find((p) => p.id === a.pilotId)!;
    expect(row).toMatchObject({ expenseTotal: 1_500_000, canEdit: false });
  });

  it('FR-18 (spec Q9): ClickUp vazifasi CRM ichida — nom [Tashkilot] [Mahsulot], holat qo‘lda', async () => {
    const d = await dealInPilot('sp6', shift(-1), shift(14));
    await http().post(`/api/sales/pilots/${d.pilotId}/clickup`).set(as('nilufar')).send({ title: '' }).expect(400);
    const t = (await http().post(`/api/sales/pilots/${d.pilotId}/clickup`).set(as('nilufar')).send({ title: 'Agent o‘rnatilmadi', description: 'Win 7 da xato' }).expect(201)).body;
    expect(t).toMatchObject({ title: expect.stringMatching(/^\[E2E Pilot MChJ\] \[.+\] Agent o‘rnatilmadi$/), description: 'Win 7 da xato', status: 'open' });

    const set = (status: string, who = 'nilufar') => http().patch(`/api/sales/clickup-tasks/${t.id}`).set(as(who)).send({ status });
    await set('in_progress', 'otabek').expect(403);
    await set('done').expect(400);
    await set('in_progress').expect(200);
    await set('in_progress').expect(400);
    await set('closed').expect(200);
    const rows = (await http().get('/api/sales/pilots').set(as('nilufar')).expect(200)).body as PilotRow[];
    expect(rows.find((p) => p.id === d.pilotId)!.tasks).toEqual({ total: 1, open: 0 });
    const audit = await prisma.auditLog.findMany({ where: { dealId: d.id, entity: 'clickup' }, orderBy: { at: 'asc' } });
    expect(audit.map((x) => x.action).at(-1)).toBe('ClickUp vazifa holati: Jarayonda → Yopildi');
  });
});
