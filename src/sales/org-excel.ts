import { BadRequestException } from '@nestjs/common';
import type { SheetRow } from '../common/xlsx.js';
import { CLIENT_STATUS_LABELS, INDUSTRIES, PRIORITY_LABELS, REGIONS } from './sales.constants.js';
import { type CreateOrg, createOrgSchema } from './sales.schemas.js';

// Tashkilotlar Excel'i (TZ FR-04, FR-06): eksport, shablon va import uchun bitta ustunlar ro'yxati.
// Importda ustun sarlavhasi bo'yicha topiladi — tartibi va ortiqcha ustunlar ahamiyatsiz (eksport faylini ham yuklash mumkin)

export const IMPORT_MAX_ROWS = 2000;

export const ORG_COLUMNS = [
  { key: 'name', header: 'Nomi', width: 40, required: true },
  { key: 'inn', header: 'STIR', width: 14, text: true },
  { key: 'source', header: 'Lid manbasi', width: 24, required: true },
  { key: 'industry', header: 'Soha', width: 20 },
  { key: 'region', header: 'Hudud', width: 18 },
  { key: 'phone', header: 'Telefon', width: 20, text: true },
  { key: 'email', header: 'Email', width: 28 },
  { key: 'address', header: 'Manzil', width: 36 },
  { key: 'website', header: 'Veb-sayt', width: 24 },
  { key: 'note', header: 'Izoh', width: 40 },
  { key: 'clientStatus', header: 'Mijoz holati', width: 24 },
  { key: 'priority', header: 'Muhimlik', width: 14 },
  { key: 'tags', header: 'Teglar', width: 20 },
] as const satisfies readonly { key: string; header: string; width: number; required?: boolean; text?: boolean }[];

type OrgColumnKey = (typeof ORG_COLUMNS)[number]['key'];

// Taqqoslash: registr, ortiqcha bo'shliq va apostrof turi (' ʻ ʼ ‘ ’ `) ahamiyatsiz
export const normalize = (s: string) =>
  s
    .replace(/[ʻʼ‘’`´]/g, "'")
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();

export interface ImportRow {
  row: number;
  name: string;
  inn: string;
  source: string;
  errors: string[]; // bo'sh — qator saqlanadi
}

export interface ImportCheck {
  rows: ImportRow[];
  valid: { row: number; data: CreateOrg }[];
}

export interface ImportContext {
  sources: { id: string; name: string }[]; // faol lid manbalari
  existing: Map<string, string>; // STIR → bazadagi tashkilot nomi
}

function columnIndexes(header: string[]): Map<OrgColumnKey, number> {
  const names = header.map((h) => normalize(h.replace(/\*/g, '')));
  const index = new Map(ORG_COLUMNS.map((c) => [c.key, names.indexOf(normalize(c.header))] as const));
  const missing = ORG_COLUMNS.filter((c) => 'required' in c && index.get(c.key) === -1).map((c) => `"${c.header}"`);
  if (missing.length) throw new BadRequestException(`Faylda ustun topilmadi: ${missing.join(', ')}. Shablondan foydalaning`);
  return index;
}

const HEADER = new Map<string, string>(ORG_COLUMNS.map((c) => [c.key, c.header]));

// Fayldagi barcha STIR'lar — bazadan bitta so'rov bilan qidirish uchun
export function innsOf(header: string[], rows: SheetRow[]): string[] {
  const i = columnIndexes(header).get('inn') ?? -1;
  return i < 0 ? [] : [...new Set(rows.map((r) => r.cells[i] ?? '').filter(Boolean))];
}

export function checkImport(header: string[], sheet: SheetRow[], ctx: ImportContext): ImportCheck {
  const index = columnIndexes(header);
  const sources = new Map(ctx.sources.map((s) => [normalize(s.name), s.id]));
  const seen = new Map<string, number>(); // STIR → shu fayldagi birinchi yaroqli qator
  const out: ImportCheck = { rows: [], valid: [] };

  for (const { row, cells } of sheet) {
    const get = (k: OrgColumnKey) => cells[index.get(k) ?? -1] ?? '';
    const errors: string[] = [];
    const inn = get('inn');
    const source = get('source');

    // Ro'yxatdagi qiymat (formadagi select bilan bir xil): yozilishi ro'yxatdagiga keltiriladi
    const fromList = (k: 'industry' | 'region' | 'clientStatus' | 'priority', list: readonly string[]) => {
      const v = get(k);
      const hit = list.find((x) => normalize(x) === normalize(v));
      if (v && !hit) errors.push(`${HEADER.get(k)}: "${v}" ro'yxatda yo'q`);
      return hit ?? '';
    };

    const fromLabels = (k: 'clientStatus' | 'priority', labels: Record<string, string>) => {
      const label = fromList(k, Object.values(labels));
      return Object.keys(labels).find((x) => labels[x] === label) ?? null;
    };

    if (!get('name')) errors.push('Nomi majburiy');
    const sourceId = sources.get(normalize(source));
    if (!source) errors.push('Lid manbasi majburiy');
    else if (!sourceId) errors.push(`Lid manbasi "${source}" topilmadi yoki faol emas`);

    const parsed = createOrgSchema.safeParse({
      name: get('name') || '—',
      sourceId: sourceId ?? '—',
      inn,
      industry: fromList('industry', INDUSTRIES),
      region: fromList('region', REGIONS),
      phone: get('phone'),
      email: get('email'),
      address: get('address'),
      website: get('website'),
      note: get('note'),
      clientStatus: fromLabels('clientStatus', CLIENT_STATUS_LABELS),
      priority: fromLabels('priority', PRIORITY_LABELS),
      tags: get('tags').split(',').map((t) => t.trim()).filter(Boolean),
    });
    if (!parsed.success) {
      for (const i of parsed.error.issues) {
        errors.push(i.code === 'too_big' ? `${HEADER.get(String(i.path[0])) ?? ''}: ko'pi bilan ${i.maximum} belgi` : i.message);
      }
    }

    if (inn && ctx.existing.has(inn)) errors.push(`Bu STIR bilan tashkilot mavjud: ${ctx.existing.get(inn)}`);
    else if (inn && seen.has(inn)) errors.push(`STIR shu faylning ${seen.get(inn)}-qatorida ham bor`);

    if (!errors.length && parsed.success) {
      if (inn) seen.set(inn, row);
      out.valid.push({ row, data: parsed.data });
    }
    out.rows.push({ row, name: get('name'), inn, source, errors });
  }
  return out;
}
