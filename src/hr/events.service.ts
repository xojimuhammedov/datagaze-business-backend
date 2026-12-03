import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { z } from 'zod';
import { addDays, today } from '../common/dates.js';
import type { Prisma } from '../generated/prisma/client.js';
import type { EventType, OrderType } from '../generated/prisma/enums.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type {
  cancelOrderSchema,
  CreateEvent,
  createOrderSchema,
  eventListQuery,
  orderListQuery,
  reportListQuery,
  submitReportSchema,
} from './hr.schemas.js';
import { empBrief } from './staff.service.js';

type Tx = Prisma.TransactionClient;

// TZ (src/mock/hr.js eventTypes): ikkinchi tasdiq, buyruq va hisobot talablari
export const EVENT_FLOW: Record<EventType, { name: string; l2: boolean; order: boolean; reportDays: number | null }> = {
  training: { name: 'Trening', l2: true, order: true, reportDays: 5 },
  trip: { name: 'Xizmat safari', l2: true, order: true, reportDays: 3 },
  day_off: { name: 'Dam olish (otgul)', l2: false, order: false, reportDays: null },
  sick: { name: 'Kasallik', l2: false, order: false, reportDays: null },
  vacation: { name: "Mehnat ta'tili", l2: true, order: true, reportDays: null },
};

const ORDER_PREFIX: Record<OrderType, string> = {
  hire: 'K', dismiss: 'K', salary: 'K', vacation: 'T', trip: 'S', training: 'TR', day_off: 'D', other: 'B',
};

const DAY = 86_400_000;

@Injectable()
export class EventsService {
  constructor(private readonly prisma: PrismaService) {}

  // ---------- Hodisalar ----------
  events(q: z.infer<typeof eventListQuery>) {
    return this.prisma.event.findMany({
      where: {
        employeeId: q.employeeId,
        type: q.type,
        status: q.status?.length ? { in: q.status } : undefined,
        // Davr bilan kesishadiganlar
        start: q.to ? { lte: q.to } : undefined,
        end: q.from ? { gte: q.from } : undefined,
      },
      include: { employee: { include: { department: { select: { id: true, name: true } } } }, order: { select: { id: true, number: true, status: true } } },
      orderBy: { start: 'desc' },
    });
  }

  async event(id: string) {
    const e = await this.prisma.event.findUnique({ where: { id }, include: { employee: true, order: true, reports: true } });
    if (!e) throw new NotFoundException('Hodisa topilmadi');
    return e;
  }

  createEvent(dto: CreateEvent) {
    const days = dto.days ?? Math.round((dto.end.getTime() - dto.start.getTime()) / DAY) + 1;
    return this.prisma.event.create({ data: { ...dto, days, status: 'submitted' } });
  }

  // 1-tasdiq → (2-tasdiq) → buyruq kerak bo'lsa order_pending (AI qoralama o'rniga avtomatik qoralama), aks holda active
  async approve(id: string) {
    return this.prisma.$transaction(async (tx) => {
      const e = await tx.event.findUniqueOrThrow({ where: { id } });
      const flow = EVENT_FLOW[e.type];
      if (e.status === 'submitted' && flow.l2) {
        return tx.event.update({ where: { id }, data: { status: 'approved_l1' } });
      }
      if (e.status !== 'submitted' && e.status !== 'approved_l1') throw new BadRequestException('Hodisa tasdiqlash bosqichida emas');
      if (flow.order) {
        // flow.order faqat training / trip / vacation uchun — ular OrderType'da ham bor
        const type = e.type as OrderType;
        await tx.order.create({
          data: { number: await this.nextOrderNumber(tx, type), type, employeeId: e.employeeId, date: today(), eventId: e.id },
        });
        return tx.event.update({ where: { id }, data: { status: 'order_pending' }, include: { order: true } });
      }
      return tx.event.update({ where: { id }, data: { status: 'active' } });
    });
  }

  async reject(id: string, reason: string) {
    const e = await this.prisma.event.findUniqueOrThrow({ where: { id } });
    if (!['draft', 'submitted', 'approved_l1', 'approved_l2'].includes(e.status)) throw new BadRequestException('Bu bosqichda rad etib bo‘lmaydi');
    return this.prisma.event.update({ where: { id }, data: { status: 'rejected', rejectReason: reason } });
  }

  async cancel(id: string) {
    const e = await this.prisma.event.findUniqueOrThrow({ where: { id } });
    if (['closed', 'rejected', 'cancelled'].includes(e.status)) throw new BadRequestException('Hodisa yakunlangan');
    return this.prisma.event.update({ where: { id }, data: { status: 'cancelled' } });
  }

