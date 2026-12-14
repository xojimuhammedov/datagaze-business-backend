import type { EmployeeStatus } from '../generated/prisma/enums.js';

// Xodim holati qoidalari (ADR-0002, spec Q9, Q11, Q20, Q36) — sof funksiyalar, DB'siz test qilinadi.

// Ishlamayotganlar: xodimlar soni, actor, tasdiqlovchi va rol almashtirgichda hisobga olinmaydi
export const NOT_WORKING: readonly EmployeeStatus[] = ['dismissed', 'pending_hire', 'hire_cancelled'];
// Ishga qabul tugamagan yoki bekor qilingan — actor bo'la olmaydi (403)
export const NOT_HIRED: readonly EmployeeStatus[] = ['pending_hire', 'hire_cancelled'];
// Ishdan bo'shatish buyrug'ini boshlash mumkin bo'lgan holatlar
export const DISMISSABLE: readonly EmployeeStatus[] = ['probation', 'active', 'on_leave'];

export const isWorking = (s: EmployeeStatus) => !NOT_WORKING.includes(s);

// Ta'til yoki kasallik hodisasi bugun faol bo'lganlarda — cron (Q20: holat sanalardan qayta hisoblanmaydi)
export const LEAVE_EVENT_TYPES = ['vacation', 'sick'] as const;

export interface LeaveState {
  status: EmployeeStatus;
  statusBeforeLeave: EmployeeStatus | null;
}

// Bugun ta'tilda/kasal bo'lsa — on_leave (oldingi holat eslab qolinadi); qolmagan bo'lsa — oldingi holatga qaytadi.
// O'zgarish bo'lmasa null
export function leaveTransition(cur: LeaveState, onLeaveToday: boolean): LeaveState | null {
  if (onLeaveToday && (cur.status === 'active' || cur.status === 'probation')) return { status: 'on_leave', statusBeforeLeave: cur.status };
  if (!onLeaveToday && cur.status === 'on_leave') return { status: cur.statusBeforeLeave ?? 'active', statusBeforeLeave: null };
  return null;
}

// Imzolangan bo'shatish buyrug'i: oxirgi ish kuni (buyruq sanasi) o'tgach xodim dismissed bo'ladi
export const dismissTakesEffect = (orderDate: Date, today: Date) => orderDate.getTime() < today.getTime();

// "Sinovdan o'tdi": faqat sinovdagi xodim (ta'tilda bo'lsa ham — oldingi holati sinov)
export function probationPassTarget(cur: LeaveState): LeaveState | null {
  if (cur.status === 'probation') return { status: 'active', statusBeforeLeave: null };
  if (cur.status === 'on_leave' && cur.statusBeforeLeave === 'probation') return { status: 'on_leave', statusBeforeLeave: 'active' };
  return null;
}

// Buyruq imzolanganda / bekor qilinganda xodim holati
export function hireOrderEffect(status: EmployeeStatus, event: 'signed' | 'cancelled'): EmployeeStatus | null {
  if (status !== 'pending_hire') return null;
  return event === 'signed' ? 'probation' : 'hire_cancelled';
}
