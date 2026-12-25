import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { z } from 'zod';
import { Prisma } from '../generated/prisma/client.js';
import type { UploadedFileData } from '../common/uploads.js';
import { addListValidation, addSheet, newWorkbook, readSheet, sheetBuffer, workbookBuffer } from '../common/xlsx.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { diffFields } from './audit.js';
import { PAID_PAYMENTS, revenueOf, sum } from './deal-metrics.js';
import { audit, dealCard } from './deals.service.js';
import { checkImport, IMPORT_MAX_ROWS, innsOf, ORG_COLUMNS } from './org-excel.js';
import { CLIENT_STATUS_LABELS, INDUSTRIES, PRIORITY_LABELS, REGIONS, SOLD_CLIENT_STATUSES } from './sales.constants.js';
import type { CreateContact, CreateOrg, orgListQuery, UpdateContact, UpdateOrg } from './sales.schemas.js';

type ListQuery = z.infer<typeof orgListQuery>;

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
  clientStatus: 'Mijoz holati',
  priority: 'Muhimlik',
  tags: 'Teglar',
} as const;

const CONTACT_LABELS = { fullName: 'F.I.Sh.', position: 'Lavozim', phone: 'Telefon', email: 'Email', isDecisionMaker: 'Qaror qabul qiluvchi' } as const;

// Bitim holati bo'yicha filtr: ochiq bitimi bor / faol mijoz / faqat rad etilgan / bitimsiz
function dealStatusWhere(s: ListQuery['dealStatus']): Prisma.OrganizationWhereInput {
  if (s === 'open' || s === 'won') return { deals: { some: { status: s } } };
  if (s === 'none') return { deals: { none: {} } };
  if (s === 'lost') return { AND: [{ deals: { some: {} } }, { deals: { every: { status: 'lost' } } }] };
  return {};
}

// Sotib olgan mijoz: bazadagi holati shunday yoki bitimi yutilgan (shartnomasi keyin tugagan bo'lsa ham)
// NOT bilan teskarilab bo'lmaydi: holati null bo'lgan tashkilotlar SQL'da tushib qoladi
function soldWhere(sold: boolean | undefined): Prisma.OrganizationWhereInput {
  if (sold === undefined) return {};
  const statuses = [...SOLD_CLIENT_STATUSES];
  const wonDeal: Prisma.DealWhereInput = { status: { in: ['won', 'churned'] } };
  if (sold) return { OR: [{ clientStatus: { in: statuses } }, { deals: { some: wonDeal } }] };
  return { AND: [{ OR: [{ clientStatus: null }, { clientStatus: { notIn: statuses } }] }, { deals: { none: wonDeal } }] };
}

const isSold = (o: { clientStatus: string | null; deals: { status: string }[] }) =>
  SOLD_CLIENT_STATUSES.some((s) => s === o.clientStatus) || o.deals.some((d) => d.status === 'won' || d.status === 'churned');

const labelOf = (labels: Record<string, string>, v: unknown) => (typeof v === 'string' && labels[v]) || '—';

const likeEscape = (s: string) => s.replace(/[\\%_]/g, (c) => `\\${c}`);

@Injectable()
export class OrganizationsService {
  constructor(private readonly prisma: PrismaService) {}

  // Qidiruv: nom, STIR va izoh (unda ClickUp'dagi asl nom bor) — matn bo'yicha; telefon (tashkilot va kontaktlar) — faqat raqamlar bo'yicha ("+998 90 123" = "99890123")
  private async searchIds(q: string): Promise<string[]> {
    const text = `%${likeEscape(q)}%`;
    const digits = q.replace(/\D/g, '');
    const phone = digits.length >= 3 ? `%${digits}%` : null;
    const rows = await this.prisma.$queryRaw<{ id: string }[]>`
      SELECT o.id FROM "Organization" o
      WHERE o.name ILIKE ${text} OR o.inn LIKE ${text} OR o.note ILIKE ${text}
        OR (${phone}::text IS NOT NULL AND (
          regexp_replace(coalesce(o.phone, ''), '\\D', '', 'g') LIKE ${phone}
          OR EXISTS (SELECT 1 FROM "Contact" c WHERE c."orgId" = o.id AND regexp_replace(coalesce(c.phone, ''), '\\D', '', 'g') LIKE ${phone})
        ))`;
    return rows.map((r) => r.id);
  }

