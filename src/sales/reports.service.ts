import { Injectable } from '@nestjs/common';
import { today } from '../common/dates.js';
import { addSheet, newWorkbook, sheetBuffer, workbookBuffer } from '../common/xlsx.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { dealCard } from './deals.service.js';
import type { PanelFilter } from './panel.service.js';
import type { Span } from './sales-panel.js';
import { lostReport, pilotsReport, plusMinus, type PlusMinusBy, sourcesReport } from './sales-reports.js';

const BY_HEADER: Record<PlusMinusBy, string> = { product: 'Mahsulot', org: 'Tashkilot', owner: "Mas'ul", month: 'Oy' };
// Frontend nusxasi: sales.constants.ts (pilotStatuses, pilotOutcomes)
const PILOT_STATE: Record<string, string> = { planned: 'Rejada', active: 'Faol', overdue: "Muddati o'tdi", finished: 'Yakunlangan' };
const PILOT_OUTCOME: Record<string, string> = { accepted: 'Oladi', rejected: 'Olmaydi' };

// Sales hisobotlari (FR-33…FR-36). Hisob-kitob — sales-reports.ts; …Xlsx ekrandagi natijaning o'zini faylga yozadi
@Injectable()
export class ReportsService {
  constructor(private readonly prisma: PrismaService) {}

  private loadDeals(f: PanelFilter) {
    return this.prisma.deal.findMany({
      where: { ownerId: f.ownerId, productId: f.productId },
      include: {
        ...dealCard,
        organization: { select: { id: true, name: true, sourceId: true } },
        lostReason: { select: { id: true, name: true } },
        pilots: { select: { id: true, status: true, start: true, end: true, users: true, outcome: true, conclusion: true } },
        expenses: { select: { amount: true, at: true, pilotId: true } },
        contracts: { select: { payments: { where: { status: 'paid' }, select: { status: true, paidAmount: true, paidAt: true } } } },
      },
    });
  }

  async plusMinus(f: PanelFilter, span: Span, by: PlusMinusBy) {
    return plusMinus(await this.loadDeals(f), span, by);
  }

  async pilots(f: PanelFilter, span: Span) {
    return { rows: pilotsReport(await this.loadDeals(f), span, today()) };
  }

  async lost(f: PanelFilter, span: Span) {
    return lostReport(await this.loadDeals(f), span);
  }

  async sources(f: PanelFilter, span: Span) {
    const [deals, sources] = await Promise.all([
      this.loadDeals(f),
      this.prisma.leadSource.findMany({ select: { id: true, name: true, isActive: true }, orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }] }),
    ]);
    return { rows: sourcesReport(sources, deals, span) };
  }

  // ---------- Excel ----------

  async plusMinusXlsx(r: Awaited<ReturnType<ReportsService['plusMinus']>>): Promise<Buffer> {
    const wb = newWorkbook();
    const ws = addSheet(wb, {
      name: 'Plus-minus',
      rows: [...r.rows, { ...r.total, label: 'Jami' }],
      columns: [
        { header: BY_HEADER[r.by], width: 40, value: (x) => x.label },
        { header: 'Bitimlar', width: 12, value: (x) => x.deals },
        { header: "Tushum (so'm)", format: 'money', value: (x) => x.revenue },
        { header: "Test xarajati (so'm)", width: 22, format: 'money', value: (x) => x.testCost },
        { header: "Tender va boshqa xarajat (so'm)", width: 32, format: 'money', value: (x) => x.otherCost },
        { header: "Sof natija (so'm)", format: 'money', value: (x) => x.net },
      ],
    });
    ws.lastRow!.font = { bold: true };
    return workbookBuffer(wb);
  }

  pilotsXlsx(r: Awaited<ReturnType<ReportsService['pilots']>>): Promise<Buffer> {
    return sheetBuffer({
      name: 'Testlar',
      rows: r.rows,
      columns: [
        { header: 'Tashkilot', width: 40, value: (x) => x.deal.organization.name },
        { header: 'Mahsulot', width: 24, value: (x) => x.deal.product.name },
        { header: "Mas'ul", width: 24, value: (x) => x.deal.owner.fullName },
        { header: 'Boshlanish', width: 12, format: 'date', value: (x) => x.start },
        { header: 'Tugash', width: 12, format: 'date', value: (x) => x.end },
        { header: 'Kun', width: 8, value: (x) => x.days },
        { header: 'Foydalanuvchilar', width: 16, value: (x) => x.users },
        { header: 'Holat', width: 14, value: (x) => PILOT_STATE[x.state] },
        { header: 'Natija', width: 12, value: (x) => (x.outcome ? PILOT_OUTCOME[x.outcome] : null) },
        { header: "Xarajat (so'm)", format: 'money', value: (x) => x.cost },
        { header: 'Xulosa', width: 60, value: (x) => x.conclusion },
      ],
    });
  }

  async lostXlsx(r: Awaited<ReturnType<ReportsService['lost']>>): Promise<Buffer> {
    const wb = newWorkbook();
    addSheet(wb, {
      name: 'Rad etilganlar',
      rows: r.rows,
      columns: [
        { header: 'Tashkilot', width: 40, value: (x) => x.deal.organization.name },
        { header: 'Mahsulot', width: 24, value: (x) => x.deal.product.name },
        { header: "Mas'ul", width: 24, value: (x) => x.deal.owner.fullName },
        { header: 'Rad etilgan sana', width: 16, format: 'date', value: (x) => x.lostAt },
        { header: 'Qaysi bosqichda', width: 18, value: (x) => x.lostFromLabel },
        { header: 'Sabab', width: 28, value: (x) => x.reason?.name },
        { header: 'Izoh', width: 50, value: (x) => x.comment },
        { header: 'Qayta aloqa', width: 14, format: 'date', value: (x) => x.recontactDate },
        { header: "Kutilgan summa (so'm)", width: 22, format: 'money', value: (x) => x.amount },
      ],
    });
    addSheet(wb, {
      name: "Sabablar bo'yicha",
      rows: r.reasons,
      columns: [
        { header: 'Sabab', width: 32, value: (x) => x.name },
        { header: 'Bitimlar', width: 12, value: (x) => x.count },
        { header: "Kutilgan summa (so'm)", width: 22, format: 'money', value: (x) => x.amount },
      ],
    });
    return workbookBuffer(wb);
  }

  sourcesXlsx(r: Awaited<ReturnType<ReportsService['sources']>>): Promise<Buffer> {
    return sheetBuffer({
      name: 'Lid manbalari',
      rows: r.rows,
      columns: [
        { header: 'Manba', width: 32, value: (x) => x.name },
        { header: 'Lidlar', width: 10, value: (x) => x.leads },
        { header: 'Testlar', width: 10, value: (x) => x.tests },
        { header: 'Sotuvlar', width: 10, value: (x) => x.sales },
        { header: 'Rad etilgan', width: 12, value: (x) => x.lost },
        { header: 'Konversiya, %', width: 14, value: (x) => x.conversion },
        { header: "Tushum (so'm)", format: 'money', value: (x) => x.revenue },
      ],
    });
  }
}
