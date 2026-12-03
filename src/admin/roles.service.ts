import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { CreateRole, UpdateRole } from './admin.schemas.js';
import { EMPTY_CAN, type RoleCan } from './permissions.js';

type RoleState = { isActive: boolean; pages: string[]; can: unknown };

// To'liq admin: "Admin sozlamalari" sahifasi + admin: 'all' + faol
const isFullAdmin = (r: RoleState) => r.isActive && r.pages.includes('admin') && (r.can as RoleCan)?.admin === 'all';

@Injectable()
export class RolesService {
  constructor(private readonly prisma: PrismaService) {}

  roles(active?: boolean, q?: string) {
    return this.prisma.role.findMany({
      where: {
        isActive: active,
        OR: q ? [{ name: { contains: q, mode: 'insensitive' } }, { description: { contains: q, mode: 'insensitive' } }] : undefined,
      },
      include: { _count: { select: { employees: { where: { status: { not: 'dismissed' } } } } } },
      orderBy: [{ isSystem: 'desc' }, { createdAt: 'asc' }],
    });
  }

  async role(id: string) {
    const r = await this.prisma.role.findUnique({
      where: { id },
      include: {
        employees: {
          where: { status: { not: 'dismissed' } },
          select: { id: true, fullName: true, department: { select: { id: true, name: true } }, position: { select: { id: true, name: true } } },
          orderBy: { fullName: 'asc' },
        },
      },
    });
    if (!r) throw new NotFoundException('Rol topilmadi');
    return r;
  }

  createRole(dto: CreateRole) {
    return this.prisma.role.create({
      data: {
        name: dto.name,
        description: dto.description ?? null,
        scope: dto.scope ?? 'all',
        salary: dto.salary ?? null,
        sales: dto.sales ?? null,
        pages: dto.pages ?? [],
        can: { ...EMPTY_CAN, ...dto.can } as Prisma.InputJsonValue,
        isActive: dto.isActive ?? true,
        isSystem: false,
      },
    });
  }

  async updateRole(id: string, dto: UpdateRole) {
    return this.prisma.$transaction(async (tx) => {
      const cur = await tx.role.findUnique({ where: { id } });
      if (!cur) throw new NotFoundException('Rol topilmadi');
      const can = dto.can ? { ...EMPTY_CAN, ...(cur.can as RoleCan), ...dto.can } : (cur.can as RoleCan);
      const next: RoleState = { isActive: dto.isActive ?? cur.isActive, pages: dto.pages ?? cur.pages, can };
      // Tizimda kamida bitta to'liq admin rol qolishi shart — aks holda sozlamalarga hech kim kira olmaydi
      if (isFullAdmin(cur) && !isFullAdmin(next)) {
        const others = await tx.role.findMany({ where: { id: { not: id }, isActive: true } });
        if (!others.some(isFullAdmin)) {
          throw new ConflictException("Bu yagona to'liq admin rol: uni o'chirib bo'lmaydi va admin ruxsatini olib tashlab bo'lmaydi");
        }
      }
      return tx.role.update({
        where: { id },
        data: { ...dto, can: can as Prisma.InputJsonValue },
      });
    });
  }

  async removeRole(id: string) {
    const r = await this.prisma.role.findUnique({ where: { id }, include: { _count: { select: { employees: true } } } });
    if (!r) throw new NotFoundException('Rol topilmadi');
    if (r.isSystem) throw new BadRequestException("Tizim rolini o'chirib bo'lmaydi — faolsizlantirish mumkin");
    if (r._count.employees) throw new ConflictException(`Rolga ${r._count.employees} ta xodim biriktirilgan — avval ularni boshqa rolga o'tkazing`);
    if (isFullAdmin(r)) {
      const others = await this.prisma.role.findMany({ where: { id: { not: id }, isActive: true } });
      if (!others.some(isFullAdmin)) throw new ConflictException("Bu yagona to'liq admin rol: uni o'chirib bo'lmaydi");
    }
    await this.prisma.role.delete({ where: { id } });
    return { id, deleted: true };
  }
}