  // Oxirgi izoh matni — faqat faoliyatlarni ko'ra oladiganga (kartochkadagi kabi); sanasi — hammaga
  async list(q: ListQuery, withActivities = false) {
    const ids = q.q ? await this.searchIds(q.q) : undefined;
    const rows = await this.prisma.organization.findMany({
      where: {
        sourceId: q.sourceId,
        industry: q.industry,
        region: q.region,
        ...(ids ? { id: { in: ids } } : {}),
        clientStatus: q.clientStatus === 'none' ? null : q.clientStatus,
        priority: q.priority,
        ...(q.tag ? { tags: { has: q.tag } } : {}),
        AND: [dealStatusWhere(q.dealStatus), soldWhere(q.sold)],
      },
      include: {
        source: { select: { id: true, name: true } },
        _count: { select: { contacts: true } },
        contacts: { select: { fullName: true, phone: true }, orderBy: [{ isDecisionMaker: 'desc' }, { fullName: 'asc' }], take: 1 },
        comments: { select: { at: true, text: true }, orderBy: { at: 'desc' }, take: 1 },
        deals: { select: { status: true, ...PAID_PAYMENTS } },
      },
      orderBy: { createdAt: 'desc' },
    });
    return rows.map(({ deals, _count, contacts, comments, ...o }) => ({
      ...o,
      sold: isSold({ clientStatus: o.clientStatus, deals }),
      contact: contacts[0] ?? null,
      lastCommentAt: comments[0]?.at ?? null,
      lastComment: withActivities ? (comments[0]?.text ?? null) : null,
      contactCount: _count.contacts,
      dealCount: deals.length,
      openDeals: deals.filter((d) => d.status === 'open').length,
      wonDeals: deals.filter((d) => d.status === 'won').length,
      revenue: sum(deals.map(revenueOf)),
    }));
  }

  // FR-04: ro'yxat bilan bir xil filtrlar, nom bo'yicha tartiblangan
  async exportXlsx(q: ListQuery): Promise<Buffer> {
    const rows = (await this.list(q)).sort((a, b) => a.name.localeCompare(b.name));
    type Row = (typeof rows)[number];
    const exportValue = (key: (typeof ORG_COLUMNS)[number]['key'], o: Row) => {
      if (key === 'source') return o.source?.name;
      if (key === 'clientStatus') return o.clientStatus && CLIENT_STATUS_LABELS[o.clientStatus];
      if (key === 'priority') return o.priority && PRIORITY_LABELS[o.priority];
      if (key === 'tags') return o.tags.join(', ');
      return o[key];
    };
    return sheetBuffer<Row>({
      name: 'Tashkilotlar',
      rows,
      columns: [
        ...ORG_COLUMNS.map((c) => ({
          header: c.header,
          width: c.width,
          format: 'text' in c ? ('text' as const) : undefined,
          value: (o: Row) => exportValue(c.key, o),
        })),
        { header: 'Jami bitimlar', width: 14, value: (o) => o.dealCount },
        { header: 'Ochiq bitimlar', width: 14, value: (o) => o.openDeals },
        { header: 'Faol bitimlar', width: 14, value: (o) => o.wonDeals },
        { header: "Tushum (so'm)", width: 18, format: 'money', value: (o) => o.revenue },
        { header: "Qo'shilgan", width: 12, format: 'date', value: (o) => o.createdAt },
      ],
    });
  }

