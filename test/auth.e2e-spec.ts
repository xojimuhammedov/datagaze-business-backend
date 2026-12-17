import { INestApplication, StandardSchemaValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from './../src/app.module.js';
import { issueTemporaryPassword } from './../src/auth/auth.service.js';
import { today } from './../src/common/dates.js';
import { PrismaExceptionFilter } from './../src/common/prisma-exception.filter.js';
import { PrismaService } from './../src/prisma/prisma.service.js';

// HR zanjiri 12: login, sessiya, parol. Dev sarlavhasi O'CHIQ — production bilan bir xil.
// Talab: `npm run db:up` va seed qilingan baza
try {
  process.loadEnvFile();
} catch {
  /* muhitdan */
}
(BigInt.prototype as unknown as { toJSON: () => number }).toJSON = function (this: bigint) {
  return Number(this);
};

const NEW_PASSWORD = 'yangi-parol-2026';

describe('Autentifikatsiya (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  const http = () => request(app.getHttpServer());
  const people: Record<'admin' | 'head', { id: string; email: string }> = { admin: { id: '', email: 'e2e-auth-admin@datagaze.uz' }, head: { id: '', email: 'e2e-auth-head@datagaze.uz' } };
  const bearer = (token: string) => ({ authorization: `Bearer ${token}` });

  const login = async (email: string, password: string) => {
    const r = await http().post('/api/auth/login').send({ email, password }).expect(200);
    return r.body.token as string;
  };
  // Vaqtinchalik parol → almashtirish → ishlaydigan token
  const ready = async (who: 'admin' | 'head') => {
    const temp = await issueTemporaryPassword(prisma, people[who].id);
    const token = await login(people[who].email, temp);
    await http().post('/api/auth/password').set(bearer(token)).send({ current: temp, next: NEW_PASSWORD }).expect(204);
    return token;
  };

  beforeAll(async () => {
    process.env.AUTH_DEV_HEADER = 'false';
    const moduleFixture = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleFixture.createNestApplication();
    app.setGlobalPrefix('api', { exclude: ['health'] });
    app.useGlobalPipes(new StandardSchemaValidationPipe());
    app.useGlobalFilters(new PrismaExceptionFilter());
    await app.init();
    prisma = app.get(PrismaService);
    const base = { phone: '+998 90 000 00 00', departmentId: 'd2', positionId: 'p3', hiredAt: today(), status: 'active' as const };
    for (const key of ['admin', 'head'] as const) {
      const e = await prisma.employee.create({ data: { ...base, fullName: `E2E ${key}`, email: people[key].email, roleId: key } });
      people[key].id = e.id;
    }
  });

  afterAll(async () => {
    await prisma.employee.deleteMany({ where: { id: { in: Object.values(people).map((p) => p.id) } } });
    await app.close();
  });

  it("x-user-id e'tiborsiz: HR, Admin va Sales — 401; faqat health, config va login ochiq", async () => {
    const asAdmin = { 'x-user-id': people.admin.id };
    await http().get('/health').expect(200);
    await http().get('/api/auth/config').expect(200, { devHeader: false });
    for (const path of ['/api/hr/employees', '/api/hr/employees/brief', '/api/hr/dictionaries', '/api/hr/approvals', '/api/admin/roles', '/api/sales/deals', '/api/auth/me', '/api/files/employees/00000000-0000-0000-0000-000000000000.png']) {
      await http().get(path).set(asAdmin).expect(401);
      await http().get(path).expect(401);
    }
    await http().post('/api/sales/organizations').set(asAdmin).send({ name: 'X' }).expect(401);
    await http().post(`/api/auth/employees/${people.head.id}/password`).set(asAdmin).expect(401);
    await http().get('/api/hr/employees').set({ ...asAdmin, ...bearer('soxta-token') }).expect(401);
  });

  it("vaqtinchalik parol: almashtirilmaguncha boshqa endpointlar — 403; keyin ishlaydi", async () => {
    const temp = await issueTemporaryPassword(prisma, people.head.id);
    const token = await login(people.head.email.toUpperCase(), temp); // email katta-kichik harfga bog'liq emas
    const me = await http().get('/api/auth/me').set(bearer(token)).expect(200);
    expect(me.body).toMatchObject({ employee: { id: people.head.id, departmentId: 'd2' }, role: { id: 'head', scope: 'dept' }, mustChangePassword: true });
    expect(JSON.stringify(me.body)).not.toContain('scrypt');
    await http().get('/api/hr/employees').set(bearer(token)).expect(403);
    await http().post('/api/auth/password').set(bearer(token)).send({ current: 'xato-parol', next: NEW_PASSWORD }).expect(400);
    await http().post('/api/auth/password').set(bearer(token)).send({ current: temp, next: 'qisqa' }).expect(400);

    const other = await login(people.head.email, temp);
    await http().post('/api/auth/password').set(bearer(token)).send({ current: temp, next: NEW_PASSWORD }).expect(204);
    await http().get('/api/auth/me').set(bearer(other)).expect(401); // boshqa qurilma chiqarildi
    const list = await http().get('/api/hr/employees').set(bearer(token)).expect(200);
    // Actor tokendan: bo'lim doirasi Sotuv (d2), maosh yo'q; xodimda parol xeshi ko'rinmaydi
    expect(new Set((list.body as { departmentId: string }[]).map((e) => e.departmentId))).toEqual(new Set(['d2']));
    expect(list.body[0]).not.toHaveProperty('salary');
    expect(list.body[0]).not.toHaveProperty('credential');
  });

  it('sarlavha tokenni bosib o‘ta olmaydi', async () => {
    const token = await ready('head');
    const me = await http().get('/api/auth/me').set({ ...bearer(token), 'x-user-id': people.admin.id }).expect(200);
    expect(me.body.employee.id).toBe(people.head.id);
  });

  it("parol berish — faqat to'liq admin; yangi parol eski sessiyalarni yopadi", async () => {
    const head = await ready('head');
    const admin = await ready('admin');
    const url = `/api/auth/employees/${people.head.id}/password`;
    await http().post(url).set(bearer(head)).expect(403);
    const r = await http().post(url).set(bearer(admin)).expect(201);
    await http().get('/api/auth/me').set(bearer(head)).expect(401);
    await http().post('/api/auth/login').send({ email: people.head.email, password: NEW_PASSWORD }).expect(401);
    await login(people.head.email, r.body.password);
  });

  it('muddat (12 soat) va chiqish', async () => {
    const token = await ready('head');
    const s = await prisma.session.findFirstOrThrow({ where: { employeeId: people.head.id }, orderBy: { createdAt: 'desc' } });
    expect((s.expiresAt.getTime() - s.createdAt.getTime()) / 3_600_000).toBeCloseTo(12, 1);
    expect(s.tokenHash).not.toBe(token);
    await prisma.session.update({ where: { id: s.id }, data: { expiresAt: new Date(Date.now() - 1000) } });
    await http().get('/api/auth/me').set(bearer(token)).expect(401);

    const second = await login(people.head.email, NEW_PASSWORD);
    await http().post('/api/auth/logout').set(bearer(second)).expect(204);
    await http().get('/api/auth/me').set(bearer(second)).expect(401);
  });

  it("bo'shatilgan, qabul kutilayotgan yoki rolsiz xodim — ochiq sessiyasi ham yopiladi, kira olmaydi", async () => {
    const token = await ready('head');
    const set = (data: object) => prisma.employee.update({ where: { id: people.head.id }, data });
    for (const data of [{ status: 'dismissed' }, { status: 'pending_hire' }, { status: 'active', roleId: null }]) {
      await set(data);
      await http().get('/api/hr/approvals').set(bearer(token)).expect(401);
      await http().post('/api/auth/login').send({ email: people.head.email, password: NEW_PASSWORD }).expect(403);
    }
    await set({ status: 'active', roleId: 'head' });
    await http().get('/api/auth/me').set(bearer(token)).expect(200);
  });

  it("5 ta xato urinishdan keyin to'g'ri parol ham 429; noma'lum email — oddiy 401", async () => {
    await ready('head');
    const attempt = (email: string, password: string) => http().post('/api/auth/login').send({ email, password });
    await attempt('yoq@datagaze.uz', 'x').expect(401);
    for (let i = 0; i < 5; i++) await attempt(people.head.email, 'xato').expect(401);
    await attempt(people.head.email, NEW_PASSWORD).expect(429);
    await prisma.credential.update({ where: { employeeId: people.head.id }, data: { lockedUntil: new Date(Date.now() - 1000) } });
    await attempt(people.head.email, NEW_PASSWORD).expect(200);
  });
});
