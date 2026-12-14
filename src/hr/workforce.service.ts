import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { type ActorAccess, canValue, deptScope, forbid, isAdmin, requireCan, requireInScope } from '../common/access.js';
import { z } from 'zod';
import { monthRange, today, ymd } from '../common/dates.js';
import { claimed } from '../common/transition.js';
import type { TimesheetStatus } from '../generated/prisma/enums.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { attendanceQuery, checklistListQuery, createChecklistSchema, signalListQuery } from './hr.schemas.js';
import { empBrief, empNoSalary } from './staff.service.js';

// Tabel: HR tayyorlaydi (draft→closed) → rahbar tasdiqlaydi (closed→sent) → Finance qabul qiladi yoki qaytaradi
const TIMESHEET_NEXT: Record<TimesheetStatus, TimesheetStatus[]> = {
  draft: ['closed'],
  closed: ['sent', 'draft'],
  sent: ['confirmed', 'returned'],
  returned: ['closed', 'draft'],
  confirmed: [],
};

// Tabel o'tishini kim bajaradi: 'prepare' — HR, 'approve' — rahbar, 'accept' — Finance; 'all' — hammasi
const TIMESHEET_STEP: Record<TimesheetStatus, Partial<Record<TimesheetStatus, 'prepare' | 'approve' | 'accept'>>> = {
  draft: { closed: 'prepare' },
  closed: { sent: 'approve', draft: 'approve' },
  sent: { confirmed: 'accept', returned: 'accept' },
  returned: { closed: 'prepare', draft: 'prepare' },
  confirmed: {},
};

export function canMoveTimesheet(a: Pick<ActorAccess, 'can'>, from: TimesheetStatus, to: TimesheetStatus): boolean {
  const step = TIMESHEET_STEP[from][to];
  return !!step && (a.can.timesheet === step || a.can.timesheet === 'all');
}

// Cheklistni yuritish: xodim qo'shuvchi (HR) yoki to'liq admin
const requireChecklistEditor = (a: ActorAccess) => {
  if (!a.can.addEmployee && !isAdmin(a)) forbid();
};

@Injectable()
export class WorkforceService {
  constructor(private readonly prisma: PrismaService) {}

  // Bo'lim doirasi: xodimning bo'limi bo'yicha (scope: 'dept')
  private scopeWhere(a: ActorAccess) {
    const dept = deptScope(a);
    return dept ? { employee: { departmentId: dept } } : {};
  }

  private async employeeInScope(a: ActorAccess, employeeId: string) {
    const e = await this.prisma.employee.findUnique({ where: { id: employeeId }, select: { departmentId: true } });
    if (!e) throw new NotFoundException('Xodim topilmadi');
    requireInScope(a, e.departmentId);
  }

  // ---------- Signallar ----------
  signals(q: z.infer<typeof signalListQuery>, a: ActorAccess) {
    return this.prisma.signal.findMany({
      where: { employeeId: q.employeeId, closedAt: q.open === undefined ? undefined : q.open ? null : { not: null }, ...this.scopeWhere(a) },
      include: { employee: empBrief },
      orderBy: { date: 'desc' },
    });
  }

  async closeSignal(id: string, note: string | undefined, a: ActorAccess) {
    requireCan(a, 'closeFlag');
    const sig = await this.prisma.signal.findUnique({ where: { id }, select: { employeeId: true } });
    if (!sig) throw new NotFoundException('Signal topilmadi');
    await this.employeeInScope(a, sig.employeeId);
    return this.prisma.signal.update({ where: { id }, data: { closedAt: new Date(), closeNote: note } });
  }

  // ---------- Cheklistlar ----------
  checklists(q: z.infer<typeof checklistListQuery>, a: ActorAccess) {
    return this.prisma.checklist.findMany({
      where: { kind: q.kind, status: q.status, ...this.scopeWhere(a) },
      include: { employee: { ...empNoSalary, include: { position: { select: { name: true } } } }, items: { orderBy: { position: 'asc' } } },
      orderBy: { createdAt: 'desc' },
    });
  }

  async checklist(id: string, a: ActorAccess) {
    const c = await this.prisma.checklist.findUnique({ where: { id }, include: { employee: empNoSalary, items: { orderBy: { position: 'asc' } } } });
    if (!c) throw new NotFoundException('Cheklist topilmadi');
    requireInScope(a, c.employee.departmentId);
    return c;
  }

