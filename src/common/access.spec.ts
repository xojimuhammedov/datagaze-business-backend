import type { PrismaService } from '../prisma/prisma.service.js';
import { type ActorAccess, canApproveEvent, canRejectEvent, canSeeEvent, eventScopeWhere, hideSalary, loadActor, stripSalaryInput } from './access.js';

const actor = (over: Partial<ActorAccess> & { can?: ActorAccess['can'] } = {}): ActorAccess => ({
  id: 'me',
  departmentId: 'd1',
  can: {},
  scope: 'all',
  salary: null,
  ...over,
});
const ev = (over: Partial<{ status: string; type: string; employeeId: string; employeeDeptId: string }> = {}) => ({
  status: 'submitted',
  type: 'trip',
  employeeId: 'other',
  employeeDeptId: 'd1',
  ...over,
});

describe('canApproveEvent (frontend canApproveEvent bilan bir xil)', () => {
  it("approveL1='all' — har qanday submitted hodisa", () => {
    expect(canApproveEvent(actor({ can: { approveL1: 'all' } }), ev({ employeeDeptId: 'd9' }))).toBe(true);
  });

  it("approveL1='dept' — faqat o'z bo'limi", () => {
    const a = actor({ can: { approveL1: 'dept' } });
    expect(canApproveEvent(a, ev())).toBe(true);
    expect(canApproveEvent(a, ev({ employeeDeptId: 'd2' }))).toBe(false);
  });

  it("approveL1='sick' — faqat kasallik", () => {
    const a = actor({ can: { approveL1: 'sick' } });
    expect(canApproveEvent(a, ev({ type: 'sick' }))).toBe(true);
    expect(canApproveEvent(a, ev({ type: 'trip' }))).toBe(false);
  });

  it('2-bosqich — approveL2 kerak', () => {
    expect(canApproveEvent(actor({ can: { approveL1: 'all' } }), ev({ status: 'approved_l1' }))).toBe(false);
    expect(canApproveEvent(actor({ can: { approveL2: true } }), ev({ status: 'approved_l1' }))).toBe(true);
  });

  it("o'z hodisasini tasdiqlay olmaydi", () => {
    expect(canApproveEvent(actor({ can: { approveL1: 'all', approveL2: true } }), ev({ employeeId: 'me' }))).toBe(false);
  });

  it('tasdiqlash bosqichida bo‘lmagan hodisa — yo‘q', () => {
    expect(canApproveEvent(actor({ can: { approveL1: 'all', approveL2: true } }), ev({ status: 'active' }))).toBe(false);
  });
});

describe('canRejectEvent', () => {
  it("qoralamani 1-bosqich tasdiqlovchisi, approved_l2 ni 2-bosqich tasdiqlovchisi rad etadi", () => {
    expect(canRejectEvent(actor({ can: { approveL1: 'all' } }), ev({ status: 'draft' }))).toBe(true);
    expect(canRejectEvent(actor({ can: { approveL2: true } }), ev({ status: 'approved_l2' }))).toBe(true);
    expect(canRejectEvent(actor({ can: { approveL1: 'all' } }), ev({ status: 'approved_l1' }))).toBe(false);
  });
});

describe('canSeeEvent', () => {
  it('ownEventsOnly — faqat o‘ziniki', () => {
    const a = actor({ can: { ownEventsOnly: true } });
    expect(canSeeEvent(a, { employeeId: 'me', employeeDeptId: 'd1' })).toBe(true);
    expect(canSeeEvent(a, { employeeId: 'x', employeeDeptId: 'd1' })).toBe(false);
  });

  it("scope='dept' — faqat o'z bo'limi", () => {
    const a = actor({ scope: 'dept' });
    expect(canSeeEvent(a, { employeeId: 'x', employeeDeptId: 'd1' })).toBe(true);
    expect(canSeeEvent(a, { employeeId: 'x', employeeDeptId: 'd2' })).toBe(false);
  });
});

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
      expect(canSeeEvent(a, { employeeId: 'x', employeeDeptId: 'd1' })).toBe(false);
      expect(eventScopeWhere(a)).toEqual({ employeeId: 'me' });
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
