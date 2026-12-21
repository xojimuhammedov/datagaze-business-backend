import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import type { TenderStageCreate, TenderStageUpdate } from './sales.schemas.js';

const NOT_FOUND = 'Tender bosqichi topilmadi';
const DUPLICATE = 'Bunday nomli tender bosqichi allaqachon bor';

// Tender bosqichlari (FR-22, FR-37): tartibli spravochnik. Tartib — `order` (unikal), yangi bosqich oxiriga qo'shiladi,
// yuqoriga/pastga surish qo'shni bilan almashadi. Ishlatilgan bosqich o'chirilmaydi — faolsizlantiriladi.
@Injectable()
export class TenderStagesService {
  constructor(private readonly prisma: PrismaService) {}

  list() {
    return this.prisma.tenderStage.findMany({ orderBy: { order: 'asc' } });
  }

  private async assertUniqueName(name: string | undefined, exceptId?: string) {
    if (name === undefined) return;
    const dup = await this.prisma.tenderStage.findFirst({ where: { name: { equals: name, mode: 'insensitive' }, ...(exceptId ? { NOT: { id: exceptId } } : {}) } });
    if (dup) throw new ConflictException(DUPLICATE);
  }

  private async mustExist(id: string) {
    const row = await this.prisma.tenderStage.findUnique({ where: { id } });
    if (!row) throw new NotFoundException(NOT_FOUND);
    return row;
  }

  async create(dto: TenderStageCreate) {
    await this.assertUniqueName(dto.name);
    return this.prisma.$transaction(async (tx) => {
      const last = await tx.tenderStage.aggregate({ _max: { order: true } });
      return tx.tenderStage.create({ data: { name: dto.name, order: (last._max.order ?? 0) + 1, isActive: dto.isActive ?? true } });
    });
  }

  async update(id: string, dto: TenderStageUpdate) {
    await this.mustExist(id);
    await this.assertUniqueName(dto.name, id);
    return this.prisma.tenderStage.update({ where: { id }, data: dto });
  }

  // Qo'shni bosqich bilan tartibni almashtiradi; `order` unikal — vaqtincha manfiy qiymat orqali
  async move(id: string, dir: 'up' | 'down') {
    return this.prisma.$transaction(async (tx) => {
      const cur = await tx.tenderStage.findUnique({ where: { id } });
      if (!cur) throw new NotFoundException(NOT_FOUND);
      const other = await tx.tenderStage.findFirst({
        where: { order: dir === 'up' ? { lt: cur.order } : { gt: cur.order } },
        orderBy: { order: dir === 'up' ? 'desc' : 'asc' },
      });
      if (!other) return tx.tenderStage.findMany({ orderBy: { order: 'asc' } });
      await tx.tenderStage.update({ where: { id: cur.id }, data: { order: -cur.order } });
      await tx.tenderStage.update({ where: { id: other.id }, data: { order: cur.order } });
      await tx.tenderStage.update({ where: { id: cur.id }, data: { order: other.order } });
      return tx.tenderStage.findMany({ orderBy: { order: 'asc' } });
    });
  }

  async remove(id: string) {
    await this.mustExist(id);
    const [tenders, changes] = await Promise.all([
      this.prisma.tender.count({ where: { stageId: id } }),
      this.prisma.tenderStageChange.count({ where: { OR: [{ fromId: id }, { toId: id }] } }),
    ]);
    if (tenders + changes > 0) throw new ConflictException(`Bu bosqich ${tenders} ta tenderda yoki ularning tarixida ishlatilgan — o'chirish o'rniga faolsizlantiring`);
    await this.prisma.tenderStage.delete({ where: { id } });
    return { id };
  }
}
