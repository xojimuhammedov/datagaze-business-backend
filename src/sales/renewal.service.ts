import { Injectable, Logger, type OnApplicationBootstrap } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { today, ymd } from '../common/dates.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { audit } from './deals.service.js';
import { RENEWAL_DAYS_BEFORE, RENEWAL_PERCENT, renewalFor } from './renewal.js';
import { som, STAGE_LABEL } from './sales.constants.js';

const CONTRACT_FIELDS = { id: true, number: true, amount: true, start: true, end: true, yearNo: true, parentId: true, draft: true } as const;

// Yillik yangilanish (FR-27): faol bitimning shartnomasi tugashiga ≤ 14 kun qolganda — bitim «Yangilanish»,
// keyingi yil qoralamasi (1-yil summasining 30%) va bitta «Yillik support» to'lovi. Support tasdiqlansa — execution.service.ts confirmPayment.
@Injectable()
export class RenewalService implements OnApplicationBootstrap {
  private readonly log = new Logger(RenewalService.name);

  constructor(private readonly prisma: PrismaService) {}

  // Takroriy ishga tushirish xavfsiz: qoralamasi bor shartnoma o'tkazib yuboriladi
  onApplicationBootstrap() {
    void this.createRenewals().catch((err: unknown) => this.log.error(`Yangilanishlarni yaratib bo'lmadi: ${String(err)}`));
  }

  @Cron('20 0 * * *', { timeZone: 'Asia/Tashkent' })
  async createRenewals(day: Date = today()): Promise<string[]> {
    const deals = await this.prisma.deal.findMany({
      where: { stage: 'active', contracts: { some: { draft: false, end: { lte: new Date(day.getTime() + RENEWAL_DAYS_BEFORE * 86_400_000) } } } },
      select: { id: true, stage: true, contracts: { select: CONTRACT_FIELDS } },
    });
    const created: string[] = [];
    for (const deal of deals) {
      const draft = renewalFor(deal, deal.contracts, day);
      if (!draft) continue;
      try {
        const ok = await this.prisma.$transaction(async (tx) => {
          // Parallel ishga tushirishda ikkinchisi bitimni «active» holatda topmaydi va hech narsa yaratmaydi
          const { count } = await tx.deal.updateMany({ where: { id: deal.id, stage: 'active' }, data: { stage: 'renewal', stageChangedAt: day } });
          if (count !== 1) return false;
          const contract = await tx.contract.create({
            data: {
              dealId: deal.id,
              number: draft.number,
              amount: draft.amount,
              start: draft.start,
              end: draft.end,
              yearNo: draft.yearNo,
              parentId: draft.parentId,
              draft: true,
              payments: { create: { type: 'support', percent: RENEWAL_PERCENT, amount: draft.amount, due: draft.supportDue } },
            },
          });
          const comment = `${draft.yearNo}-yil qoralamasi ${draft.number}: ${som(draft.amount)}, ${ymd(draft.start)} — ${ymd(draft.end)}`;
          await tx.dealStageHistory.create({ data: { dealId: deal.id, from: 'active', to: 'renewal', at: day, byId: null, comment } });
          await audit(tx, null, 'deal', deal.id, `Bosqich: ${STAGE_LABEL.active} → ${STAGE_LABEL.renewal} (shartnoma tugashiga ${RENEWAL_DAYS_BEFORE} kun)`, deal.id);
          await audit(tx, null, 'contract', contract.id, `Yangilanish: ${comment}; yillik support to'lovi ${ymd(draft.supportDue)} gacha`, deal.id);
          return true;
        });
        if (ok) created.push(deal.id);
      } catch (err: unknown) {
        // Bitta bitimdagi xato (masalan, raqam band) qolganlarini to'xtatmaydi
        this.log.error(`Bitim ${deal.id}: yangilanish qoralamasi yaratilmadi — ${String(err)}`);
      }
    }
    if (created.length) this.log.log(`Yangilanish qoralamalari: ${created.length} ta bitim`);
    return created;
  }
}
