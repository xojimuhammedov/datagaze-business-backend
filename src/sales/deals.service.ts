import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { addDays, today } from '../common/dates.js';
import type { Prisma } from '../generated/prisma/client.js';
import type { DealStage } from '../generated/prisma/enums.js';
import { PrismaService } from '../prisma/prisma.service.js';
import {
  ACTIVITY_LABEL,
  ADVANCE_DAYS,
  ADVANCE_PERCENT,
  AUTO_STAGES,
  BALANCE_DAYS,
  NEXT,
  OPEN_STAGES,
  STAGE_LABEL,
  STAGE_ORDER,
  som,
} from './sales.constants.js';
import type {
  ActivityInput,
  AttachmentInput,
  ContractInput,
  CreateDeal,
  DealListQuery,
  ExpenseInput,
  MoveStage,
  PilotInput,
  TenderInput,
  TransferInput,
  UpdateDeal,
} from './sales.schemas.js';

type Tx = Prisma.TransactionClient;

export const dealCard = {
  organization: { select: { id: true, name: true, industry: true, region: true } },
  product: { select: { id: true, name: true } },
  owner: { select: { id: true, fullName: true } },
} satisfies Prisma.DealInclude;

// Audit yozuvi (byId null — tizim)
export function audit(tx: Tx, byId: string | null, entity: string, ref: string, action: string, dealId?: string | null) {
  return tx.auditLog.create({ data: { byId, entity, ref, action, dealId: dealId ?? null } });
}

@Injectable()
export class DealsService {
  constructor(private readonly prisma: PrismaService) {}

  list(q: DealListQuery) {
    return this.prisma.deal.findMany({
      where: {
        ownerId: q.ownerId,
        stage: q.stage,
        status: q.status,
        orgId: q.orgId,
        productId: q.productId,
        organization: q.q ? { name: { contains: q.q, mode: 'insensitive' } } : undefined,
      },
      include: {
        ...dealCard,
        activities: { orderBy: { at: 'desc' }, take: 1, select: { type: true, at: true, nextStep: true, nextStepDate: true } },
      },
      orderBy: { stageChangedAt: 'desc' },
    });
  }

  async get(id: string) {
    const deal = await this.prisma.deal.findUnique({
      where: { id },
      include: {
        ...dealCard,
        organization: { include: { contacts: true, source: true } },
        lostReason: true,
        history: { orderBy: [{ at: 'asc' }, { id: 'asc' }], include: { by: { select: { id: true, fullName: true } } } },
        transfers: { orderBy: { at: 'desc' }, include: { from: { select: { id: true, fullName: true } }, to: { select: { id: true, fullName: true } }, by: { select: { id: true, fullName: true } } } },
        activities: { orderBy: { at: 'desc' }, include: { contact: true, by: { select: { id: true, fullName: true } } } },
        pilots: { orderBy: { start: 'asc' }, include: { support: { select: { id: true, fullName: true } }, extensions: { orderBy: { at: 'asc' } }, clickup: { orderBy: { syncedAt: 'desc' } } } },
        tender: { include: { stage: true, history: { orderBy: { at: 'asc' }, include: { from: true, to: true } } } },
        expenses: { orderBy: { at: 'desc' }, include: { category: true } },
        contracts: { orderBy: { yearNo: 'asc' }, include: { payments: { orderBy: { due: 'asc' } } } },
        attachments: { orderBy: { at: 'desc' }, include: { by: { select: { id: true, fullName: true } } } },
        auditLogs: { orderBy: { at: 'desc' }, take: 50, include: { by: { select: { id: true, fullName: true } } } },
      },
    });
    if (!deal) throw new NotFoundException('Bitim topilmadi');
    return deal;
  }

  async create(dto: CreateDeal, actor: string) {
    const org = await this.prisma.organization.findUnique({ where: { id: dto.orgId } });
    if (!org) throw new BadRequestException('Tashkilot topilmadi');
    if (!org.sourceId) throw new BadRequestException("Lid uchun tashkilotning lid manbasi ko'rsatilishi shart");
    const product = await this.prisma.product.findUnique({ where: { id: dto.productId } });
    if (!product?.isActive) throw new BadRequestException('Mahsulot topilmadi yoki faol emas');

    return this.prisma.$transaction(async (tx) => {
      const d = today();
      const deal = await tx.deal.create({
        data: {
          orgId: dto.orgId,
          productId: dto.productId,
          ownerId: dto.ownerId ?? actor,
          expectedAmount: dto.expectedAmount ?? product.basePrice,
          createdAt: d,
          stageChangedAt: d,
          history: { create: { to: 'lead', at: d, byId: actor } },
        },
        include: dealCard,
      });
      if (dto.note) {
        await tx.activity.create({ data: { dealId: deal.id, type: 'note', at: new Date(), result: dto.note, byId: actor } });
      }
      await audit(tx, actor, 'deal', deal.id, 'Bitim yaratildi (Lid)', deal.id);
      return deal;
    });
  }

