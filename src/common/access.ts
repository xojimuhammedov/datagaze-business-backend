import { ForbiddenException, Injectable, type PipeTransform } from '@nestjs/common';
import type { RoleCan } from '../admin/permissions.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { requireActor } from './actor.js';

// Amal bajaruvchi va uning rol ruxsatlari. Qoidalar frontend src/shared/helpers/access.ts bilan bir xil.
export interface ActorAccess {
  id: string;
  departmentId: string;
  can: RoleCan;
  scope: 'all' | 'dept';
  salary: 'view' | 'edit' | null;
  sales: SalesLevel | null; // Role.sales — Sales modulidagi daraja
}

export type SalesLevel = 'rep' | 'manager' | 'finance' | 'admin';
const SALES_LEVELS: readonly SalesLevel[] = ['rep', 'manager', 'finance', 'admin'];

export const FORBIDDEN = "Bu amal uchun ruxsat yo'q";
export const forbid = (): never => {
  throw new ForbiddenException(FORBIDDEN);
};

// Rolsiz, faolsiz rolli yoki ishdan bo'shatilgan xodim — hech qanday ruxsatsiz, faqat o'z hodisalari
export const NO_ROLE = { can: { ownEventsOnly: true } as RoleCan, scope: 'dept' as const, salary: null, sales: null };

type ActorRow = { id: string; departmentId: string; status: string; role: { isActive: boolean; can: unknown; scope: string; salary: string | null; sales: string | null } | null };

// Xodim + rol qatoridan ruxsatlar (loadActor va tasdiqlovchilar ro'yxati uchun bir xil qoida)
export function actorFromRow(e: ActorRow): ActorAccess {
  const role = e.role;
  if (!role?.isActive || e.status === 'dismissed') return { id: e.id, departmentId: e.departmentId, ...NO_ROLE };
  return {
    id: e.id,
    departmentId: e.departmentId,
    can: (role.can ?? {}) as RoleCan,
    scope: role.scope === 'dept' ? 'dept' : 'all',
    salary: role.salary === 'view' || role.salary === 'edit' ? role.salary : null,
    sales: SALES_LEVELS.includes(role.sales as SalesLevel) ? (role.sales as SalesLevel) : null,
  };
}

export async function loadActor(prisma: PrismaService, actorId: string): Promise<ActorAccess> {
  const e = await prisma.employee.findUnique({ where: { id: actorId }, select: { id: true, departmentId: true, status: true, role: true } });
  if (!e) throw new ForbiddenException("x-user-id bo'yicha xodim topilmadi");
  return actorFromRow(e);
}

// `@Actor(ActorAccessPipe) a: ActorAccess` — x-user-id majburiy, xodim va rol ruxsatlari yuklanadi
@Injectable()
export class ActorAccessPipe implements PipeTransform<string | null, Promise<ActorAccess>> {
  constructor(private readonly prisma: PrismaService) {}

  transform(value: string | null) {
    return loadActor(this.prisma, requireActor(value));
  }
}

export const isAdmin = (a: ActorAccess) => a.can.admin === 'all';

export function requireCan(a: ActorAccess, key: string) {
  if (!a.can[key]) forbid();
}

export function requireAdmin(a: ActorAccess) {
  if (!isAdmin(a)) forbid();
}

// Sales spravochniklari (lid manbalari, rad sabablari, mahsulotlar) — frontend dict: 'all', ya'ni faqat Sales admin.
// Finance (dict: 'expense') faqat xarajat kategoriyalarini tahrirlaydi.
export const canEditSalesDict = (a: ActorAccess) => a.sales === 'admin';

export function requireSalesDictEditor(a: ActorAccess) {
  if (!canEditSalesDict(a)) forbid();
}

// Hodisa ruxsatlari: src/hr/event-workflow.ts

// ---------- Maosh ----------
const SALARY_KEYS = ['salaryMin', 'salaryMax'] as const;

export function hideSalary<T extends object>(a: ActorAccess, v: T): T {
  if (a.salary) return v;
  const out = { ...v } as Record<string, unknown>;
  for (const k of SALARY_KEYS) delete out[k];
  return out as T;
}

// Maosh maydonlarini faqat 'edit' ruxsati bilan yozish mumkin — aks holda e'tiborsiz qoldiriladi
export function stripSalaryInput<T extends object>(a: ActorAccess, dto: T): T {
  if (a.salary === 'edit') return dto;
  const out = { ...dto } as Record<string, unknown>;
  for (const k of SALARY_KEYS) delete out[k];
  return out as T;
}
