const DAY = 86_400_000;

// Toshkent bo'yicha bugungi sana (UTC yarim tun ko'rinishida — @db.Date bilan solishtirish uchun)
export function today(): Date {
  const s = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tashkent' }).format(new Date());
  return new Date(`${s}T00:00:00Z`);
}

export const addDays = (d: Date, n: number) => new Date(d.getTime() + n * DAY);

export const ymd = (d: Date) => d.toISOString().slice(0, 10);

// Toshkent kuni (UTC yarim tun ko'rinishida) → shu kunning vaqt oralig'i [boshi, keyingi kun boshi), DateTime maydonlar uchun
export function dayRange(d: Date): [Date, Date] {
  const from = new Date(d.getTime() - 5 * 3_600_000);
  return [from, addDays(from, 1)];
}

// 'YYYY-MM' → [oy boshi, keyingi oy boshi)
export function monthRange(month: string): [Date, Date] {
  const [y, m] = month.split('-').map(Number);
  return [new Date(Date.UTC(y, m - 1, 1)), new Date(Date.UTC(y, m, 1))];
}
