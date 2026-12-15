import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { z } from 'zod';
import { type ActorAccess, canValue, forbid, hideSalary, requireCan, stripSalaryInput } from '../common/access.js';
import { addDays, dayRange, today } from '../common/dates.js';
import { claimed } from '../common/transition.js';
import type { ApplicationStatus } from '../generated/prisma/enums.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { applicationActions, canInterview, canMove, candidateInReserve } from './application-workflow.js';
import { EventsService, type Tx } from './events.service.js';
import type {
  applicationStatusSchema,
  candidateListQuery,
  CreateCandidate,
  createApplicationSchema,
  createInterviewSchema,
  hireSchema,
  inboxCandidateSchema,
  CreateVacancy,
  updateCandidateSchema,
  updateInterviewSchema,
  updateVacancySchema,
  vacancyListQuery,
  vacancyStatusSchema,
} from './hr.schemas.js';
import { empBrief } from './staff.service.js';

// Ariza ichidagi nomzod — kutgan maoshsiz (u faqat GET /candidates/:id da, maosh huquqi bilan)
const appInclude = {
  candidate: { omit: { expectedSalary: true } },
  vacancy: { select: { id: true, title: true, departmentId: true, positionId: true, threshold: true, status: true } },
  orders: { select: { id: true, number: true, status: true, employeeId: true }, orderBy: { createdAt: 'desc' } },
  source: true,
  interviews: { orderBy: { at: 'asc' }, include: { participants: empBrief } },
} as const;

