import { describe, expect, it } from 'vitest';
import type { OrderStatus, OrderType } from '../generated/prisma/enums.js';
import { fmtDate, orderActions, orderText, type OrderTextInput } from './order-templates.js';

const d = (s: string) => new Date(`${s}T00:00:00Z`);
const employee: OrderTextInput['employee'] = {
  fullName: 'Otabek Ergashev',
  hiredAt: d('2025-03-01'),
  probationEnd: d('2025-06-01'),
  department: 'Sotuv',
  position: 'Sotuv menejeri',
};
const event = { start: d('2026-12-20'), end: d('2026-12-24'), days: 5, place: 'Samarqand', purpose: "Ko'rgazma", title: 'Nest kursi' };
const text = (type: OrderType, withEvent = true) => orderText({ type, date: d('2026-12-14'), employee, event: withEvent ? event : null });

describe('orderText', () => {
  it('sana formati', () => expect(fmtDate(d('2026-01-05'))).toBe('05.01.2026'));

  it("ta'til: sanalar, kun soni, asos", () => {
    const t = text('vacation');
    expect(t).toContain("Sotuv bo'limi sotuv menejeri Otabek Ergashevga 20.12.2026 dan 24.12.2026 gacha 5 kalendar kun");
    expect(t).toContain('Asos: xodimning 14.12.2026 dagi arizasi.');
  });

  it('safar: davr, joy, maqsad', () => {
    const t = text('trip');
    expect(t).toContain('20.12.2026 – 24.12.2026 kunlari Samarqandga xizmat safariga');
    expect(t).toContain("Safar maqsadi: Ko'rgazma.");
  });

  it('trening: kurs nomi va joyi', () => expect(text('training')).toContain("«Nest kursi» o'quv kursiga (Samarqand) yuborilsin"));

  it('dam olish kuni: bir kunlik — bitta sana', () => {
    const t = orderText({ type: 'day_off', date: d('2026-12-14'), employee, event: { ...event, end: event.start, days: 1, purpose: 'Oilaviy' } });
    expect(t).toContain('ga 20.12.2026 1 kunlik');
    expect(t).toContain('(Oilaviy)');
  });

  it('ishga qabul: sana va sinov muddati', () => {
    expect(text('hire', false)).toContain("Otabek Ergashev 01.03.2025 dan Sotuv bo'limiga sotuv menejeri lavozimiga 01.06.2025 gacha sinov muddati bilan");
    expect(orderText({ type: 'hire', date: d('2026-12-14'), employee: { ...employee, probationEnd: null } })).not.toContain('sinov');
  });

  it("ishdan bo'shatish: buyruq sanasidan", () => expect(text('dismiss', false)).toContain('mehnat shartnomasi 14.12.2026 dan'));

  it('maosh: buyruq sanasidan', () => expect(text('salary', false)).toContain('lavozim maoshi 14.12.2026 dan boshlab'));

  it('boshqa: maqsad', () => expect(text('other')).toContain("Ko'rgazma bo'yicha ruxsat berilsin"));

  it("hodisasiz ham har bir tur uchun bo'sh bo'lmagan matn", () => {
    for (const t of ['vacation', 'trip', 'training', 'day_off', 'hire', 'dismiss', 'salary', 'other'] as const) {
      expect(text(t, false)).toMatch(/^1\. /);
      expect(text(t, false)).not.toContain('undefined');
    }
  });
});

describe('orderActions', () => {
  const hr = { can: { editOrder: true } };
  const ceo = { can: { editOrder: true, signOrder: true } };
  const signer = { can: { signOrder: true } };
  const none = { can: {} };
  const at = (a: Parameters<typeof orderActions>[0], s: OrderStatus) => orderActions(a, s);

  it("HR: qoralamani tekshiradi, tahrirlaydi, bekor qiladi; imzolay olmaydi", () => {
    expect(at(hr, 'draft')).toEqual({ canReview: true, canEdit: true, canSign: false, canCancel: true });
    expect(at(hr, 'reviewed')).toEqual({ canReview: false, canEdit: true, canSign: false, canCancel: true });
    expect(at(hr, 'signed')).toEqual({ canReview: false, canEdit: false, canSign: false, canCancel: false });
  });

  it('signOrder: imzolaydi va imzolanganni bekor qiladi; editOrder siz qoralamani bekor qilmaydi', () => {
    expect(at(signer, 'reviewed')).toEqual({ canReview: false, canEdit: false, canSign: true, canCancel: false });
    expect(at(signer, 'signed').canCancel).toBe(true);
    expect(at(ceo, 'draft')).toEqual({ canReview: true, canEdit: true, canSign: true, canCancel: true });
  });

  it("bekor qilingan — hech narsa; ruxsatsiz — hech narsa", () => {
    expect(Object.values(at(ceo, 'cancelled')).some(Boolean)).toBe(false);
    expect(Object.values(at(none, 'draft')).some(Boolean)).toBe(false);
  });
});
