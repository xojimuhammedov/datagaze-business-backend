import { INestApplication, StandardSchemaValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from './../src/app.module.js';
import { PrismaExceptionFilter } from './../src/common/prisma-exception.filter.js';
import { PrismaService } from './../src/prisma/prisma.service.js';
import { RemindersService } from './../src/sales/reminders.service.js';

// Sales zanjiri 09: eslatmalar (TZ 6-bo'lim, FR-38; spec Q8). Qoidalarning chegaralari — src/sales/reminders.spec.ts.
// Test o'z bitimlarini yaratadi va faqat ularning eslatmalarini tekshiradi (cron seed bitimlariga ham yozadi — afterAll o'chiradi).
try {
  process.loadEnvFile();
} catch {
  /* muhitdan */
}
(BigInt.prototype as unknown as { toJSON: () => number }).toJSON = function (this: bigint) {
  return Number(this);
};

const DAY = 86_400_000;
const T = new Date(`${new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tashkent' }).format(new Date())}T00:00:00Z`);
const at = (days: number) => new Date(T.getTime() + days * DAY);
type Item = { id: string; rule: string; text: string; readAt: string | null; deal: { id: string } | null };
type Rule = { code: string; enabled: boolean; days: number[]; managerAfter: number | null; toOwner: boolean; toManager: boolean };

describe('Sales eslatmalari (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let reminders: RemindersService;
  const started = new Date();
  const ids: Record<string, string> = {};
  const emp = (name: string) => ids[`${name}@datagaze.uz`];
  const as = (name: string) => ({ 'x-user-id': emp(name) });
  const http = () => request(app.getHttpServer());
  const tag = `E2E-09-${Date.now()}`;
  let orgId = '';
  let otabekRole: string | null = null;

  const newDeal = (data: object) => prisma.deal.create({ data: { orgId, productId: 'sp1', ownerId: emp('nilufar'), stageChangedAt: T, ...data } });
  const saved = async (dealId: string) =>
    (await prisma.notification.findMany({ where: { dealId }, orderBy: [{ date: 'asc' }, { rule: 'asc' }] })).map((n) => [n.rule, Object.entries(ids).find(([, id]) => id === n.employeeId)?.[0].split('@')[0]]);
  const inbox = async (who: string) => (await http().get('/api/notifications').set(as(who)).expect(200)).body as { unread: number; items: Item[] };

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleFixture.createNestApplication();
    app.setGlobalPrefix('api', { exclude: ['health'] });
    app.useGlobalPipes(new StandardSchemaValidationPipe());
    app.useGlobalFilters(new PrismaExceptionFilter());
    await app.init();
    prisma = app.get(PrismaService);
    reminders = app.get(RemindersService);
    const res = await http().get('/api/hr/employees/brief').expect(200);
    for (const e of res.body as { id: string; email: string }[]) ids[e.email] = e.id;
    orgId = (await prisma.organization.create({ data: { name: `${tag} MChJ` } })).id;
    otabekRole = (await prisma.employee.findUniqueOrThrow({ where: { id: emp('otabek') } })).roleId;
  });

  afterAll(async () => {
    await prisma.employee.update({ where: { id: emp('otabek') }, data: { roleId: otabekRole } });
    await prisma.role.deleteMany({ where: { id: 'e2e_sales_admin9' } });
    await prisma.reminderRule.deleteMany({ where: { code: { in: ['R-03', 'R-11'] } } });
    await prisma.auditLog.deleteMany({ where: { entity: 'reminder-rule', at: { gte: started } } });
    await prisma.notification.deleteMany({ where: { createdAt: { gte: started } } });
    await prisma.deal.deleteMany({ where: { orgId } });
    await prisma.organization.deleteMany({ where: { id: orgId } });
    await app.close();
  });

  it("keyingi qadami bugun: mas'ulga bitta; cron qayta ishlasa ikkinchisi yo'q; sana o'zgarsa — yangi; rad etilsa — to'xtaydi", async () => {
    const d = await newDeal({ stage: 'contact', activities: { create: { type: 'call', at: at(-1), result: 'Gaplashdik', nextStep: 'Taklif yuborish', nextStepDate: T, byId: emp('nilufar') } } });
    await reminders.run();
    await Promise.all([reminders.run(), reminders.run()]);
    expect(await saved(d.id)).toEqual([['R-01', 'nilufar']]);
    const mine = (await inbox('nilufar')).items.find((n) => n.deal?.id === d.id);
    expect(mine).toMatchObject({ rule: 'R-01', readAt: null, deal: { organization: { name: `${tag} MChJ` } } });
    expect(mine?.text).toContain('Taklif yuborish');

    await prisma.activity.updateMany({ where: { dealId: d.id }, data: { nextStepDate: at(1) } });
    await reminders.run();
    expect(await saved(d.id)).toHaveLength(1);
    await reminders.run(at(1));
    expect(await saved(d.id)).toHaveLength(2);
    await prisma.activity.updateMany({ where: { dealId: d.id }, data: { nextStepDate: at(2) } });
    await prisma.deal.update({ where: { id: d.id }, data: { status: 'lost', stage: 'lost' } });
    await reminders.run(at(2));
    expect(await saved(d.id)).toHaveLength(2);
  });

  it("R-04: har kuni; 3 kundan keyin Sales rahbarlariga ham; kechagi o'qilmagani yopiladi", async () => {
    const d = await newDeal({ stage: 'pilot', pilots: { create: { start: at(-20), end: at(-2), users: 5, supportId: emp('bekzod'), status: 'active' } } });
    await reminders.run();
    expect(await saved(d.id)).toEqual([['R-04', 'nilufar']]);
    await reminders.run(at(1));
    const rows = await prisma.notification.findMany({ where: { dealId: d.id }, orderBy: { date: 'asc' } });
    expect(rows).toHaveLength(4); // kecha 1 + bugun mas'ul, CEO va Sotuv bo'limi boshlig'i
    expect(rows[0].readAt).not.toBeNull();
    expect(rows.slice(1).every((r) => r.readAt === null)).toBe(true);
    expect(new Set(rows.slice(1).map((r) => r.employeeId))).toEqual(new Set([emp('nilufar'), emp('aziz'), emp('dilshod')]));
  });

  it("R-09: tender orqaga qaytsa rahbarlarga darhol, bir kunda ikki marta — ikkita; oldinga o'tishda yo'q", async () => {
    const [first, second] = await prisma.tenderStage.findMany({ where: { isActive: true }, orderBy: { order: 'asc' }, take: 2 });
    const d = await newDeal({ stage: 'tender', purchaseMethod: 'tender', tender: { create: { platform: 'UZEX', lot: tag, announcedAt: T, stageId: second.id, amount: 1n } } });
    const tender = await prisma.tender.findUniqueOrThrow({ where: { dealId: d.id } });
    const move = (toStageId: string, reason?: string) => http().post(`/api/sales/tenders/${tender.id}/stage`).set(as('nilufar')).send({ toStageId, reason }).expect(201);
    await move(first.id, 'Hujjat kam');
    expect(new Set((await saved(d.id)).map(String))).toEqual(new Set(['R-09,aziz', 'R-09,dilshod']));
    expect((await inbox('dilshod')).items[0]).toMatchObject({ rule: 'R-09', text: expect.stringContaining('Hujjat kam'), deal: { id: d.id } });
    await move(second.id);
    expect(await saved(d.id)).toHaveLength(2);
    await move(first.id, 'Yana');
    expect(await saved(d.id)).toHaveLength(4);
    expect(await prisma.tenderStageChange.count({ where: { tenderId: tender.id, rollback: true } })).toBe(2);
  });

  it("R-10: ClickUp vazifasi yopilsa mas'ulga; qayta ochib yopilsa ham amal buzilmaydi", async () => {
    const d = await newDeal({ stage: 'pilot', pilots: { create: { start: at(-5), end: at(20), users: 5, supportId: emp('bekzod'), status: 'active', clickup: { create: { title: 'Agent xatosi' } } } } });
    const task = await prisma.clickupTask.findFirstOrThrow({ where: { pilot: { dealId: d.id } } });
    const set = (status: string) => http().patch(`/api/sales/clickup-tasks/${task.id}`).set(as('nilufar')).send({ status }).expect(200);
    await set('in_progress');
    expect(await saved(d.id)).toEqual([]);
    await set('closed');
    await set('open');
    await set('closed');
    expect(await saved(d.id)).toEqual([['R-10', 'nilufar']]);
  });

  it("o'qish: faqat o'ziniki; hammasini o'qilgan qilish; Sales'siz xodimda bo'sh", async () => {
    const { items } = await inbox('nilufar');
    const n = items.find((x) => !x.readAt)!;
    await http().post(`/api/notifications/${n.id}/read`).set(as('dilshod')).expect(404);
    const before = (await inbox('nilufar')).unread;
    await http().post(`/api/notifications/${n.id}/read`).set(as('nilufar')).expect(200);
    await http().post(`/api/notifications/${n.id}/read`).set(as('nilufar')).expect(200);
    expect((await inbox('nilufar')).unread).toBe(before - 1);
    const other = (await inbox('dilshod')).unread;
    await http().post('/api/notifications/read-all').set(as('nilufar')).expect(200);
    expect((await inbox('nilufar')).unread).toBe(0);
    expect((await inbox('dilshod')).unread).toBe(other);
    expect(await inbox('malika')).toEqual({ unread: 0, items: [] });
  });

  it("FR-38: qoidani faqat Sales admin o'zgartiradi; auditga yoziladi; cron yangi muddatdan foydalanadi", async () => {
    const rules = (await http().get('/api/sales/reminder-rules').set(as('nilufar')).expect(200)).body as Rule[];
    expect(rules).toHaveLength(11);
    const { code: _c, ...r3 } = rules.find((r) => r.code === 'R-03')!;
    expect(r3).toEqual({ enabled: true, days: [3], managerAfter: null, toOwner: true, toManager: false });
    const put = (code: string, body: object, who = 'otabek') => http().put(`/api/sales/reminder-rules/${code}`).set(as(who)).send(body);
    for (const who of ['nilufar', 'dilshod', 'gulnora']) await put('R-03', { ...r3, days: [10] }, who).expect(403);

    await prisma.role.create({ data: { id: 'e2e_sales_admin9', name: 'E2E Sales admin 9', description: '', isActive: true, scope: 'all', sales: 'admin', pages: [], can: {} } });
    await prisma.employee.update({ where: { id: emp('otabek') }, data: { roleId: 'e2e_sales_admin9' } });
    await put('R-03', { ...r3, days: [] }).expect(400);
    await put('R-03', { ...r3, days: [0] }).expect(400);
    await put('R-03', { ...r3, managerAfter: 2 }).expect(400);
    await put('R-03', { ...r3, toOwner: false }).expect(400);
    await put('R-11', { ...r3, days: [], toOwner: true }).expect(400);
    await put('R-99', r3).expect(400);

    const d = await newDeal({ stage: 'pilot', pilots: { create: { start: at(-5), end: at(9), users: 5, supportId: emp('bekzod'), status: 'active' } } });
    await reminders.run();
    expect(await saved(d.id)).toEqual([]);
    await put('R-03', { ...r3, days: [10] }).expect(200);
    await reminders.run();
    expect(await saved(d.id)).toEqual([['R-03', 'nilufar']]);
    const log = await prisma.auditLog.findFirst({ where: { entity: 'reminder-rule', ref: 'R-03' }, orderBy: { at: 'desc' } });
    expect(log?.action).toBe("Eslatma qoidasi R-03: 3 kun; mas'ul → 10 kun; mas'ul");
  });
});