@Injectable()
export class RecruitingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly events: EventsService,
  ) {}

  // ---------- Vakansiyalar ----------
  async vacancies(q: z.infer<typeof vacancyListQuery>, a: ActorAccess) {
    const rows = await this.prisma.vacancy.findMany({
      where: {
        status: q.status,
        // Bo'lim doirasidagi rol — faqat o'z bo'limi
        departmentId: a.scope === 'dept' ? a.departmentId : q.departmentId,
        // Davr berilsa hali ochilmagan (openedAt = null) vakansiyalar chiqmaydi
        openedAt: q.from || q.to ? { gte: q.from, lte: q.to } : undefined,
      },
      include: {
        department: { select: { id: true, name: true } },
        position: { select: { id: true, name: true } },
        requestedBy: empBrief,
        applications: { select: { status: true, score: true } },
      },
      orderBy: [{ status: 'asc' }, { openedAt: 'desc' }],
    });
    return rows.map(({ applications, ...v }) => ({
      ...hideSalary(a, v),
      stats: {
        total: applications.length,
        aboveThreshold: applications.filter((a) => (a.score ?? 0) >= v.threshold).length,
        byStatus: applications.reduce<Record<string, number>>((m, a) => ({ ...m, [a.status]: (m[a.status] ?? 0) + 1 }), {}),
      },
    }));
  }

  async vacancy(id: string, a: ActorAccess) {
    const v = await this.prisma.vacancy.findUnique({
      where: { id },
      include: {
        department: true,
        position: true,
        requestedBy: empBrief,
        applications: { include: appInclude, orderBy: [{ score: { sort: 'desc', nulls: 'last' } }] },
      },
    });
    if (!v) throw new NotFoundException('Vakansiya topilmadi');
    if (a.scope === 'dept' && v.departmentId !== a.departmentId) forbid();
    return { ...hideSalary(a, v), applications: v.applications.map((x) => this.withActions(a, x)) };
  }

  // Lavozim tanlangan bo'limga tegishli bo'lishi kerak; nom kerak bo'lsa qaytaradi
  private async positionIn(departmentId: string, positionId: string) {
    const p = await this.prisma.position.findUnique({ where: { id: positionId }, select: { name: true, departmentId: true } });
    if (!p || p.departmentId !== departmentId) throw new BadRequestException('Lavozim tanlangan bo‘limga tegishli emas');
    return p;
  }

  async createVacancy(dto: CreateVacancy, a: ActorAccess) {
    requireCan(a, 'requestVacancy');
    if (a.scope === 'dept' && dto.departmentId !== a.departmentId) forbid();
    const pos = await this.positionIn(dto.departmentId, dto.positionId);
    const data = stripSalaryInput(a, dto);
    const v = await this.prisma.vacancy.create({ data: { ...data, title: dto.title ?? pos.name, status: 'requested', requestedById: a.id } });
    return hideSalary(a, v);
  }

  async updateVacancy(id: string, dto: z.infer<typeof updateVacancySchema>, a: ActorAccess) {
    requireCan(a, 'manageVacancy');
    if (dto.departmentId || dto.positionId) {
      const v = await this.prisma.vacancy.findUniqueOrThrow({ where: { id }, select: { departmentId: true, positionId: true } });
      await this.positionIn(dto.departmentId ?? v.departmentId, dto.positionId ?? v.positionId);
    }
    const data = stripSalaryInput(a, dto);
    const min = 'salaryMin' in data ? data.salaryMin : undefined;
    const max = 'salaryMax' in data ? data.salaryMax : undefined;
    if (min != null || max != null) {
      const cur = await this.prisma.vacancy.findUniqueOrThrow({ where: { id }, select: { salaryMin: true, salaryMax: true } });
      const lo = min ?? cur.salaryMin;
      const hi = max ?? cur.salaryMax;
      if (lo != null && hi != null && lo > hi) throw new BadRequestException('Maosh min max dan katta bo‘lmasin');
    }
    return hideSalary(a, await this.prisma.vacancy.update({ where: { id }, data }));
  }

  async setVacancyStatus(id: string, { status, note }: z.infer<typeof vacancyStatusSchema>, a: ActorAccess) {
    requireCan(a, 'manageVacancy');
    const v = await this.prisma.vacancy.findUniqueOrThrow({ where: { id } });
    const allowed: Record<string, string[]> = { requested: ['open', 'closed'], open: ['paused', 'closed'], paused: ['open', 'closed'], closed: ['open'] };
    if (!allowed[v.status].includes(status)) throw new BadRequestException(`${v.status} → ${status} o'tish mumkin emas`);
    if (v.status === 'requested' && status === 'closed' && !note) throw new BadRequestException('Rad etish sababi majburiy');
    const updated = await this.prisma.vacancy.update({
      where: { id },
      data: {
        status,
        ...(status === 'closed' ? { closeNote: note ?? null } : {}),
        ...(status === 'open' ? { closeNote: null } : {}),
        ...(status === 'open' && !v.openedAt ? { openedAt: today() } : {}),
        ...(status === 'open' && v.status === 'closed' ? { closedAt: null } : {}),
        ...(status === 'closed' ? { closedAt: today() } : {}),
      },
    });
    return hideSalary(a, updated);
  }

  // AI-05 hozircha yo'q: ochiq arizalar navbatga qo'yiladi va AiLog'ga yoziladi
  async rescore(id: string, a: ActorAccess) {
    requireCan(a, 'manageVacancy');
    const v = await this.prisma.vacancy.findUnique({ where: { id }, select: { id: true, title: true } });
    if (!v) throw new NotFoundException('Vakansiya topilmadi');
    const queued = await this.prisma.application.count({ where: { vacancyId: id, status: { in: ['new', 'scored', 'shortlisted'] } } });
    await this.prisma.aiLog.create({
      data: { at: new Date(), action: 'rescore', entity: `vacancy:${id}`, model: 'queued', tokens: 0, cost: 0, status: 'ok', by: a.id },
    });
    return { queued };
  }

  // ---------- Nomzodlar ----------
  // Nomzod bilan ishlash: candidate 'full' — o'zgartirish, 'propose' — taklif, null — faqat ko'rish
  private editor = (a: ActorAccess) => canValue(a, 'candidate', ['full']);

  // Bo'lim doirasi: faqat o'z bo'limi vakansiyalariga arizalar
  private appScope(a: ActorAccess) {
    return a.scope === 'dept' ? { vacancy: { departmentId: a.departmentId } } : {};
  }

  // Kutgan maosh — faqat maosh ko'rish huquqi bilan
  private hideExpected<T extends { expectedSalary: bigint | null }>(a: ActorAccess, c: T): T | Omit<T, 'expectedSalary'> {
    if (a.salary) return c;
    const { expectedSalary: _hidden, ...rest } = c;
    return rest;
  }

  private withActions<T extends { status: ApplicationStatus }>(a: ActorAccess, app: T) {
    return { ...app, ...applicationActions(this.editor(a), app.status) };
  }

  async candidates(q: z.infer<typeof candidateListQuery>, a: ActorAccess) {
    const scope = this.appScope(a);
    const rows = await this.prisma.candidate.findMany({
      where: {
        isReserve: q.reserve,
        // Bo'lim doirasida — faqat o'z bo'limi vakansiyasiga arizasi borlar
        ...(a.scope === 'dept' ? { applications: { some: scope } } : {}),
        OR: q.q ? [{ fullName: { contains: q.q, mode: 'insensitive' } }, { skills: { has: q.q } }] : undefined,
      },
      include: {
        applications: {
          where: scope,
          include: { vacancy: { select: { id: true, title: true, threshold: true, departmentId: true } }, source: true },
          orderBy: { createdAt: 'desc' },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
    return rows.map((c) => ({ ...this.hideExpected(a, c), applications: c.applications.map((x) => this.withActions(a, x)) }));
  }

  async candidate(id: string, a: ActorAccess) {
    const c = await this.prisma.candidate.findUnique({
      where: { id },
      include: { applications: { where: this.appScope(a), include: appInclude, orderBy: { createdAt: 'desc' } } },
    });
    if (!c || (a.scope === 'dept' && c.applications.length === 0)) throw new NotFoundException('Nomzod topilmadi');
    return { ...this.hideExpected(a, c), applications: c.applications.map((x) => this.withActions(a, x)) };
  }

  createCandidate(dto: CreateCandidate) {
    const { vacancyId, sourceId, ...data } = dto;
    return this.prisma.candidate.create({
      data: { ...data, applications: vacancyId ? { create: { vacancyId, sourceId, createdAt: today() } } : undefined },
      include: { applications: true },
    });
  }

  updateCandidate(id: string, dto: z.infer<typeof updateCandidateSchema>) {
    return this.prisma.candidate.update({ where: { id }, data: dto });
  }

  // ---------- Vakansiyaga arizalar va suhbatlar ----------
  createApplication(dto: z.infer<typeof createApplicationSchema>) {
    return this.prisma.application.create({ data: { ...dto, createdAt: today() }, include: appInclude });
  }

  private async appFor(id: string, a: ActorAccess) {
    const app = await this.prisma.application.findUnique({ where: { id }, include: { vacancy: { select: { departmentId: true } } } });
    if (!app || (a.scope === 'dept' && app.vacancy.departmentId !== a.departmentId)) throw new NotFoundException('Vakansiyaga ariza topilmadi');
    return app;
  }

  // Nomzod rezervda — arizalaridan hisoblanadi
  private async syncReserve(tx: Tx, candidateId: string) {
    const apps = await tx.application.findMany({ where: { candidateId }, select: { status: true } });
    await tx.candidate.update({ where: { id: candidateId }, data: { isReserve: candidateInReserve(apps.map((x) => x.status)) } });
  }

  private async appView(id: string, a: ActorAccess) {
    return this.withActions(a, await this.prisma.application.findUniqueOrThrow({ where: { id }, include: appInclude }));
  }

  // O'tishlar jadvali (Q24): interview — suhbat yaratilganda, hired — "Ishga olindi" orqali
  async setApplicationStatus(id: string, dto: z.infer<typeof applicationStatusSchema>, a: ActorAccess) {
    const app = await this.appFor(id, a);
    if (!canMove(app.status, dto.status)) throw new BadRequestException(`Vakansiyaga ariza: ${app.status} → ${dto.status} o'tish mumkin emas`);
    // Qo'lda baholash (Q31): ball va izoh majburiy
    if (dto.status === 'scored' && (dto.score == null || !dto.summary?.trim())) throw new BadRequestException('Baholashda ball (0–100) va izoh majburiy');
    if (dto.status === 'reserve') {
      if (!dto.rejectReason) throw new BadRequestException('Rezervga o‘tkazishda sabab majburiy');
      const r = await this.prisma.rejectReason.findFirst({ where: { name: dto.rejectReason, isActive: true }, select: { id: true } });
      if (!r) throw new BadRequestException('Rad etish sababi spravochnikda yo‘q yoki faol emas');
    }
    await this.prisma.$transaction(async (tx) => {
      claimed(
        await tx.application.updateMany({
          where: { id, status: app.status },
          data: {
            status: dto.status,
            rejectReason: dto.status === 'reserve' ? dto.rejectReason : null,
            rejectComment: dto.status === 'reserve' ? (dto.rejectComment ?? null) : null,
            ...(dto.status === 'scored' ? { score: dto.score, summary: dto.summary?.trim() } : {}),
          },
        }),
      );
      await this.syncReserve(tx, app.candidateId);
    });
    return this.appView(id, a);
  }

  async createInterview(applicationId: string, dto: z.infer<typeof createInterviewSchema>, a: ActorAccess) {
    const app = await this.appFor(applicationId, a);
    if (!canInterview(app.status)) throw new BadRequestException("Suhbat faqat saralangan (shortlisted) arizaga belgilanadi");
    return this.prisma.$transaction(async (tx) => {
      if (app.status === 'shortlisted') claimed(await tx.application.updateMany({ where: { id: applicationId, status: 'shortlisted' }, data: { status: 'interview' } }));
      return tx.interview.create({
        data: { applicationId, at: dto.at, format: dto.format, participants: { connect: dto.participantIds.map((id) => ({ id })) } },
        include: { participants: empBrief },
      });
    });
  }

  // Kunning suhbatlari, vaqti bo'yicha: nomzod (aloqa ma'lumotlarisiz) va vakansiya nomi bilan
  async interviews(date: Date, a: ActorAccess) {
    const [from, to] = dayRange(date);
    const rows = await this.prisma.interview.findMany({
      where: { at: { gte: from, lt: to }, application: this.appScope(a) },
      select: {
        id: true,
        at: true,
        format: true,
        result: true,
        rating: true,
        participants: empBrief,
        application: { select: { candidate: { select: { id: true, fullName: true } }, vacancy: { select: { id: true, title: true } } } },
      },
      orderBy: { at: 'asc' },
    });
    return rows.map(({ application, ...i }) => ({ ...i, ...application }));
  }

  updateInterview(id: string, dto: z.infer<typeof updateInterviewSchema>) {
    return this.prisma.interview.update({ where: { id }, data: dto, include: { participants: empBrief } });
  }

  // ---------- "Ishga olindi" (Q2, Q10, ADR-0002) ----------
  // Bitta tranzaksiyada: ariza offer → hired, xodim "Qabul kutilmoqda" (bo'lim va lavozim vakansiyadan),
  // ishga qabul buyrug'i qoralamasi (arizaga bog'langan), onboarding cheklisti. Xodim buyruq imzolangach "Sinov muddatida"
  async hire(id: string, dto: z.infer<typeof hireSchema>, a: ActorAccess) {
    if (dto.salary !== undefined && a.salary !== 'edit') forbid();
    const app = await this.prisma.application.findUnique({ where: { id }, include: { candidate: true, vacancy: true } });
    if (!app || (a.scope === 'dept' && app.vacancy.departmentId !== a.departmentId)) throw new NotFoundException('Vakansiyaga ariza topilmadi');
    if (app.status !== 'offer') throw new ConflictException('"Ishga olindi" faqat taklif bosqichidagi arizaga');
    const { candidate: c, vacancy: v } = app;
    const orderId = await this.prisma.$transaction(async (tx) => {
      claimed(await tx.application.updateMany({ where: { id, status: 'offer' }, data: { status: 'hired' } }));
      const person = {
        fullName: c.fullName,
        departmentId: v.departmentId,
        positionId: v.positionId,
        hiredAt: dto.startDate,
        probationEnd: dto.probationEnd,
        phone: dto.phone,
        email: dto.email,
        status: 'pending_hire' as const,
        statusBeforeLeave: null,
        salary: dto.salary ?? null,
      };
      // Avval bekor qilingan ishga qabul (Q36) — o'sha xodim yozuvi qayta ishlatiladi
      const prev = await tx.order.findFirst({
        where: { applicationId: id, type: 'hire', status: 'cancelled', employee: { status: 'hire_cancelled' } },
        orderBy: { createdAt: 'desc' },
        select: { employeeId: true },
      });
      const emp = prev
        ? await tx.employee.update({ where: { id: prev.employeeId }, data: person })
        : await tx.employee.create({ data: person });
      if (dto.salary !== undefined) await tx.salaryHistory.create({ data: { employeeId: emp.id, date: dto.startDate, amount: dto.salary, reason: 'hire' } });
      const order = await this.events.draftOrder(tx, { type: 'hire', employeeId: emp.id, date: dto.startDate, applicationId: id });
      await tx.checklist.create({
        data: {
          employeeId: emp.id,
          kind: 'onboarding',
          orderId: order.id,
          items: {
            create: [
              { position: 0, title: 'Mehnat shartnomasini rasmiylashtirish', owner: "HR mas'ul", due: dto.startDate },
              { position: 1, title: 'Ish joyi va kompyuter tayyorlash', owner: 'Texnik yordam', due: dto.startDate },
              { position: 2, title: 'Korporativ email va akkauntlar', owner: 'Admin', due: dto.startDate },
              { position: 3, title: "Xavfsizlik bo'yicha yo'riqnoma", owner: "HR mas'ul", due: addDays(dto.startDate, 2) },
              { position: 4, title: 'Mentor bilan tanishuv', owner: "Bo'lim boshlig'i", due: addDays(dto.startDate, 2) },
              { position: 5, title: '30 kunlik reja va maqsadlar', owner: "Bo'lim boshlig'i", due: addDays(dto.startDate, 7) },
            ],
          },
        },
      });
      await this.syncReserve(tx, c.id);
      return order.id;
    });
    return this.prisma.order.findUniqueOrThrow({ where: { id: orderId }, include: { employee: { select: { id: true, fullName: true, status: true } } } });
  }

  // ---------- Kiruvchi xabarlar (Q32) ----------
  inbox(a: ActorAccess) {
    if (!this.editor(a)) forbid();
    return this.prisma.inboundMessage.findMany({ orderBy: { receivedAt: 'desc' }, include: { candidate: { select: { id: true, fullName: true } } } });
  }

  // Xabardan nomzod (ixtiyoriy — vakansiyaga ariza bilan); xabar "qayta ishlangan"
  async inboxCandidate(id: string, dto: z.infer<typeof inboxCandidateSchema>, a: ActorAccess) {
    if (!this.editor(a)) forbid();
    const m = await this.prisma.inboundMessage.findUnique({ where: { id } });
    if (!m) throw new NotFoundException('Xabar topilmadi');
    return this.prisma.$transaction(async (tx) => {
      const { vacancyId, sourceId, ...data } = dto;
      const c = await tx.candidate.create({
        data: { ...data, applications: vacancyId ? { create: { vacancyId, sourceId, createdAt: today() } } : undefined },
      });
      claimed(await tx.inboundMessage.updateMany({ where: { id, status: { in: ['failed', 'parsed'] }, candidateId: null }, data: { status: 'processed', candidateId: c.id } }));
      return c;
    });
  }

  // "Rezyume emas"
  async inboxIgnore(id: string, a: ActorAccess) {
    if (!this.editor(a)) forbid();
    claimed(await this.prisma.inboundMessage.updateMany({ where: { id, status: { in: ['failed', 'parsed'] }, candidateId: null }, data: { status: 'ignored' } }));
    return this.prisma.inboundMessage.findUniqueOrThrow({ where: { id } });
  }
}
