// Mijozlar bazasini tozalangan ish kitobidan (.xlsx) yuklash — serverning o'zida, bir martalik ish uchun.
//   npm run clients:import -- <fayl.xlsx>          — faqat tekshirish, hech narsa saqlanmaydi
//   npm run clients:import -- <fayl.xlsx> --apply  — bitta tranzaksiyada saqlash
// Varaqlar: "Tashkilotlar" (oddiy import ustunlari + Qo'shilgan, ClickUp ID), "Kontaktlar", "Izohlar" — ClickUp ID bilan bog'lanadi.
// Bazada shu ClickUp ID bor tashkilot o'tkazib yuboriladi: qayta ishga tushirish takror yaratmaydi va qo'lda kiritilgan o'zgarishlarga tegmaydi.
import { readFile } from 'node:fs/promises';
import { PrismaPg } from '@prisma/adapter-pg';
import ExcelJS from 'exceljs';
import { readSheet } from '../src/common/xlsx.js';
import { PrismaClient } from '../src/generated/prisma/client.js';
import { checkImport, IMPORT_MAX_ROWS, normalize } from '../src/sales/org-excel.js';
import { createContactSchema } from '../src/sales/sales.schemas.js';

try {
  process.loadEnvFile();
} catch {
  /* muhitdan */
}

const args = process.argv.slice(2);
const apply = args.includes('--apply');
const path = args.find((a) => !a.startsWith('--'));
const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) });

const TASHKENT_OFFSET = 5 * 3600_000;
const text = (v: ExcelJS.CellValue) => (v == null ? '' : String(v).trim());

// Varaq qatorlari sarlavha nomi bo'yicha
function table(wb: ExcelJS.Workbook, name: string, headers: string[]) {
  const ws = wb.getWorksheet(name);
  if (!ws) throw new Error(`Faylda "${name}" varag'i yo'q`);
  const head: string[] = [];
  ws.getRow(1).eachCell((c, i) => (head[i] = text(c.value)));
  const missing = headers.filter((h) => !head.includes(h));
  if (missing.length) throw new Error(`"${name}" varag'ida ustun yo'q: ${missing.join(', ')}`);
  const rows: { row: number; get: (h: string) => ExcelJS.CellValue }[] = [];
  ws.eachRow((r, row) => row > 1 && rows.push({ row, get: (h) => r.getCell(head.indexOf(h)).value }));
  return rows;
}

