import { BadRequestException, ForbiddenException, Injectable, Logger, NotFoundException, type OnApplicationBootstrap } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { randomUUID } from 'node:crypto';
import { mkdir, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { z } from 'zod';
import { type ActorAccess, canApproveEvent, canRejectEvent, canSeeEvent, eventScopeWhere, forbid, isAdmin } from '../common/access.js';
import { addDays, today, ymd } from '../common/dates.js';
import type { EventTypeConfig, Prisma } from '../generated/prisma/client.js';
import type { EventStatus, EventType, OrderType } from '../generated/prisma/enums.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type {
  cancelOrderSchema,
  CreateEvent,
  createOrderSchema,
  eventListQuery,
  orderListQuery,
  reportListQuery,
  submitReportSchema,
  UpdateEvent,
} from './hr.schemas.js';
import { ORDER_EVENT_TYPES } from './settings.service.js';
import { empBrief, UPLOADS_DIR } from './staff.service.js';

type Tx = Prisma.TransactionClient;
type Db = PrismaService | Tx;

const ORDER_PREFIX: Record<OrderType, string> = {
  hire: 'K', dismiss: 'K', salary: 'K', vacation: 'T', trip: 'S', training: 'TR', day_off: 'D', other: 'B',
};

const DAY = 86_400_000;
const FINAL: EventStatus[] = ['closed', 'rejected', 'cancelled'];
const REJECTABLE: EventStatus[] = ['draft', 'submitted', 'approved_l1', 'approved_l2'];

// ---------- Hodisa fayllari ----------
const EVENT_DIR = join(UPLOADS_DIR, 'events');
const FILE_TYPES: Record<string, string> = { 'application/pdf': '.pdf', 'image/jpeg': '.jpg', 'image/png': '.png' };
export type UploadedDoc = { buffer: Buffer; mimetype: string; size: number; originalname: string };
export const eventFileUpload = {
  limits: { fileSize: 10 * 1024 * 1024, files: 1 },
  fileFilter: (_req: unknown, file: { mimetype: string }, cb: (err: Error | null, ok: boolean) => void) =>
    FILE_TYPES[file.mimetype] ? cb(null, true) : cb(new BadRequestException('Faqat PDF, JPG yoki PNG fayl yuklash mumkin'), false),
};

// Turga xos majburiy maydonlar (frontend formasidagi *)
const REQUIRED: Record<EventType, { key: 'title' | 'place' | 'purpose' | 'end'; label: string }[]> = {
  training: [{ key: 'title', label: 'Trening nomi' }, { key: 'end', label: 'Tugash sanasi' }],
  trip: [{ key: 'place', label: 'Joy' }, { key: 'end', label: 'Tugash sanasi' }, { key: 'purpose', label: 'Maqsad' }],
  day_off: [{ key: 'purpose', label: 'Sabab' }],
  sick: [],
  vacation: [{ key: 'end', label: 'Tugash sanasi' }],
};

const listInclude = {
  employee: { select: { id: true, fullName: true, departmentId: true, department: { select: { id: true, name: true } } } },
  order: { select: { id: true, number: true, status: true } },
} as const;

const detailInclude = {
  ...listInclude,
  order: true,
  reports: true,
  files: { orderBy: { createdAt: 'asc' }, include: { uploadedBy: empBrief } },
  createdBy: empBrief,
  approvedL1By: empBrief,
  approvedL2By: empBrief,
  rejectedBy: empBrief,
} as const;

type EventWithEmployee = { status: EventStatus; type: EventType; employeeId: string; employee: { departmentId: string } };
const ref = (e: EventWithEmployee) => ({ status: e.status, type: e.type, employeeId: e.employeeId, employeeDeptId: e.employee.departmentId });

@Injectable()
export class EventsService implements OnApplicationBootstrap {
  private readonly log = new Logger(EventsService.name);

  constructor(private readonly prisma: PrismaService) {}

  // ---------- Sozlamalar ----------
  async typeConfig(type: EventType, db: Db = this.prisma): Promise<EventTypeConfig> {
    const c = await db.eventTypeConfig.findUnique({ where: { type } });
    if (!c) throw new BadRequestException(`Hodisa turi sozlanmagan: ${type}`);
    return c;
  }

