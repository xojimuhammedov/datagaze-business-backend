import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { z } from 'zod';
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
  async vacancies(q: z.infer<typeof vacancyListQuery>) {
    const rows = await this.prisma.vacancy.findMany({
      where: { status: q.status, departmentId: q.departmentId },
      include: {
        department: { select: { id: true, name: true } },
        position: { select: { id: true, name: true } },
        requestedBy: empBrief,
        applications: { select: { status: true, score: true } },
      },
      orderBy: [{ status: 'asc' }, { openedAt: 'desc' }],
    });
    return rows.map(({ applications, ...v }) => ({
      ...v,
      stats: {
        total: applications.length,
        aboveThreshold: applications.filter((a) => (a.score ?? 0) >= v.threshold).length,
        byStatus: applications.reduce<Record<string, number>>((m, a) => ({ ...m, [a.status]: (m[a.status] ?? 0) + 1 }), {}),
      },
    }));
  }

  async vacancy(id: string) {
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
    return v;
  }

  createVacancy(dto: CreateVacancy, actor: string) {
    return this.prisma.vacancy.create({ data: { ...dto, status: 'requested', requestedById: actor } });
  }

  updateVacancy(id: string, dto: z.infer<typeof updateVacancySchema>) {
    return this.prisma.vacancy.update({ where: { id }, data: dto });
  }

  async setVacancyStatus(id: string, { status }: z.infer<typeof vacancyStatusSchema>) {
    const v = await this.prisma.vacancy.findUniqueOrThrow({ where: { id } });
    const allowed: Record<string, string[]> = { requested: ['open', 'closed'], open: ['paused', 'closed'], paused: ['open', 'closed'], closed: ['open'] };
    if (!allowed[v.status].includes(status)) throw new BadRequestException(`${v.status} → ${status} o'tish mumkin emas`);
    return this.prisma.vacancy.update({
      where: { id },
      data: {
        status,
        ...(status === 'open' && !v.openedAt ? { openedAt: today() } : {}),
        ...(status === 'open' && v.status === 'closed' ? { closedAt: null } : {}),
        ...(status === 'closed' ? { closedAt: today() } : {}),
      },
    });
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
    if (dto.status === 'reserve' && !dto.rejectReason) throw new BadRequestException('Rezervga o‘tkazishda sabab majburiy');
    return this.prisma.$transaction(async (tx) => {
      const app = await tx.application.update({
        where: { id },
        data: {
          status: dto.status,
          rejectReason: dto.status === 'reserve' ? dto.rejectReason : null,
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
