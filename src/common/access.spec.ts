import type { PrismaService } from '../prisma/prisma.service.js';
import { canMoveTimesheet } from '../hr/workforce.service.js';
import {
  type ActorAccess,
  BOOTSTRAP_ACTOR,
  canEditSalesDict,
  canValue,
  deptScope,
  hideEmployeeSalary,
  hideSalary,
  isBootstrap,
  loadActor,
  requireInScope,
  SetupActorPipe,
  stripSalaryInput,
} from './access.js';

const actor = (over: Partial<ActorAccess> & { can?: ActorAccess['can'] } = {}): ActorAccess => ({
  id: 'me',
  departmentId: 'd1',
  can: {},
  scope: 'all',
  salary: null,
  sales: null,
  ...over,
});
// Hodisa ruxsatlari testlari: src/hr/event-workflow.spec.ts

describe('maosh', () => {
  const v = { id: 'v1', salaryMin: 1n, salaryMax: 2n };

  it('ruxsat yo‘q — javobdan olib tashlanadi', () => {
    expect(hideSalary(actor(), v)).toEqual({ id: 'v1' });
    expect(hideSalary(actor({ salary: 'view' }), v)).toEqual(v);
  });

  it("faqat 'edit' bilan yoziladi", () => {
    expect(stripSalaryInput(actor({ salary: 'view' }), v)).toEqual({ id: 'v1' });
    expect(stripSalaryInput(actor({ salary: 'edit' }), v)).toEqual(v);
  });
});

describe('loadActor', () => {
  const prismaWith = (row: unknown) => ({ employee: { findUnique: vi.fn().mockResolvedValue(row) } }) as unknown as PrismaService;

  it("rolsiz yoki faolsiz rolli xodim — faqat o'z hodisalari, ruxsatlarsiz", async () => {
    for (const role of [null, { isActive: false, can: { approveL1: 'all' }, scope: 'all', salary: 'edit' }]) {
      const a = await loadActor(prismaWith({ id: 'me', departmentId: 'd1', status: 'active', role }), 'me');
      expect(a.can.approveL1).toBeUndefined();
      expect(a.salary).toBeNull();
      expect(a.can.ownEventsOnly).toBe(true);
    }
  });

  it('ishdan bo‘shatilgan xodim — rol bo‘lsa ham ruxsatsiz', async () => {
    const a = await loadActor(prismaWith({ id: 'me', departmentId: 'd1', status: 'dismissed', role: { isActive: true, can: { admin: 'all' }, scope: 'all', salary: 'edit' } }), 'me');
    expect(a.can.admin).toBeUndefined();
  });

  it('xodim topilmasa — 403', async () => {
    await expect(loadActor(prismaWith(null), 'me')).rejects.toThrow("xodim topilmadi");
  });
});

describe('canEditSalesDict (frontend dict: all)', () => {
  it("faqat sales='admin' yoza oladi; finance, manager, rep, rolsiz — yo'q", () => {
    expect(canEditSalesDict(actor({ sales: 'admin' }))).toBe(true);
    for (const sales of ['finance', 'manager', 'rep', null] as const) expect(canEditSalesDict(actor({ sales }))).toBe(false);
    // HR admin flagi Sales spravochnikiga ruxsat bermaydi
    expect(canEditSalesDict(actor({ can: { admin: 'all' } }))).toBe(false);
  });

  it("loadActor rolning sales darajasini o'qiydi, faolsiz rol / bo'shatilgan xodimda null", async () => {
    const prismaWith = (status: string, role: unknown) =>
      ({ employee: { findUnique: vi.fn().mockResolvedValue({ id: 'me', departmentId: 'd1', status, role }) } }) as unknown as PrismaService;
    const role = { isActive: true, can: {}, scope: 'all', salary: null, sales: 'admin' };
    expect((await loadActor(prismaWith('active', role), 'me')).sales).toBe('admin');
    expect((await loadActor(prismaWith('active', { ...role, isActive: false }), 'me')).sales).toBeNull();
    expect((await loadActor(prismaWith('dismissed', role), 'me')).sales).toBeNull();
    expect((await loadActor(prismaWith('active', { ...role, sales: 'boss' }), 'me')).sales).toBeNull();
  });
});

