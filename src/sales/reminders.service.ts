import { BadRequestException, Injectable, Logger, NotFoundException, type OnApplicationBootstrap } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { addDays, today } from '../common/dates.js';
import type { Prisma } from '../generated/prisma/client.js';
import { NOT_WORKING } from '../hr/employee-status.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { isStalled, paymentState, sum } from './deal-metrics.js';
import { audit } from './deals.service.js';
import { DAILY_RULES, dealReminders, DEFAULT_RULES, recipients, type Reminder, RULE_CODES, type RuleCode, type Rules, type RuleSettings, summaryMonday, weeklySummary, type WeekStats } from './reminders.js';
import type { ReminderRuleInput } from './sales.schemas.js';

type Db = PrismaService | Prisma.TransactionClient;

const FIRE_HOUR = 9;
const LIST_LIMIT = 50;
const tashkentHour = () => Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Tashkent', hour: '2-digit', hourCycle: 'h23' }).format(new Date()));

// Tizim ichidagi eslatmalar (spec Q8): qoidalar — reminders.ts, bu yerda yuklash, saqlash, sozlama va o'qish.
@Injectable()
export class RemindersService implements OnApplicationBootstrap {
  private readonly log = new Logger(RemindersService.name);

  constructor(private readonly prisma: PrismaService) {}

  // Server 09:00 dan keyin ishga tushsa — bugungi eslatmalarni to'ldiradi (takrorlanmaydi); undan oldin cron'ni kutadi
  onApplicationBootstrap() {
    if (tashkentHour() >= FIRE_HOUR) void this.run().catch((err: unknown) => this.log.error(`Eslatmalarni yaratib bo'lmadi: ${String(err)}`));
  }

  @Cron(`0 ${FIRE_HOUR} * * *`, { timeZone: 'Asia/Tashkent' })
  async run(day: Date = today()): Promise<number> {
    const rules = await this.rules();
    const deals = await this.prisma.deal.findMany({
      select: {
        id: true,
        ownerId: true,
        status: true,
        stageChangedAt: true,
        recontactDate: true,
        activities: { orderBy: { at: 'desc' }, take: 1, select: { id: true, at: true, nextStep: true, nextStepDate: true } },
        pilots: { where: { status: { in: ['planned', 'active'] } }, select: { id: true, status: true, start: true, end: true } },
        contracts: {
          select: {
            id: true,
            number: true,
            end: true,
            draft: true,
            renewals: { select: { draft: true } },
            payments: { where: { status: 'planned' }, select: { id: true, type: true, percent: true, amount: true, due: true, status: true } },
          },
        },
      },
    });
    const items = dealReminders(deals, day, rules);
    const monday = summaryMonday(day);
    if (monday) {
      const now = {
        overduePayments: deals.filter((d) => d.status !== 'lost').flatMap((d) => d.contracts.flatMap((c) => c.payments)).filter((p) => paymentState(p, day) === 'overdue').length,
        stalled: deals.filter((d) => isStalled({ ...d, lastActivityAt: d.activities[0]?.at ?? null }, day)).length,
      };
      items.push(...weeklySummary(rules, monday, { ...(await this.weekStats(monday)), ...now }));
    }
    const count = await this.save(this.prisma, items);
    await this.closeSuperseded(day);
    if (count) this.log.log(`Eslatmalar: ${count} ta`);
    return count;
  }

  // O'tgan hafta (dushanba — yakshanba) harakati. Sotuv — birinchi marta faollashgan (yangilanish emas)
  private async weekStats(monday: Date): Promise<Omit<WeekStats, 'overduePayments' | 'stalled'>> {
    const week = { gte: addDays(monday, -7), lt: monday };
    const [paid, created, won, lost] = await Promise.all([
      this.prisma.payment.findMany({ where: { status: 'paid', paidAt: week }, select: { paidAmount: true } }),
      this.prisma.deal.count({ where: { createdAt: week } }),
      this.prisma.dealStageHistory.count({ where: { from: 'contract', to: 'active', at: week } }),
      this.prisma.dealStageHistory.count({ where: { to: 'lost', at: week } }),
    ]);
    return { revenue: sum(paid.map((p) => p.paidAmount ?? 0n)), created, won, lost };
  }

  // Takror yozuv jimgina o'tkazib yuboriladi — amal ichida (R-09, R-10) chaqirilganda foydalanuvchi tranzaksiyasi buzilmaydi
  async save(db: Db, items: Reminder[]): Promise<number> {
    if (!items.length) return 0;
    const staff = (
      await db.employee.findMany({
        where: { status: { notIn: [...NOT_WORKING] }, role: { isActive: true, sales: { not: null } } },
        select: { id: true, role: { select: { sales: true } } },
      })
    ).map((e) => ({ id: e.id, sales: e.role!.sales! }));
    const data = items.flatMap((r) => recipients(r, staff).map((employeeId) => ({ employeeId, rule: r.rule, ref: r.ref, date: r.date, text: r.text, dealId: r.dealId })));
    const { count } = await db.notification.createMany({ data, skipDuplicates: true });
    return count;
  }