  private activeSources() {
    return this.prisma.leadSource.findMany({ where: { isActive: true }, select: { id: true, name: true }, orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }] });
  }

  // FR-06: bo'sh varaq (namuna qatorisiz — u ham import bo'lib ketardi), tanlov ro'yxatlari ikkinchi varaqda
  async importTemplate(): Promise<Buffer> {
    const lists = { source: (await this.activeSources()).map((s) => s.name), industry: INDUSTRIES, region: REGIONS, clientStatus: Object.values(CLIENT_STATUS_LABELS), priority: Object.values(PRIORITY_LABELS) };
    const wb = newWorkbook();
    const ws = addSheet(wb, {
      name: 'Tashkilotlar',
      rows: [],
      columns: ORG_COLUMNS.map((c) => ({ header: 'required' in c ? `${c.header} *` : c.header, width: c.width, format: 'text' in c ? ('text' as const) : undefined, value: () => null })),
    });
    const keys = Object.keys(lists) as (keyof typeof lists)[];
    addSheet(wb, {
      name: 'Tanlovlar',
      rows: Array.from({ length: Math.max(...keys.map((k) => lists[k].length)) }, (_, i) => i),
      columns: [
        ...keys.map((k) => ({ header: ORG_COLUMNS.find((c) => c.key === k)!.header, width: 26, value: (i: number) => lists[k][i] })),
        { header: 'Eslatma', width: 70, value: (i: number) => ["* — majburiy ustunlar", "STIR — 9 xonali raqam; bazada yoki faylda takrorlansa, qator o'tkazib yuboriladi", `Bitta faylda ko'pi bilan ${IMPORT_MAX_ROWS} ta qator`][i] },
      ],
    });
    keys.forEach((k, i) => {
      if (!lists[k].length) return;
      const letter = 'ABCDE'[i];
      const formula = `Tanlovlar!$${letter}$2:$${letter}$${lists[k].length + 1}`;
      const target = ORG_COLUMNS.findIndex((c) => c.key === k) + 1;
      addListValidation(ws, target, IMPORT_MAX_ROWS + 1, formula);
    });
    return workbookBuffer(wb);
  }

  // FR-06: apply=false — faqat tekshiruv natijasi; apply=true — qayta tekshiradi va yaroqli qatorlarni bitta tranzaksiyada saqlaydi
  async importXlsx(file: UploadedFileData, apply: boolean, actor: string) {
    const { header, rows } = await readSheet(file, IMPORT_MAX_ROWS);
    const inns = innsOf(header, rows);
    const [sources, taken] = await Promise.all([
      this.activeSources(),
      this.prisma.organization.findMany({ where: { inn: { in: inns } }, select: { inn: true, name: true } }),
    ]);
    const check = checkImport(header, rows, { sources, existing: new Map(taken.map((o) => [o.inn!, o.name])) });
    const created = apply && check.valid.length ? await this.createMany(check.valid.map((v) => v.data), actor) : 0;
    return { total: check.rows.length, valid: check.valid.length, invalid: check.rows.length - check.valid.length, created, rows: check.rows };
  }

  // Tekshiruvdan keyin boshqa so'rov shu STIR'ni band qilsa — unikal indeks 409 beradi, hech narsa saqlanmaydi
  private createMany(data: CreateOrg[], actor: string): Promise<number> {
    return this.prisma.$transaction(async (tx) => {
      const orgs = await tx.organization.createManyAndReturn({ data, select: { id: true, name: true } });
      await tx.auditLog.createMany({ data: orgs.map((o) => ({ byId: actor, entity: 'organization', ref: o.id, action: `Tashkilot yaratildi (Excel import): ${o.name}` })) });
      return orgs.length;
    });
  }

  // FR-07: rekvizitlar, kontaktlar, bitimlar (tushum va xarajat bilan), umumiy tushum; faoliyatlar — ko'ra oladiganga
  async get(id: string, withActivities: boolean) {
    const org = await this.prisma.organization.findUnique({
      where: { id },
      include: {
        source: { select: { id: true, name: true } },
        contacts: { orderBy: [{ isDecisionMaker: 'desc' }, { fullName: 'asc' }] },
        comments: { select: { id: true, at: true, authorName: true, text: true }, orderBy: { at: 'desc' } },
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
    return { ...org, comments: withActivities ? org.comments : [], sold: isSold(org), deals, revenue, cost, net: revenue - cost, activities };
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
    const changes = diffFields(before, dto, ORG_LABELS, {
      sourceId: (v) => (v ? (sources.get(String(v)) ?? String(v)) : '—'),
      clientStatus: (v) => labelOf(CLIENT_STATUS_LABELS, v),
      priority: (v) => labelOf(PRIORITY_LABELS, v),
    });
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
