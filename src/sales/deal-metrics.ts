// Bitim ko'rsatkichlari (TZ 4-bo'lim) — bitimlar, tashkilotlar, panel va hisobotlarda bir xil hisob.

// Tushum — faqat Finance tasdiqlagan to'lovlar (FR-26). Prisma include/select qismi
export const PAID_PAYMENTS = { contracts: { select: { payments: { where: { status: 'paid' }, select: { paidAmount: true } } } } } as const;

// status bo'lmasa — so'rovning o'zi faqat paid'ni olgan (PAID_PAYMENTS); bo'lsa — paid bo'lmaganlari tashlanadi
// (bitim kartochkasi barcha to'lovlarni oladi: «keldi» deb belgilangan, lekin tasdiqlanmagani tushum emas)
type WithPayments = { contracts: { payments: { paidAmount: bigint | null; status?: string }[] }[] };

export const sum = (xs: bigint[]) => xs.reduce((s, x) => s + x, 0n);
export const revenueOf = (d: WithPayments) =>
  sum(d.contracts.flatMap((c) => c.payments.filter((p) => (p.status ?? 'paid') === 'paid').map((p) => p.paidAmount ?? 0n)));

// "Qotib qolgan" (R-05): ochiq bitimda 14 kundan ortiq faoliyat ham, bosqich o'zgarishi ham yo'q
export const STALLED_DAYS = 14;
const DAY = 86_400_000;

// Toshkent kuni (UTC yarim tun) — DateTime faoliyat vaqtini kunga keltiradi
const tashkentDay = (d: Date) => new Date(`${new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tashkent' }).format(d)}T00:00:00Z`);

export function lastTouch(d: { stageChangedAt: Date; lastActivityAt: Date | null }): Date {
  const act = d.lastActivityAt ? tashkentDay(d.lastActivityAt) : null;
  return act && act > d.stageChangedAt ? act : d.stageChangedAt;
}

export function isStalled(d: { status: string; stageChangedAt: Date; lastActivityAt: Date | null }, today: Date): boolean {
  if (d.status !== 'open') return false;
  return (today.getTime() - lastTouch(d).getTime()) / DAY > STALLED_DAYS;
}
