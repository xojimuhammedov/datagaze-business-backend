import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { z } from 'zod';
import type { EventType } from '../generated/prisma/enums.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { rejectReasonSchema, updateEventTypeSchema, updateRejectReasonSchema } from './hr.schemas.js';

// Buyruq yaratiladigan hodisa turlari (OrderType enumida bor). sick uchun buyruq turi yo'q.
export const ORDER_EVENT_TYPES: readonly EventType[] = ['training', 'trip', 'vacation', 'day_off'];

// HR spravochniklari: rad sabablari, hodisa turlari sozlamalari
@Injectable()
export class HrSettingsService {
  constructor(private readonly prisma: PrismaService) {}

  // ---------- Rad sabablari ----------
  rejectReasons(active?: boolean) {
    return this.prisma.rejectReason.findMany({ where: { isActive: active }, orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }] });
  }

  createRejectReason(dto: z.infer<typeof rejectReasonSchema>) {
    return this.prisma.rejectReason.create({ data: dto });
  }

  updateRejectReason(id: string, dto: z.infer<typeof updateRejectReasonSchema>) {
    return this.prisma.rejectReason.update({ where: { id }, data: dto });
  }

  // Ariza rejectReason — nom nusxasi (snapshot), shuning uchun to'g'ridan-to'g'ri o'chiriladi
  async removeRejectReason(id: string) {
    await this.prisma.rejectReason.delete({ where: { id } });
    return { id };
  }

  // ---------- Hodisa turlari ----------
  eventTypes(active?: boolean) {
    return this.prisma.eventTypeConfig.findMany({ where: { isActive: active }, orderBy: { type: 'asc' } });
  }

  async updateEventType(type: EventType, dto: z.infer<typeof updateEventTypeSchema>) {
    const cur = await this.prisma.eventTypeConfig.findUnique({ where: { type } });
    if (!cur) throw new NotFoundException('Hodisa turi topilmadi');
    if (dto.orderRequired && !ORDER_EVENT_TYPES.includes(type)) throw new BadRequestException('Bu hodisa turi uchun buyruq turi mavjud emas');
    return this.prisma.eventTypeConfig.update({ where: { type }, data: dto });
  }
}
