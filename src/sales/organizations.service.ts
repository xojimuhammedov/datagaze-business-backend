import { Injectable, NotFoundException } from '@nestjs/common';
import { z } from 'zod';
import { PrismaService } from '../prisma/prisma.service.js';
import { audit, dealCard } from './deals.service.js';
import type { CreateContact, CreateOrg, orgListQuery, UpdateContact, UpdateOrg } from './sales.schemas.js';

@Injectable()
export class OrganizationsService {
  constructor(private readonly prisma: PrismaService) {}

  list(q: z.infer<typeof orgListQuery>) {
    return this.prisma.organization.findMany({
      where: {
        industry: q.industry,
        region: q.region,
        OR: q.q
          ? [{ name: { contains: q.q, mode: 'insensitive' } }, { inn: { contains: q.q } }]
          : undefined,
      },
      include: { source: true, _count: { select: { contacts: true, deals: true } } },
      orderBy: { createdAt: 'desc' },
    });
  }

  async get(id: string) {
    const org = await this.prisma.organization.findUnique({
      where: { id },
      include: {
        source: true,
        contacts: { orderBy: [{ isDecisionMaker: 'desc' }, { fullName: 'asc' }] },
        deals: { include: { ...dealCard, contracts: { include: { payments: true } } }, orderBy: { createdAt: 'desc' } },
      },
    });
    if (!org) throw new NotFoundException('Tashkilot topilmadi');
    return org;
  }

  create(dto: CreateOrg, actor: string) {
    return this.prisma.$transaction(async (tx) => {
      const org = await tx.organization.create({ data: dto });
      await audit(tx, actor, 'organization', org.id, `Tashkilot yaratildi: ${org.name}`);
      return org;
    });
  }

  update(id: string, dto: UpdateOrg) {
    return this.prisma.organization.update({ where: { id }, data: dto });
  }

  addContact(orgId: string, dto: CreateContact) {
    return this.prisma.contact.create({ data: { orgId, ...dto } });
  }

  updateContact(id: string, dto: UpdateContact) {
    return this.prisma.contact.update({ where: { id }, data: dto });
  }

  removeContact(id: string) {
    return this.prisma.contact.delete({ where: { id } });
  }
}
