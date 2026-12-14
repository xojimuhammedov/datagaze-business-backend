import type { PrismaService } from '../prisma/prisma.service.js';
import { type ActorAccess, canEditSalesDict, hideSalary, loadActor, stripSalaryInput } from './access.js';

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
