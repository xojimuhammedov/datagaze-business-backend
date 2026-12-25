import type { ActorAccess, SalesLevel } from '../common/access.js';
import { forbid } from '../common/access.js';

// Sales ruxsatlari (TZ 2-bo'lim, .scratch/sales-zanjir/spec.md "Ruxsatlar jadvali").
// Frontend nusxasi: ../datagaze-business/src/shared/mock/roles.ts (SALES_LEVELS) — o'zgartirsangiz ikkalasini ham yangilang.
export interface SalesCan {
  org: boolean; // tashkilot va kontakt: yaratish, tahrirlash
  deleteOrg: boolean; // bitimsiz tashkilotni o'chirish (spec Q12)
  deal: boolean | 'own'; // bitim: yaratish, tahrirlash, bosqich, pilot, tender, shartnoma
  activity: boolean; // faoliyat yozish (o'z bitimida — deal bilan birga)
  seeActivity: boolean;
  comment: boolean; // faqat izoh (faoliyat turi note)
  transfer: boolean; // mas'ulni almashtirish
  payment: 'mark' | 'confirm' | 'all' | null;
  reports: 'own' | 'all' | 'finance';
  dict: 'expense' | 'all' | null;
}

export const SALES_CAN: Record<SalesLevel, SalesCan> = {
  rep: { org: true, deleteOrg: false, deal: 'own', activity: true, seeActivity: true, comment: false, transfer: false, payment: 'mark', reports: 'own', dict: null },
  manager: { org: false, deleteOrg: false, deal: false, activity: false, seeActivity: true, comment: true, transfer: true, payment: null, reports: 'all', dict: null },
  finance: { org: false, deleteOrg: false, deal: false, activity: false, seeActivity: false, comment: false, transfer: false, payment: 'confirm', reports: 'finance', dict: 'expense' },
  admin: { org: true, deleteOrg: true, deal: true, activity: true, seeActivity: true, comment: true, transfer: true, payment: 'all', reports: 'all', dict: 'all' },
};

// Sales darajasi yo'q rol — Sales'ning hech bir endpointi ochilmaydi
export function salesCan(a: ActorAccess): SalesCan {
  if (!a.sales) forbid();
  return SALES_CAN[a.sales as SalesLevel];
}

type DealOwner = { ownerId: string };

// Bitimni o'zgartira oladimi: admin — hammasini, Sales xodimi — faqat o'zi mas'ul bo'lganini
export const canEditDeal = (a: ActorAccess, d: DealOwner) => {
  const can = salesCan(a).deal;
  return can === true || (can === 'own' && d.ownerId === a.id);
};

// Javobdagi amal belgilari — frontend tugmalarni shundan quradi
export function dealActions(a: ActorAccess, d: DealOwner) {
  const can = salesCan(a);
  const edit = canEditDeal(a, d);
  return {
    canEdit: edit, // tahrirlash, bosqich, pilot, tender, shartnoma, fayl, xarajat
    canAddActivity: edit && can.activity,
    canComment: edit || can.comment, // izoh (note) — Sales rahbari ham
    canTransfer: can.transfer,
    canMarkPaid: can.payment === 'all' || (can.payment === 'mark' && d.ownerId === a.id),
    canConfirmPayment: can.payment === 'all' || can.payment === 'confirm',
  };
}

export function requireDealEditor(a: ActorAccess, d: DealOwner) {
  if (!canEditDeal(a, d)) forbid();
}

// Faoliyat: o'z bitimida har qanday tur; Sales rahbari — faqat izoh
export function requireActivityWriter(a: ActorAccess, d: DealOwner, type: string) {
  const x = dealActions(a, d);
  if (!(x.canAddActivity || (type === 'note' && x.canComment))) forbid();
}

export function requireSalesFlag(a: ActorAccess, key: 'org' | 'deleteOrg' | 'transfer' | 'seeActivity') {
  if (!salesCan(a)[key]) forbid();
}

// Bugungi ishlar va Sotuv paneli: Sales xodimi — faqat o'zi, rahbar va admin — hammasi (filtr bilan).
// Finance'da bu sahifalar yo'q (TZ 2-bo'lim: unga moliyaviy hisobotlar) — 403
export function panelScope(a: ActorAccess, requested?: string): { ownerId?: string; scope: 'own' | 'all' } {
  const reports = salesCan(a).reports;
  if (reports === 'finance') forbid();
  return reports === 'own' ? { ownerId: a.id, scope: 'own' } : { ownerId: requested, scope: 'all' };
}

// Hisobotlar: Sales xodimi — faqat o'zi. Finance — faqat moliyaviy hisobot (plus/minus), qolgani 403
export function reportScope(a: ActorAccess, requested: string | undefined, kind: 'financial' | 'sales'): { ownerId?: string; scope: 'own' | 'all' } {
  const { reports } = salesCan(a);
  if (reports === 'finance' && kind !== 'financial') forbid();
  return reports === 'own' ? { ownerId: a.id, scope: 'own' } : { ownerId: requested, scope: 'all' };
}

// Bitim mas'uli bo'la oladigan Sales darajalari (spec Q7)
export const OWNER_LEVELS: readonly SalesLevel[] = ['rep', 'admin'];

// Bitim yaratilganda mas'ul: Sales xodimi — faqat o'zi; admin — tanlaganini (berilmasa — o'zi)
export function dealOwnerFor(a: ActorAccess, requested?: string): string {
  const can = salesCan(a).deal;
  if (can === false) forbid();
  if (can === 'own' && requested && requested !== a.id) forbid();
  return requested ?? a.id;
}

// Spravochnik: xarajat toifalari — Finance ham; qolganlari faqat Sales admin
export function requireDictEditor(a: ActorAccess, kind: 'expense' | 'all') {
  const d = salesCan(a).dict;
  if (!(d === 'all' || (kind === 'expense' && d === 'expense'))) forbid();
}
