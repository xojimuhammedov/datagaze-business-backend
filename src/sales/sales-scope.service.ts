import { Injectable, NotFoundException } from '@nestjs/common';
import { NOT_WORKING } from '../hr/employee-status.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { OWNER_LEVELS } from './sales-access.js';

type Owner = { ownerId: string };

// Ruxsat tekshiruvi uchun: yozuv qaysi bitimga (mas'ulga) tegishli
@Injectable()
export class SalesScopeService {
  constructor(private readonly prisma: PrismaService) {}

  private found<T>(row: T | null, what: string): T {
    if (!row) throw new NotFoundException(`${what} topilmadi`);
    return row;
  }

  async deal(id: string): Promise<Owner> {
    return this.found(await this.prisma.deal.findUnique({ where: { id }, select: { ownerId: true } }), 'Bitim');
  }

  async pilot(id: string): Promise<Owner> {
    return this.found(await this.prisma.pilot.findUnique({ where: { id }, select: { deal: { select: { ownerId: true } } } }), 'Test').deal;
  }

  async clickup(id: string): Promise<Owner> {
    return this.found(await this.prisma.clickupTask.findUnique({ where: { id }, select: { pilot: { select: { deal: { select: { ownerId: true } } } } } }), 'Vazifa').pilot.deal;
  }

  async expense(id: string): Promise<Owner> {
    return this.found(await this.prisma.expense.findUnique({ where: { id }, select: { deal: { select: { ownerId: true } } } }), 'Xarajat').deal;
  }

  async tender(id: string): Promise<Owner> {
    return this.found(await this.prisma.tender.findUnique({ where: { id }, select: { deal: { select: { ownerId: true } } } }), 'Tender').deal;
  }

  async contract(id: string): Promise<Owner> {
    return this.found(await this.prisma.contract.findUnique({ where: { id }, select: { deal: { select: { ownerId: true } } } }), 'Shartnoma').deal;
  }

  async payment(id: string): Promise<Owner> {
    return this.found(await this.prisma.payment.findUnique({ where: { id }, select: { contract: { select: { deal: { select: { ownerId: true } } } } } }), "To'lov").contract.deal;
  }

  // Bitim mas'uli bo'la oladiganlar (spec Q7): ishlayotgan, roli faol va Sales darajasi rep / admin
  owners() {
    return this.prisma.employee.findMany({
      where: { status: { notIn: [...NOT_WORKING] }, role: { isActive: true, sales: { in: [...OWNER_LEVELS] } } },
      select: { id: true, fullName: true, departmentId: true },
      orderBy: { fullName: 'asc' },
    });
  }

  async isOwner(employeeId: string) {
    return (await this.owners()).some((e) => e.id === employeeId);
  }
}
