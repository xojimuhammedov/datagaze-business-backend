import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { UPLOADS_DIR } from '../common/uploads.js';
import { mkdir, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { z } from 'zod';
import {
  type ActorAccess,
  deptScope,
  forbid,
  hideEmployeeSalary,
  requireAdmin,
  requireCan,
  requireInScope,
} from '../common/access.js';
import { today } from '../common/dates.js';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { isWorking, NOT_HIRED, NOT_WORKING, probationPassTarget } from './employee-status.js';
import type {
  CreateEmployee,
  departmentSchema,
  probationPassSchema,
  employeeListQuery,
  positionListQuery,
  positionSchema,
  salaryChangeSchema,
  UpdateEmployee,
  updateDepartmentSchema,
  updatePositionSchema,
} from './hr.schemas.js';

export const empBrief = { select: { id: true, fullName: true } } as const;
// Boshqa yozuv ichidagi to'liq xodim — maoshsiz (maosh faqat xodim endpointlarida, ruxsat bilan)
export const empNoSalary = { omit: { salary: true } } as const;
// Rol almashtirgich uchun (autentifikatsiyagacha): actorsiz, maoshsiz, doirasiz
const EMP_BRIEF_ROW = { id: true, fullName: true, email: true, departmentId: true, positionId: true, roleId: true, status: true, photoUrl: true } as const;

// ---------- Xodim rasmi ----------
// Fayllar backend/uploads/employees ichida; GET /api/files/employees/<nom> orqali beriladi (src/files)
export { UPLOADS_DIR };
const PHOTO_DIR = join(UPLOADS_DIR, 'employees');
const PHOTO_TYPES: Record<string, string> = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp' };
export type UploadedImage = { buffer: Buffer; mimetype: string; size: number };

// Fayl xotirada qabul qilinadi va faqat xodim topilgandan keyin diskka yoziladi (yetim fayl qolmaydi)
export const photoUpload = {
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
  fileFilter: (_req: unknown, file: { mimetype: string }, cb: (err: Error | null, ok: boolean) => void) =>
    PHOTO_TYPES[file.mimetype] ? cb(null, true) : cb(new BadRequestException('Faqat JPG, PNG yoki WEBP rasm yuklash mumkin'), false),
};

const photoPath = (url: string | null) => (url?.startsWith('/uploads/employees/') ? join(PHOTO_DIR, url.slice('/uploads/employees/'.length)) : null);
const removeFile = async (url: string | null) => {
  const p = photoPath(url);
  if (p) await unlink(p).catch(() => undefined);
};

@Injectable()
export class StaffService {
  constructor(private readonly prisma: PrismaService) {}

  // ---------- Bo'limlar va lavozimlar ----------
  departments(active?: boolean) {
    return this.prisma.department.findMany({
      where: { isActive: active },
      include: { head: empBrief, _count: { select: { employees: { where: { status: { notIn: [...NOT_WORKING] } } }, positions: true } } },
      orderBy: { name: 'asc' },
    });
  }

  async createDepartment(dto: z.infer<typeof departmentSchema>, a: ActorAccess) {
    requireAdmin(a);
    if (dto.headId) await this.checkHead(dto.headId);
    return this.prisma.department.create({ data: dto, include: { head: empBrief } });
  }

  async updateDepartment(id: string, dto: z.infer<typeof updateDepartmentSchema>, a: ActorAccess) {
    requireAdmin(a);
    if (dto.headId) await this.checkHead(dto.headId, id);
    return this.prisma.department.update({ where: { id }, data: dto, include: { head: empBrief } });
  }

  // Bog'langan yozuvlari bor bo'lim o'chirilmaydi — faolsizlantiriladi
  async removeDepartment(id: string, a: ActorAccess) {
    requireAdmin(a);
    const d = await this.prisma.department.findUnique({ where: { id }, include: { _count: { select: { employees: true, positions: true, vacancies: true } } } });
    if (!d) throw new NotFoundException("Bo'lim topilmadi");
    const { employees, positions, vacancies } = d._count;
    if (employees || positions || vacancies) {
      throw new ConflictException(
        `Bo'limga bog'langan: ${employees} xodim, ${positions} lavozim, ${vacancies} vakansiya — o'chirish o'rniga faolsizlantiring`,
      );
    }
    await this.prisma.department.delete({ where: { id } });
    return { id, deleted: true };
  }

  positions(q: z.infer<typeof positionListQuery> = {}) {
    return this.prisma.position.findMany({
      where: { departmentId: q.departmentId, isActive: q.active },
      include: { department: { select: { id: true, name: true } }, _count: { select: { employees: { where: { status: { notIn: [...NOT_WORKING] } } } } } },
      orderBy: { name: 'asc' },
    });
  }

  async createPosition(dto: z.infer<typeof positionSchema>, a: ActorAccess) {
    requireAdmin(a);
    await this.checkDepartment(dto.departmentId, true);
    await this.checkPositionName(dto.name, dto.departmentId);
    return this.prisma.position.create({ data: dto, include: { department: { select: { id: true, name: true } } } });
  }

  async updatePosition(id: string, dto: z.infer<typeof updatePositionSchema>, a: ActorAccess) {
    requireAdmin(a);
    if (dto.name || dto.departmentId) {
      const cur = await this.prisma.position.findUnique({ where: { id } });
      if (!cur) throw new NotFoundException('Lavozim topilmadi');
      await this.checkPositionName(dto.name ?? cur.name, dto.departmentId ?? cur.departmentId, id);
    }
    if (dto.departmentId) {
      await this.checkDepartment(dto.departmentId, true);
      const busy = await this.prisma.employee.count({ where: { positionId: id, departmentId: { not: dto.departmentId }, status: { notIn: [...NOT_WORKING] } } });
      if (busy) throw new ConflictException(`Lavozimda boshqa bo'limning ${busy} ta xodimi bor — bo'limni o'zgartirib bo'lmaydi`);
    }
    return this.prisma.position.update({ where: { id }, data: dto, include: { department: { select: { id: true, name: true } } } });
  }

  async removePosition(id: string, a: ActorAccess) {
    requireAdmin(a);
    const p = await this.prisma.position.findUnique({ where: { id }, include: { _count: { select: { employees: true, vacancies: true } } } });
    if (!p) throw new NotFoundException('Lavozim topilmadi');
    if (p._count.employees || p._count.vacancies) {
      throw new ConflictException(`Lavozimga bog'langan: ${p._count.employees} xodim, ${p._count.vacancies} vakansiya — o'chirish o'rniga faolsizlantiring`);
    }
    await this.prisma.position.delete({ where: { id } });
    return { id, deleted: true };
  }

  private async checkDepartment(id: string, mustBeActive: boolean) {
    const d = await this.prisma.department.findUnique({ where: { id } });
    if (!d) throw new BadRequestException("Bo'lim topilmadi");
    if (mustBeActive && !d.isActive) throw new BadRequestException(`"${d.name}" bo'limi faol emas`);
    return d;
  }

  // Bir bo'limda bir xil nomli lavozim bo'lmasin (katta-kichik harf farqsiz)
  private async checkPositionName(name: string, departmentId: string, exceptId?: string) {
    const dup = await this.prisma.position.findFirst({
      where: { departmentId, name: { equals: name, mode: 'insensitive' }, id: exceptId ? { not: exceptId } : undefined },
    });
    if (dup) throw new ConflictException("Bu bo'limda shunday lavozim allaqachon bor");
  }

  private async checkHead(headId: string, departmentId?: string) {
    const e = await this.prisma.employee.findUnique({ where: { id: headId }, include: { headOf: true } });
    if (!e || !isWorking(e.status)) throw new BadRequestException('Boshliq sifatida tanlangan xodim topilmadi');
    if (e.headOf && e.headOf.id !== departmentId) throw new ConflictException(`${e.fullName} allaqachon "${e.headOf.name}" bo'limi boshlig'i`);
  }

  // ---------- Xodimlar ----------
  employeesBrief() {
    // Ishga qabul qilinmaganlar actor ham, tanlov ham bo'la olmaydi
    return this.prisma.employee.findMany({ where: { status: { notIn: [...NOT_HIRED] } }, select: EMP_BRIEF_ROW, orderBy: { fullName: 'asc' } });
  }

  // Bo'lim doirasidagi actor faqat o'z bo'limini ko'radi (so'ralgan departmentId e'tiborsiz)
  async employees(q: z.infer<typeof employeeListQuery>, a: ActorAccess) {
    const rows = await this.prisma.employee.findMany({
      where: {
        departmentId: deptScope(a) ?? q.departmentId,
        roleId: q.roleId,
        // "Qabul bekor qilindi" — faqat aniq so'ralsa (Q36)
        status: q.status ?? { not: 'hire_cancelled' },
        OR: q.q ? [{ fullName: { contains: q.q, mode: 'insensitive' } }, { email: { contains: q.q, mode: 'insensitive' } }] : undefined,
      },
      include: {
        department: { select: { id: true, name: true } },
        position: { select: { id: true, name: true } },
        manager: empBrief,
        role: { select: { id: true, name: true } },
      },
      orderBy: { fullName: 'asc' },
    });
    return rows.map((e) => hideEmployeeSalary(a, e));
  }

  async employee(id: string, a: ActorAccess) {
    const e = await this.prisma.employee.findUnique({
      where: { id },
      include: {
        department: true,
        position: true,
        manager: empBrief,
        role: { select: { id: true, name: true } },
        reports: empBrief,
        salaryHistory: { orderBy: { date: 'asc' } },
        events: { orderBy: { start: 'desc' }, include: { order: { select: { id: true, number: true, status: true } } } },
        orders: { orderBy: { date: 'desc' } },
        checklists: { include: { items: { orderBy: { position: 'asc' } } } },
        signals: { where: { closedAt: null }, orderBy: { date: 'desc' } },
        hrReports: { orderBy: { due: 'desc' } },
      },
    });
    if (!e) throw new NotFoundException('Xodim topilmadi');
    requireInScope(a, e.departmentId);
    return hideEmployeeSalary(a, e);
  }

  // Xodimni boshqarish: addEmployee + doira. Rolni faqat to'liq admin beradi (aks holda HR o'ziga admin rolini bera olardi)
  private async manageable(id: string, a: ActorAccess) {
    requireCan(a, 'addEmployee');
    const e = await this.prisma.employee.findUnique({ where: { id } });
    if (!e) throw new NotFoundException('Xodim topilmadi');
    requireInScope(a, e.departmentId);
    return e;
  }

  async createEmployee(dto: CreateEmployee, a: ActorAccess) {
    requireCan(a, 'addEmployee');
    requireInScope(a, dto.departmentId);
    if (dto.roleId) requireAdmin(a);
    await this.checkPlacement({ departmentId: dto.departmentId, positionId: dto.positionId, roleId: dto.roleId, managerId: dto.managerId });
    const { salary: rawSalary, orderNumber, ...data } = dto;
    // Maosh faqat 'edit' ruxsati bilan yoziladi; bo'lmasa xodim maoshsiz yaratiladi, keyin maosh o'zgarishi bilan kiritiladi
    const salary = a.salary === 'edit' ? rawSalary : undefined;
    const e = await this.prisma.employee.create({
      data: {
        ...data,
        salary: salary ?? null,
        salaryHistory: salary === undefined ? undefined : { create: { date: dto.hiredAt, amount: salary, reason: 'hire', orderNumber } },
      },
      include: { department: { select: { id: true, name: true } }, position: { select: { id: true, name: true } }, role: { select: { id: true, name: true } } },
    });
    return hideEmployeeSalary(a, e);
  }

  async updateEmployee(id: string, dto: UpdateEmployee, a: ActorAccess) {
    const cur = await this.manageable(id, a);
    if (dto.departmentId) requireInScope(a, dto.departmentId);
    if (dto.roleId !== undefined && dto.roleId !== cur.roleId) requireAdmin(a);
    if (dto.managerId === id) throw new BadRequestException("Xodim o'ziga o'zi rahbar bo'la olmaydi");
    // Faqat o'zgarayotgan qiymatlar tekshiriladi (eski faolsiz bo'limdagi xodimni tahrirlash mumkin)
    await this.checkPlacement({
      departmentId: dto.departmentId ?? cur.departmentId,
      positionId: dto.positionId ?? cur.positionId,
      roleId: dto.roleId !== undefined && dto.roleId !== cur.roleId ? dto.roleId : undefined,
      managerId: dto.managerId !== undefined && dto.managerId !== cur.managerId ? dto.managerId : undefined,
      checkActive: { department: dto.departmentId !== undefined && dto.departmentId !== cur.departmentId, position: dto.positionId !== undefined && dto.positionId !== cur.positionId },
    });
    const e = await this.prisma.employee.update({
      where: { id },
      data: dto,
      include: { department: { select: { id: true, name: true } }, position: { select: { id: true, name: true } }, role: { select: { id: true, name: true } } },
    });
    return hideEmployeeSalary(a, e);
  }

  // Faqat xato kiritilgan yozuv o'chiriladi: hodisasi, buyrug'i yoki davomati bor xodim — ishdan bo'shatiladi (Q12)
  async removeEmployee(id: string, a: ActorAccess) {
    const e = await this.manageable(id, a);
    const [events, orders, attendance] = await Promise.all([
      this.prisma.event.count({ where: { employeeId: id } }),
      this.prisma.order.count({ where: { employeeId: id } }),
      this.prisma.attendance.count({ where: { employeeId: id } }),
    ]);
    if (events || orders || attendance) {
      throw new ConflictException(
        `${e.fullName}da ${events} hodisa, ${orders} buyruq, ${attendance} kunlik davomat bor — o'chirish o'rniga ishdan bo'shating`,
      );
    }
    try {
      await this.prisma.employee.delete({ where: { id } });
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2003') {
        throw new ConflictException(
          `${e.fullName} tizimdagi boshqa yozuvlarga bog'langan (hodisa, buyruq, vakansiya, bitim…) — o'chirish o'rniga ishdan bo'shating`,
        );
      }
      throw err;
    }
    await removeFile(e.photoUrl);
    return { id, deleted: true };
  }

  // Rasmni almashtirish (file) yoki olib tashlash (null); eski fayl o'chiriladi
  async setPhoto(id: string, file: UploadedImage | null, a: ActorAccess) {
    const e = await this.manageable(id, a);
    let photoUrl: string | null = null;
    if (file) {
      const name = `${randomUUID()}${PHOTO_TYPES[file.mimetype]}`;
      await mkdir(PHOTO_DIR, { recursive: true });
      await writeFile(join(PHOTO_DIR, name), file.buffer);
      photoUrl = `/uploads/employees/${name}`;
    }
    const saved = await this.prisma.employee.update({ where: { id }, data: { photoUrl }, select: { id: true, photoUrl: true } });
    if (e.photoUrl !== photoUrl) await removeFile(e.photoUrl);
    return saved;
  }

  // Lavozim tanlangan bo'limga tegishli bo'lishi, bo'lim/lavozim/rol faol bo'lishi shart
  private async checkPlacement(p: {
    departmentId: string;
    positionId: string;
    roleId?: string | null;
    managerId?: string | null;
    checkActive?: { department: boolean; position: boolean };
  }) {
    const active = p.checkActive ?? { department: true, position: true };
    const dept = await this.checkDepartment(p.departmentId, active.department);
    const pos = await this.prisma.position.findUnique({ where: { id: p.positionId } });
    if (!pos) throw new BadRequestException('Lavozim topilmadi');
    if (pos.departmentId !== p.departmentId) throw new BadRequestException(`"${pos.name}" lavozimi "${dept.name}" bo'limiga tegishli emas`);
    if (active.position && !pos.isActive) throw new BadRequestException(`"${pos.name}" lavozimi faol emas`);
    if (p.roleId) {
      const role = await this.prisma.role.findUnique({ where: { id: p.roleId } });
      if (!role) throw new BadRequestException('Rol topilmadi');
      if (!role.isActive) throw new BadRequestException(`"${role.name}" roli faol emas`);
    }
    if (p.managerId) {
      const m = await this.prisma.employee.findUnique({ where: { id: p.managerId } });
      if (!m || !isWorking(m.status)) throw new BadRequestException('Rahbar sifatida tanlangan xodim topilmadi');
    }
  }

  // Maosh o'zgarishi — tarixga yoziladi
  async changeSalary(id: string, dto: z.infer<typeof salaryChangeSchema>, a: ActorAccess) {
    if (a.salary !== 'edit') forbid();
    const cur = await this.prisma.employee.findUnique({ where: { id }, select: { departmentId: true } });
    if (!cur) throw new NotFoundException('Xodim topilmadi');
    requireInScope(a, cur.departmentId);
    // Buyruqsiz (Q19, ADR-0002); holatga ta'sir qilmaydi
    return this.prisma.employee.update({
      where: { id },
      data: {
        salary: dto.amount,
        salaryHistory: { create: { date: dto.date, amount: dto.amount, reason: dto.reason, orderNumber: dto.orderNumber, note: dto.note || null } },
      },
      include: { salaryHistory: { orderBy: { date: 'asc' } } },
    });
  }

  // "Sinovdan o'tdi" (Q20, Q33): addEmployee; yangi maosh — faqat salary: 'edit' bilan, izoh majburiy (sxemada)
  async probationPass(id: string, dto: z.infer<typeof probationPassSchema>, a: ActorAccess) {
    const e = await this.manageable(id, a);
    if (dto.salary !== undefined && a.salary !== 'edit') forbid();
    const next = probationPassTarget(e);
    if (!next) throw new ConflictException(`${e.fullName} sinov muddatida emas`);
    const d = today();
    const saved = await this.prisma.employee.update({
      where: { id, status: e.status },
      data: {
        ...next,
        probationEnd: d,
        ...(dto.salary !== undefined && {
          salary: dto.salary,
          salaryHistory: { create: { date: d, amount: dto.salary, reason: 'probation_end', note: dto.note } },
        }),
      },
    });
    return hideEmployeeSalary(a, saved);
  }
}