  update(id: string, dto: UpdateDeal) {
    return this.prisma.deal.update({ where: { id }, data: dto, include: dealCard });
  }

  // ---------- Bosqich o'zgartirish (frontend checkTransition + StageDialog bilan bir xil qoidalar) ----------
  async moveStage(id: string, dto: MoveStage, actor: string) {
    return this.prisma.$transaction(async (tx) => {
      const deal = await tx.deal.findUnique({
        where: { id },
        include: { pilots: { orderBy: { createdAt: 'asc' } }, activities: { select: { type: true } } },
      });
      if (!deal) throw new NotFoundException('Bitim topilmadi');
      const from = deal.stage;
      const to = dto.to;
      const fail = (m: string) => {
        throw new BadRequestException(m);
      };

      if (from === to) fail('Bitim allaqachon shu bosqichda');
      if (AUTO_STAGES.includes(to)) fail(`«${STAGE_LABEL[to]}» bosqichiga faqat avtomatik o'tiladi (avans tasdig'i / shartnoma muddati)`);

      const d = today();
      const patch: Prisma.DealUncheckedUpdateInput = { stage: to, stageChangedAt: d };
      let comment = dto.comment || null;

      if (from === 'lost') {
        // Qayta ochish — faqat Aloqa bosqichiga
        if (to !== 'contact') fail('Rad etilgan bitim faqat «Qayta ochish» orqali Aloqa bosqichiga qaytadi');
        Object.assign(patch, { status: 'open', lostFrom: null, lostReasonId: null, lostComment: null, recontactDate: null });
      } else if (to === 'lost') {
        if (AUTO_STAGES.includes(from)) fail("Faol mijozni «Rad etildi»ga o'tkazib bo'lmaydi");
        if (!dto.reasonId || !dto.comment || !dto.recontactDate) fail('Rad etish uchun sabab, izoh va qayta aloqa sanasi majburiy');
        Object.assign(patch, { status: 'lost', lostFrom: from, lostReasonId: dto.reasonId, lostComment: dto.comment, recontactDate: dto.recontactDate });
      } else {
        if (AUTO_STAGES.includes(from)) fail("Faol mijoz bosqichini qo'lda o'zgartirib bo'lmaydi");
        const backward = STAGE_ORDER.indexOf(to) < STAGE_ORDER.indexOf(from);
        if (backward) {
          if (!comment) fail('Orqaga qaytarish uchun izoh majburiy');
        } else {
          if (!NEXT[from].includes(to)) {
            const allowed = NEXT[from].map((k) => STAGE_LABEL[k]).join(', ') || '— (avtomatik)';
            fail(`${STAGE_LABEL[from]} → ${STAGE_LABEL[to]} o'tish mumkin emas. Ruxsat etilgan: ${allowed}`);
          }
          await this.enterStage(tx, deal, to, dto, actor, patch);
        }
      }

      const updated = await tx.deal.update({ where: { id }, data: patch, include: dealCard });
      await tx.dealStageHistory.create({ data: { dealId: id, from, to, at: d, byId: actor, comment } });
      await audit(tx, actor, 'deal', id, `Bosqich: ${STAGE_LABEL[from]} → ${STAGE_LABEL[to]}${comment ? ` («${comment}»)` : ''}`, id);
      return updated;
    });
  }

