import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { z } from 'zod';
import { type ActorAccess, forbid, hideSalary, requireCan, stripSalaryInput } from '../common/access.js';
import { today } from '../common/dates.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type {
  applicationStatusSchema,
  candidateListQuery,
  CreateCandidate,
  createApplicationSchema,
  createInterviewSchema,
  CreateVacancy,
  updateCandidateSchema,
  updateInterviewSchema,
  updateVacancySchema,
  vacancyListQuery,
  vacancyStatusSchema,
} from './hr.schemas.js';
import { empBrief } from './staff.service.js';

const appInclude = {
  candidate: true,
  source: true,
  interviews: { orderBy: { at: 'asc' }, include: { participants: empBrief } },
} as const;

@Injectable()
export class RecruitingService {
  constructor(private readonly prisma: PrismaService) {}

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
    return hideSalary(a, v);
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
  candidates(q: z.infer<typeof candidateListQuery>) {
    return this.prisma.candidate.findMany({
      where: {
        isReserve: q.reserve,
        OR: q.q ? [{ fullName: { contains: q.q, mode: 'insensitive' } }, { skills: { has: q.q } }] : undefined,
      },
      include: { applications: { include: { vacancy: { select: { id: true, title: true } }, source: true }, orderBy: { createdAt: 'desc' } } },
      orderBy: { createdAt: 'desc' },
    });
  }

  async candidate(id: string) {
    const c = await this.prisma.candidate.findUnique({
      where: { id },
      include: { applications: { include: { ...appInclude, vacancy: true }, orderBy: { createdAt: 'desc' } } },
    });
    if (!c) throw new NotFoundException('Nomzod topilmadi');
    return c;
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

  // ---------- Arizalar va suhbatlar ----------
  createApplication(dto: z.infer<typeof createApplicationSchema>) {
    return this.prisma.application.create({ data: { ...dto, createdAt: today() }, include: appInclude });
  }

  async setApplicationStatus(id: string, dto: z.infer<typeof applicationStatusSchema>) {
    if (dto.status === 'reserve') {
      if (!dto.rejectReason) throw new BadRequestException('Rezervga o‘tkazishda sabab majburiy');
      const r = await this.prisma.rejectReason.findFirst({ where: { name: dto.rejectReason, isActive: true }, select: { id: true } });
      if (!r) throw new BadRequestException('Rad etish sababi spravochnikda yo‘q yoki faol emas');
    }
    return this.prisma.$transaction(async (tx) => {
      const app = await tx.application.update({
        where: { id },
        data: {
          status: dto.status,
          rejectReason: dto.status === 'reserve' ? dto.rejectReason : null,
          rejectComment: dto.status === 'reserve' ? (dto.rejectComment ?? null) : null,
          ...(dto.score != null ? { score: dto.score } : {}),
          ...(dto.summary ? { summary: dto.summary } : {}),
        },
        include: appInclude,
      });
      if (dto.status === 'reserve') await tx.candidate.update({ where: { id: app.candidateId }, data: { isReserve: true } });
      if (dto.status === 'hired') await tx.candidate.update({ where: { id: app.candidateId }, data: { isReserve: false } });
      return app;
    });
  }

  createInterview(applicationId: string, dto: z.infer<typeof createInterviewSchema>) {
    return this.prisma.$transaction(async (tx) => {
      const iv = await tx.interview.create({
        data: { applicationId, at: dto.at, format: dto.format, participants: { connect: dto.participantIds.map((id) => ({ id })) } },
        include: { participants: empBrief },
      });
      await tx.application.update({ where: { id: applicationId }, data: { status: 'interview' } });
      return iv;
    });
  }

  updateInterview(id: string, dto: z.infer<typeof updateInterviewSchema>) {
    return this.prisma.interview.update({ where: { id }, data: dto, include: { participants: empBrief } });
  }

  inbox() {
    return this.prisma.inboundMessage.findMany({ orderBy: { receivedAt: 'desc' } });
  }
}