  // ---------- Avtomatik holatlar (kunlik) ----------
  onApplicationBootstrap() {
    void this.refreshStatuses().catch((err: unknown) => this.log.error(`Hodisa holatlarini yangilab bo'lmadi: ${String(err)}`));
  }

  @Cron('5 0 * * *', { timeZone: 'Asia/Tashkent' })
  async refreshStatuses() {
    const d = today();
    // Hisobot muddati o'tdi, hisobot qabul qilinmagan → report_due
    const due = await this.prisma.event.updateMany({
      where: { status: 'active', reports: { some: { status: { in: ['due', 'returned'] }, due: { lt: d } } } },
      data: { status: 'report_due' },
    });
    // Hisobot kerak bo'lmagan hodisa tugadi → closed (majburiy hujjati yuklanmaganlar ochiq qoladi)
    const docsTypes = (await this.prisma.eventTypeConfig.findMany({ where: { docsRequired: true }, select: { type: true } })).map((c) => c.type);
    const closed = await this.prisma.event.updateMany({
      where: {
        status: 'active',
        end: { lt: d },
        reports: { none: {} },
        OR: [{ type: { notIn: docsTypes } }, { files: { some: {} } }],
      },
      data: { status: 'closed' },
    });
    if (due.count || closed.count) this.log.log(`Hodisalar: ${due.count} → report_due, ${closed.count} → closed`);
    return { reportDue: due.count, closed: closed.count };
  }

  // ---------- Hodisalar ----------
  async events(q: z.infer<typeof eventListQuery>, a: ActorAccess) {
    const rows = await this.prisma.event.findMany({
      where: {
        AND: [
          eventScopeWhere(a),
          {
            employeeId: q.employeeId,
            employee: q.departmentId ? { departmentId: q.departmentId } : undefined,
            type: q.type,
            status: q.pendingMine ? { in: ['submitted', 'approved_l1'] } : q.status?.length ? { in: q.status } : undefined,
            // Davr bilan kesishadiganlar
            start: q.to ? { lte: q.to } : undefined,
            end: q.from ? { gte: q.from } : undefined,
          },
        ],
      },
      include: listInclude,
      orderBy: { start: 'desc' },
    });
    const out = rows.map((e) => this.view(e, a));
    return q.pendingMine ? out.filter((e) => e.canApprove) : out;
  }

  async event(id: string, a: ActorAccess) {
    const e = await this.prisma.event.findUnique({ where: { id }, include: detailInclude });
    if (!e) throw new NotFoundException('Hodisa topilmadi');
    if (!canSeeEvent(a, ref(e)) && e.createdById !== a.id) forbid();
    return this.view(e, a);
  }

  private view<T extends EventWithEmployee>(e: T, a: ActorAccess) {
    return { ...e, canApprove: canApproveEvent(a, ref(e)), canReject: canRejectEvent(a, ref(e)) };
  }

  private async detail(id: string, a: ActorAccess, db: Db = this.prisma) {
    const e = await db.event.findUniqueOrThrow({ where: { id }, include: detailInclude });
    return this.view(e, a);
  }

  private requireFields(type: EventType, v: { title?: string | null; place?: string | null; purpose?: string | null; end?: Date | null }) {
    const missing = REQUIRED[type].filter((f) => !v[f.key]).map((f) => f.label);
    if (missing.length) throw new BadRequestException(`Majburiy maydonlar to'ldirilmagan: ${missing.join(', ')}`);
  }

  private checkDates(cfg: EventTypeConfig, start: Date) {
    const d = today();
    if (!cfg.allowBackdate && start < d) throw new BadRequestException("Boshlanish sanasi o'tgan kun bo'lmasin");
    if (cfg.type === 'sick' && start > d) throw new BadRequestException('Kasallik boshlanishi bugundan keyin bo‘lmasin');
  }