  // Oldinga o'tishdagi kirish shartlari (TZ 3-bo'lim)
  private async enterStage(
    tx: Tx,
    deal: { id: string; stage: DealStage; purchaseMethod: string | null; expectedAmount: bigint; pilots: { status: string; outcome: string | null }[]; activities: { type: string }[] },
    to: DealStage,
    dto: MoveStage,
    actor: string,
    patch: Prisma.DealUncheckedUpdateInput,
  ) {
    const need = (cond: unknown, msg: string) => {
      if (!cond) throw new BadRequestException(msg);
    };
    switch (to) {
      case 'contact': {
        const has = deal.activities.some((a) => a.type === 'call' || a.type === 'letter');
        if (!has) {
          need(dto.activity && (dto.activity.type === 'call' || dto.activity.type === 'letter'), "Aloqa uchun kamida 1 faoliyat (qo'ng'iroq yoki xat) kerak — `activity` yuboring");
          await this.createActivity(tx, deal.id, dto.activity!, actor);
        }
        break;
      }
      case 'presentation':
        need(dto.activity?.at && dto.activity.participants, 'Prezentatsiya uchun uchrashuv: sana (`activity.at`), ishtirokchilar va natija majburiy');
        await this.createActivity(tx, deal.id, { ...dto.activity!, type: 'meeting' }, actor);
        break;
      case 'pilot':
        need(dto.pilot, "Test pilot uchun boshlanish, tugash, foydalanuvchilar soni va mas'ul support majburiy — `pilot` yuboring");
        await this.createPilot(tx, deal.id, dto.pilot!, actor);
        break;
      case 'purchase': {
        if (deal.stage === 'pilot') {
          const p = deal.pilots.at(-1);
          need(p?.status === 'finished', 'Avval testni yoping: natija «Oladi» va xulosa majburiy');
          need(p?.outcome === 'accepted', "Test natijasi «Olmaydi» — bitim Rad etildi bosqichiga o'tadi");
        }
        need(dto.purchaseMethod, 'Xarid usuli (`purchaseMethod`) majburiy');
        patch.purchaseMethod = dto.purchaseMethod;
        if (dto.expectedAmount != null) patch.expectedAmount = dto.expectedAmount;
        break;
      }
      case 'tender':
        need(!deal.purchaseMethod || deal.purchaseMethod === 'tender', "Xarid usuli «To'g'ridan-to'g'ri» — shartnomaga o'tadi");
        need(dto.tender, 'Tender uchun platforma, lot raqami va tender bosqichi majburiy — `tender` yuboring');
        await this.createTender(tx, deal.id, dto.tender!, deal.expectedAmount, actor);
        break;
      case 'contract':
        need(deal.stage !== 'purchase' || !deal.purchaseMethod || deal.purchaseMethod === 'direct', "Xarid usuli «Tender» — avval tender bosqichi");
        need(dto.contract, 'Shartnoma raqami, sana, summa va davr majburiy — `contract` yuboring');
        await this.createContract(tx, deal.id, dto.contract!, actor);
        break;
    }
  }

  // ---------- Mas'ulni o'tkazish ----------
  async transfer(id: string, dto: TransferInput, actor: string) {
    return this.prisma.$transaction(async (tx) => {
      const deal = await tx.deal.findUniqueOrThrow({ where: { id }, include: { owner: true } });
      if (deal.ownerId === dto.toOwnerId) throw new BadRequestException("Bitim allaqachon shu xodimda");
      const toEmp = await tx.employee.findUnique({ where: { id: dto.toOwnerId } });
      if (!toEmp) throw new BadRequestException('Yangi mas’ul topilmadi');
      await tx.dealTransfer.create({ data: { dealId: id, fromId: deal.ownerId, toId: dto.toOwnerId, byId: actor, at: today(), reason: dto.reason } });
      const updated = await tx.deal.update({ where: { id }, data: { ownerId: dto.toOwnerId }, include: dealCard });
      await audit(tx, actor, 'deal', id, `Mas'ul o'zgardi: ${deal.owner.fullName} → ${toEmp.fullName}`, id);
      return updated;
    });
  }

  // ---------- Faoliyat, fayl, xarajat ----------
  listActivities(dealId: string) {
    return this.prisma.activity.findMany({
      where: { dealId },
      orderBy: { at: 'desc' },
      include: { contact: true, by: { select: { id: true, fullName: true } } },
    });
  }

  addActivity(dealId: string, dto: ActivityInput, actor: string) {
    return this.prisma.$transaction((tx) => this.createActivity(tx, dealId, dto, actor));
  }

  addPilot(dealId: string, dto: PilotInput, actor: string) {
    return this.prisma.$transaction((tx) => this.createPilot(tx, dealId, dto, actor));
  }

