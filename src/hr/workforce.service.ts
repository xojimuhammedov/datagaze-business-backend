import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { z } from 'zod';
import { monthRange, today, ymd } from '../common/dates.js';
import { claimed } from '../common/transition.js';
import type { TimesheetStatus } from '../generated/prisma/enums.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { attendanceQuery, checklistListQuery, createChecklistSchema, signalListQuery } from './hr.schemas.js';
import { empBrief } from './staff.service.js';

// Tabel: HR tayyorlaydi (draft→closed) → rahbar tasdiqlaydi (closed→sent) → Finance qabul qiladi yoki qaytaradi
const TIMESHEET_NEXT: Record<TimesheetStatus, TimesheetStatus[]> = {
  draft: ['closed'],
  closed: ['sent', 'draft'],
  sent: ['confirmed', 'returned'],
  returned: ['closed', 'draft'],
  confirmed: [],
};

@Injectable()
export class WorkforceService {
  constructor(private readonly prisma: PrismaService) {}

  // ---------- Signallar ----------
  signals(q: z.infer<typeof signalListQuery>) {
    return this.prisma.signal.findMany({
      where: { employeeId: q.employeeId, closedAt: q.open === undefined ? undefined : q.open ? null : { not: null } },
      include: { employee: empBrief },
      orderBy: { date: 'desc' },
    });
  }

  closeSignal(id: string, note?: string) {
    return this.prisma.signal.update({ where: { id }, data: { closedAt: new Date(), closeNote: note } });
  }

  // ---------- Cheklistlar ----------
  checklists(q: z.infer<typeof checklistListQuery>) {
    return this.prisma.checklist.findMany({
      where: { kind: q.kind, status: q.status },
      include: { employee: { include: { position: { select: { name: true } } } }, items: { orderBy: { position: 'asc' } } },
      orderBy: { createdAt: 'desc' },
    });
  }

  async checklist(id: string) {
    const c = await this.prisma.checklist.findUnique({ where: { id }, include: { employee: true, items: { orderBy: { position: 'asc' } } } });
    if (!c) throw new NotFoundException('Cheklist topilmadi');
    return c;
  }

  createChecklist(dto: z.infer<typeof createChecklistSchema>) {
    const { items, ...data } = dto;
    return this.prisma.checklist.create({
      data: { ...data, items: { create: items.map((it, i) => ({ ...it, position: i })) } },
      include: { items: true },
    });
  }

  // Band belgilanadi; hammasi bajarilsa cheklist yopiladi
  async setItemDone(itemId: string, done: boolean) {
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
  async attendance(q: z.infer<typeof attendanceQuery>) {
    const [from, to] = monthRange(q.month);
    const rows = await this.prisma.attendance.findMany({
      where: { employeeId: q.employeeId, date: { gte: from, lt: to } },
      orderBy: [{ employeeId: 'asc' }, { date: 'asc' }],
    });
    return rows.map((r) => ({ ...r, date: ymd(r.date) }));
  }

  // ---------- Tabel ----------
  timesheets() {
    return this.prisma.timesheet.findMany({ orderBy: { month: 'desc' }, include: { _count: { select: { rows: true } } } });
  }

  async timesheet(month: string) {
    const t = await this.prisma.timesheet.findUnique({
      where: { month },
      include: { rows: { include: { employee: { include: { department: { select: { name: true } }, position: { select: { name: true } } } } }, orderBy: { employeeId: 'asc' } } },
    });
    if (!t) throw new NotFoundException('Bu oy uchun tabel yo‘q');
    return t;
  }

  async setTimesheetStatus(month: string, status: TimesheetStatus) {
    const t = await this.prisma.timesheet.findUniqueOrThrow({ where: { month } });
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
  async dashboard() {
    const d = today();
    const [byStatus, openVacancies, pipeline, activeEvents, openSignals, approvals] = await Promise.all([
      this.prisma.employee.groupBy({ by: ['status'], _count: { _all: true } }),
      this.prisma.vacancy.count({ where: { status: 'open' } }),
      this.prisma.application.count({ where: { status: { in: ['new', 'scored', 'shortlisted', 'interview', 'offer'] } } }),
      this.prisma.event.count({ where: { status: 'active', start: { lte: d }, end: { gte: d } } }),
      this.prisma.signal.count({ where: { closedAt: null } }),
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

  createSource(name: string) {
    return this.prisma.candidateSource.create({ data: { name } });
  }

  aiLog() {
    return this.prisma.aiLog.findMany({ orderBy: { at: 'desc' }, take: 200 });
  }
}
