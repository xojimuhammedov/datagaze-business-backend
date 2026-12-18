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

// Sales zanjiri 07: tender, shartnoma, to'lov rejasi va Finance tasdig'i — FR-21…FR-26.
// Test o'z tashkilotini yaratadi (mas'ul — Nilufar) va afterAll'da o'chiradi.
try {
  process.loadEnvFile();
} catch {
  /* muhitdan */
}
(BigInt.prototype as unknown as { toJSON: () => number }).toJSON = function (this: bigint) {
  return Number(this);
};

const PDF = Buffer.from('%PDF-1.4 shartnoma');
const iso = (d: Date) => d.toISOString().slice(0, 10);
const shift = (days: number) => iso(new Date(Date.now() + days * 86_400_000));

type Payment = { id: string; type: string; percent: number; amount: number; due: string; status: string; paidAmount: number | null; confirmedBy: { fullName: string } | null };
type Contract = { id: string; number: string; file: string | null; fileName: string | null; payments: Payment[] };

describe('Sales tender, shartnoma va to‘lovlar (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  const ids: Record<string, string> = {};
  const emp = (name: string) => ids[`${name}@datagaze.uz`];
  const as = (name: string) => ({ 'x-user-id': emp(name) });
  const http = () => request(app.getHttpServer());
  let orgId = '';
  const files: string[] = [];
  const num = (s: string) => `E2E-07-${s}-${Date.now()}`;

  const stage = (id: string, body: Record<string, unknown>, who = 'nilufar') => http().post(`/api/sales/deals/${id}/stage`).set(as(who)).send(body);
  const detail = async (id: string, who = 'nilufar') => (await http().get(`/api/sales/deals/${id}`).set(as(who)).expect(200)).body;

  // Lid → Aloqa → Prezentatsiya → Xarid yo'li (usul bilan)
  async function dealInPurchase(productId: string, method: 'direct' | 'tender') {
    const id = (await http().post('/api/sales/deals').set(as('nilufar')).send({ orgId, productId, expectedAmount: 100_000_000 }).expect(201)).body.id as string;
    await stage(id, { to: 'contact', activity: { type: 'call', result: 'Tanishdik' } }).expect(201);
    await stage(id, { to: 'presentation', activity: { type: 'meeting', at: '2026-12-10T11:00', participants: 'IT', result: 'Demo' } }).expect(201);
    await stage(id, { to: 'purchase', purchaseMethod: method }).expect(201);
    return id;
  }
  const contractBody = (number: string) => ({ number, signedAt: shift(-1), amount: 100_000_000, start: shift(-1), end: shift(363) });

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
    orgId = (await http().post('/api/sales/organizations').set(as('nilufar')).send({ name: 'E2E Shartnoma MChJ', sourceId: 'ls1', inn: '888000333' }).expect(201)).body.id;
  });

  afterAll(async () => {
    await prisma.deal.deleteMany({ where: { orgId } });
    await prisma.organization.deleteMany({ where: { id: orgId } });
    await prisma.auditLog.deleteMany({ where: { ref: orgId } });
    for (const f of files) await rm(join(UPLOADS_DIR, 'contracts', f), { force: true });
    await app.close();
  });

  it("TZ qabul mezoni: 100 mln → 30/70; Sales «keldi», Finance tasdiqlaydi, bitim «Faol mijoz»; tushum faqat tasdiqlangani", async () => {
    const id = await dealInPurchase('sp1', 'direct');
    const number = num('A');
    await stage(id, { to: 'contract', contract: { ...contractBody(number), end: shift(-5) } }).expect(400); // tugash boshlanishdan oldin
    await stage(id, { to: 'contract', contract: { ...contractBody(number), file: '/uploads/events/soxta.pdf' } }).expect(201);
    let d = await detail(id);
    const c = d.contracts[0] as Contract;
    expect(c.file).toBeNull(); // yo'l mijozdan qabul qilinmaydi
    expect(c.payments.map((p) => [p.type, p.percent, p.amount])).toEqual([['advance', 30, 30_000_000], ['balance', 70, 70_000_000]]);
    const [adv, bal] = c.payments;

    // Shartnoma raqami unikal — aniq xabar bilan
    const other = await dealInPurchase('sp2', 'direct');
    const dup = await stage(other, { to: 'contract', contract: contractBody(number) }).expect(409);
    expect(dup.body.message).toContain('E2E Shartnoma MChJ');
    // Qo'shimcha shartnoma «orqa eshik»i yopiq
    await http().post(`/api/sales/deals/${id}/contracts`).set(as('nilufar')).send(contractBody(num('X'))).expect(400);

    const mark = (pid: string, who: string, body: Record<string, unknown> = { paidAmount: 30_000_000, paidAt: shift(0) }) => http().post(`/api/sales/payments/${pid}/received`).set(as(who)).send(body);
    const confirm = (pid: string, who: string) => http().post(`/api/sales/payments/${pid}/confirm`).set(as(who));
    await mark(adv.id, 'otabek').expect(403); // boshqa Sales xodimi
    await mark(adv.id, 'gulnora').expect(403); // Finance faqat tasdiqlaydi
    await mark(adv.id, 'nilufar', { paidAmount: 30_000_000, paidAt: shift(2) }).expect(400); // kelajak sana
    await confirm(adv.id, 'gulnora').expect(400); // hali belgilanmagan
    await mark(adv.id, 'nilufar').expect(201);
    await mark(adv.id, 'nilufar').expect(400); // ikkinchi marta
    expect((await detail(id)).revenue).toBe(0); // FR-26: tasdiqlanmagan tushumga kirmaydi

    await confirm(adv.id, 'nilufar').expect(403); // Sales xodimi tasdiqlamaydi
    const ok = (await confirm(adv.id, 'gulnora').expect(201)).body;
    expect(ok.activated).toBe(true);
    await confirm(adv.id, 'gulnora').expect(400);
    d = await detail(id);
    expect(d).toMatchObject({ stage: 'active', status: 'won', revenue: 30_000_000 });
    expect(d.contracts[0].payments[0]).toMatchObject({ status: 'paid', confirmedBy: { fullName: expect.any(String) } });
    expect(d.history.at(-1)).toMatchObject({ from: 'contract', to: 'active', byId: null });

    // FR-25: muddat — faqat rejadagi to'lov, faqat bitim egasi
    const due = (pid: string, who: string, day: string) => http().patch(`/api/sales/payments/${pid}`).set(as(who)).send({ due: day });
    await due(bal.id, 'gulnora', shift(90)).expect(403);
    await due(bal.id, 'otabek', shift(90)).expect(403);
    await due(bal.id, 'nilufar', shift(90)).expect(200);
    await due(bal.id, 'nilufar', shift(90)).expect(400); // o'zgarmadi
    await due(adv.id, 'nilufar', shift(90)).expect(400); // to'langan
    const log = await prisma.auditLog.findFirst({ where: { ref: bal.id }, orderBy: { at: 'desc' } });
    expect(log?.action).toContain(`→ ${shift(90)}`);
  });

  it('FR-24: shartnoma fayli faqat yuklash orqali; ko‘rish Sales darajasi bilan (Finance ham)', async () => {
    const id = await dealInPurchase('sp3', 'direct');
    await stage(id, { to: 'contract', contract: contractBody(num('F')) }).expect(201);
    const c = (await detail(id)).contracts[0] as Contract;
    const upload = (who: string, body = PDF, name = 'shartnoma.pdf', type = 'application/pdf') =>
      http().post(`/api/sales/contracts/${c.id}/file`).set(as(who)).attach('file', body, { filename: name, contentType: type });
    await upload('otabek').expect(403);
    await upload('gulnora').expect(403);
    await upload('nilufar', Buffer.from('x'), 'a.txt', 'text/plain').expect(400);
    const up = (await upload('nilufar').expect(201)).body;
    expect(up).toMatchObject({ fileName: 'shartnoma.pdf', file: expect.stringMatching(/^\/uploads\/contracts\//) });
    const name = (up.file as string).split('/').pop()!;
    files.push(name);
    await http().get(`/api/files/contracts/${name}`).set(as('nilufar')).expect(200);
    await http().get(`/api/files/contracts/${name}`).set(as('gulnora')).expect(200);
    await http().get(`/api/files/contracts/${name}`).set(as('sardor')).expect(403);
    await http().get(`/api/files/expenses/${name}`).set(as('nilufar')).expect(404); // boshqa tur bilan ochilmaydi
  });

  it('FR-21, FR-22: tender ma‘lumotlari audit bilan; orqaga qaytish sabab bilan tarixda; faqat Tender bosqichida', async () => {
    const id = await dealInPurchase('sp4', 'tender');
    await stage(id, { to: 'tender', tender: { platform: 'xarid.uzex.uz', lot: 'L-100', stageId: 'ts1', deadline: shift(20) } }).expect(201);
    const t = (await detail(id)).tender as { id: string };
    const patch = (body: Record<string, unknown>, who = 'nilufar') => http().patch(`/api/sales/tenders/${t.id}`).set(as(who)).send(body);
    await patch({ lot: 'L-101' }, 'otabek').expect(403);
    await patch({ lot: 'L-101', amount: 95_000_000 }).expect(200);
    const log = await prisma.auditLog.findFirst({ where: { ref: t.id, action: { startsWith: "Tender o'zgartirildi" } } });
    expect(log?.action).toContain('Lot: L-100 → L-101');

    const move = (body: Record<string, unknown>) => http().post(`/api/sales/tenders/${t.id}/stage`).set(as('nilufar')).send(body);
    await move({ toStageId: 'ts3' }).expect(201);
    await move({ toStageId: 'ts2' }).expect(400); // sababsiz orqaga yo'q
    await move({ toStageId: 'ts2', reason: 'Hujjatlar qayta talab qilindi' }).expect(201);
    const tender = (await detail(id)).tender as { amount: number; lot: string; history: { rollback: boolean; reason: string | null; by: { fullName: string } }[] };
    expect(tender).toMatchObject({ lot: 'L-101', amount: 95_000_000 });
    expect(tender.history.at(-1)).toMatchObject({ rollback: true, reason: 'Hujjatlar qayta talab qilindi', by: { fullName: expect.any(String) } });

    await stage(id, { to: 'contract', contract: contractBody(num('T')) }).expect(201);
    await patch({ lot: 'L-102' }).expect(400);
    await move({ toStageId: 'ts6' }).expect(400);
  });
});