async function main() {
  if (!path) throw new Error('Foydalanish: npm run clients:import -- <fayl.xlsx> [--apply]');
  const buffer = await readFile(path);
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buffer as unknown as ExcelJS.Buffer);
  if (wb.worksheets[0]?.name !== 'Tashkilotlar') throw new Error('Birinchi varaq "Tashkilotlar" bo\'lishi kerak');

  const extra = new Map(table(wb, 'Tashkilotlar', ["Qo'shilgan", 'ClickUp ID']).map((r) => [r.row, r]));
  const { header, rows } = await readSheet({ buffer }, IMPORT_MAX_ROWS);
  const [sources, existing] = await Promise.all([
    prisma.leadSource.findMany({ where: { isActive: true }, select: { id: true, name: true } }),
    prisma.organization.findMany({ select: { name: true, inn: true, clickupIds: true } }),
  ]);
  const check = checkImport(header, rows, { sources, existing: new Map(existing.flatMap((o) => (o.inn ? [[o.inn, o.name] as const] : []))) });
  const errors = check.rows.flatMap((r) => r.errors.map((e) => `Tashkilotlar, ${r.row}-qator (${r.name}): ${e}`));

  const known = new Set(existing.flatMap((o) => o.clickupIds));
  const names = new Map(existing.map((o) => [normalize(o.name), o.name]));
  const refs = new Set<string>();
  const orgs = check.valid.map(({ row, data }) => {
    const get = extra.get(row)!.get;
    const ref = text(get('ClickUp ID'));
    const createdAt = get("Qo'shilgan");
    if (!ref || refs.has(ref)) errors.push(`Tashkilotlar, ${row}-qator (${data.name}): ClickUp ID yo'q yoki takror`);
    if (!(createdAt instanceof Date)) errors.push(`Tashkilotlar, ${row}-qator (${data.name}): "Qo'shilgan" sana emas`);
    refs.add(ref);
    return { ref, clickupIds: ref.split(',').map((x) => x.trim()), createdAt: createdAt as Date, data };
  });
  const fresh = orgs.filter((o) => !o.clickupIds.some((id) => known.has(id)));
  // Qo'lda kiritilgan bir xil nomli tashkilot: takror yaratmaymiz, foydalanuvchi hal qiladi
  for (const o of fresh) if (names.has(normalize(o.data.name))) errors.push(`Bu nomli tashkilot bazada bor: ${o.data.name}`);

  const byRef = <T>(sheet: string, headers: string[], parse: (get: (h: string) => ExcelJS.CellValue) => T) => {
    const out = new Map<string, T[]>();
    for (const { row, get } of table(wb, sheet, ['ClickUp ID', ...headers])) {
      const ref = text(get('ClickUp ID'));
      if (!refs.has(ref)) errors.push(`${sheet}, ${row}-qator: tashkilot topilmadi (${ref})`);
      try {
        out.set(ref, [...(out.get(ref) ?? []), parse(get)]);
      } catch (e) {
        errors.push(`${sheet}, ${row}-qator: ${e instanceof Error ? e.message : e}`);
      }
    }
    return out;
  };
  const contacts = byRef('Kontaktlar', ['F.I.Sh.', 'Lavozim', 'Telefon', 'Email'], (get) =>
    createContactSchema.parse({ fullName: text(get('F.I.Sh.')), position: text(get('Lavozim')), phone: text(get('Telefon')), email: text(get('Email')) }),
  );
  const comments = byRef('Izohlar', ['Sana', 'Muallif', 'Izoh'], (get) => {
    const at = get('Sana');
    if (!(at instanceof Date)) throw new Error('Sana noto\'g\'ri');
    if (!text(get('Izoh'))) throw new Error("Izoh bo'sh");
    // Excel'da Toshkent vaqti yozilgan
    return { at: new Date(at.getTime() - TASHKENT_OFFSET), authorName: text(get('Muallif')) || null, text: text(get('Izoh')) };
  });

  const count = (m: Map<string, unknown[]>) => fresh.reduce((n, o) => n + (m.get(o.ref)?.length ?? 0), 0);
  console.log(`Faylda ${check.rows.length} ta tashkilot; bazada bor: ${orgs.length - fresh.length}; yangi: ${fresh.length} (${count(contacts)} kontakt, ${count(comments)} izoh)`);
  if (errors.length) throw new Error(`${errors.length} ta xato, hech narsa saqlanmadi:\n${errors.join('\n')}`);
  if (!apply) return console.log('Tekshiruv tugadi, hech narsa saqlanmadi. Saqlash uchun: --apply');

  await prisma.$transaction(
    async (tx) => {
      for (const o of fresh) {
        const org = await tx.organization.create({
          data: { ...o.data, clickupIds: o.clickupIds, createdAt: o.createdAt, contacts: { create: contacts.get(o.ref) ?? [] }, comments: { create: comments.get(o.ref) ?? [] } },
          select: { id: true, name: true },
        });
        await tx.auditLog.create({ data: { entity: 'organization', ref: org.id, action: `Tashkilot yaratildi (mijozlar bazasi importi): ${org.name}` } });
      }
    },
    { timeout: 120_000 },
  );
  console.log(`${fresh.length} ta tashkilot saqlandi`);
}

try {
  await main();
} catch (err) {
  console.error(err instanceof Error ? err.message : err);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
