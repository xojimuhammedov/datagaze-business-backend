import { BadRequestException, Injectable, Logger, type OnApplicationBootstrap } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { z } from 'zod';
import { addDays, today, ymd } from '../common/dates.js';
import { storeUpload, type UploadedFileData } from '../common/uploads.js';
import type { ClickupStatus } from '../generated/prisma/enums.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { audit, dealCard } from './deals.service.js';
import { som, STAGE_LABEL } from './sales.constants.js';
import type {
  auditQuery,
  closePilotSchema,
  extendPilotSchema,
  markReceivedSchema,
  moveTenderSchema,
  paymentListQuery,
  pilotListQuery,
} from './sales.schemas.js';

const dealRef = { include: dealCard } as const;

// Pilot holati: muddati o'tgan va natija kiritilmagan bo'lsa — overdue
// Rejadagi test boshlanish kuni keldi — cron hali yetmagan bo'lsa ham faol ko'rsatiladi
const pilotState = (p: { status: string; start: Date; end: Date }) => {
  const d = today();
  const status = p.status === 'planned' && p.start <= d ? 'active' : p.status;
  return status === 'active' && p.end < d ? 'overdue' : status;
};
const CLICKUP_LABEL: Record<ClickupStatus, string> = { open: 'Ochiq', in_progress: 'Jarayonda', closed: 'Yopildi' };
// To'lov holati: rejadagi va muddati o'tgan — overdue
const paymentState = (p: { status: string; due: Date }) => (p.status === 'planned' && p.due < today() ? 'overdue' : p.status);

@Injectable()
export class ExecutionService implements OnApplicationBootstrap {
  private readonly log = new Logger(ExecutionService.name);

  constructor(private readonly prisma: PrismaService) {}

  onApplicationBootstrap() {
    void this.activatePilots().catch((err: unknown) => this.log.error(`Test holatlarini yangilab bo'lmadi: ${String(err)}`));
  }

  // Rejadagi test boshlanish kunida «Faol»ga o'tadi (06-tiket)
  @Cron('10 0 * * *', { timeZone: 'Asia/Tashkent' })
  async activatePilots() {
    const { count } = await this.prisma.pilot.updateMany({ where: { status: 'planned', start: { lte: today() } }, data: { status: 'active' } });
    return count;
  }

  // ---------- Test pilotlar ----------
  async listPilots(q: z.infer<typeof pilotListQuery>) {
    const rows = await this.prisma.pilot.findMany({
      where: { supportId: q.supportId, deal: q.ownerId ? { ownerId: q.ownerId } : undefined },
      include: {
        deal: dealRef,
        support: { select: { id: true, fullName: true } },
        extensions: { orderBy: { at: 'asc' } },
        expenses: { select: { amount: true } },
        clickup: { select: { status: true } },
      },
      orderBy: { start: 'desc' },
    });
    return rows
      .map(({ expenses, clickup, ...p }) => ({
        ...p,
        state: pilotState(p),
        expenseTotal: expenses.reduce((s, x) => s + x.amount, 0n),
        tasks: { total: clickup.length, open: clickup.filter((t) => t.status !== 'closed').length },
      }))
      .filter((p) => !q.state || p.state === q.state);
  }

  async extendPilot(id: string, dto: z.infer<typeof extendPilotSchema>, actor: string) {
    return this.prisma.$transaction(async (tx) => {
      const p = await tx.pilot.findUniqueOrThrow({ where: { id }, include: { deal: { select: { stage: true } } } });
      if (p.status === 'finished') throw new BadRequestException('Yakunlangan testni uzaytirib bo‘lmaydi');
      if (p.deal.stage !== 'pilot') throw new BadRequestException('Bitim «Test pilot» bosqichida emas');
      if (dto.to <= p.end) throw new BadRequestException('Yangi sana joriy tugash sanasidan keyin bo‘lishi kerak');
      const updated = await tx.pilot.update({
        where: { id },
        data: { end: dto.to, extensions: { create: { from: p.end, to: dto.to, reason: dto.reason, at: today(), byId: actor } } },
        include: { extensions: true },
      });
      await audit(tx, actor, 'pilot', id, `Test muddati uzaytirildi: ${ymd(p.end)} → ${ymd(dto.to)}`, p.dealId);
      return updated;
    });
  }