  async createChecklist(dto: z.infer<typeof createChecklistSchema>, a: ActorAccess) {
    requireChecklistEditor(a);
    await this.employeeInScope(a, dto.employeeId);
    const { items, ...data } = dto;
    return this.prisma.checklist.create({
      data: { ...data, items: { create: items.map((it, i) => ({ ...it, position: i })) } },
      include: { items: true },
    });
  }

  // Band belgilanadi; hammasi bajarilsa cheklist yopiladi
  async setItemDone(itemId: string, done: boolean, a: ActorAccess) {
    requireChecklistEditor(a);
    const item = await this.prisma.checklistItem.findUnique({ where: { id: itemId }, select: { checklist: { select: { employeeId: true } } } });
    if (!item) throw new NotFoundException('Cheklist bandi topilmadi');
    await this.employeeInScope(a, item.checklist.employeeId);
    return this.prisma.$transaction(async (tx) => {
      const item = await tx.checklistItem.update({ where: { id: itemId }, data: { done } });
      const left = await tx.checklistItem.count({ where: { checklistId: item.checklistId, done: false } });
      return tx.checklist.update({
        where: { id: item.checklistId },
        data: { status: left === 0 ? 'done' : 'in_progress' },
        include: { items: { orderBy: { position: 'asc' } } },
      });
    });
  }

  // ---------- Davomat ----------
  async attendance(q: z.infer<typeof attendanceQuery>, a: ActorAccess) {
    const [from, to] = monthRange(q.month);
    const rows = await this.prisma.attendance.findMany({
      where: { employeeId: q.employeeId, date: { gte: from, lt: to }, ...this.scopeWhere(a) },
      orderBy: [{ employeeId: 'asc' }, { date: 'asc' }],
    });
    return rows.map((r) => ({ ...r, date: ymd(r.date) }));
  }

  // ---------- Tabel ----------
  timesheets() {
    return this.prisma.timesheet.findMany({ orderBy: { month: 'desc' }, include: { _count: { select: { rows: true } } } });
  }

  // Bo'lim doirasidagi actor faqat o'z bo'limi qatorlarini ko'radi
  async timesheet(month: string, a: ActorAccess) {
    const t = await this.prisma.timesheet.findUnique({
      where: { month },
      include: { rows: { where: this.scopeWhere(a), include: { employee: { ...empNoSalary, include: { department: { select: { name: true } }, position: { select: { name: true } } } } }, orderBy: { employeeId: 'asc' } } },
    });
    if (!t) throw new NotFoundException('Bu oy uchun tabel yo‘q');
    return t;
  }

  async setTimesheetStatus(month: string, status: TimesheetStatus, a: ActorAccess) {
    const t = await this.prisma.timesheet.findUnique({ where: { month } });
    if (!t) throw new NotFoundException('Bu oy uchun tabel yo‘q');
    if (TIMESHEET_NEXT[t.status].includes(status) && !canMoveTimesheet(a, t.status, status)) forbid();
    if (!TIMESHEET_NEXT[t.status].includes(status)) throw new BadRequestException(`Tabel: ${t.status} → ${status} o'tish mumkin emas`);
    claimed(await this.prisma.timesheet.updateMany({ where: { month, status: t.status }, data: { status } }));
    return this.prisma.timesheet.findUniqueOrThrow({ where: { month } });
  }