  // Har kuni chiqadigan eslatmalar to'planib qolmasin: bugungisi bor bo'lsa, oldingi o'qilmaganlari o'qilgan bo'ladi
  private closeSuperseded(day: Date) {
    return this.prisma.$executeRaw`
      UPDATE "Notification" n SET "readAt" = now()
      WHERE n."readAt" IS NULL AND n.rule = ANY(${[...DAILY_RULES]}) AND n.date < ${day}::date
        AND EXISTS (SELECT 1 FROM "Notification" t WHERE t.rule = n.rule AND t.ref = n.ref AND t."employeeId" = n."employeeId" AND t.date = ${day}::date)`;
  }

  // ---------- Qoidalar sozlamasi (FR-38) ----------

  async rules(db: Db = this.prisma): Promise<Rules> {
    const rules: Rules = { ...DEFAULT_RULES };
    for (const { code, enabled, days, managerAfter, toOwner, toManager } of await db.reminderRule.findMany()) {
      if (code in rules) rules[code as RuleCode] = { enabled, days, managerAfter, toOwner, toManager };
    }
    return rules;
  }

  async listRules() {
    const rules = await this.rules();
    return RULE_CODES.map((code) => ({ code, ...rules[code] }));
  }

  async updateRule(code: RuleCode, dto: ReminderRuleInput, actor: string) {
    const base = DEFAULT_RULES[code];
    if (dto.days.length !== base.days.length) throw new BadRequestException(base.days.length ? `${code}: ${base.days.length} ta muddat kiritiladi` : `${code} qoidasida kun sozlanmaydi`);
    if (new Set(dto.days).size !== dto.days.length) throw new BadRequestException('Muddatlar har xil bo‘lsin');
    if ((dto.managerAfter === null) !== (base.managerAfter === null)) throw new BadRequestException(`${code}: rahbarga necha kundan keyin — ${base.managerAfter === null ? 'sozlanmaydi' : 'majburiy'}`);
    if (code === 'R-11' && dto.toOwner) throw new BadRequestException('Haftalik xulosa faqat Sales rahbariga yuboriladi');
    if (!dto.toOwner && !dto.toManager) throw new BadRequestException('Kamida bitta qabul qiluvchi tanlang');
    const before = (await this.rules())[code];
    const data: RuleSettings = { ...dto, days: [...dto.days].sort((a, b) => b - a) };
    return this.prisma.$transaction(async (tx) => {
      await tx.reminderRule.upsert({ where: { code }, create: { code, ...data }, update: data });
      if (describe(before) !== describe(data)) await audit(tx, actor, 'reminder-rule', code, `Eslatma qoidasi ${code}: ${describe(before)} → ${describe(data)}`);
      return { code, ...data };
    });
  }

  // ---------- Xodimning eslatmalari ----------

  async list(employeeId: string) {
    const [unread, items] = await Promise.all([
      this.prisma.notification.count({ where: { employeeId, readAt: null } }),
      this.prisma.notification.findMany({
        where: { employeeId },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: LIST_LIMIT,
        select: {
          id: true,
          rule: true,
          date: true,
          text: true,
          readAt: true,
          createdAt: true,
          deal: { select: { id: true, organization: { select: { id: true, name: true } }, product: { select: { id: true, name: true } } } },
        },
      }),
    ]);
    return { unread, items };
  }

  async read(id: string, employeeId: string) {
    const own = await this.prisma.notification.findFirst({ where: { id, employeeId }, select: { id: true } });
    if (!own) throw new NotFoundException('Eslatma topilmadi');
    await this.prisma.notification.updateMany({ where: { id, readAt: null }, data: { readAt: new Date() } });
    return { id };
  }

  async readAll(employeeId: string) {
    const { count } = await this.prisma.notification.updateMany({ where: { employeeId, readAt: null }, data: { readAt: new Date() } });
    return { count };
  }
}

function describe(r: RuleSettings): string {
  if (!r.enabled) return "o'chirilgan";
  const to = [r.toOwner && "mas'ul", r.toManager && (r.managerAfter === null ? 'rahbar' : `rahbar (${r.managerAfter} kundan keyin)`)].filter(Boolean).join(', ');
  return [r.days.length ? `${r.days.join(' va ')} kun` : null, to].filter(Boolean).join('; ');
}
