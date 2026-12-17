import { BadRequestException, ConflictException, ForbiddenException, Injectable, Logger, NotFoundException, type OnApplicationBootstrap } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { randomUUID } from 'node:crypto';
import { mkdir, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { z } from 'zod';
import { type ActorAccess, actorFromRow, deptScope, forbid, isAdmin, requireCan, requireInScope } from '../common/access.js';
import { addDays, today, ymd } from '../common/dates.js';
import { claimed } from '../common/transition.js';
import type { EventTypeConfig, Prisma } from '../generated/prisma/client.js';
import type { EventStatus, EventType, OrderType, ReportStatus } from '../generated/prisma/enums.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type {
  cancelOrderSchema,
  CreateEvent,
  createOrderSchema,
  dismissSchema,
  eventListQuery,
  orderListQuery,
  reportListQuery,
  submitReportSchema,
  UpdateEvent,
  updateOrderSchema,
} from './hr.schemas.js';
import {
  actions,
  advance,
  canSee,
  cancelEffects,
  FINAL_STATUSES,
  fillsStage,
  inScope,
  pendingStage,
  reportActions,
  scopeWhere,
  type Stage,
  stageKind,
  type WorkflowEvent,
} from './event-workflow.js';
import { DISMISSABLE, dismissTakesEffect, hireOrderEffect, isWorking, LEAVE_EVENT_TYPES, leaveTransition, NOT_WORKING } from './employee-status.js';
import { orderActions, orderText } from './order-templates.js';
import { empBrief, empNoSalary, UPLOADS_DIR } from './staff.service.js';

export type Tx = Prisma.TransactionClient;
type Db = PrismaService | Tx;

const ORDER_PREFIX: Record<OrderType, string> = {
  hire: 'K', dismiss: 'K', salary: 'K', vacation: 'T', trip: 'S', training: 'TR', day_off: 'D', other: 'B',
};

const DAY = 86_400_000;

// ---------- Hodisa fayllari ----------
const EVENT_DIR = join(UPLOADS_DIR, 'events');
const REPORT_DIR = join(UPLOADS_DIR, 'reports');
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
  reports: { include: { files: { orderBy: { createdAt: 'asc' }, include: { uploadedBy: empBrief } } } },
  files: { orderBy: { createdAt: 'asc' }, include: { uploadedBy: empBrief } },
  createdBy: empBrief,
  approvedL1By: empBrief,
  approvedL2By: empBrief,
  rejectedBy: empBrief,
} as const;

type EventRow = {
  status: EventStatus;
  type: EventType;
  employeeId: string;
  createdById: string | null;
  approvedL1ById: string | null;
  employee: { departmentId: string };
};
const wf = (e: EventRow): WorkflowEvent => ({
  status: e.status,
  type: e.type,
  employeeId: e.employeeId,
  employeeDeptId: e.employee.departmentId,
  createdById: e.createdById,
  approvedL1ById: e.approvedL1ById,
});
type Activatable = { id: string; type: EventType; employeeId: string; end: Date; days: number };
type DetailRow = Prisma.EventGetPayload<{ include: typeof detailInclude }>;