describe('xodim maoshi', () => {
  const e = { id: 'e1', salary: 5n, salaryHistory: [{ amount: 5n }] };

  it("salary ruxsati bo'lmasa salary va salaryHistory olib tashlanadi", () => {
    expect(hideEmployeeSalary(actor(), e)).toEqual({ id: 'e1' });
    expect(hideEmployeeSalary(actor({ salary: 'view' }), e)).toEqual(e);
  });
});

describe("bo'lim doirasi", () => {
  it("scope 'dept' — faqat o'z bo'limi", () => {
    expect(deptScope(actor({ scope: 'dept' }))).toBe('d1');
    expect(deptScope(actor())).toBeUndefined();
    expect(() => requireInScope(actor({ scope: 'dept' }), 'd2')).toThrow("ruxsat yo'q");
    expect(() => requireInScope(actor({ scope: 'dept' }), 'd1')).not.toThrow();
    expect(() => requireInScope(actor(), 'd2')).not.toThrow();
  });

  it('canValue — qiymatlardan biri', () => {
    expect(canValue(actor({ can: { candidate: 'full' } }), 'candidate', ['full'])).toBe(true);
    expect(canValue(actor({ can: { candidate: 'propose' } }), 'candidate', ['full'])).toBe(false);
  });
});

describe("boshlang'ich sozlash", () => {
  const adminRole = { isActive: true, pages: ['admin'], can: { admin: 'all' } };
  const prismaWith = (holders: unknown[], row: unknown = null) =>
    ({ employee: { findMany: vi.fn().mockResolvedValue(holders), findUnique: vi.fn().mockResolvedValue(row) } }) as unknown as PrismaService;

  it("to'liq admin rolli faol xodim bo'lmasa — sozlash rejimi", async () => {
    expect(await isBootstrap(prismaWith([]))).toBe(true);
    expect(await isBootstrap(prismaWith([{ role: { ...adminRole, can: { admin: 'templates' } } }]))).toBe(true);
    expect(await isBootstrap(prismaWith([{ role: adminRole }]))).toBe(false);
  });

  it('sarlavhasiz: sozlash rejimida — BOOTSTRAP_ACTOR, aks holda 400', async () => {
    expect(await new SetupActorPipe(prismaWith([])).transform(null)).toBe(BOOTSTRAP_ACTOR);
    await expect(new SetupActorPipe(prismaWith([{ role: adminRole }])).transform(null)).rejects.toThrow('x-user-id');
  });

  it("sarlavha bo'lsa — sozlash rejimida ham haqiqiy actor", async () => {
    const row = { id: '00000000-0000-4000-8000-000000000001', departmentId: 'd1', status: 'active', role: null };
    const a = await new SetupActorPipe(prismaWith([], row)).transform(row.id);
    expect(a.bootstrap).toBeUndefined();
    expect(a.can.admin).toBeUndefined();
  });
});

describe("tabel o'tishlari", () => {
  const as = (timesheet: string) => ({ can: { timesheet } });

  it('har bir o‘tish o‘z ruxsati bilan, all — hammasi', () => {
    expect(canMoveTimesheet(as('prepare'), 'draft', 'closed')).toBe(true);
    expect(canMoveTimesheet(as('approve'), 'draft', 'closed')).toBe(false);
    expect(canMoveTimesheet(as('approve'), 'closed', 'sent')).toBe(true);
    expect(canMoveTimesheet(as('accept'), 'sent', 'confirmed')).toBe(true);
    expect(canMoveTimesheet(as('prepare'), 'sent', 'returned')).toBe(false);
    expect(canMoveTimesheet(as('prepare'), 'returned', 'draft')).toBe(true);
    expect(canMoveTimesheet(as('all'), 'sent', 'returned')).toBe(true);
    expect(canMoveTimesheet(as('all'), 'confirmed', 'draft')).toBe(false);
  });
});
