import type { ActorAccess, SalesLevel } from '../common/access.js';
import { canEditDeal, dealActions, dealOwnerFor, reportScope, requireActivityWriter, requireDictEditor, salesCan } from './sales-access.js';

const actor = (sales: SalesLevel | null, id = 'me'): ActorAccess => ({ id, departmentId: 'd2', can: {}, scope: 'all', salary: null, sales, pages: [] });
const mine = { ownerId: 'me' };
const other = { ownerId: 'boshqa' };

it("Sales darajasi yo'q rol — 403", () => {
  expect(() => salesCan(actor(null))).toThrow();
});

it("Sales xodimi: faqat o'z bitimini o'zgartiradi va to'lovini belgilaydi, tasdiqlay olmaydi", () => {
  const a = actor('rep');
  expect(canEditDeal(a, mine)).toBe(true);
  expect(canEditDeal(a, other)).toBe(false);
  expect(dealActions(a, mine)).toMatchObject({ canEdit: true, canAddActivity: true, canMarkPaid: true, canConfirmPayment: false, canTransfer: false });
  expect(dealActions(a, other)).toMatchObject({ canEdit: false, canComment: false, canMarkPaid: false });
});

it("Sales rahbari: o'zgartirmaydi, mas'ulni almashtiradi, faqat izoh yozadi", () => {
  const a = actor('manager');
  expect(dealActions(a, other)).toMatchObject({ canEdit: false, canTransfer: true, canComment: true, canAddActivity: false, canMarkPaid: false });
  expect(() => requireActivityWriter(a, other, 'note')).not.toThrow();
  expect(() => requireActivityWriter(a, other, 'call')).toThrow();
});

it("Finance: faqat to'lovni tasdiqlaydi va xarajat toifalarini yuritadi", () => {
  const a = actor('finance');
  expect(dealActions(a, other)).toMatchObject({ canEdit: false, canComment: false, canConfirmPayment: true, canMarkPaid: false });
  expect(() => requireDictEditor(a, 'expense')).not.toThrow();
  expect(() => requireDictEditor(a, 'all')).toThrow();
});

it('admin: hammasi', () => {
  const a = actor('admin');
  expect(dealActions(a, other)).toMatchObject({ canEdit: true, canAddActivity: true, canComment: true, canTransfer: true, canMarkPaid: true, canConfirmPayment: true });
});

it("bitim mas'uli: Sales xodimi faqat o'zini qo'yadi; rahbar va Finance bitim yaratmaydi", () => {
  expect(dealOwnerFor(actor('rep'))).toBe('me');
  expect(() => dealOwnerFor(actor('rep'), 'boshqa')).toThrow();
  expect(dealOwnerFor(actor('admin'), 'boshqa')).toBe('boshqa');
  expect(() => dealOwnerFor(actor('manager'))).toThrow();
  expect(() => dealOwnerFor(actor('finance'))).toThrow();
});

it("Bugungi ishlar va hisobotlar: Sales xodimi — faqat o'zi", () => {
  expect(reportScope(actor('rep'), 'boshqa', 'sales')).toEqual({ ownerId: 'me', scope: 'own' });
  expect(reportScope(actor('manager'), 'boshqa', 'sales')).toEqual({ ownerId: 'boshqa', scope: 'all' });
  expect(reportScope(actor('admin'), undefined, 'sales').ownerId).toBeUndefined();
  expect(reportScope(actor('finance'), undefined, 'financial').scope).toBe('all');
  expect(() => reportScope(actor('finance'), undefined, 'sales')).toThrow();
});