  // Ogohlantirishlar — bloklamaydi
  private async warnings(e: { id?: string; employeeId: string; type: EventType; start: Date; end: Date; days: number }) {
    const out: string[] = [];
    if (e.type === 'vacation') {
      const emp = await this.prisma.employee.findUniqueOrThrow({ where: { id: e.employeeId }, select: { leaveBalance: true } });
      if (e.days > emp.leaveBalance) out.push(`Ta'til qoldig'i ${emp.leaveBalance} kun, so'ralgan ${e.days} kun`);
    }
    const overlap = await this.prisma.event.findMany({
      where: {
        employeeId: e.employeeId,
        id: e.id ? { not: e.id } : undefined,
        status: { notIn: ['draft', ...FINAL] },
        start: { lte: e.end },
        end: { gte: e.start },
      },
      select: { start: true, end: true, type: true },
    });
    const names = new Map((await this.prisma.eventTypeConfig.findMany({ select: { type: true, name: true } })).map((c) => [c.type, c.name]));
    for (const o of overlap) out.push(`Sanalar kesishadi: ${names.get(o.type) ?? o.type} ${ymd(o.start)} – ${ymd(o.end)}`);
    return out;
  }

  async createEvent(dto: CreateEvent, a: ActorAccess) {
    const { draft, ...data } = dto;
    const emp = await this.prisma.employee.findUnique({ where: { id: dto.employeeId }, select: { departmentId: true, status: true } });
    if (!emp) throw new BadRequestException('Xodim topilmadi');
    if (!canSeeEvent(a, { employeeId: dto.employeeId, employeeDeptId: emp.departmentId })) forbid();
    if (emp.status === 'dismissed') throw new BadRequestException('Ishdan bo‘shatilgan xodimga hodisa yaratib bo‘lmaydi');
    const cfg = await this.typeConfig(dto.type);
    if (!cfg.isActive) throw new BadRequestException(`"${cfg.name}" turi faol emas`);
    if (!draft) this.requireFields(dto.type, dto);
    this.checkDates(cfg, dto.start);
    const end = dto.end ?? dto.start;
    const days = Math.round((end.getTime() - dto.start.getTime()) / DAY) + 1;
    const ev = await this.prisma.event.create({
      data: { ...data, end, days, status: draft ? 'draft' : 'submitted', createdById: a.id },
    });
    const warnings = await this.warnings(ev);
    return { ...(await this.detail(ev.id, a)), warnings };
  }

  // Qoralama yoki hali tasdiqlanmagan so'rovni muallif / xodimning o'zi tahrirlaydi.
  // Faol kasallik (allowBackdate turi) — faqat tugash sanasi yangilanadi (xodim yoki 1-bosqich tasdiqlovchisi).
  async updateEvent(id: string, dto: UpdateEvent, a: ActorAccess) {
    const e = await this.prisma.event.findUnique({ where: { id }, include: { employee: { select: { departmentId: true } } } });
    if (!e) throw new NotFoundException('Hodisa topilmadi');
    const cfg = await this.typeConfig(e.type);
    const own = e.createdById === a.id || e.employeeId === a.id;
    const editable = e.status === 'draft' || (e.status === 'submitted' && !e.approvedL1ById);
    const extendSick = cfg.allowBackdate && (e.status === 'active' || e.status === 'submitted' || e.status === 'approved_l1');
    if (!editable) {
      if (!extendSick) throw new BadRequestException('Bu bosqichda hodisani tahrirlab bo‘lmaydi');
      const keys = Object.keys(dto).filter((k) => dto[k as keyof UpdateEvent] !== undefined);
      if (keys.some((k) => k !== 'end')) throw new BadRequestException('Bu bosqichda faqat tugash sanasini o‘zgartirish mumkin');
      const approver = !!a.can.approveL1 && canSeeEvent(a, ref(e));
      if (!own && !approver) forbid();
    } else if (!own) forbid();

    const start = dto.start ?? e.start;
    const end = dto.end ?? (dto.start && e.end < dto.start ? dto.start : e.end);
    if (end < start) throw new BadRequestException('Tugash sanasi boshlanishdan oldin bo‘lmasin');
    if (dto.start) this.checkDates(cfg, start);
    const merged = { ...e, ...dto, start, end };
    if (e.status !== 'draft') this.requireFields(e.type, merged);
    const days = Math.round((end.getTime() - start.getTime()) / DAY) + 1;
    await this.prisma.event.update({ where: { id }, data: { ...dto, start, end, days } });
    const warnings = await this.warnings({ id, employeeId: e.employeeId, type: e.type, start, end, days });
    return { ...(await this.detail(id, a)), warnings };
  }

