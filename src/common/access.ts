import { ForbiddenException, Injectable, type PipeTransform } from '@nestjs/common';
import { HR_PAGES, type RoleCan } from '../admin/permissions.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { NOT_HIRED, NOT_WORKING } from '../hr/employee-status.js';
import { requireActor } from './actor.js';

// Amal bajaruvchi va uning rol ruxsatlari. Qoidalar frontend src/shared/helpers/access.ts bilan bir xil.
export interface ActorAccess {
  id: string;
  // Boshlang'ich sozlash (bazada to'liq admin xodim yo'q): sarlavhasiz so'rov — vaqtinchalik to'liq admin, id bo'sh
  bootstrap?: boolean;
  departmentId: string;
  can: RoleCan;
  scope: 'all' | 'dept';
  salary: 'view' | 'edit' | null;
  sales: SalesLevel | null; // Role.sales — Sales modulidagi daraja
  pages: string[]; // Role.pages — HR sahifalari (HrAccessGuard: kamida bittasi bo'lmasa HR API yopiq)
}

export type SalesLevel = 'rep' | 'manager' | 'finance' | 'admin';
const SALES_LEVELS: readonly SalesLevel[] = ['rep', 'manager', 'finance', 'admin'];

// HR moduliga kirish: rolda kamida bitta HR sahifasi (frontend menyusi bilan bir xil ma'no). HR sahifasiz rol (masalan,
// faqat Sales) uchun HR API yopiq (HrAccessGuard), faqat o'z hodisalari va hisobotlari qoladi (ownEventsOnly majburiy)
const HR_PAGE_KEYS: readonly string[] = HR_PAGES.map((p) => p.key);
export const hasHrPage = (a: Pick<ActorAccess, 'pages'>) => a.pages.some((p) => HR_PAGE_KEYS.includes(p));

export const FORBIDDEN = "Bu amal uchun ruxsat yo'q";
export const forbid = (): never => {
  throw new ForbiddenException(FORBIDDEN);
};

// Rolsiz, faolsiz rolli yoki ishdan bo'shatilgan xodim — hech qanday ruxsatsiz, faqat o'z hodisalari
export const NO_ROLE = { can: { ownEventsOnly: true } as RoleCan, scope: 'dept' as const, salary: null, sales: null, pages: [] as string[] };

type ActorRow = { id: string; departmentId: string; status: string; role: { isActive: boolean; can: unknown; scope: string; salary: string | null; sales: string | null; pages: string[] } | null };

// Xodim + rol qatoridan ruxsatlar (loadActor va tasdiqlovchilar ro'yxati uchun bir xil qoida)
export function actorFromRow(e: ActorRow): ActorAccess {
  const role = e.role;
  if (!role?.isActive || (NOT_WORKING as readonly string[]).includes(e.status)) return { id: e.id, departmentId: e.departmentId, ...NO_ROLE };
  const can = (role.can ?? {}) as RoleCan;
  return {
    id: e.id,
    departmentId: e.departmentId,
    can: hasHrPage(role) ? can : { ...can, ownEventsOnly: true },
    scope: role.scope === 'dept' ? 'dept' : 'all',
    salary: role.salary === 'view' || role.salary === 'edit' ? role.salary : null,
    sales: SALES_LEVELS.includes(role.sales as SalesLevel) ? (role.sales as SalesLevel) : null,
    pages: role.pages,
  };
}

export async function loadActor(prisma: PrismaService, actorId: string): Promise<ActorAccess> {
  const e = await prisma.employee.findUnique({ where: { id: actorId }, select: { id: true, departmentId: true, status: true, role: true } });
  if (!e) throw new ForbiddenException("x-user-id bo'yicha xodim topilmadi");
  // Qabul kutilmoqda / qabul bekor qilingan — hali (yoki umuman) xodim emas (ADR-0002)
  if (NOT_HIRED.includes(e.status)) throw new ForbiddenException('Xodim hali ishga qabul qilinmagan');
  return actorFromRow(e);
}

// ---------- Boshlang'ich sozlash ----------