  async closePilot(id: string, dto: z.infer<typeof closePilotSchema>, actor: string) {
    return this.prisma.$transaction(async (tx) => {
      const p = await tx.pilot.findUniqueOrThrow({ where: { id } });
      if (p.status === 'finished') throw new BadRequestException('Test allaqachon yopilgan');
      if (pilotState(p) === 'planned') throw new BadRequestException('Test hali boshlanmagan — boshlanish sanasidan keyin yopiladi');
      const updated = await tx.pilot.update({ where: { id }, data: { status: 'finished', outcome: dto.outcome, conclusion: dto.conclusion } });
      await audit(tx, actor, 'pilot', id, `Test yopildi: ${dto.outcome === 'accepted' ? 'Oladi' : 'Olmaydi'}`, p.dealId);
      return updated;
    });
  }

  // FR-18. ClickUp API keyin ulanadi (spec Q9) — hozircha vazifa CRM'da, nomi TZ 7.1 bo'yicha: [Tashkilot] [Mahsulot] sarlavha
  async addClickup(id: string, dto: { title: string; description?: string }, actor: string) {
    return this.prisma.$transaction(async (tx) => {
      const p = await tx.pilot.findUniqueOrThrow({ where: { id }, include: { deal: { select: { organization: { select: { name: true } }, product: { select: { name: true } } } } } });
      if (p.status === 'finished') throw new BadRequestException('Yopilgan testga vazifa qo‘shib bo‘lmaydi');
      const title = `[${p.deal.organization.name}] [${p.deal.product.name}] ${dto.title}`;
      const task = await tx.clickupTask.create({ data: { pilotId: id, title, description: dto.description || null } });
      await audit(tx, actor, 'clickup', task.id, `ClickUp vazifa yaratildi: ${title}`, p.dealId);
      return task;
    });
  }

  // Spec Q9: holat qo'lda o'zgartiriladi (webhook ulanguncha)
  async setClickupStatus(id: string, status: ClickupStatus, actor: string) {
    return this.prisma.$transaction(async (tx) => {
      const t = await tx.clickupTask.findUniqueOrThrow({ where: { id }, include: { pilot: { select: { dealId: true } } } });
      if (t.status === status) throw new BadRequestException('Vazifa allaqachon shu holatda');
      const updated = await tx.clickupTask.update({ where: { id }, data: { status, syncedAt: new Date() } });
      await audit(tx, actor, 'clickup', id, `ClickUp vazifa holati: ${CLICKUP_LABEL[t.status]} → ${CLICKUP_LABEL[status]}`, t.pilot.dealId);
      return updated;
    });
  }