  // ---------- Buyruqlar ----------
  orders(q: z.infer<typeof orderListQuery>) {
    return this.prisma.order.findMany({
      where: { status: q.status, type: q.type, employeeId: q.employeeId },
      include: { employee: empBrief, signedBy: empBrief, event: true },
      orderBy: { date: 'desc' },
    });
  }

  async order(id: string) {
    const o = await this.prisma.order.findUnique({ where: { id }, include: { employee: { include: { position: true, department: true } }, signedBy: empBrief, event: true } });
    if (!o) throw new NotFoundException('Buyruq topilmadi');
    return o;
  }

  createOrder(dto: z.infer<typeof createOrderSchema>) {
    return this.prisma.$transaction(async (tx) =>
      tx.order.create({ data: { ...dto, number: dto.number ?? (await this.nextOrderNumber(tx, dto.type)) } }),
    );
  }

  async reviewOrder(id: string) {
    const o = await this.prisma.order.findUniqueOrThrow({ where: { id } });
    if (o.status !== 'draft') throw new BadRequestException('Faqat qoralama tekshiriladi');
    return this.prisma.order.update({ where: { id }, data: { status: 'reviewed' } });
  }

  // Imzolash: bog'langan hodisa faollashadi, safar/trening uchun hisobot muddati qo'yiladi
  async signOrder(id: string, actor: string) {
    return this.prisma.$transaction(async (tx) => {
      const o = await tx.order.findUniqueOrThrow({ where: { id }, include: { event: true } });
      if (o.status !== 'draft' && o.status !== 'reviewed') throw new BadRequestException('Buyruq imzolash bosqichida emas');
      const signed = await tx.order.update({ where: { id }, data: { status: 'signed', signedById: actor } });
      const ev = o.event;
      if (ev && ev.status === 'order_pending') {
        await tx.event.update({ where: { id: ev.id }, data: { status: 'active' } });
        const days = EVENT_FLOW[ev.type].reportDays;
        if (days) await tx.report.create({ data: { eventId: ev.id, employeeId: ev.employeeId, due: addDays(ev.end, days) } });
      }
      if (o.type === 'dismiss') await tx.employee.update({ where: { id: o.employeeId }, data: { status: 'dismissed', dismissedAt: o.date } });
      return signed;
    });
  }

  async cancelOrder(id: string, dto: z.infer<typeof cancelOrderSchema>) {
    const o = await this.prisma.order.findUniqueOrThrow({ where: { id } });
    if (o.status === 'cancelled') throw new BadRequestException('Buyruq allaqachon bekor qilingan');
    return this.prisma.order.update({ where: { id }, data: { status: 'cancelled', replacedBy: dto.replacedBy } });
  }

  private async nextOrderNumber(tx: Tx, type: OrderType) {
    const prefix = `${ORDER_PREFIX[type]}-${today().getUTCFullYear()}/`;
    const rows = await tx.order.findMany({ where: { number: { startsWith: prefix } }, select: { number: true } });
    const max = rows.reduce((m, r) => Math.max(m, Number(r.number.slice(prefix.length).split('-')[0]) || 0), 0);
    return `${prefix}${String(max + 1).padStart(3, '0')}`;
  }

  // ---------- Hisobotlar ----------
  reports(q: z.infer<typeof reportListQuery>) {
    return this.prisma.report.findMany({
      where: { status: q.status, employeeId: q.employeeId },
      include: { employee: empBrief, event: true },
      orderBy: { due: 'asc' },
    });
  }

  async submitReport(id: string, dto: z.infer<typeof submitReportSchema>) {
    const r = await this.prisma.report.findUniqueOrThrow({ where: { id } });
    if (r.status !== 'due' && r.status !== 'returned') throw new BadRequestException('Hisobot allaqachon topshirilgan');
    return this.prisma.report.update({ where: { id }, data: { ...dto, status: 'submitted', submittedAt: today() } });
  }

  async reviewReport(id: string, accept: boolean) {
    return this.prisma.$transaction(async (tx) => {
      const r = await tx.report.findUniqueOrThrow({ where: { id } });
      if (r.status !== 'submitted') throw new BadRequestException('Faqat topshirilgan hisobot ko‘rib chiqiladi');
      const updated = await tx.report.update({ where: { id }, data: { status: accept ? 'accepted' : 'returned' } });
      if (accept && r.eventId) {
        await tx.event.updateMany({ where: { id: r.eventId, status: { in: ['active', 'report_due'] } }, data: { status: 'closed' } });
      }
      return updated;
    });
  }
}
