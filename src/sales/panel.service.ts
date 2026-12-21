import { Injectable } from '@nestjs/common';
import { today, ymd } from '../common/dates.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { dealCard } from './deals.service.js';
import { buildAgenda, panelFunnel, panelKpi, panelProducts, panelRisks, type Span, stalledDeals } from './sales-panel.js';

export interface PanelFilter {
  ownerId?: string;
  productId?: string;
}

// Bitimga kerakli maydonlar — kartochkaga havola va qatorni ko'rsatish uchun
const dealRef = { ...dealCard, organization: { select: { id: true, name: true } } } as const;

// Bugungi ishlar (FR-01…FR-03) va Sotuv paneli (FR-28…FR-32). Hisob-kitob — sales-panel.ts
@Injectable()
export class PanelService {
  constructor(private readonly prisma: PrismaService) {}

  async today(ownerId: string | undefined, opts: { nextSteps: boolean }) {
    const day = today();
    const deals = await this.prisma.deal.findMany({
      where: { ownerId },
      include: {
        ...dealRef,
        activities: { orderBy: { at: 'desc' }, take: 1, select: { id: true, at: true, nextStep: true, nextStepDate: true } },
        pilots: { where: { status: { in: ['planned', 'active'] } }, select: { id: true, status: true, start: true, end: true } },
        contracts: {
          select: {
            id: true,
            number: true,
            end: true,
            draft: true,
            renewals: { select: { id: true } },
            payments: { where: { status: 'planned' }, select: { id: true, type: true, percent: true, amount: true, due: true, status: true } },
          },
        },
      },
    });
    return {
      date: ymd(day),
      items: buildAgenda(deals, day, opts),
      stalled: stalledDeals(deals, day),
      openDeals: deals.filter((d) => d.status === 'open').length,
    };
  }

  private loadDeals(f: PanelFilter) {
    return this.prisma.deal.findMany({
      where: { ownerId: f.ownerId, productId: f.productId },
      include: {
        ...dealRef,
        activities: { orderBy: { at: 'desc' }, take: 1, select: { at: true } },
        pilots: { select: { id: true, status: true, start: true, end: true } },
        expenses: { select: { amount: true, at: true, pilotId: true } },
        contracts: {
          select: {
            id: true,
            number: true,
            end: true,
            draft: true,
            payments: { select: { id: true, type: true, amount: true, due: true, status: true, paidAmount: true, paidAt: true } },
          },
        },
        tender: { select: { history: { where: { rollback: true }, select: { id: true, at: true, rollback: true, reason: true, from: { select: { name: true } }, to: { select: { name: true } } } } } },
      },
    });
  }

  async kpi(f: PanelFilter, span: Span) {
    return panelKpi(await this.loadDeals(f), span, today());
  }

  async funnel(f: PanelFilter) {
    return panelFunnel(await this.loadDeals(f));
  }

  async products(f: PanelFilter, span: Span) {
    const [deals, products] = await Promise.all([
      this.loadDeals(f),
      this.prisma.product.findMany({ where: { id: f.productId }, orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }], select: { id: true, name: true, isActive: true } }),
    ]);
    return panelProducts(products, deals, span);
  }

  async risks(f: PanelFilter) {
    return panelRisks(await this.loadDeals(f), today());
  }
}
