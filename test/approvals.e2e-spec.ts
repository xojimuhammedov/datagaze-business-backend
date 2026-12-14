import { INestApplication, StandardSchemaValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from './../src/app.module.js';
import { PrismaExceptionFilter } from './../src/common/prisma-exception.filter.js';
import { PrismaService } from './../src/prisma/prisma.service.js';

// HR zanjiri 02: /hr/approvals — faqat actor bajaradigan ishlar (spec Q17).
// Seed: hodisalar ev2, ev5 (submitted, d2), ev3 (training, approved_l1, d3); buyruqlar o8, o3 (draft), o7 (reviewed); vakansiya v4 (requested); tabel 2026-11 (draft)
// Talab: `npm run db:up` va seed qilingan baza
try {
  process.loadEnvFile();
} catch {
  /* muhitdan */
}
(BigInt.prototype as unknown as { toJSON: () => number }).toJSON = function (this: bigint) {
  return Number(this);
};

type Item = { kind: 'event' | 'order' | 'vacancy' | 'timesheet'; refId: string; stage: string };

describe('Bugungi ishlar (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  const ids: Record<string, string> = {};
  const http = () => request(app.getHttpServer());
  const approvals = async (name: string) =>
    (await http().get('/api/hr/approvals').set({ 'x-user-id': ids[`${name}@datagaze.uz`] }).expect(200)).body as Item[];
  const refs = (list: Item[], kind: Item['kind']) => list.filter((i) => i.kind === kind).map((i) => i.refId).sort();
  const stageOf = (list: Item[], refId: string) => list.find((i) => i.refId === refId)?.stage;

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
    await app.close();
  });

  it("sarlavhasiz — 400", async () => {
    await http().get('/api/hr/approvals').expect(400);
  });

  it('HR mas\'ul: qoralama buyruqlarni tekshiradi, imzolanadiganlar yo\'q; tabelni tayyorlaydi', async () => {
    const list = await approvals('hr');
    expect(refs(list, 'order')).toEqual(['o3', 'o8']);
    expect(list.filter((i) => i.kind === 'order').every((i) => i.stage === 'Tekshiruv')).toBe(true);
    expect(refs(list, 'timesheet')).toEqual(['2026-11']);
    expect(stageOf(list, '2026-11')).toBe('Tayyorlash');
    expect(refs(list, 'vacancy')).toEqual([]);
    expect(refs(list, 'event')).toEqual([]);
  });

  it('CEO: barcha buyruqlarni imzolaydi, 2-tasdiq, vakansiya so\'rovi; draft tabel yo\'q', async () => {
    const list = await approvals('aziz');
    expect(refs(list, 'order')).toEqual(['o3', 'o7', 'o8']);
    expect(list.filter((i) => i.kind === 'order').every((i) => i.stage === 'Imzo')).toBe(true);
    expect(stageOf(list, 'ev3')).toBe('2-tasdiq');
    expect(refs(list, 'vacancy')).toEqual(['v4']);
    expect(refs(list, 'timesheet')).toEqual([]);
  });

  it("Bo'lim boshlig'i: faqat o'z bo'limidagi 1-tasdiq hodisalari", async () => {
    const list = await approvals('dilshod');
    expect(refs(list, 'event')).toEqual(['ev2', 'ev5']);
    expect(list.every((i) => i.kind === 'event' && i.stage === '1-tasdiq')).toBe(true);
  });

  it("Finance va Sales xodimi: ish yo'q", async () => {
    expect(await approvals('gulnora')).toEqual([]);
    expect(await approvals('otabek')).toEqual([]);
  });

  it("turdan 2-tasdiq olib tashlansa — approved_l1 hodisa \"Yakuniy tasdiq\"", async () => {
    await prisma.eventTypeConfig.update({ where: { type: 'training' }, data: { l2Approver: null } });
    try {
      expect(stageOf(await approvals('aziz'), 'ev3')).toBe('Yakuniy tasdiq');
    } finally {
      await prisma.eventTypeConfig.update({ where: { type: 'training' }, data: { l2Approver: 'ceo' } });
    }
  });

  it('boshqaruv panelidagi son — shu actor uchun', async () => {
    for (const name of ['hr', 'aziz', 'dilshod', 'gulnora']) {
      const dash = await http().get('/api/hr/dashboard').set({ 'x-user-id': ids[`${name}@datagaze.uz`] }).expect(200);
      expect(dash.body.pendingApprovals).toBe((await approvals(name)).length);
    }
  });
});
