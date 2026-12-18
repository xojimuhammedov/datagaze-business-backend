import { describe, expect, it } from 'vitest';
import { isStalled, revenueOf } from './deal-metrics.js';

const day = (s: string) => new Date(`${s}T00:00:00Z`);

describe('isStalled (R-05)', () => {
  const today = day('2026-12-17');
  const deal = (stageChangedAt: string, lastActivityAt: Date | null, status = 'open') => ({ status, stageChangedAt: day(stageChangedAt), lastActivityAt });

  it("14 kundan ortiq faoliyat va bosqich o'zgarishi yo'q — qotib qolgan", () => {
    expect(isStalled(deal('2026-12-02', null), today)).toBe(true); // 15 kun
    expect(isStalled(deal('2026-12-03', null), today)).toBe(false); // 14 kun
  });

  it("eng so'nggisi hisoblanadi: yangi faoliyat yoki yangi bosqich", () => {
    expect(isStalled(deal('2026-11-01', new Date('2026-12-10T10:00:00+05:00')), today)).toBe(false);
    expect(isStalled(deal('2026-12-10', new Date('2026-10-01T10:00:00+05:00')), today)).toBe(false);
  });

  it('Toshkent vaqti: 2-dekabr 00:30 (UTC da 1-dekabr) — 2-dekabr', () => {
    expect(isStalled(deal('2026-10-01', new Date('2026-12-02T00:30:00+05:00')), today)).toBe(true);
    expect(isStalled(deal('2026-10-01', new Date('2026-12-03T00:30:00+05:00')), today)).toBe(false);
  });

  it('yopilgan bitim qotib qolmaydi', () => {
    expect(isStalled(deal('2026-01-01', null, 'lost'), today)).toBe(false);
    expect(isStalled(deal('2026-01-01', null, 'won'), today)).toBe(false);
  });
});

describe('revenueOf (FR-26)', () => {
  it("faqat berilgan (tasdiqlangan) to'lovlar yig'indisi", () => {
    expect(revenueOf({ contracts: [{ payments: [{ paidAmount: 30n }, { paidAmount: null }] }, { payments: [{ paidAmount: 70n }] }] })).toBe(100n);
    expect(revenueOf({ contracts: [] })).toBe(0n);
  });
});

describe('revenueOf (FR-26)', () => {
  it('faqat Finance tasdiqlagan to‘lov tushum; «keldi» deb belgilangani — yo‘q', () => {
    const d = {
      contracts: [
        { payments: [{ paidAmount: 30n, status: 'paid' }, { paidAmount: 70n, status: 'awaiting_confirm' }, { paidAmount: null, status: 'planned' }] },
        { payments: [{ paidAmount: 9n, status: 'paid' }] },
      ],
    };
    expect(revenueOf(d)).toBe(39n);
  });

  it('status tanlanmagan bo‘lsa (so‘rov faqat paid olgan) — hammasi hisoblanadi', () => {
    expect(revenueOf({ contracts: [{ payments: [{ paidAmount: 5n }, { paidAmount: 7n }] }] })).toBe(12n);
  });
});