  // ---------- Xarajat cheki (FR-17) ----------
  async setExpenseFile(id: string, file: UploadedFileData, actor: string) {
    const x = await this.prisma.expense.findUniqueOrThrow({ where: { id } });
    const stored = await storeUpload('expenses', file);
    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.expense.update({ where: { id }, data: { file: stored.url, fileName: stored.name }, include: { category: true } });
      await audit(tx, actor, 'expense', id, `Xarajatga ${x.file ? 'chek almashtirildi' : 'chek biriktirildi'}: ${stored.name}`, x.dealId);
      return updated;
    });
  }

  // ---------- Tenderlar ----------
  listTenders() {
    return this.prisma.tender.findMany({
      include: { deal: dealRef, stage: true, history: { orderBy: { at: 'asc' }, include: { from: true, to: true } } },
      orderBy: { deadline: 'asc' },
    });
  }

  async moveTender(id: string, dto: z.infer<typeof moveTenderSchema>, actor: string) {
    return this.prisma.$transaction(async (tx) => {
      const t = await tx.tender.findUniqueOrThrow({ where: { id }, include: { stage: true } });
      const to = await tx.tenderStage.findUnique({ where: { id: dto.toStageId } });
      if (!to) throw new BadRequestException('Tender bosqichi topilmadi');
      if (to.id === t.stageId) throw new BadRequestException('Tender allaqachon shu bosqichda');
      const rollback = to.order < t.stage.order;
      if (rollback && !dto.reason) throw new BadRequestException('Orqaga qaytish sababi majburiy');
      const updated = await tx.tender.update({
        where: { id },
        data: { stageId: to.id, history: { create: { fromId: t.stageId, toId: to.id, rollback, reason: dto.reason ?? null, byId: actor, at: today() } } },
        include: { stage: true },
      });
      // R-09: orqaga qaytish rahbarga xabar sifatida auditda belgilanadi
      await audit(tx, actor, 'tender', id, `Tender ${rollback ? 'orqaga qaytdi' : 'bosqichi'}: ${t.stage.name} → ${to.name}${rollback ? ' (R-09: rahbarga xabar)' : ''}`, t.dealId);
      return updated;
    });
  }

  // ---------- Shartnomalar va to'lovlar ----------
  listContracts() {
    return this.prisma.contract.findMany({
      include: { deal: dealRef, payments: { orderBy: { due: 'asc' } } },
      orderBy: { start: 'desc' },
    });
  }

  async listPayments(q: z.infer<typeof paymentListQuery>) {
    const rows = await this.prisma.payment.findMany({
      where: {
        contractId: q.contractId,
        contract: q.ownerId ? { deal: { ownerId: q.ownerId } } : undefined,
      },
      include: {
        contract: { select: { id: true, number: true, amount: true, deal: dealRef } },
        confirmedBy: { select: { id: true, fullName: true } },
      },
      orderBy: { due: 'asc' },
    });
    return rows.map((p) => ({ ...p, state: paymentState(p) })).filter((p) => !q.status || p.state === q.status);
  }

  async markReceived(id: string, dto: z.infer<typeof markReceivedSchema>, actor: string) {
    return this.prisma.$transaction(async (tx) => {
      const p = await tx.payment.findUniqueOrThrow({ where: { id }, include: { contract: true } });
      if (p.status !== 'planned' && p.status !== 'overdue') throw new BadRequestException('To‘lov allaqachon belgilangan');
      const updated = await tx.payment.update({ where: { id }, data: { paidAmount: dto.paidAmount, paidAt: dto.paidAt, status: 'awaiting_confirm' } });
      await audit(tx, actor, 'payment', id, `To'lov «kutilmoqda tasdiq» deb belgilandi (${som(dto.paidAmount)})`, p.contract.dealId);
      return updated;
    });
  }

  // Finance tasdig'i. Avans tasdiqlansa — bitim avtomatik «Faol mijoz»ga o'tadi (TZ 3-bo'lim)
  async confirmPayment(id: string, actor: string) {
    return this.prisma.$transaction(async (tx) => {
      const p = await tx.payment.findUniqueOrThrow({ where: { id }, include: { contract: { include: { deal: true } } } });
      if (p.status !== 'awaiting_confirm') throw new BadRequestException('Faqat «tasdiq kutilmoqda» holatidagi to‘lov tasdiqlanadi');
      const deal = p.contract.deal;
      const payment = await tx.payment.update({ where: { id }, data: { status: 'paid', confirmedById: actor } });
      await audit(tx, actor, 'payment', id, "To'lov Finance tomonidan tasdiqlandi", deal.id);

      const activate = (p.type === 'advance' && deal.stage === 'contract') || (p.type === 'support' && deal.stage === 'renewal');
      if (activate) {
        const d = today();
        await tx.deal.update({ where: { id: deal.id }, data: { stage: 'active', status: 'won', stageChangedAt: d } });
        await tx.dealStageHistory.create({ data: { dealId: deal.id, from: deal.stage, to: 'active', at: d, byId: null } });
        await audit(tx, null, 'deal', deal.id, `Bosqich: ${STAGE_LABEL[deal.stage]} → ${STAGE_LABEL.active} (to'lov tasdig'i)`, deal.id);
      }
      return { payment, activated: activate };
    });
  }

  // ---------- Audit ----------
  listAudit(q: z.infer<typeof auditQuery>) {
    return this.prisma.auditLog.findMany({
      where: { dealId: q.dealId, entity: q.entity },
      include: { by: { select: { id: true, fullName: true } } },
      orderBy: { at: 'desc' },
      take: q.limit,
    });
  }

  // ---------- Bugungi ishlar ----------
  async todayTasks(ownerId?: string) {
    const d = today();
    const ownerWhere = ownerId ? { ownerId } : {};
    const [deals, recontact, pilots, payments] = await Promise.all([
      this.prisma.deal.findMany({
        where: { ...ownerWhere, status: { in: ['open', 'won'] } },
        include: { ...dealCard, activities: { orderBy: { at: 'desc' }, take: 1 } },
      }),
      this.prisma.deal.findMany({ where: { ...ownerWhere, status: 'lost', recontactDate: { lte: d } }, include: dealCard }),
      this.prisma.pilot.findMany({
        where: { status: 'active', end: { lte: addDays(d, 3) }, deal: ownerWhere },
        include: { deal: dealRef, support: { select: { id: true, fullName: true } } },
        orderBy: { end: 'asc' },
      }),
      this.prisma.payment.findMany({
        where: { status: { in: ['planned', 'overdue'] }, due: { lte: addDays(d, 7) }, contract: { deal: ownerWhere } },
        include: { contract: { select: { number: true, deal: dealRef } } },
        orderBy: { due: 'asc' },
      }),
    ]);
    const nextSteps = deals
      .map(({ activities, ...deal }) => ({ deal, activity: activities[0] }))
      .filter((x) => x.activity?.nextStepDate && x.activity.nextStepDate <= d)
      .sort((a, b) => a.activity.nextStepDate!.getTime() - b.activity.nextStepDate!.getTime());
    return {
      date: ymd(d),
      nextSteps,
      recontact,
      pilots: pilots.map((p) => ({ ...p, state: pilotState(p) })),
      payments: payments.map((p) => ({ ...p, state: paymentState(p) })),
    };
  }

  // ---------- Hisobot / dashboard ----------
  async summary(ownerId?: string) {
    const ownerWhere = ownerId ? { ownerId } : {};
    const [byStage, won, lostByReason, paid, expenses] = await Promise.all([
      this.prisma.deal.groupBy({ by: ['stage'], where: { ...ownerWhere }, _count: { _all: true }, _sum: { expectedAmount: true } }),
      this.prisma.contract.aggregate({ where: { deal: ownerWhere, draft: false }, _sum: { amount: true }, _count: { _all: true } }),
      this.prisma.deal.groupBy({ by: ['lostReasonId'], where: { ...ownerWhere, status: 'lost' }, _count: { _all: true } }),
      this.prisma.payment.aggregate({ where: { status: 'paid', contract: { deal: ownerWhere } }, _sum: { paidAmount: true } }),
      this.prisma.expense.aggregate({ where: { deal: ownerWhere }, _sum: { amount: true } }),
    ]);
    const reasons = await this.prisma.lostReason.findMany();
    return {
      pipeline: byStage.map((s) => ({ stage: s.stage, label: STAGE_LABEL[s.stage], count: s._count._all, amount: s._sum.expectedAmount ?? 0n })),
      contracts: { count: won._count._all, amount: won._sum.amount ?? 0n },
      received: paid._sum.paidAmount ?? 0n,
      expenses: expenses._sum.amount ?? 0n,
      lostByReason: lostByReason.map((r) => ({ reasonId: r.lostReasonId, name: reasons.find((x) => x.id === r.lostReasonId)?.name ?? '—', count: r._count._all })),
    };
  }
}
