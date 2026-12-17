import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { z } from 'zod';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { diffFields } from './audit.js';
import { audit, dealCard } from './deals.service.js';
import type { CreateContact, CreateOrg, orgListQuery, UpdateContact, UpdateOrg } from './sales.schemas.js';

type ListQuery = z.infer<typeof orgListQuery>;

// Tushum — faqat Finance tasdiqlagan to'lovlar (FR-26)
const PAID_PAYMENTS = { contracts: { select: { payments: { where: { status: 'paid' }, select: { paidAmount: true } } } } } as const;

type WithPayments = { contracts: { payments: { paidAmount: bigint | null }[] }[] };
const revenueOf = (d: WithPayments) => d.contracts.reduce((s, c) => s + c.payments.reduce((t, p) => t + (p.paidAmount ?? 0n), 0n), 0n);
const sum = (xs: bigint[]) => xs.reduce((s, x) => s + x, 0n);

const ORG_LABELS = {
  name: 'Nomi',
  inn: 'STIR',
  industry: 'Soha',
  region: 'Hudud',
  address: 'Manzil',
  phone: 'Telefon',
  email: 'Email',
  website: 'Veb-sayt',
  sourceId: 'Lid manbasi',
  note: 'Izoh',
} as const;

const CONTACT_LABELS = { fullName: 'F.I.Sh.', position: 'Lavozim', phone: 'Telefon', email: 'Email', isDecisionMaker: 'Qaror qabul qiluvchi' } as const;

// Bitim holati bo'yicha filtr: ochiq bitimi bor / faol mijoz / faqat rad etilgan / bitimsiz
function dealStatusWhere(s: ListQuery['dealStatus']): Prisma.OrganizationWhereInput {
  if (s === 'open' || s === 'won') return { deals: { some: { status: s } } };
  if (s === 'none') return { deals: { none: {} } };
  if (s === 'lost') return { AND: [{ deals: { some: {} } }, { deals: { every: { status: 'lost' } } }] };
  return {};
}

const likeEscape = (s: string) => s.replace(/[\\%_]/g, (c) => `\\${c}`);

@Injectable()
export class OrganizationsService {
  constructor(private readonly prisma: PrismaService) {}

  // Qidiruv: nom va STIR — matn bo'yicha; telefon (tashkilot va kontaktlar) — faqat raqamlar bo'yicha ("+998 90 123" = "99890123")
  private async searchIds(q: string): Promise<string[]> {
    const text = `%${likeEscape(q)}%`;
    const digits = q.replace(/\D/g, '');
    const phone = digits.length >= 3 ? `%${digits}%` : null;
    const rows = await this.prisma.$queryRaw<{ id: string }[]>`
      SELECT o.id FROM "Organization" o
      WHERE o.name ILIKE ${text} OR o.inn LIKE ${text}
        OR (${phone}::text IS NOT NULL AND (
          regexp_replace(coalesce(o.phone, ''), '\\D', '', 'g') LIKE ${phone}
          OR EXISTS (SELECT 1 FROM "Contact" c WHERE c."orgId" = o.id AND regexp_replace(coalesce(c.phone, ''), '\\D', '', 'g') LIKE ${phone})
        ))`;
    return rows.map((r) => r.id);
  }

  async list(q: ListQuery) {
    const ids = q.q ? await this.searchIds(q.q) : undefined;
    const rows = await this.prisma.organization.findMany({
      where: {
        sourceId: q.sourceId,
        industry: q.industry,
        region: q.region,
        ...(ids ? { id: { in: ids } } : {}),
        ...dealStatusWhere(q.dealStatus),
      },
      include: {
        source: { select: { id: true, name: true } },
        _count: { select: { contacts: true } },
        deals: { select: { status: true, ...PAID_PAYMENTS } },
      },
      orderBy: { createdAt: 'desc' },
    });
    return rows.map(({ deals, _count, ...o }) => ({
      ...o,
      contactCount: _count.contacts,
      dealCount: deals.length,
      openDeals: deals.filter((d) => d.status === 'open').length,
      wonDeals: deals.filter((d) => d.status === 'won').length,
      revenue: sum(deals.map(revenueOf)),
    }));
  }