  async submit(id: string, a: ActorAccess) {
    const e = await this.prisma.event.findUniqueOrThrow({ where: { id } });
    if (e.status !== 'draft') throw new BadRequestException('Faqat qoralama yuboriladi');
    if (e.createdById !== a.id && e.employeeId !== a.id) forbid();
    const cfg = await this.typeConfig(e.type);
    if (!cfg.isActive) throw new BadRequestException(`"${cfg.name}" turi faol emas`);
    this.requireFields(e.type, e);
    this.checkDates(cfg, e.start);
    await this.prisma.event.update({ where: { id }, data: { status: 'submitted' } });
    return this.detail(id, a);
  }

  // 1-tasdiq → (2-tasdiq, agar l2Approver) → buyruq kerak bo'lsa order_pending, aks holda active
  async approve(id: string, a: ActorAccess) {
    return this.prisma.$transaction(async (tx) => {
      const e = await tx.event.findUniqueOrThrow({ where: { id }, include: { employee: { select: { departmentId: true } } } });
      if (e.status !== 'submitted' && e.status !== 'approved_l1') throw new BadRequestException('Hodisa tasdiqlash bosqichida emas');
      if (e.employeeId === a.id) throw new ForbiddenException("O'z hodisangizni tasdiqlay olmaysiz");
      if (!canApproveEvent(a, ref(e))) forbid();
      const cfg = await this.typeConfig(e.type, tx);
      const now = new Date();
      if (e.status === 'submitted') {
        await tx.event.update({ where: { id }, data: { approvedL1ById: a.id, approvedL1At: now } });
        if (cfg.l2Approver) {
          await tx.event.update({ where: { id }, data: { status: 'approved_l1' } });
          return this.detail(id, a, tx);
        }
      } else {
        await tx.event.update({ where: { id }, data: { approvedL2ById: a.id, approvedL2At: now } });
      }
      if (cfg.orderRequired && ORDER_EVENT_TYPES.includes(e.type)) {
        const type = e.type as OrderType;
        await tx.order.create({
          data: { number: await this.nextOrderNumber(tx, type), type, employeeId: e.employeeId, date: today(), eventId: e.id },
        });
        await tx.event.update({ where: { id }, data: { status: 'order_pending' } });
      } else {
        await this.activate(tx, e, cfg);
      }
      return this.detail(id, a, tx);
    });
  }

  // Faollashtirish: hisobot muddati (reportDays), ta'til qoldig'idan ayirish
  private async activate(tx: Tx, e: { id: string; type: EventType; employeeId: string; end: Date; days: number }, cfg: EventTypeConfig) {
    await tx.event.update({ where: { id: e.id }, data: { status: 'active' } });
    if (cfg.reportDays) await tx.report.create({ data: { eventId: e.id, employeeId: e.employeeId, due: addDays(e.end, cfg.reportDays) } });
    if (e.type === 'vacation') await tx.employee.update({ where: { id: e.employeeId }, data: { leaveBalance: { decrement: e.days } } });
  }

  async reject(id: string, reason: string, a: ActorAccess) {
    const e = await this.prisma.event.findUniqueOrThrow({ where: { id }, include: { employee: { select: { departmentId: true } } } });
    if (!REJECTABLE.includes(e.status)) throw new BadRequestException('Bu bosqichda rad etib bo‘lmaydi');
    if (!canRejectEvent(a, ref(e))) forbid();
    await this.prisma.event.update({ where: { id }, data: { status: 'rejected', rejectReason: reason, rejectedById: a.id, rejectedAt: new Date() } });
    return this.detail(id, a);
  }