const withDept = { employee: { select: { departmentId: true } } } as const;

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
    const staff = await this.refreshEmployeeStatuses(d);
    return { reportDue: due.count, closed: closed.count, ...staff };
  }

  // Xodim holatlari (ADR-0002, Q11, Q20): avval bo'shatish (oxirgi ish kuni o'tdi), keyin ta'til / kasallik.
  // Holat sanalardan qayta hisoblanmaydi — sinov muddati faqat "Sinovdan o'tdi" bilan tugaydi
  private async refreshEmployeeStatuses(d: Date) {
    const signed = await this.prisma.order.findMany({
      where: { type: 'dismiss', status: 'signed', employee: { status: { notIn: [...NOT_WORKING] } } },
      select: { employeeId: true, date: true },
    });
    let dismissed = 0;
    for (const o of signed.filter((x) => dismissTakesEffect(x.date, d))) {
      await this.prisma.employee.update({ where: { id: o.employeeId }, data: { status: 'dismissed', dismissedAt: o.date, statusBeforeLeave: null } });
      dismissed++;
    }
    // Bugun faol ta'til / kasallik hodisasi bor xodimlar
    const leaving = new Set(
      (
        await this.prisma.event.findMany({
          where: { type: { in: [...LEAVE_EVENT_TYPES] }, status: 'active', start: { lte: d }, end: { gte: d } },
          select: { employeeId: true },
        })
      ).map((e) => e.employeeId),
    );
    const rows = await this.prisma.employee.findMany({
      where: { OR: [{ status: 'on_leave' }, { id: { in: [...leaving] }, status: { in: ['active', 'probation'] } }] },
      select: { id: true, status: true, statusBeforeLeave: true },
    });
    let leave = 0;
    for (const r of rows) {
      const next = leaveTransition(r, leaving.has(r.id));
      if (!next) continue;
      await this.prisma.employee.updateMany({ where: { id: r.id, status: r.status }, data: next });
      leave++;
    }
    if (dismissed || leave) this.log.log(`Xodimlar: ${dismissed} → dismissed, ${leave} ta'til holati o'zgardi`);
    return { dismissed, leaveChanged: leave };
  }

  // ---------- Hodisalar ----------
  async events(q: z.infer<typeof eventListQuery>, a: ActorAccess) {
    const rows = await this.prisma.event.findMany({
      where: {
        AND: [
          scopeWhere(a),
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
    const cfgs = await this.configs();
    const out = rows.map((e) => this.view(e, a, this.cfgOf(cfgs, e.type)));
    return q.pendingMine ? out.filter((e) => e.canApprove) : out;
  }

  async event(id: string, a: ActorAccess) {
    const e = await this.prisma.event.findUnique({ where: { id }, include: detailInclude });
    if (!e) throw new NotFoundException('Hodisa topilmadi');
    if (!canSee(a, wf(e))) forbid();
    return this.detailView(e, a, await this.typeConfig(e.type));
  }

  // Fayl yuklab olish (src/files): hodisani ko'ra oladigan xodim
  async assertEventVisible(id: string, a: ActorAccess) {
    const e = await this.prisma.event.findUnique({ where: { id }, include: withDept });
    if (!e) throw new NotFoundException('Hodisa topilmadi');
    if (!canSee(a, wf(e))) forbid();
  }

  // Hisobot fayli: muallif (egasi yoki hodisa yaratuvchisi) yoki hisobotlar ro'yxati doirasidagi xodim
  async assertReportVisible(id: string, a: ActorAccess) {
    const r = await this.prisma.report.findUnique({ where: { id }, include: { employee: { select: { departmentId: true } }, event: { select: { createdById: true } } } });
    if (!r) throw new NotFoundException('Hisobot topilmadi');
    if (r.employeeId === a.id || r.event?.createdById === a.id) return;
    if (a.can.ownEventsOnly) forbid();
    requireInScope(a, r.employee.departmentId);
  }

  // Javobdagi amal belgilari: frontend tugmalarni shularga qarab ko'rsatadi (o'zida qoida nusxasi yo'q)
  private view<T extends EventRow>(e: T, a: ActorAccess, cfg: EventTypeConfig) {
    const { canSee: _seen, ...can } = actions(a, wf(e), cfg);
    return { ...e, ...can };
  }

  private async detail(id: string, a: ActorAccess, db: Db = this.prisma) {
    const e = await db.event.findUniqueOrThrow({ where: { id }, include: detailInclude });
    return this.detailView(e, a, await this.typeConfig(e.type, db));
  }

  // Batafsil javob: hodisa amallari + har bir hisobotda canSubmit / canReview
  private detailView(e: DetailRow, a: ActorAccess, cfg: EventTypeConfig) {
    const v = this.view(e, a, cfg);
    const row = (r: DetailRow['reports'][number]) => ({ employeeId: r.employeeId, employeeDeptId: e.employee.departmentId, status: r.status, eventCreatedById: e.createdById });
    return { ...v, reports: e.reports.map((r) => ({ ...r, ...reportActions(a, row(r)) })) };
  }

  // Barcha tur sozlamalari bir so'rovda (ro'yxat uchun)
  private async configs(db: Db = this.prisma) {
    return new Map((await db.eventTypeConfig.findMany()).map((c) => [c.type, c]));
  }

  private cfgOf(cfgs: Map<EventType, EventTypeConfig>, type: EventType) {
    const c = cfgs.get(type);
    if (!c) throw new BadRequestException(`Hodisa turi sozlanmagan: ${type}`);
    return c;
  }

  // Tasdiqlay oladigan bo'lishi mumkin bo'lgan xodimlar: ishlayotgan, faol rolli
  private async approvers(db: Db): Promise<ActorAccess[]> {
    const rows = await db.employee.findMany({
      where: { status: { notIn: [...NOT_WORKING] }, role: { isActive: true } },
      select: { id: true, departmentId: true, status: true, role: true },
    });
    return rows.map(actorFromRow);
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
        status: { notIn: ['draft', ...FINAL_STATUSES] },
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
    if (!inScope(a, { employeeId: dto.employeeId, employeeDeptId: emp.departmentId })) forbid();
    if (!isWorking(emp.status)) throw new BadRequestException('Ishlamayotgan xodimga hodisa yaratib bo‘lmaydi');
    const cfg = await this.typeConfig(dto.type);
    if (!cfg.isActive) throw new BadRequestException(`"${cfg.name}" turi faol emas`);
    if (!draft) this.requireFields(dto.type, dto);
    this.checkDates(cfg, dto.start);
    const end = dto.end ?? dto.start;
    const days = Math.round((end.getTime() - dto.start.getTime()) / DAY) + 1;
    const ev = await this.prisma.$transaction(async (tx) => {
      const ev = await tx.event.create({
        data: { ...data, end, days, status: draft ? 'draft' : 'submitted', createdById: a.id },
        include: withDept,
      });
      if (!draft) await this.enter(tx, ev, cfg, 0);
      return ev;
    });
    const warnings = await this.warnings(ev);
    return { ...(await this.detail(ev.id, a)), warnings };
  }

  // Qoralama yoki hali tasdiqlanmagan so'rovni egasi / yaratuvchi tahrirlaydi.
  // Kasallik (allowBackdate turi) — faqat tugash sanasi: egasi, yaratuvchi yoki 1-tasdiq bera oladigan kishi.
  async updateEvent(id: string, dto: UpdateEvent, a: ActorAccess) {
    const e = await this.prisma.event.findUnique({ where: { id }, include: withDept });
    if (!e) throw new NotFoundException('Hodisa topilmadi');
    const cfg = await this.typeConfig(e.type);
    const can = actions(a, wf(e), cfg);
    if (!can.canEdit) {
      if (can.canExtend) {
        const keys = Object.keys(dto).filter((k) => dto[k as keyof UpdateEvent] !== undefined);
        if (keys.some((k) => k !== 'end')) throw new BadRequestException('Bu bosqichda faqat tugash sanasini o‘zgartirish mumkin');
      } else {
        const editable = e.status === 'draft' || (e.status === 'submitted' && !e.approvedL1ById);
        const extendable = cfg.allowBackdate && (e.status === 'active' || e.status === 'submitted' || e.status === 'approved_l1');
        if (!editable && !extendable) throw new BadRequestException('Bu bosqichda hodisani tahrirlab bo‘lmaydi');
        forbid();
      }
    }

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
    const e = await this.prisma.event.findUniqueOrThrow({ where: { id }, include: withDept });
    if (e.status !== 'draft') throw new BadRequestException('Faqat qoralama yuboriladi');
    const cfg = await this.typeConfig(e.type);
    if (!actions(a, wf(e), cfg).canSubmit) forbid();
    if (!cfg.isActive) throw new BadRequestException(`"${cfg.name}" turi faol emas`);
    this.requireFields(e.type, e);
    this.checkDates(cfg, e.start);
    await this.prisma.$transaction(async (tx) => {
      claimed(await tx.event.updateMany({ where: { id, status: 'draft' }, data: { status: 'submitted' } }));
      await this.enter(tx, e, cfg, 0);
    });
    return this.detail(id, a);
  }

  // 1-tasdiq → (2-tasdiq, agar l2Approver) → buyruq kerak bo'lsa order_pending, aks holda active
  async approve(id: string, a: ActorAccess) {
    return this.prisma.$transaction(async (tx) => {
      const e = await tx.event.findUniqueOrThrow({ where: { id }, include: withDept });
      const stage = pendingStage(e.status);
      if (!stage) throw new BadRequestException('Hodisa tasdiqlash bosqichida emas');
      if (e.employeeId === a.id) throw new ForbiddenException("O'z hodisangizni tasdiqlay olmaysiz");
      const cfg = await this.typeConfig(e.type, tx);
      if (!actions(a, wf(e), cfg).canApprove) forbid();
      const now = new Date();
      // Shartli: shu bosqichni ikki kishi bir vaqtda tasdiqlasa, ikkinchisi 409 oladi
      claimed(
        await tx.event.updateMany({
          where: { id, status: e.status },
          data: stage === 1 ? { approvedL1ById: a.id, approvedL1At: now } : { approvedL2ById: a.id, approvedL2At: now },
        }),
      );
      await this.enter(tx, e, cfg, stage);
      return this.detail(id, a, tx);
    });
  }

  // `done` bosqichdan keyingi holatga o'tkazadi: egasidan boshqa tasdiqlovchisi yo'q bosqichlar o'tkaziladi,
  // oxirida buyruq yaratiladi yoki hodisa faollashadi
  private async enter(tx: Tx, e: Activatable & EventRow, cfg: EventTypeConfig, done: 0 | Stage) {
    const ev = wf(e);
    const candidates = await this.approvers(tx);
    const next = advance(done, e.type, cfg, (s) => candidates.some((c) => fillsStage(c, ev, stageKind(cfg, s), s)));
    await tx.event.update({
      where: { id: e.id },
      data: { status: next.status, ...(next.skipped.includes(1) && { l1Skipped: true }), ...(next.skipped.includes(2) && { l2Skipped: true }) },
    });
    if (next.createOrder) {
      const type = e.type as OrderType;
      const date = today();
      const text = await this.orderDraft(tx, { type, employeeId: e.employeeId, date, eventId: e.id });
      await tx.order.create({ data: { number: await this.nextOrderNumber(tx, type), type, employeeId: e.employeeId, date, eventId: e.id, text } });
    }
    if (next.activate) await this.activationEffects(tx, e, cfg);
    return next;
  }

  // Faollashtirish: holat active, hisobot muddati (reportDays), ta'til qoldig'idan ayirish
  private async activate(tx: Tx, e: Activatable, cfg: EventTypeConfig) {
    await tx.event.update({ where: { id: e.id }, data: { status: 'active' } });
    await this.activationEffects(tx, e, cfg);
  }

  private async activationEffects(tx: Tx, e: Activatable, cfg: EventTypeConfig) {
    if (cfg.reportDays) await tx.report.create({ data: { eventId: e.id, employeeId: e.employeeId, due: addDays(e.end, cfg.reportDays) } });
    if (e.type === 'vacation') await tx.employee.update({ where: { id: e.employeeId }, data: { leaveBalance: { decrement: e.days } } });
  }

  async reject(id: string, reason: string, a: ActorAccess) {
    const e = await this.prisma.event.findUniqueOrThrow({ where: { id }, include: withDept });
    if (!pendingStage(e.status)) throw new BadRequestException('Bu bosqichda rad etib bo‘lmaydi');
    if (!actions(a, wf(e), await this.typeConfig(e.type)).canReject) forbid();
    claimed(
      await this.prisma.event.updateMany({
        where: { id, status: e.status },
        data: { status: 'rejected', rejectReason: reason, rejectedById: a.id, rejectedAt: new Date() },
      }),
    );
    return this.detail(id, a);
  }

  // Egasi/yaratuvchi — faqat draft/submitted; boshqa bosqichlarda — admin. Imzolanmagan buyruq ham bekor bo'ladi, ta'til qoldig'i qaytadi.
  async cancel(id: string, a: ActorAccess) {
    return this.prisma.$transaction(async (tx) => {
      const e = await tx.event.findUniqueOrThrow({ where: { id }, include: { ...withDept, order: true } });
      if (FINAL_STATUSES.includes(e.status)) throw new BadRequestException('Hodisa yakunlangan');
      if (!actions(a, wf(e), await this.typeConfig(e.type, tx)).canCancel) forbid();
      claimed(await tx.event.updateMany({ where: { id, status: e.status }, data: { status: 'cancelled' } }));
      const fx = cancelEffects(e, e.order?.status ?? null);
      if (fx.cancelOrder && e.order) await tx.order.update({ where: { id: e.order.id }, data: { status: 'cancelled' } });
      if (fx.refundLeave) await tx.employee.update({ where: { id: e.employeeId }, data: { leaveBalance: { increment: e.days } } });
      return this.detail(id, a, tx);
    });
  }

  // ---------- Fayllar ----------
  async addFile(id: string, file: UploadedDoc, a: ActorAccess) {
    const e = await this.prisma.event.findUnique({ where: { id }, include: withDept });
    if (!e) throw new NotFoundException('Hodisa topilmadi');
    if (!canSee(a, wf(e))) forbid();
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
  // Bo'lim doirasi: xodimning bo'limi bo'yicha (scope: 'dept')
  private scopeWhere(a: ActorAccess) {
    const dept = deptScope(a);
    return dept ? { employee: { departmentId: dept } } : {};
  }

  // Buyruq yoki hodisa hisoboti egasining bo'limi actor doirasidami
  private async employeeInScope(a: ActorAccess, employeeId: string) {
    const e = await this.prisma.employee.findUnique({ where: { id: employeeId }, select: { departmentId: true } });
    if (!e) throw new NotFoundException('Xodim topilmadi');
    requireInScope(a, e.departmentId);
  }

  private async orderFor(id: string, a: ActorAccess) {
    const o = await this.prisma.order.findUnique({ where: { id } });
    if (!o) throw new NotFoundException('Buyruq topilmadi');
    await this.employeeInScope(a, o.employeeId);
    return o;
  }

  // Shablon matni: xodimning bo'limi va lavozimi, hodisa sanalari, joyi, maqsadi (order-templates.ts)
  private async orderDraft(db: Db, o: { type: OrderType; employeeId: string; date: Date; eventId?: string | null }) {
    const [e, ev] = await Promise.all([
      db.employee.findUniqueOrThrow({ where: { id: o.employeeId }, select: { fullName: true, hiredAt: true, probationEnd: true, department: true, position: true } }),
      o.eventId ? db.event.findUnique({ where: { id: o.eventId } }) : null,
    ]);
    return orderText({
      type: o.type,
      date: o.date,
      employee: { ...e, department: e.department.name, position: e.position.name },
      event: ev,
    });
  }

  async orders(q: z.infer<typeof orderListQuery>, a: ActorAccess) {
    const rows = await this.prisma.order.findMany({
      where: { status: q.status, type: q.type, employeeId: q.employeeId, ...this.scopeWhere(a) },
      include: { employee: empBrief, signedBy: empBrief, event: true },
      orderBy: { date: 'desc' },
    });
    return rows.map((o) => ({ ...o, ...orderActions(a, o.status) }));
  }

  async order(id: string, a: ActorAccess) {
    const o = await this.prisma.order.findUnique({
      where: { id },
      include: { employee: { ...empNoSalary, include: { position: true, department: true } }, signedBy: empBrief, event: true },
    });
    if (!o) throw new NotFoundException('Buyruq topilmadi');
    requireInScope(a, o.employee.departmentId);
    // Matnsiz eski buyruqlar (shablondan oldin yaratilgan) — ko'rsatish uchun shablon, saqlanmaydi
    const text = o.text ?? (await this.orderDraft(this.prisma, o));
    return { ...o, text, ...orderActions(a, o.status) };
  }

  async createOrder(dto: z.infer<typeof createOrderSchema>, a: ActorAccess) {
    requireCan(a, 'editOrder');
    if (dto.type === 'dismiss') throw new BadRequestException("Ishdan bo'shatish buyrug'i xodim sahifasidagi \"Ishdan bo'shatish\" orqali yaratiladi");
    await this.employeeInScope(a, dto.employeeId);
    return this.prisma.$transaction(async (tx) => {
      const text = await this.orderDraft(tx, dto);
      return tx.order.create({ data: { ...dto, text, number: dto.number ?? (await this.nextOrderNumber(tx, dto.type)) } });
    });
  }

  // Matnni tahrirlash — imzolanguncha, editOrder bilan (Q21)
  async updateOrder(id: string, dto: z.infer<typeof updateOrderSchema>, a: ActorAccess) {
    requireCan(a, 'editOrder');
    const o = await this.orderFor(id, a);
    if (o.status !== 'draft' && o.status !== 'reviewed') throw new ConflictException("Imzolangan yoki bekor qilingan buyruq matni o'zgartirilmaydi");
    claimed(await this.prisma.order.updateMany({ where: { id, status: o.status }, data: { text: dto.text } }));
    return this.order(id, a);
  }

  async reviewOrder(id: string, a: ActorAccess) {
    requireCan(a, 'editOrder');
    const o = await this.orderFor(id, a);
    if (o.status !== 'draft') throw new BadRequestException('Faqat qoralama tekshiriladi');
    claimed(await this.prisma.order.updateMany({ where: { id, status: 'draft' }, data: { status: 'reviewed' } }));
    return this.prisma.order.findUniqueOrThrow({ where: { id } });
  }

  // Imzolash: bog'langan hodisa faollashadi, safar/trening uchun hisobot muddati qo'yiladi
  async signOrder(id: string, a: ActorAccess) {
    requireCan(a, 'signOrder');
    await this.orderFor(id, a);
    const actor = a.id;
    return this.prisma.$transaction(async (tx) => {
      const o = await tx.order.findUniqueOrThrow({ where: { id }, include: { event: true } });
      if (o.status !== 'draft' && o.status !== 'reviewed') throw new BadRequestException('Buyruq imzolash bosqichida emas');
      claimed(await tx.order.updateMany({ where: { id, status: o.status }, data: { status: 'signed', signedById: actor } }));
      const signed = await tx.order.findUniqueOrThrow({ where: { id } });
      const ev = o.event;
      if (ev && ev.status === 'order_pending') await this.activate(tx, ev, await this.typeConfig(ev.type, tx));
      // Ishga qabul: Qabul kutilmoqda → sinov. Bo'shatish holatni darhol o'zgartirmaydi — oxirgi ish kunidan keyin cron (Q11)
      if (o.type === 'hire') await this.applyHireEffect(tx, o.employeeId, 'signed');
      return signed;
    });
  }

  // Qoralama/tekshirilganni — editOrder, imzolanganini — faqat signOrder (orderActions)
  async cancelOrder(id: string, dto: z.infer<typeof cancelOrderSchema>, a: ActorAccess) {
    const o = await this.orderFor(id, a);
    if (o.status === 'cancelled') throw new BadRequestException('Buyruq allaqachon bekor qilingan');
    if (!orderActions(a, o.status).canCancel) forbid();
    if (o.type === 'dismiss' || o.type === 'hire') {
      const emp = await this.prisma.employee.findUniqueOrThrow({ where: { id: o.employeeId }, select: { status: true } });
      if (o.type === 'dismiss' && emp.status === 'dismissed') throw new ConflictException("Xodim allaqachon ishdan bo'shagan — buyruqni bekor qilib bo'lmaydi");
      // Imzolangan ishga qabul: xodim allaqachon ishlayapti — bekor qilish uning holatini qaytarmaydi
      if (o.type === 'hire' && o.applicationId && emp.status !== 'pending_hire') throw new ConflictException("Xodim allaqachon ishga qabul qilingan — buyruqni bekor qilib bo'lmaydi");
    }
    return this.prisma.$transaction(async (tx) => {
      claimed(await tx.order.updateMany({ where: { id, status: o.status }, data: { status: 'cancelled', replacedBy: dto.replacedBy } }));
      // Ishga qabul bekor: xodim "Qabul bekor qilindi" (Q36), vakansiyaga ariza → offer (Q9)
      if (o.type === 'hire') {
        await this.applyHireEffect(tx, o.employeeId, 'cancelled');
        if (o.applicationId) await tx.application.updateMany({ where: { id: o.applicationId, status: 'hired' }, data: { status: 'offer' } });
      }
      // Bog'liq cheklist (offboarding — bo'shatish, onboarding — ishga qabul) ham bekor (Q11)
      await tx.checklist.updateMany({ where: { orderId: id, status: 'in_progress' }, data: { status: 'cancelled' } });
      return tx.order.findUniqueOrThrow({ where: { id } });
    });
  }

  // Buyruq qoralamasi: raqam (prefiks qulfi bilan) va shablon matni — bo'shatish va "Ishga olindi" uchun umumiy
  async draftOrder(tx: Tx, o: { type: OrderType; employeeId: string; date: Date; applicationId?: string }) {
    return tx.order.create({ data: { ...o, text: await this.orderDraft(tx, o), number: await this.nextOrderNumber(tx, o.type) } });
  }

  private async applyHireEffect(tx: Tx, employeeId: string, event: 'signed' | 'cancelled') {
    const e = await tx.employee.findUniqueOrThrow({ where: { id: employeeId }, select: { status: true } });
    const next = hireOrderEffect(e.status, event);
    if (next) await tx.employee.update({ where: { id: employeeId }, data: { status: next } });
  }

  // ---------- Ishdan bo'shatish (ADR-0002) ----------
  // Holat o'zgarmaydi: buyruq qoralamasi (sana = oxirgi ish kuni) va offboarding cheklisti yaratiladi.
  // Imzodan keyin, oxirgi ish kuni o'tgach — cron xodimni dismissed qiladi
  async startDismissal(employeeId: string, dto: z.infer<typeof dismissSchema>, a: ActorAccess) {
    requireCan(a, 'addEmployee');
    const e = await this.prisma.employee.findUnique({ where: { id: employeeId }, select: { departmentId: true, status: true, fullName: true } });
    if (!e) throw new NotFoundException('Xodim topilmadi');
    requireInScope(a, e.departmentId);
    if (!DISMISSABLE.includes(e.status)) throw new ConflictException(`${e.fullName} ishlayotgan xodim emas`);
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtext(${`dismiss:${employeeId}`}))`;
      const open = await tx.order.findFirst({ where: { employeeId, type: 'dismiss', status: { in: ['draft', 'reviewed', 'signed'] } }, select: { number: true } });
      if (open) throw new ConflictException(`Ishdan bo'shatish buyrug'i allaqachon bor: ${open.number}`);
      const order = await this.draftOrder(tx, { type: 'dismiss', employeeId, date: dto.date });
      await tx.checklist.create({
        data: {
          employeeId,
          kind: 'offboarding',
          lastDay: dto.date,
          reason: dto.reason,
          orderId: order.id,
          items: {
            create: [
              { position: 0, title: 'Ariza fayli yuklash', owner: "HR mas'ul" },
              { position: 1, title: 'Ishlarni topshirish', owner: "Bo'lim boshlig'i" },
              { position: 2, title: 'Noutbuk va propuskni qaytarish', owner: 'Texnik yordam', due: dto.date },
              { position: 3, title: 'Akkauntlarni yopish', owner: 'Admin', due: dto.date },
              { position: 4, title: 'Yakuniy hisob-kitob (Finance)', owner: 'Finance' },
            ],
          },
        },
      });
      return order;
    });
  }

  // Raqam "max + 1": shu prefiks uchun tranzaksiya oxirigacha qulf olinadi, parallel tasdiqlar navbat bilan raqam oladi
  private async nextOrderNumber(tx: Tx, type: OrderType) {
    const prefix = `${ORDER_PREFIX[type]}-${today().getUTCFullYear()}/`;
    await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtext(${prefix}))`;
    const rows = await tx.order.findMany({ where: { number: { startsWith: prefix } }, select: { number: true } });
    const max = rows.reduce((m, r) => Math.max(m, Number(r.number.slice(prefix.length).split('-')[0]) || 0), 0);
    return `${prefix}${String(max + 1).padStart(3, '0')}`;
  }

  // ---------- Hisobotlar ----------
  async reports(q: z.infer<typeof reportListQuery>, a: ActorAccess) {
    const rows = await this.prisma.report.findMany({
      where: { status: q.status, employeeId: q.employeeId, ...this.reportScope(a) },
      include: {
        employee: { select: { id: true, fullName: true, departmentId: true } },
        event: true,
        files: { orderBy: { createdAt: 'asc' }, include: { uploadedBy: empBrief } },
      },
      orderBy: { due: 'asc' },
    });
    return rows.map((r) => ({ ...r, ...reportActions(a, this.reportRow(r)) }));
  }

  // "Faqat o'z hodisalari" — o'z hisobotlari va o'zi kiritgan hodisalarnikigina (hodisalar scopeWhere bilan bir xil)
  private reportScope(a: ActorAccess) {
    return a.can.ownEventsOnly ? { OR: [{ employeeId: a.id }, { event: { createdById: a.id } }] } : this.scopeWhere(a);
  }

  private reportRow(r: { employeeId: string; status: ReportStatus; employee: { departmentId: string }; event: { createdById: string | null } | null }) {
    return { employeeId: r.employeeId, employeeDeptId: r.employee.departmentId, status: r.status, eventCreatedById: r.event?.createdById ?? null };
  }

  // Hisobot va actorning shu hisobotdagi amallari
  private async reportFor(id: string, a: ActorAccess) {
    const r = await this.prisma.report.findUnique({
      where: { id },
      include: { employee: { select: { departmentId: true } }, event: { select: { createdById: true } } },
    });
    if (!r) throw new NotFoundException('Hisobot topilmadi');
    return { r, can: reportActions(a, this.reportRow(r)) };
  }

  private async reportView(id: string, a: ActorAccess) {
    const r = await this.prisma.report.findUniqueOrThrow({
      where: { id },
      include: {
        employee: { select: { id: true, fullName: true, departmentId: true } },
        event: true,
        files: { orderBy: { createdAt: 'asc' }, include: { uploadedBy: empBrief } },
      },
    });
    return { ...r, ...reportActions(a, this.reportRow(r)) };
  }

  // Hodisa hisobotini egasi yoki hodisa yaratuvchisi topshiradi (due / returned). Fayllar — alohida yuklanadi
  async submitReport(id: string, dto: z.infer<typeof submitReportSchema>, a: ActorAccess) {
    const { r, can } = await this.reportFor(id, a);
    if (r.employeeId !== a.id && r.event?.createdById !== a.id) forbid();
    if (!can.canSubmit) throw new BadRequestException('Hisobot allaqachon topshirilgan');
    claimed(await this.prisma.report.updateMany({ where: { id, status: r.status }, data: { text: dto.text, status: 'submitted', submittedAt: today() } }));
    return this.reportView(id, a);
  }

  // Qabul qilish / qaytarish — reviewReport, o'z doirasida; muallif (egasi yoki hodisa yaratuvchisi) emas
  async reviewReport(id: string, accept: boolean, a: ActorAccess) {
    requireCan(a, 'reviewReport');
    const { r } = await this.reportFor(id, a);
    requireInScope(a, r.employee.departmentId);
    if (r.employeeId === a.id || r.event?.createdById === a.id) forbid(); // muallif o'zinikini ko'rib chiqmaydi
    await this.prisma.$transaction(async (tx) => {
      const cur = await tx.report.findUniqueOrThrow({ where: { id } });
      if (cur.status !== 'submitted') throw new BadRequestException('Faqat topshirilgan hisobot ko‘rib chiqiladi');
      if (accept && cur.eventId) await this.requireDocs(tx, cur.eventId);
      claimed(await tx.report.updateMany({ where: { id, status: 'submitted' }, data: { status: accept ? 'accepted' : 'returned' } }));
      if (accept && cur.eventId) {
        await tx.event.updateMany({ where: { id: cur.eventId, status: { in: ['active', 'report_due'] } }, data: { status: 'closed' } });
      }
    });
    return this.reportView(id, a);
  }

  // Hisobot fayllari: hodisa fayllari bilan bir xil cheklovlar; faqat topshirilguncha (canSubmit)
  async addReportFile(id: string, file: UploadedDoc, a: ActorAccess) {
    const { can } = await this.reportFor(id, a);
    if (!can.canSubmit) forbid();
    const name = `${randomUUID()}${FILE_TYPES[file.mimetype]}`;
    await mkdir(REPORT_DIR, { recursive: true });
    await writeFile(join(REPORT_DIR, name), file.buffer);
    return this.prisma.reportFile.create({
      data: { reportId: id, name: Buffer.from(file.originalname, 'latin1').toString('utf8'), url: `/uploads/reports/${name}`, size: file.size, uploadedById: a.id },
      include: { uploadedBy: empBrief },
    });
  }

  async removeReportFile(id: string, fileId: string, a: ActorAccess) {
    const { can } = await this.reportFor(id, a);
    if (!can.canSubmit) forbid();
    const f = await this.prisma.reportFile.findFirst({ where: { id: fileId, reportId: id } });
    if (!f) throw new NotFoundException('Fayl topilmadi');
    await this.prisma.reportFile.delete({ where: { id: fileId } });
    if (f.url?.startsWith('/uploads/reports/')) await unlink(join(REPORT_DIR, f.url.slice('/uploads/reports/'.length))).catch(() => undefined);
    return { id: fileId };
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
