import type { ActorAccess } from '../common/access.js';
import type { OrderStatus, OrderType } from '../generated/prisma/enums.js';

// Buyruq matni shabloni (spec Q21): buyruq yaratilganda server tuzadi, imzolanguncha editOrder bilan tahrirlanadi.
// AI-09 qoralamasi keyinroq — shu matn asos bo'ladi.

export interface OrderTextInput {
  type: OrderType;
  date: Date;
  employee: { fullName: string; hiredAt: Date; probationEnd: Date | null; department: string; position: string };
  event?: { start: Date; end: Date; days: number; place: string | null; purpose: string | null; title: string | null } | null;
}

// 2026-12-14 → 14.12.2026
export const fmtDate = (d: Date) => `${String(d.getUTCDate()).padStart(2, '0')}.${String(d.getUTCMonth() + 1).padStart(2, '0')}.${d.getUTCFullYear()}`;

const period = (ev: NonNullable<OrderTextInput['event']>) =>
  ev.days > 1 || ev.end.getTime() !== ev.start.getTime() ? `${fmtDate(ev.start)} – ${fmtDate(ev.end)}` : fmtDate(ev.start);

export function orderText({ type, date, employee: e, event: ev }: OrderTextInput): string {
  const who = `${e.department} bo'limi ${e.position.toLowerCase()} ${e.fullName}`;
  const basis = `\n\nAsos: xodimning ${fmtDate(date)} dagi arizasi.`;
  switch (type) {
    case 'vacation':
      return ev
        ? `1. ${who}ga ${fmtDate(ev.start)} dan ${fmtDate(ev.end)} gacha ${ev.days} kalendar kun muddatga yillik mehnat ta'tili berilsin.\n2. Buxgalteriyaga ta'til pulini belgilangan tartibda hisoblash topshirilsin.\n3. Ta'til davrida vazifalar bo'lim boshlig'i tomonidan taqsimlansin.${basis}`
        : `1. ${who}ga yillik mehnat ta'tili berilsin.${basis}`;
    case 'trip':
      return ev
        ? `1. ${who} ${period(ev)} kunlari ${ev.place ?? '—'}ga xizmat safariga yuborilsin.\n2. Safar maqsadi: ${ev.purpose ?? '—'}.\n3. Safar xarajatlari smeta asosida qoplansin.\n4. Xodim safardan qaytgach 3 ish kuni ichida hisobot topshirsin.`
        : `1. ${who} xizmat safariga yuborilsin.`;
    case 'training':
      return ev
        ? `1. ${who} ${period(ev)} kunlari «${ev.title ?? ev.purpose ?? 'trening'}» o'quv kursiga${ev.place ? ` (${ev.place})` : ''} yuborilsin.\n2. O'qish xarajatlari smeta asosida qoplansin.\n3. Xodim kurs tugagach 3 ish kuni ichida hisobot topshirsin.`
        : `1. ${who} o'quv kursiga yuborilsin.`;
    case 'day_off':
      return ev
        ? `1. ${who}ga ${period(ev)} ${ev.days} kunlik ish haqi saqlanmagan holda dam olish kuni berilsin${ev.purpose ? ` (${ev.purpose})` : ''}.${basis}`
        : `1. ${who}ga dam olish kuni berilsin.${basis}`;
    case 'hire':
      return `1. ${e.fullName} ${fmtDate(e.hiredAt)} dan ${e.department} bo'limiga ${e.position.toLowerCase()} lavozimiga${e.probationEnd ? ` ${fmtDate(e.probationEnd)} gacha sinov muddati bilan` : ''} ishga qabul qilinsin.\n2. Kadrlar bo'limiga mehnat shartnomasini rasmiylashtirish topshirilsin.`;
    case 'dismiss':
      return `1. ${who} bilan mehnat shartnomasi ${fmtDate(date)} dan o'z xohishiga ko'ra bekor qilinsin (Mehnat kodeksi 161-modda).\n2. Buxgalteriyaga yakuniy hisob-kitobni amalga oshirish topshirilsin.\n3. Xodim jihozlarni va propuskni topshirsin.`;
    case 'salary':
      return `1. ${who}ning lavozim maoshi ${fmtDate(date)} dan boshlab yangi miqdorda belgilansin.\n2. Buxgalteriyaga tegishli o'zgartirish kiritish topshirilsin.\n\nAsos: bo'lim boshlig'ining taqdimnomasi.`;
    case 'other':
      return `1. ${who}ga ${ev?.purpose ?? '…'} bo'yicha ruxsat berilsin.`;
  }
}

// Buyruq amallari — frontendda qoida nusxasi bo'lmasin (hodisa amal belgilari kabi)
export interface OrderActions {
  canReview: boolean;
  canEdit: boolean;
  canSign: boolean;
  canCancel: boolean;
}

export function orderActions(a: Pick<ActorAccess, 'can'>, status: OrderStatus): OrderActions {
  const open = status === 'draft' || status === 'reviewed';
  const edit = !!a.can.editOrder;
  const sign = !!a.can.signOrder;
  return {
    canReview: edit && status === 'draft',
    canEdit: edit && open,
    canSign: sign && open,
    // Qoralama/tekshirilgan — editOrder, imzolangan — faqat signOrder
    canCancel: open ? edit : status === 'signed' && sign,
  };
}
