import { describe, expect, it } from 'vitest';
import { diffFields } from './audit.js';

describe('diffFields', () => {
  const labels = { name: 'Nomi', phone: 'Telefon', inn: 'STIR', sourceId: 'Lid manbasi' };
  const before = { name: 'A', phone: '+998 90', inn: null, sourceId: 'ls1' };

  it("faqat o'zgargan va berilgan maydonlar", () => {
    expect(diffFields(before, { name: 'A', phone: '+998 91' }, labels)).toEqual(['Telefon: +998 90 → +998 91']);
  });

  it("bo'sh qiymat — tire; o'zgarmagan null va '' — farq emas", () => {
    expect(diffFields(before, { inn: '123456789', phone: null }, labels)).toEqual(['Telefon: +998 90 → —', 'STIR: — → 123456789']);
    expect(diffFields(before, { inn: '' }, labels)).toEqual([]);
  });

  it("labels'da yo'q maydon yozilmaydi; fmt — ID o'rniga nom", () => {
    expect(diffFields({ ...before, note: 'x' }, { note: 'y' }, labels)).toEqual([]);
    const names: Record<string, string> = { ls1: 'Baza', ls2: 'Tavsiya' };
    expect(diffFields(before, { sourceId: 'ls2' }, labels, { sourceId: (v) => names[String(v)] ?? '—' })).toEqual(['Lid manbasi: Baza → Tavsiya']);
  });
});