  // FR-07: rekvizitlar, kontaktlar, bitimlar (tushum va xarajat bilan), umumiy tushum; faoliyatlar — ko'ra oladiganga
  async get(id: string, withActivities: boolean) {
    const org = await this.prisma.organization.findUnique({
      where: { id },
      include: {
        source: { select: { id: true, name: true } },
        contacts: { orderBy: [{ isDecisionMaker: 'desc' }, { fullName: 'asc' }] },
        deals: { include: { ...dealCard, ...PAID_PAYMENTS, expenses: { select: { amount: true } } }, orderBy: { createdAt: 'desc' } },
      },
    });
    if (!org) throw new NotFoundException('Tashkilot topilmadi');
    const deals = org.deals.map(({ contracts, expenses, ...d }) => {
      const revenue = revenueOf({ contracts });
      const cost = sum(expenses.map((x) => x.amount));
      return { ...d, revenue, cost, net: revenue - cost };
    });
    const activities = withActivities
      ? await this.prisma.activity.findMany({
          where: { deal: { orgId: id } },
          orderBy: { at: 'desc' },
          take: 6,
          include: {
            by: { select: { id: true, fullName: true } },
            contact: { select: { id: true, fullName: true } },
            deal: { select: { id: true, product: { select: { id: true, name: true } } } },
          },
        })
      : [];
    const revenue = sum(deals.map((d) => d.revenue));
    const cost = sum(deals.map((d) => d.cost));
    return { ...org, deals, revenue, cost, net: revenue - cost, activities };
  }

  // FR-05: STIR takrorlansa — 409, mavjud tashkilot nomi bilan (frontend shuni ko'rsatadi)
  private async assertInnFree(inn: string | null | undefined, exceptId?: string) {
    if (!inn) return;
    const o = await this.prisma.organization.findUnique({ where: { inn }, select: { id: true, name: true } });
    if (o && o.id !== exceptId) throw new ConflictException({ statusCode: 409, message: `Bu STIR bilan tashkilot mavjud: ${o.name}`, existing: o });
  }

  async create(dto: CreateOrg, actor: string) {
    await this.assertInnFree(dto.inn);
    return this.prisma.$transaction(async (tx) => {
      const org = await tx.organization.create({ data: dto });
      await audit(tx, actor, 'organization', org.id, `Tashkilot yaratildi: ${org.name}`);
      return org;
    });
  }

  async update(id: string, dto: UpdateOrg, actor: string) {
    const before = await this.prisma.organization.findUnique({ where: { id } });
    if (!before) throw new NotFoundException('Tashkilot topilmadi');
    if (dto.inn !== undefined && dto.inn !== before.inn) await this.assertInnFree(dto.inn, id);
    const sourceIds = [before.sourceId, dto.sourceId].filter((x): x is string => !!x);
    const sources = new Map(
      (await this.prisma.leadSource.findMany({ where: { id: { in: sourceIds } }, select: { id: true, name: true } })).map((s) => [s.id, s.name]),
    );
    const changes = diffFields(before, dto, ORG_LABELS, { sourceId: (v) => (v ? (sources.get(String(v)) ?? String(v)) : '—') });
    return this.prisma.$transaction(async (tx) => {
      const org = await tx.organization.update({ where: { id }, data: dto });
      if (changes.length) await audit(tx, actor, 'organization', id, `Tashkilot o'zgartirildi — ${changes.join('; ')}`);
      return org;
    });
  }

  // Spec Q12: faqat bitimsiz (xato kiritilgan yozuv); kontaktlar birga o'chadi
  async remove(id: string, actor: string) {
    const org = await this.prisma.organization.findUnique({ where: { id }, select: { id: true, name: true, _count: { select: { deals: true } } } });
    if (!org) throw new NotFoundException('Tashkilot topilmadi');
    if (org._count.deals) throw new ConflictException(`Tashkilotda ${org._count.deals} ta bitim bor — o'chirib bo'lmaydi`);
    return this.prisma.$transaction(async (tx) => {
      await tx.organization.delete({ where: { id } });
      await audit(tx, actor, 'organization', id, `Tashkilot o'chirildi: ${org.name}`);
      return { id };
    });
  }

  async addContact(orgId: string, dto: CreateContact, actor: string) {
    if (!(await this.prisma.organization.count({ where: { id: orgId } }))) throw new NotFoundException('Tashkilot topilmadi');
    return this.prisma.$transaction(async (tx) => {
      const c = await tx.contact.create({ data: { orgId, ...dto } });
      await audit(tx, actor, 'organization', orgId, `Kontakt qo'shildi: ${c.fullName}`);
      return c;
    });
  }

  private async contact(id: string) {
    const c = await this.prisma.contact.findUnique({ where: { id } });
    if (!c) throw new NotFoundException('Kontakt topilmadi');
    return c;
  }

  async updateContact(id: string, dto: UpdateContact, actor: string) {
    const before = await this.contact(id);
    const changes = diffFields(before, dto, CONTACT_LABELS);
    return this.prisma.$transaction(async (tx) => {
      const c = await tx.contact.update({ where: { id }, data: dto });
      if (changes.length) await audit(tx, actor, 'organization', c.orgId, `Kontakt o'zgartirildi (${before.fullName}) — ${changes.join('; ')}`);
      return c;
    });
  }

  async removeContact(id: string, actor: string) {
    const c = await this.contact(id);
    return this.prisma.$transaction(async (tx) => {
      await tx.contact.delete({ where: { id } });
      await audit(tx, actor, 'organization', c.orgId, `Kontakt o'chirildi: ${c.fullName}`);
      return { id };
    });
  }
}