  // ---------- Bugungi tasdiqlar (frontend pendingApprovals o'rniga — bazadan hisoblanadi) ----------
  async approvals() {
    const [events, orders, vacancies, sheets, types] = await Promise.all([
      this.prisma.event.findMany({ where: { status: { in: ['submitted', 'approved_l1'] } }, include: { employee: empBrief }, orderBy: { start: 'asc' } }),
      this.prisma.order.findMany({ where: { status: { in: ['draft', 'reviewed'] } }, include: { employee: empBrief }, orderBy: { date: 'asc' } }),
      this.prisma.vacancy.findMany({ where: { status: 'requested' }, include: { requestedBy: empBrief, department: true } }),
      this.prisma.timesheet.findMany({ where: { status: { in: ['draft', 'closed', 'sent'] } }, include: { _count: { select: { rows: true } } } }),
      this.prisma.eventTypeConfig.findMany({ select: { type: true, name: true } }),
    ]);
    const typeName = new Map(types.map((t) => [t.type, t.name]));
    return [
      ...events.map((e) => ({
        kind: 'event' as const,
        refId: e.id,
        eventType: e.type,
        title: `${typeName.get(e.type) ?? e.type}${e.place ? ` — ${e.place}` : ''}`,
        who: e.employee,
        meta: `${ymd(e.start)} – ${ymd(e.end)}, ${e.days} kun${e.cost ? ` · ${Number(e.cost).toLocaleString('ru-RU')} so'm` : ''}`,
        stage: e.status === 'submitted' ? '1-tasdiq' : '2-tasdiq',
      })),
      ...orders.map((o) => ({
        kind: 'order' as const,
        refId: o.id,
        title: `Buyruq ${o.number}`,
        who: o.employee,
        meta: o.status === 'draft' ? 'Qoralama' : 'HR tekshirdi',
        stage: o.status === 'draft' ? 'Tekshiruv' : 'Imzo',
      })),
      ...vacancies.map((v) => ({
        kind: 'vacancy' as const,
        refId: v.id,
        title: `Vakansiya so'rovi — ${v.title}`,
        who: v.requestedBy,
        meta: `${v.department.name}${v.reason ? ` · ${v.reason}` : ''}`,
        stage: 'Tasdiq',
      })),
      ...sheets.map((t) => ({
        kind: 'timesheet' as const,
        refId: t.month,
        title: `${t.month} oyi tabeli`,
        who: null,
        meta: `${t._count.rows} xodim`,
        stage: t.status === 'draft' ? 'Tayyorlash' : t.status === 'closed' ? 'Tasdiq' : 'Finance qabuli',
      })),
    ];
  }

  // ---------- Dashboard KPI ----------
  // Bo'lim doirasidagi actor uchun — faqat o'z bo'limi bo'yicha
  async dashboard(a: ActorAccess) {
    const d = today();
    const dept = deptScope(a);
    const [byStatus, openVacancies, pipeline, activeEvents, openSignals, approvals] = await Promise.all([
      this.prisma.employee.groupBy({ by: ['status'], where: { departmentId: dept }, _count: { _all: true } }),
      this.prisma.vacancy.count({ where: { status: 'open', departmentId: dept } }),
      this.prisma.application.count({ where: { status: { in: ['new', 'scored', 'shortlisted', 'interview', 'offer'] }, vacancy: { departmentId: dept } } }),
      this.prisma.event.count({ where: { status: 'active', start: { lte: d }, end: { gte: d }, ...this.scopeWhere(a) } }),
      this.prisma.signal.count({ where: { closedAt: null, ...this.scopeWhere(a) } }),
      this.approvals(),
    ]);
    const count = (s: string) => byStatus.find((x) => x.status === s)?._count._all ?? 0;
    return {
      headcount: count('active') + count('probation') + count('on_leave'),
      probation: count('probation'),
      onLeave: count('on_leave'),
      dismissed: count('dismissed'),
      openVacancies,
      candidatesInPipeline: pipeline,
      absentToday: activeEvents,
      openSignals,
      pendingApprovals: approvals.length,
    };
  }

  // ---------- Spravochnik / AI log ----------
  async dictionaries() {
    const [sources, rejectReasons, types] = await Promise.all([
      this.prisma.candidateSource.findMany({ orderBy: { name: 'asc' } }),
      this.prisma.rejectReason.findMany({ where: { isActive: true }, orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }] }),
      this.prisma.eventTypeConfig.findMany({ orderBy: { type: 'asc' } }),
    ]);
    // eventTypes — avvalgidek tur kaliti bo'yicha obyekt (frontend eventTypes[e.type])
    const eventTypes = Object.fromEntries(types.map(({ type, updatedAt: _u, ...c }) => [type, { ...c, l2: !!c.l2Approver, order: c.orderRequired }]));
    return { sources, rejectReasons, eventTypes };
  }

  createSource(name: string, a: ActorAccess) {
    if (!canValue(a, 'candidate', ['full']) && !isAdmin(a)) forbid();
    return this.prisma.candidateSource.create({ data: { name } });
  }

  aiLog() {
    return this.prisma.aiLog.findMany({ orderBy: { at: 'desc' }, take: 200 });
  }
}