  // Muallif — faqat draft/submitted; boshqa bosqichlarda — admin. Imzolanmagan buyruq ham bekor bo'ladi, ta'til qoldig'i qaytadi.
  async cancel(id: string, a: ActorAccess) {
    return this.prisma.$transaction(async (tx) => {
      const e = await tx.event.findUniqueOrThrow({ where: { id }, include: { order: true } });
      if (FINAL.includes(e.status)) throw new BadRequestException('Hodisa yakunlangan');
      const own = e.createdById === a.id || e.employeeId === a.id;
      if (!isAdmin(a) && !(own && (e.status === 'draft' || e.status === 'submitted'))) forbid();
      if (e.order && (e.order.status === 'draft' || e.order.status === 'reviewed')) {
        await tx.order.update({ where: { id: e.order.id }, data: { status: 'cancelled' } });
      }
      if (e.type === 'vacation' && (e.status === 'active' || e.status === 'report_due')) {
        await tx.employee.update({ where: { id: e.employeeId }, data: { leaveBalance: { increment: e.days } } });
      }
      await tx.event.update({ where: { id }, data: { status: 'cancelled' } });
      return this.detail(id, a, tx);
    });
  }

  // ---------- Fayllar ----------
  async addFile(id: string, file: UploadedDoc, a: ActorAccess) {
    const e = await this.prisma.event.findUnique({ where: { id }, include: { employee: { select: { departmentId: true } } } });
    if (!e) throw new NotFoundException('Hodisa topilmadi');
    if (!canSeeEvent(a, ref(e)) && e.createdById !== a.id) forbid();
    if (e.status === 'rejected' || e.status === 'cancelled') throw new BadRequestException('Bekor qilingan hodisaga fayl yuklab bo‘lmaydi');
    const name = `${randomUUID()}${FILE_TYPES[file.mimetype]}`;
    await mkdir(EVENT_DIR, { recursive: true });
    await writeFile(join(EVENT_DIR, name), file.buffer);
    return this.prisma.eventFile.create({
      data: { eventId: id, name: Buffer.from(file.originalname, 'latin1').toString('utf8'), url: `/uploads/events/${name}`, size: file.size, uploadedById: a.id },
      include: { uploadedBy: empBrief },
    });
  }

  async removeFile(id: string, fileId: string, a: ActorAccess) {
    const f = await this.prisma.eventFile.findFirst({ where: { id: fileId, eventId: id }, include: { event: { select: { employeeId: true } } } });
    if (!f) throw new NotFoundException('Fayl topilmadi');
    if (f.uploadedById !== a.id && f.event.employeeId !== a.id && !isAdmin(a)) forbid();
    await this.prisma.eventFile.delete({ where: { id: fileId } });
    if (f.url.startsWith('/uploads/events/')) await unlink(join(EVENT_DIR, f.url.slice('/uploads/events/'.length))).catch(() => undefined);
    return { id: fileId };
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
      if (ev && ev.status === 'order_pending') await this.activate(tx, ev, await this.typeConfig(ev.type, tx));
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
      if (accept && r.eventId) await this.requireDocs(tx, r.eventId);
      const updated = await tx.report.update({ where: { id }, data: { status: accept ? 'accepted' : 'returned' } });
      if (accept && r.eventId) {
        await tx.event.updateMany({ where: { id: r.eventId, status: { in: ['active', 'report_due'] } }, data: { status: 'closed' } });
      }
      return updated;
    });
  }

  // docsRequired turida fayl yuklanmagan bo'lsa hodisani yopib bo'lmaydi
  private async requireDocs(tx: Tx, eventId: string) {
    const e = await tx.event.findUniqueOrThrow({ where: { id: eventId }, select: { type: true, _count: { select: { files: true } } } });
    const cfg = await this.typeConfig(e.type, tx);
    if (cfg.docsRequired && !e._count.files) {
      throw new BadRequestException(e.type === 'sick' ? 'Kasallik varaqasi yuklanmagan' : `Talab qilinadigan hujjat yuklanmagan${cfg.docsNote ? `: ${cfg.docsNote}` : ''}`);
    }
  }
}
