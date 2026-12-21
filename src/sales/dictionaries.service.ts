import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { ProductCreate, ProductUpdate, SalesDictCreate, SalesDictUpdate } from './sales.schemas.js';

export type SalesDictKind = 'lead-sources' | 'lost-reasons' | 'products' | 'expense-categories';

// Har bir spravochnik uchun xabarlar va uni ishlatayotgan yozuvlar soni
interface DictMeta {
  notFound: string;
  duplicate: string;
  inUse: (n: number) => string;
}

const KEEP = "o'chirish o'rniga faolsizlantiring";

export const SALES_DICT_META: Record<SalesDictKind, DictMeta> = {
  'lead-sources': {
    notFound: 'Lid manbasi topilmadi',
    duplicate: 'Bunday nomli manba allaqachon bor',
    inUse: (n) => `Bu manba ${n} ta tashkilotda ishlatilmoqda — ${KEEP}`,
  },
  'lost-reasons': {
    notFound: 'Rad sababi topilmadi',
    duplicate: 'Bunday nomli rad sababi allaqachon bor',
    inUse: (n) => `Bu rad sababi ${n} ta bitimda ishlatilmoqda — ${KEEP}`,
  },
  products: {
    notFound: 'Mahsulot topilmadi',
    duplicate: 'Bunday nomli mahsulot allaqachon bor',
    inUse: (n) => `Bu mahsulot ${n} ta bitimda ishlatilmoqda — ${KEEP}`,
  },
  'expense-categories': {
    notFound: 'Xarajat toifasi topilmadi',
    duplicate: 'Bunday nomli xarajat toifasi allaqachon bor',
    inUse: (n) => `Bu toifa ${n} ta xarajatda ishlatilmoqda — ${KEEP}`,
  },
};

const ORDER = [{ sortOrder: 'asc' as const }, { name: 'asc' as const }];

// Shu jadvallar uchun umumiy amallar (Prisma delegate'lari bir xil shaklda)
interface Delegate {
  findMany(a: object): Promise<unknown[]>;
  findUnique(a: object): Promise<{ id: string } | null>;
  findFirst(a: object): Promise<{ id: string } | null>;
  create(a: object): Promise<unknown>;
  update(a: object): Promise<unknown>;
  delete(a: object): Promise<unknown>;
}

// Sales → Sozlamalar → Spravochniklar: lid manbalari, rad sabablari, mahsulotlar, xarajat toifalari.
// Tender bosqichlari tartibli — TenderStagesService.
// Javoblar o'ramsiz: ro'yxat — massiv, yaratish/yangilash — obyekt, o'chirish — { id }.
@Injectable()
export class SalesDictionariesService {
  constructor(private readonly prisma: PrismaService) {}

  private delegate(kind: SalesDictKind): Delegate {
    const d = {
      'lead-sources': this.prisma.leadSource,
      'lost-reasons': this.prisma.lostReason,
      products: this.prisma.product,
      'expense-categories': this.prisma.expenseCategory,
    }[kind];
    return d as unknown as Delegate;
  }

  // Yozuvni ishlatayotgan tashkilot / bitimlar soni
  private usage(kind: SalesDictKind, id: string): Promise<number> {
    if (kind === 'lead-sources') return this.prisma.organization.count({ where: { sourceId: id } });
    if (kind === 'lost-reasons') return this.prisma.deal.count({ where: { lostReasonId: id } });
    if (kind === 'expense-categories') return this.prisma.expense.count({ where: { categoryId: id } });
    return this.prisma.deal.count({ where: { productId: id } });
  }

  private async mustExist(kind: SalesDictKind, id: string) {
    const row = await this.delegate(kind).findUnique({ where: { id }, select: { id: true } });
    if (!row) throw new NotFoundException(SALES_DICT_META[kind].notFound);
  }

  // Nom jadval ichida katta-kichik harfdan qat'i nazar takrorlanmasin (trim Zod'da)
  private async assertUniqueName(kind: SalesDictKind, name: string | undefined, exceptId?: string) {
    if (name === undefined) return;
    const dup = await this.delegate(kind).findFirst({
      where: { name: { equals: name, mode: 'insensitive' }, ...(exceptId ? { NOT: { id: exceptId } } : {}) },
      select: { id: true },
    });
    if (dup) throw new ConflictException(SALES_DICT_META[kind].duplicate);
  }

  // Parallel so'rovlarda bazadagi @unique ham ushlaydi — xabarni bir xil qilamiz
  private async guardUnique<T>(kind: SalesDictKind, op: () => Promise<T>): Promise<T> {
    try {
      return await op();
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') throw new ConflictException(SALES_DICT_META[kind].duplicate);
      throw e;
    }
  }

  list(kind: SalesDictKind, active?: boolean) {
    return this.delegate(kind).findMany({ where: { isActive: active }, orderBy: ORDER });
  }

  async create(kind: SalesDictKind, dto: SalesDictCreate | ProductCreate) {
    await this.assertUniqueName(kind, dto.name);
    return this.guardUnique(kind, () => this.delegate(kind).create({ data: dto }));
  }

  async update(kind: SalesDictKind, id: string, dto: SalesDictUpdate | ProductUpdate) {
    await this.mustExist(kind, id);
    await this.assertUniqueName(kind, dto.name, id);
    return this.guardUnique(kind, () => this.delegate(kind).update({ where: { id }, data: dto }));
  }

  // Ishlatilgan yozuv o'chirilmaydi (FK Restrict) — 409 va faolsizlantirish tavsiyasi
  async remove(kind: SalesDictKind, id: string) {
    await this.mustExist(kind, id);
    const n = await this.usage(kind, id);
    if (n > 0) throw new ConflictException(SALES_DICT_META[kind].inUse(n));
    try {
      await this.delegate(kind).delete({ where: { id } });
    } catch (e) {
      // Tekshiruv va o'chirish oralig'ida bog'langan yozuv paydo bo'lsa
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2003') {
        throw new ConflictException(SALES_DICT_META[kind].inUse(await this.usage(kind, id)));
      }
      throw e;
    }
    return { id };
  }

  // GET /sales/dictionaries — barcha faol spravochniklar bitta so'rovda (ixtiyoriy endpoint)
  async active() {
    const where = { isActive: true };
    const [leadSources, lostReasons, products] = await Promise.all([
      this.prisma.leadSource.findMany({ where, orderBy: ORDER, select: { id: true, name: true } }),
      this.prisma.lostReason.findMany({ where, orderBy: ORDER, select: { id: true, name: true } }),
      this.prisma.product.findMany({ where, orderBy: ORDER, select: { id: true, name: true, basePrice: true } }),
    ]);
    return { leadSources, lostReasons, products };
  }
}
