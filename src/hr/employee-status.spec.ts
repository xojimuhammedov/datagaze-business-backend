import { describe, expect, it } from 'vitest';
import { dismissTakesEffect, hireOrderEffect, isWorking, leaveTransition, probationPassTarget } from './employee-status.js';

describe('xodim holati (ADR-0002)', () => {
  it('ishlayotganlar: qabul kutilmoqda, bekor qilingan va bo\'shatilgan — yo\'q', () => {
    expect(['probation', 'active', 'on_leave'].every((s) => isWorking(s as never))).toBe(true);
    expect(['dismissed', 'pending_hire', 'hire_cancelled'].some((s) => isWorking(s as never))).toBe(false);
  });

  it('ishga qabul buyrug\'i: imzo → sinov, bekor → Qabul bekor qilindi; boshqa holatlarga ta\'sir qilmaydi', () => {
    expect(hireOrderEffect('pending_hire', 'signed')).toBe('probation');
    expect(hireOrderEffect('pending_hire', 'cancelled')).toBe('hire_cancelled');
    expect(hireOrderEffect('active', 'signed')).toBeNull();
    expect(hireOrderEffect('active', 'cancelled')).toBeNull();
  });

  it("bo'shatish: oxirgi ish kuni o'tgandan keyin (o'sha kuni hali ishlaydi)", () => {
    const last = new Date('2026-12-14T00:00:00Z');
    expect(dismissTakesEffect(last, new Date('2026-12-14T00:00:00Z'))).toBe(false);
    expect(dismissTakesEffect(last, new Date('2026-12-15T00:00:00Z'))).toBe(true);
  });

  it("ta'til: oldingi holat eslab qolinadi va qaytariladi", () => {
    expect(leaveTransition({ status: 'probation', statusBeforeLeave: null }, true)).toEqual({ status: 'on_leave', statusBeforeLeave: 'probation' });
    expect(leaveTransition({ status: 'active', statusBeforeLeave: null }, true)).toEqual({ status: 'on_leave', statusBeforeLeave: 'active' });
    expect(leaveTransition({ status: 'on_leave', statusBeforeLeave: 'probation' }, false)).toEqual({ status: 'probation', statusBeforeLeave: null });
    expect(leaveTransition({ status: 'on_leave', statusBeforeLeave: null }, false)).toEqual({ status: 'active', statusBeforeLeave: null });
  });

  it("ta'til: o'zgarish yo'q bo'lsa null; ishlamayotganlar on_leave bo'lmaydi", () => {
    expect(leaveTransition({ status: 'on_leave', statusBeforeLeave: 'active' }, true)).toBeNull();
    expect(leaveTransition({ status: 'active', statusBeforeLeave: null }, false)).toBeNull();
    for (const s of ['dismissed', 'pending_hire', 'hire_cancelled'] as const) expect(leaveTransition({ status: s, statusBeforeLeave: null }, true)).toBeNull();
  });

  it("sinovdan o'tdi: faqat sinovdagi xodim; ta'tilda bo'lsa qaytishdagi holat active", () => {
    expect(probationPassTarget({ status: 'probation', statusBeforeLeave: null })).toEqual({ status: 'active', statusBeforeLeave: null });
    expect(probationPassTarget({ status: 'on_leave', statusBeforeLeave: 'probation' })).toEqual({ status: 'on_leave', statusBeforeLeave: 'active' });
    expect(probationPassTarget({ status: 'active', statusBeforeLeave: null })).toBeNull();
    expect(probationPassTarget({ status: 'on_leave', statusBeforeLeave: 'active' })).toBeNull();
  });
});
