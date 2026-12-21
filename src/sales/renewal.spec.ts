import { describe, expect, it } from 'vitest';
import { currentContract, type RenewalContract, renewalFor, yearEnd } from './renewal.js';

const day = (s: string) => new Date(`${s}T00:00:00Z`);
const TODAY = day('2026-12-21');
const active = { stage: 'active' };

const c = (over: Partial<RenewalContract>): RenewalContract => ({
  id: 'k1',
  number: 'SH-2026/002',
  amount: 100_000_000n,
  start: day('2026-01-05'),
  end: day('2027-01-04'),
  yearNo: 1,
  parentId: null,
  draft: false,
  ...over,
});

describe('renewalFor (FR-27)', () => {
  it("TZ qabul mezoni: 100 mln shartnoma tugashiga 14 kun qolganda — 30 mln lik 2-yil qoralamasi", () => {
    expect(renewalFor(active, [c({})], TODAY)).toEqual({
      parentId: 'k1',
      number: 'SH-2026/002-2',
      yearNo: 2,
      amount: 30_000_000n,
      start: day('2027-01-05'),
      end: day('2028-01-04'),
      supportDue: day('2027-01-04'),
    });
  });

  it("14 kun — yaratiladi, 15 kun — hali yo'q; muddati o'tib ketgani ham (server ishlamagan kunlar)", () => {
    expect(renewalFor(active, [c({ end: day('2027-01-05') })], TODAY)).toBeNull();
    expect(renewalFor(active, [c({ end: day('2026-12-10') })], TODAY)?.yearNo).toBe(2);
  });

  it("qoralama allaqachon bor, bitim faol emas yoki faol shartnoma yo'q — hech narsa", () => {
    expect(renewalFor(active, [c({}), c({ id: 'k2', parentId: 'k1', yearNo: 2, draft: true })], TODAY)).toBeNull();
    expect(renewalFor({ stage: 'renewal' }, [c({})], TODAY)).toBeNull();
    expect(renewalFor({ stage: 'contract' }, [c({})], TODAY)).toBeNull();
    expect(renewalFor(active, [c({ draft: true })], TODAY)).toBeNull();
    expect(renewalFor(active, [], TODAY)).toBeNull();
  });

  it("3-yil: summa — 1-yilning 30% i (2-yilning 30% i emas), raqam 1-yildan", () => {
    const y1 = c({ end: day('2026-01-04'), start: day('2025-01-05') });
    const y2 = c({ id: 'k2', number: 'SH-2026/002-2', amount: 30_000_000n, parentId: 'k1', yearNo: 2, start: day('2026-01-05'), end: day('2027-01-04') });
    const draft = renewalFor(active, [y1, y2], TODAY);
    expect(draft).toMatchObject({ parentId: 'k2', number: 'SH-2026/002-3', yearNo: 3, amount: 30_000_000n });
  });

  it('joriy shartnoma — faollashgan eng so‘nggi yil', () => {
    const y2 = c({ id: 'k2', parentId: 'k1', yearNo: 2 });
    expect(currentContract([c({}), y2])?.id).toBe('k2');
    expect(currentContract([c({}), { ...y2, draft: true }])?.id).toBe('k1');
  });
});

describe('yearEnd', () => {
  it("1 yil − 1 kun; kabisa yilida 29-fevraldan — keyingi yil 28-fevral", () => {
    expect(yearEnd(day('2027-01-05'))).toEqual(day('2028-01-04'));
    expect(yearEnd(day('2028-02-29'))).toEqual(day('2029-02-28'));
    expect(yearEnd(day('2026-03-01'))).toEqual(day('2027-02-28'));
  });
});