// To'liq admin rol: "Admin sozlamalari" sahifasi + admin: 'all' + faol
export type RoleState = { isActive: boolean; pages: string[]; can: unknown };
export const isFullAdminRole = (r: RoleState) => r.isActive && r.pages.includes('admin') && (r.can as RoleCan)?.admin === 'all';

// Bazada to'liq admin rolli faol xodim bo'lmasa — tizim hali sozlanmagan (frontend BOOTSTRAP_ROLE bilan bir xil ma'no)
export async function isBootstrap(prisma: PrismaService): Promise<boolean> {
  const holders = await prisma.employee.findMany({
    where: { status: { notIn: [...NOT_WORKING] }, role: { isActive: true, pages: { has: 'admin' } } },
    select: { role: { select: { isActive: true, pages: true, can: true } } },
  });
  return !holders.some((e) => e.role && isFullAdminRole(e.role));
}

export const BOOTSTRAP_ACTOR: ActorAccess = {
  id: '',
  bootstrap: true,
  departmentId: '',
  can: { admin: 'all', addEmployee: true } as RoleCan,
  scope: 'all',
  salary: 'edit',
  sales: null,
  pages: HR_PAGES.map((p) => p.key),
};

// `@Actor(ActorAccessPipe) a: ActorAccess` — actor majburiy (AuthGuard qo'yadi), xodim va rol ruxsatlari yuklanadi
@Injectable()
export class ActorAccessPipe implements PipeTransform<string | null, Promise<ActorAccess>> {
  constructor(private readonly prisma: PrismaService) {}

  transform(value: string | null) {
    return loadActor(this.prisma, requireActor(value));
  }
}

// Sozlash endpointlari (rollar, bo'limlar, lavozimlar, xodimlar): actor bo'lsa — odatdagidek. Actorsiz so'rov faqat dev rejimida
// (AUTH_DEV_HEADER) shu yergacha keladi; serverda birinchi admin `npm run admin:create` bilan yaratiladi.
// bo'lmasa va tizim hali sozlanmagan bo'lsa — BOOTSTRAP_ACTOR, aks holda 400
@Injectable()
export class SetupActorPipe implements PipeTransform<string | null, Promise<ActorAccess>> {
  constructor(private readonly prisma: PrismaService) {}

  async transform(value: string | null) {
    if (!value && (await isBootstrap(this.prisma))) return BOOTSTRAP_ACTOR;
    return loadActor(this.prisma, requireActor(value));
  }
}

export const isAdmin = (a: ActorAccess) => a.can.admin === 'all';

// Ruxsat qiymatlardan biriga tengmi (masalan timesheet: 'prepare' | 'all')
export const canValue = (a: ActorAccess, key: string, values: readonly unknown[]) => values.includes(a.can[key]);

export function requireValue(a: ActorAccess, key: string, values: readonly unknown[]) {
  if (!canValue(a, key, values)) forbid();
}

// Bo'lim doirasi: scope 'dept' — faqat actor bo'limi
export const deptScope = (a: ActorAccess): string | undefined => (a.scope === 'dept' ? a.departmentId : undefined);

export function requireInScope(a: ActorAccess, departmentId: string) {
  if (a.scope === 'dept' && departmentId !== a.departmentId) forbid();
}

export function requireCan(a: ActorAccess, key: string) {
  if (!a.can[key]) forbid();
}

export function requireAdmin(a: ActorAccess) {
  if (!isAdmin(a)) forbid();
}

// Sales ruxsatlari: src/sales/sales-access.ts

// Hodisa ruxsatlari: src/hr/event-workflow.ts

// ---------- Maosh ----------

// Xodim yozuvidagi maosh maydonlari (salary, salaryHistory) — salary ruxsati bo'lmasa javobdan olib tashlanadi
export function hideEmployeeSalary<T extends object>(a: ActorAccess, e: T): T {
  if (a.salary) return e;
  const out = { ...e } as Record<string, unknown>;
  delete out.salary;
  delete out.salaryHistory;
  return out as T;
}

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