  async addTender(dealId: string, dto: TenderInput, actor: string) {
    const deal = await this.prisma.deal.findUniqueOrThrow({ where: { id: dealId } });
    return this.prisma.$transaction((tx) => this.createTender(tx, dealId, dto, deal.expectedAmount, actor));
  }

  addContract(dealId: string, dto: ContractInput, actor: string) {
    return this.prisma.$transaction((tx) => this.createContract(tx, dealId, dto, actor));
  }

  addExpense(dealId: string, dto: ExpenseInput, actor: string) {
    return this.prisma.$transaction(async (tx) => {
      const x = await tx.expense.create({ data: { dealId, ...dto }, include: { category: true } });
      await audit(tx, actor, 'expense', x.id, `Xarajat qo'shildi: ${som(dto.amount)} (${x.category.name})`, dealId);
      return x;
    });
  }

  addAttachment(dealId: string, dto: AttachmentInput, actor: string) {
    return this.prisma.$transaction(async (tx) => {
      const f = await tx.attachment.create({ data: { dealId, name: dto.name, size: dto.size, at: today(), byId: actor } });
      await audit(tx, actor, 'attachment', f.id, `Fayl biriktirildi: ${dto.name}`, dealId);
      return f;
    });
  }

  // ---------- Tranzaksiya ichidagi yordamchilar ----------
  private async createActivity(tx: Tx, dealId: string, a: ActivityInput, actor: string) {
    const row = await tx.activity.create({
      data: {
        dealId,
        type: a.type,
        contactId: a.contactId,
        at: a.at ?? new Date(),
        result: a.result,
        participants: a.participants,
        nextStep: a.nextStep,
        nextStepDate: a.nextStepDate,
        byId: actor,
      },
      include: { contact: true, by: { select: { id: true, fullName: true } } },
    });
    const reminder = a.nextStepDate ? ` · eslatma ${a.nextStepDate.toISOString().slice(0, 10)}` : '';
    await audit(tx, actor, 'activity', row.id, `Faoliyat: ${ACTIVITY_LABEL[a.type]}${reminder}`, dealId);
    return row;
  }

  private async createPilot(tx: Tx, dealId: string, p: PilotInput, actor: string) {
    const pilot = await tx.pilot.create({
      data: { dealId, start: p.start, end: p.end, users: p.users, supportId: p.supportId, status: p.start > today() ? 'planned' : 'active' },
    });
    await audit(tx, actor, 'pilot', pilot.id, 'Test ochildi', dealId);
    return pilot;
  }

  private async createTender(tx: Tx, dealId: string, t: TenderInput, fallbackAmount: bigint, actor: string) {
    const tender = await tx.tender.create({
      data: {
        dealId,
        platform: t.platform,
        lot: t.lot,
        stageId: t.stageId,
        announcedAt: t.announcedAt ?? today(),
        deadline: t.deadline ?? null,
        amount: t.amount ?? fallbackAmount,
        history: { create: { toId: t.stageId, byId: actor, at: today() } },
      },
    });
    await audit(tx, actor, 'tender', tender.id, `Tender ochildi: ${t.platform} · ${t.lot}`, dealId);
    return tender;
  }

  private async createContract(tx: Tx, dealId: string, c: ContractInput, actor: string) {
    const advance = (c.amount * BigInt(ADVANCE_PERCENT)) / 100n;
    const contract = await tx.contract.create({
      data: {
        dealId,
        number: c.number,
        signedAt: c.signedAt,
        amount: c.amount,
        start: c.start,
        end: c.end,
        file: c.file,
        payments: {
          create: [
            { type: 'advance', percent: ADVANCE_PERCENT, amount: advance, due: c.advanceDue ?? addDays(c.signedAt, ADVANCE_DAYS) },
            { type: 'balance', percent: 100 - ADVANCE_PERCENT, amount: c.amount - advance, due: c.balanceDue ?? addDays(c.signedAt, BALANCE_DAYS) },
          ],
        },
      },
      include: { payments: true },
    });
    await audit(tx, actor, 'contract', contract.id, `Shartnoma ${c.number} va to'lov rejasi (30/70) yaratildi`, dealId);
    return contract;
  }

  // Ochiq bosqichlar ro'yxati (frontend uchun qulay)
  stages() {
    return { order: STAGE_ORDER, open: OPEN_STAGES, auto: AUTO_STAGES, next: NEXT, labels: STAGE_LABEL };
  }
}
