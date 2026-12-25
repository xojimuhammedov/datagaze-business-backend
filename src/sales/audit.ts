// Audit (spec Q13): PATCH o'zgargan maydonlarni "Nomi: eski → yangi" ko'rinishida yozadi. Tashkilot va bitim uchun bir xil.

type Value = string | number | bigint | boolean | Date | string[] | null | undefined;

const show = (v: Value): string => {
  if (v == null || v === '') return '—';
  if (Array.isArray(v)) return v.join(', ') || '—';
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  if (typeof v === 'boolean') return v ? 'ha' : "yo'q";
  return String(v);
};

const same = (a: Value, b: Value) => show(a) === show(b);

// patch'dagi (undefined bo'lmagan) va labels'dagi maydonlar orasidan o'zgarganlari. fmt — qiymatni ko'rsatish (masalan, ID → nom)
export function diffFields<T extends Record<string, Value>>(
  before: T,
  patch: Partial<Record<keyof T, Value>>,
  labels: Partial<Record<keyof T, string>>,
  fmt: Partial<Record<keyof T, (v: Value) => string>> = {},
): string[] {
  const out: string[] = [];
  for (const key of Object.keys(labels) as (keyof T)[]) {
    const next = patch[key];
    if (next === undefined || same(before[key], next)) continue;
    const f = fmt[key] ?? show;
    out.push(`${labels[key]}: ${f(before[key])} → ${f(next)}`);
  }
  return out;
}
